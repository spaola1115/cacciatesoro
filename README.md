# Caccia al tesoro

Web app per una caccia al tesoro in famiglia: lettera iniziale, tappe con indizi, foto riconosciute
dal telefono, enigmi, cruciverba con parola nascosta e una pagina "Diretta" per chi organizza.

- `docs/` è il sito, pubblicato con GitHub Pages (cartella `/docs` del ramo `main`).
- I dati stanno su Firebase (Firestore). La configurazione va in `docs/config.js`.
- `firestore.rules` contiene le regole di sicurezza da copiare nella Console Firebase,
  con l'indirizzo Google di chi organizza al posto di quello d'esempio.

Pagine:

- `index.html`: la caccia per i giocatori.
- `admin.html`: il pannello per preparare la caccia (accesso con Google).
- `diretta.html`: segue la partita in tempo reale e sblocca le tappe a distanza.

Nel repository c'è solo il programma: testi, foto e soluzioni della caccia stanno su Firebase.
Finché `docs/config.js` contiene i segnaposto, l'app funziona in prova locale su un solo browser.
