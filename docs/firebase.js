// Collegamento a Firebase (Firestore per i dati, Google per l'accesso dell'organizzatore).
// Ogni documento contiene il testo JSON in un campo "json" e l'ora del server in "t":
// Firestore non accetta liste dentro liste, cosi' il formato resta quello di sempre.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection,
  getDoc, getDocs, getDocFromCache, getDocsFromCache, setDoc, deleteDoc, onSnapshot, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

export function crea(config) {
  const app = initializeApp(config);
  let db;
  try {
    // Copia locale dei dati: la caccia si riapre anche con poco segnale.
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch (e) {
    db = initializeFirestore(app, {});
  }
  const auth = getAuth(app);

  const apri = d => d ? { dati: JSON.parse(d.json), t: d.t && d.t.toMillis ? d.t.toMillis() : null } : null;
  const entro = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error('tempo scaduto')), ms))]);

  return {
    modo: 'firebase',

    utente(cb) {
      return onAuthStateChanged(auth, u => cb(u ? { email: u.email } : null));
    },
    async accedi() {
      const p = new GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try {
        await signInWithPopup(auth, p);
      } catch (e) {
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') return signInWithRedirect(auth, p);
        throw e;
      }
    },
    esci() { return signOut(auth); },

    // opz.cache: se la rete non risponde in tempo usa l'ultima copia salvata sul telefono.
    async leggi(percorso, opz) {
      const rif = doc(db, percorso);
      let s;
      if (opz && opz.cache) {
        try { s = await entro(getDoc(rif), 8000); } catch (e) {
          if (e.code === 'permission-denied') throw e;
          s = await getDocFromCache(rif);
        }
      } else s = await getDoc(rif);
      return s.exists() ? apri(s.data()) : null;
    },
    async leggiTutti(raccolta, opz) {
      const rif = collection(db, raccolta);
      let s;
      if (opz && opz.cache) {
        try { s = await entro(getDocs(rif), 8000); } catch (e) {
          if (e.code === 'permission-denied') throw e;
          s = await getDocsFromCache(rif);
        }
      } else s = await getDocs(rif);
      return s.docs.map(d => Object.assign({ id: d.id }, apri(d.data())));
    },
    scrivi(percorso, dati) {
      return setDoc(doc(db, percorso), { json: JSON.stringify(dati), t: serverTimestamp() });
    },
    elimina(percorso) { return deleteDoc(doc(db, percorso)); },
    ascolta(percorso, cb, errore) {
      return onSnapshot(doc(db, percorso), s => cb(s.exists() ? apri(s.data()) : null), e => { if (errore) errore(e); });
    }
  };
}
