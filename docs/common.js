// Funzioni condivise tra pannello organizzatore e app giocatori.
(function (g) {
  'use strict';

  // SHA-256 scritto a mano: crypto.subtle non esiste su http:// nel Wi-Fi di casa.
  const K = new Uint32Array(64);
  (function () {
    let n = 0;
    for (let c = 2; n < 64; c++) {
      let primo = true;
      for (let d = 2; d * d <= c; d++) if (c % d === 0) { primo = false; break; }
      if (primo) { const r = Math.cbrt(c); K[n++] = ((r - Math.floor(r)) * 4294967296) >>> 0; }
    }
  })();
  const rot = (x, n) => (x >>> n) | (x << (32 - n));

  function sha256(testo) {
    const m = new TextEncoder().encode(testo);
    const len = ((m.length + 9 + 63) >> 6) << 6;
    const b = new Uint8Array(len);
    b.set(m);
    b[m.length] = 0x80;
    const dv = new DataView(b.buffer);
    dv.setUint32(len - 8, Math.floor(m.length / 536870912));
    dv.setUint32(len - 4, (m.length << 3) >>> 0);
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const w = new Uint32Array(64);
    for (let o = 0; o < len; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], c = w[i - 2];
        w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(c, 17) ^ rot(c, 19) ^ (c >>> 10))) >>> 0;
      }
      let [a, b1, c, d, e, f, h1, h2] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h2 + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & h1)) + K[i] + w[i]) >>> 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b1) ^ (a & c) ^ (b1 & c))) >>> 0;
        h2 = h1; h1 = f; f = e; e = (d + t1) >>> 0; d = c; c = b1; b1 = a; a = (t1 + t2) >>> 0;
      }
      [a, b1, c, d, e, f, h1, h2].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
    }
    return H.map(v => v.toString(16).padStart(8, '0')).join('');
  }

  // "L'Albero di Natàle!" e "albero di natale" devono essere la stessa risposta.
  const ARTICOLI = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'l', 'un', 'uno', 'una']);
  function normalizza(s) {
    const t = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const w = t.split(' ').filter(Boolean);
    if (w.length > 1 && ARTICOLI.has(w[0])) w.shift();
    return w.join(' ');
  }
  const hashRisposta = (sale, s) => sha256(sale + '|' + normalizza(s));

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function caricaImmagine(file) {
    return new Promise((ok, ko) => {
      const url = URL.createObjectURL(file);
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Immagine non leggibile')); };
      i.src = url;
    });
  }

  function ridimensiona(img, lato) {
    const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    const k = Math.min(1, lato / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k));
    c.height = Math.max(1, Math.round(H * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  const prossimoFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 20)));

  // Il collegamento ai dati arriva da db.js (Firebase, oppure prova locale).
  let pronto, errore;
  const db = new Promise((ok, ko) => { pronto = ok; errore = ko; });
  g.__dbPronto = pronto;
  g.__dbErrore = errore;

  // Indirizzo della cartella del sito, valido anche su GitHub Pages (utente.github.io/nome-repo/).
  const base = () => location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');

  g.CT = { sha256, normalizza, hashRisposta, esc, uid, caricaImmagine, ridimensiona, prossimoFrame, db, base };
})(window);
