// Sceglie dove salvare i dati: Firebase se configurato, altrimenti prova locale.
const cfg = window.FIREBASE_CONFIG || {};
const configurato = !!cfg.apiKey && !/^METTI_QUI/.test(cfg.apiKey);
try {
  const modulo = configurato ? await import('./firebase.js') : await import('./locale.js');
  window.__dbPronto(modulo.crea(cfg));
} catch (e) {
  window.__dbErrore(e);
}
