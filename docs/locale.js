// Prova locale, usata finche' Firebase non e' configurato.
// I dati restano solo in questo browser (spazio limitato a pochi MB):
// serve per provare l'app, non per giocare con piu' telefoni.
export function crea() {
  const K = 'prova-locale:';
  const ascoltatori = {};
  const leggiGrezzo = p => {
    try { const v = localStorage.getItem(K + p); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  };
  const avvisa = p => (ascoltatori[p] || []).forEach(cb => cb(leggiGrezzo(p)));
  window.addEventListener('storage', ev => { if (ev.key && ev.key.startsWith(K)) avvisa(ev.key.slice(K.length)); });

  return {
    modo: 'locale',
    utente(cb) { setTimeout(() => cb({ email: 'prova locale' }), 0); return () => {}; },
    async accedi() {},
    async esci() {},
    async leggi(p) { return leggiGrezzo(p); },
    async leggiTutti(raccolta) {
      const pre = K + raccolta + '/', out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(pre)) out.push(Object.assign({ id: k.slice(pre.length) }, leggiGrezzo(k.slice(K.length))));
      }
      return out;
    },
    async scrivi(p, dati) {
      localStorage.setItem(K + p, JSON.stringify({ dati, t: Date.now() }));
      avvisa(p);
    },
    async elimina(p) { localStorage.removeItem(K + p); avvisa(p); },
    ascolta(p, cb) {
      (ascoltatori[p] = ascoltatori[p] || []).push(cb);
      setTimeout(() => cb(leggiGrezzo(p)), 0);
      return () => { ascoltatori[p] = (ascoltatori[p] || []).filter(x => x !== cb); };
    }
  };
}
