(function () {
  'use strict';
  const { esc, uid } = CT;
  const app = document.getElementById('app');
  const ATTESA_SBLOCCO = 20000, VIVO = 40;
  const TIPI = { riddle: 'Indovinello', puzzle: 'Enigma', task: 'Prova da superare', photo: 'Ricordo da ritrovare' };
  const ETICHETTE_SBLOCCO = { tappa: 'Sblocca questa tappa', griglia: 'Scrivi la parola al posto loro', segreto: 'Svela la parola nascosta' };

  let db = null, utente = null, gioco = null, paroleAdmin = {}, stato = null, foto = null, inviato = null, avviato = false;

  function schermoAccesso(errore) {
    app.innerHTML = `<div class="accesso"><div class="riquadro">
      <h2>Diretta</h2>
      <p class="nota" style="margin-bottom:1rem">Entra con l'account Google autorizzato nelle regole di Firebase.</p>
      ${errore ? `<p class="avviso no">${esc(errore)}</p>` : ''}
      <button class="btn largo" id="google">Accedi con Google</button>
    </div></div>`;
    document.getElementById('google').onclick = async () => {
      try { await db.accedi(); } catch (e) { schermoAccesso('Accesso non riuscito (' + (e.code || e.message) + ').'); }
    };
  }

  function nonAutorizzato() {
    app.innerHTML = `<div class="accesso"><div class="riquadro">
      <h2>Account non autorizzato</h2>
      <p>Hai fatto l'accesso come <b>${esc(utente && utente.email)}</b>, ma questo indirizzo non è nelle regole di Firestore.</p>
      <button class="btn largo" id="esci" style="margin-top:1rem">Esci e cambia account</button>
    </div></div>`;
    document.getElementById('esci').onclick = () => db.esci();
  }

  async function avvio() {
    try { db = await CT.db; } catch (e) {
      app.innerHTML = '<div class="accesso"><div class="riquadro"><h2>Errore</h2><p>Non riesco a caricare l\'app. Controlla la connessione e ricarica la pagina.</p></div></div>';
      return;
    }
    db.utente(u => {
      utente = u;
      if (!u) return schermoAccesso();
      if (!avviato) entra();
    });
  }

  async function caricaGioco() {
    const g = await db.leggi('gioco/principale');
    const ps = await db.leggiTutti('passiGioco');
    const mappa = {};
    ps.forEach(x => { mappa[x.id] = x.dati; });
    gioco = g ? Object.assign(g.dati, { passi: (g.dati.ordine || []).map(id => mappa[id]).filter(Boolean) }) : null;
    // Le parole del cruciverba servono per scriverle al posto dei giocatori.
    const pa = await db.leggiTutti('passiAdmin');
    paroleAdmin = {};
    pa.forEach(x => { paroleAdmin[x.id] = x.dati.parola || ''; });
  }

  async function entra() {
    try { await caricaGioco(); } catch (e) {
      if (e && e.code === 'permission-denied') return nonAutorizzato();
      return schermoAccesso('Non riesco a leggere i dati (' + (e.code || e.message) + ').');
    }
    avviato = true;
    app.innerHTML = `
      <header class="testata"><div><h1>Diretta</h1><a class="btn secondario piccolo chiaro" href="admin.html">Modifica</a></div></header>
      <div class="colonna">
        <div class="segnale" id="segnale"></div>
        <section class="riquadro"><div class="dove" id="dove"></div><div id="sblocco"></div></section>
        <section class="riquadro ultima-foto"><h2>Ultima foto inviata</h2><div id="foto"></div></section>
      </div>`;
    const errore = () => {
      const seg = document.getElementById('segnale');
      seg.className = 'segnale perso';
      seg.innerHTML = '<i></i>Collegamento interrotto: ricarica la pagina.';
    };
    db.ascolta('diretta/stato', r => {
      stato = r;
      const id = r && r.dati && r.dati.id;
      if (id && !trova(id)) caricaGioco().then(disegna).catch(() => {});
      disegna();
    }, errore);
    db.ascolta('diretta/foto', r => { foto = r; disegna(); }, errore);
    setInterval(disegna, 10000);
    disegna();
  }

  // Aggiorna solo le zone cambiate, per non far perdere un tocco sul pulsante.
  function aggiornaZona(id, html) {
    const el = document.getElementById(id);
    if (el && el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  }

  const passi = () => (gioco && gioco.passi) || [];
  const trova = id => passi().find(p => p.id === id);
  const secondiFa = r => r && r.t ? Math.max(0, Math.round((Date.now() - r.t) / 1000)) : -1;

  function tempo(ms) {
    const m = Math.floor((Number(ms) || 0) / 60000);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  }
  function fa(sec) {
    if (sec < 60) return 'adesso';
    const m = Math.floor(sec / 60);
    if (m >= 120) return `${Math.floor(m / 60)} ore fa`;
    return m === 1 ? '1 minuto fa' : `${m} minuti fa`;
  }

  function disegna() {
    if (!document.getElementById('segnale')) return;
    const sec = secondiFa(stato), s = stato && stato.dati;
    const seg = document.getElementById('segnale');
    if (!s) {
      seg.className = 'segnale';
      aggiornaZona('segnale', '<i></i>Il telefono dei giocatori non si è ancora collegato.');
    } else if (sec >= 0 && sec <= VIVO) {
      seg.className = 'segnale vivo';
      aggiornaZona('segnale', '<i></i>Telefono dei giocatori collegato');
    } else {
      seg.className = 'segnale perso';
      aggiornaZona('segnale', `<i></i>Ultimo segnale ${fa(sec)}: schermo spento o senza connessione.`);
    }
    aggiornaZona('dove', zonaDove(s));
    aggiornaZona('sblocco', zonaSblocco(s));
    aggiornaZona('foto', zonaFoto());
  }

  function zonaDove(s) {
    if (!s || s.fase === 'intro') return '<small>Situazione</small><h2>Non ancora iniziata</h2>';
    if (s.fase === 'fine') return `<small>Situazione</small><h2>Tesoro trovato!</h2><p class="dati"><span>Tempo totale: ${esc(tempo(s.trascorso))}</span></p>`;
    if (s.fase === 'presenta') return '<small>Situazione</small><h2>Stanno guardando il cruciverba vuoto</h2>';
    if (s.fase === 'segreto') return `<small>Situazione</small><h2>Cercano la parola nascosta</h2><p class="dati"><span>In gioco da ${esc(tempo(s.trascorso))}</span></p>`;
    const i = passi().findIndex(p => p.id === s.id), p = passi()[i];
    if (!p) return '<small>Situazione</small><h2>Tappa non trovata</h2><p class="nota">La tappa potrebbe essere stata eliminata.</p>';
    const totInd = (p.indizi || []).length;
    const usati = s.indizi && typeof s.indizi === 'object' ? Number(s.indizi[s.id]) || 0 : 0;
    const dopo = p.dopo ? { testo: 'leggono il secondo indizio', suono: 'ascoltano il suono', puzzle: 'compongono il puzzle' }[p.dopo.tipo] : '';
    const fase = { superata: dopo ? ' · ' + dopo : ' · superata', griglia: ' · scrivono la parola nel cruciverba' }[s.fase] || '';
    return `<small>Tappa ${i + 1} di ${passi().length} · ${esc(TIPI[p.tipo] || '')}${fase}</small>
      <h2>${esc(p.titolo)}</h2>
      <p class="dati"><span>In gioco da ${esc(tempo(s.trascorso))}</span>${totInd ? `<span>Indizi usati: ${usati} su ${totInd}</span>` : ''}</p>`;
  }

  function zonaSblocco(s) {
    const valida = s && ETICHETTE_SBLOCCO[s.fase] && (s.fase === 'segreto' || trova(s.id));
    if (!valida) { inviato = null; return ''; }
    const bersaglio = s.fase === 'segreto' ? 'segreto' : s.id, chiave = s.fase + ':' + bersaglio;
    if (inviato && inviato.chiave !== chiave) inviato = null;
    const bottone = testo => `<button class="btn largo" data-sblocca="${esc(bersaglio)}" data-fase="${esc(s.fase)}">${testo}</button>`;
    if (inviato) {
      if (Date.now() - inviato.quando < ATTESA_SBLOCCO) {
        return '<button class="btn largo" disabled>Sblocco inviato, aspetto il telefono…</button>';
      }
      return `<p class="avviso no">Il telefono non ha risposto. Forse ha lo schermo spento.</p>${bottone('Riprova')}`;
    }
    return bottone(ETICHETTE_SBLOCCO[s.fase]);
  }

  function zonaFoto() {
    const f = foto && foto.dati;
    if (!f) return '<p class="nota">Nessuna foto ancora.</p>';
    const p = trova(f.id);
    const img = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.img || '') ? f.img : '';
    return `${img ? `<img src="${img}" alt="Ultima foto dei giocatori">` : ''}
      <p class="avviso ${f.ok ? 'si' : 'no'}">${f.ok ? 'Riconosciuta' : 'Non riconosciuta'}: punteggio ${Number(f.punteggio) || 0}, ne servono ${Number(f.soglia) || 0}.</p>
      <p class="nota">${p ? esc(p.titolo) + ' · ' : ''}${esc(fa(secondiFa(foto)))}</p>`;
  }

  app.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-sblocca]');
    if (!b) return;
    const id = b.dataset.sblocca, fase = b.dataset.fase, p = trova(id);
    const comando = { n: uid(), sblocca: id };
    if (fase === 'griglia') {
      if (!paroleAdmin[id]) { try { await caricaGioco(); } catch (e) { /* si usa quello che c'e' */ } }
      if (!paroleAdmin[id]) { alert('Non trovo la parola di questa tappa nel pannello.'); return; }
      comando.parola = paroleAdmin[id];
    }
    const domanda = {
      tappa: `Sbloccare la tappa "${p ? p.titolo : ''}"?`,
      griglia: 'Scrivere la parola nel cruciverba al posto loro?',
      segreto: 'Svelare la parola nascosta e aprire la lettera finale?'
    }[fase];
    if (!confirm(domanda)) return;
    inviato = { chiave: fase + ':' + id, quando: Date.now() };
    disegna();
    try {
      await db.scrivi('diretta/comando', comando);
    } catch (e) {
      inviato = null;
      alert('Sblocco non inviato: controlla la connessione.');
      disegna();
    }
  });

  avvio();
})();
