// Riconoscimento foto: cerca punti caratteristici in comune tra la foto di
// riferimento e quella dei giocatori, poi controlla che siano geometricamente
// coerenti (stesso oggetto visto da un'altra posizione).
// Tutto gira sul telefono. La foto di riferimento non arriva mai ai giocatori:
// ricevono solo questi punti, da cui non si ricava l'immagine.
//
// ATTENZIONE: cambiare PATTERN o il formato invalida le foto gia' caricate.
(function (g) {
  'use strict';

  const MAX_LATO = 640, LIVELLI = 6, FATTORE = 1.25, TOTALE = 1200;
  const RAGGIO = 15, BORDO = 24, RECORD = 36;
  const SOGLIE_FAST = [22, 14, 9];
  const CERCHIO = [[0, -3], [1, -3], [2, -2], [3, -1], [3, 0], [3, 1], [2, 2], [1, 3], [0, 3], [-1, 3], [-2, 2], [-3, 1], [-3, 0], [-3, -1], [-2, -2], [-1, -3]];

  // Quanti punti coerenti servono per dire "e' l'oggetto giusto".
  const TOLLERANZA = { facile: 10, normale: 14, severa: 22 };

  const PATTERN = (function () {
    let s = 0x4e415441;
    function r() {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function n() {
      let v;
      do { v = 6.2 * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); } while (Math.abs(v) > 14);
      return v;
    }
    const p = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) p[i] = n();
    return p;
  })();

  const DISCO = (function () {
    const o = [];
    for (let y = -RAGGIO; y <= RAGGIO; y++)
      for (let x = -RAGGIO; x <= RAGGIO; x++)
        if (x * x + y * y <= RAGGIO * RAGGIO) o.push(x, y);
    return o;
  })();

  function grigio(dati, w, h) {
    const d = dati, n = w * h, v = new Uint8Array(n), hist = new Uint32Array(256);
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const y = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
      v[i] = y; hist[y]++;
    }
    // Stira il contrasto: aiuta con le stanze poco illuminate.
    let lo = 0, hi = 255, c = 0;
    const taglio = n * 0.01;
    for (let i = 0; i < 256; i++) { c += hist[i]; if (c > taglio) { lo = i; break; } }
    c = 0;
    for (let i = 255; i >= 0; i--) { c += hist[i]; if (c > taglio) { hi = i; break; } }
    if (hi - lo > 10 && (lo > 0 || hi < 255)) {
      const k = 255 / (hi - lo);
      for (let i = 0; i < n; i++) {
        const y = (v[i] - lo) * k;
        v[i] = y < 0 ? 0 : y > 255 ? 255 : y;
      }
    }
    return v;
  }

  function sfoca(src, w, h, r) {
    const a = new Uint8Array(w * h), b = new Uint8Array(w * h), d = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      let s = 0;
      const o = y * w;
      for (let x = -r; x <= r; x++) s += src[o + Math.max(0, x)];
      for (let x = 0; x < w; x++) {
        a[o + x] = s / d;
        s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += a[x + w * Math.max(0, y)];
      for (let y = 0; y < h; y++) {
        b[x + y * w] = s / d;
        s += a[x + w * Math.min(h - 1, y + r + 1)] - a[x + w * Math.max(0, y - r)];
      }
    }
    return b;
  }

  function fast(g, w, h, t) {
    const off = CERCHIO.map(c => c[0] + c[1] * w);
    const pun = new Int32Array(w * h), lista = [], arco = new Int8Array(32);
    for (let y = BORDO; y < h - BORDO; y++) {
      for (let x = BORDO; x < w - BORDO; x++) {
        const i = x + y * w, p = g[i], su = p + t, giu = p - t;
        let br = 0, sc = 0;
        for (let q = 0; q < 16; q += 4) {
          const v = g[i + off[q]];
          if (v > su) br++; else if (v < giu) sc++;
        }
        if (br < 2 && sc < 2) continue;
        let somma = 0;
        for (let q = 0; q < 16; q++) {
          const v = g[i + off[q]];
          const s = v > su ? 1 : v < giu ? -1 : 0;
          arco[q] = arco[q + 16] = s;
          if (s) somma += Math.abs(v - p) - t;
        }
        let ok = false, run = 0, prec = 0;
        for (let q = 0; q < 32 && !ok; q++) {
          const s = arco[q];
          run = s !== 0 && s === prec ? run + 1 : (s !== 0 ? 1 : 0);
          prec = s;
          if (run >= 9) ok = true;
        }
        if (ok) pun[i] = somma + 1;
      }
    }
    for (let y = BORDO; y < h - BORDO; y++) {
      for (let x = BORDO; x < w - BORDO; x++) {
        const i = x + y * w, s = pun[i];
        if (!s) continue;
        if (s >= pun[i - 1] && s > pun[i + 1] && s >= pun[i - w] && s > pun[i + w] &&
          s >= pun[i - w - 1] && s >= pun[i - w + 1] && s > pun[i + w - 1] && s > pun[i + w + 1])
          lista.push({ x, y, s });
      }
    }
    return lista;
  }

  function scegli(punti, w, h, quanti) {
    punti.sort((a, b) => b.s - a.s);
    const cella = 32, cw = Math.ceil(w / cella), ch = Math.ceil(h / cella);
    const cap = Math.max(3, Math.ceil(quanti / (cw * ch) * 2.5));
    const cont = new Uint16Array(cw * ch), out = [];
    for (const p of punti) {
      const c = (p.x >> 5) + (p.y >> 5) * cw;
      if (cont[c] >= cap) continue;
      cont[c]++;
      out.push(p);
      if (out.length >= quanti) break;
    }
    return out;
  }

  function estrai(sorgente) {
    const W = sorgente.naturalWidth || sorgente.width, H = sorgente.naturalHeight || sorgente.height;
    const k = Math.min(1, MAX_LATO / Math.max(W, H));
    const bw = Math.max(1, Math.round(W * k)), bh = Math.max(1, Math.round(H * k));
    const base = document.createElement('canvas');
    base.width = bw; base.height = bh;
    const bx = base.getContext('2d');
    bx.imageSmoothingQuality = 'high';
    bx.drawImage(sorgente, 0, 0, bw, bh);

    const liv = document.createElement('canvas');
    const ctx = liv.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';

    const q = (1 - 1 / FATTORE) / (1 - Math.pow(1 / FATTORE, LIVELLI));
    const tutti = [];
    let forti = 0;

    for (let l = 0; l < LIVELLI; l++) {
      const sc = Math.pow(FATTORE, l);
      const w = Math.round(bw / sc), h = Math.round(bh / sc);
      if (w < BORDO * 2 + 8 || h < BORDO * 2 + 8) break;
      liv.width = w; liv.height = h;
      ctx.drawImage(base, 0, 0, w, h);
      const g = grigio(ctx.getImageData(0, 0, w, h).data, w, h);
      const quanti = Math.round(TOTALE * q * Math.pow(1 / FATTORE, l));

      let punti = [];
      for (let i = 0; i < SOGLIE_FAST.length; i++) {
        punti = fast(g, w, h, SOGLIE_FAST[i]);
        if (i === 0) forti += Math.min(punti.length, quanti);
        if (punti.length >= quanti) break;
      }
      punti = scegli(punti, w, h, quanti);

      const b = sfoca(sfoca(g, w, h, 1), w, h, 1);
      for (const p of punti) {
        let m10 = 0, m01 = 0;
        const i0 = p.x + p.y * w;
        for (let i = 0; i < DISCO.length; i += 2) {
          const v = b[i0 + DISCO[i] + DISCO[i + 1] * w];
          m10 += DISCO[i] * v;
          m01 += DISCO[i + 1] * v;
        }
        const ang = Math.atan2(m01, m10), c = Math.cos(ang), s = Math.sin(ang);
        const d = new Uint32Array(8);
        for (let j = 0; j < 256; j++) {
          const o = j * 4;
          const x1 = Math.round(PATTERN[o] * c - PATTERN[o + 1] * s), y1 = Math.round(PATTERN[o] * s + PATTERN[o + 1] * c);
          const x2 = Math.round(PATTERN[o + 2] * c - PATTERN[o + 3] * s), y2 = Math.round(PATTERN[o + 2] * s + PATTERN[o + 3] * c);
          if (b[i0 + x1 + y1 * w] < b[i0 + x2 + y2 * w]) d[j >> 5] |= 1 << (j & 31);
        }
        tutti.push({ x: p.x * sc, y: p.y * sc, d });
      }
    }

    const n = tutti.length;
    const f = { n, x: new Float32Array(n), y: new Float32Array(n), d: new Uint32Array(n * 8), forti };
    tutti.forEach((p, i) => { f.x[i] = p.x; f.y[i] = p.y; f.d.set(p.d, i * 8); });
    return f;
  }

  function codifica(f) {
    const b = new Uint8Array(f.n * RECORD), dv = new DataView(b.buffer);
    for (let i = 0; i < f.n; i++) {
      const o = i * RECORD;
      dv.setUint16(o, Math.round(f.x[i]), true);
      dv.setUint16(o + 2, Math.round(f.y[i]), true);
      for (let j = 0; j < 8; j++) dv.setUint32(o + 4 + j * 4, f.d[i * 8 + j], true);
    }
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function decodifica(t) {
    const s = atob(t), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    const dv = new DataView(b.buffer), n = Math.floor(b.length / RECORD);
    const f = { n, x: new Float32Array(n), y: new Float32Array(n), d: new Uint32Array(n * 8), forti: n };
    for (let i = 0; i < n; i++) {
      const o = i * RECORD;
      f.x[i] = dv.getUint16(o, true);
      f.y[i] = dv.getUint16(o + 2, true);
      for (let j = 0; j < 8; j++) f.d[i * 8 + j] = dv.getUint32(o + 4 + j * 4, true);
    }
    return f;
  }

  function hamming(a, ia, b, ib) {
    let t = 0;
    for (let k = 0; k < 8; k++) {
      let v = a[ia + k] ^ b[ib + k];
      v -= (v >>> 1) & 0x55555555;
      v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
      t += Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
    }
    return t;
  }

  function abbina(rif, q) {
    const out = [], VICINO = 64; // 8 px al quadrato
    for (let i = 0; i < q.n; i++) {
      let best = 999, sec = 999, bj = -1;
      for (let j = 0; j < rif.n; j++) {
        const d = hamming(q.d, i * 8, rif.d, j * 8);
        if (d < best) {
          // Lo stesso punto trovato su due livelli non e' un vero "secondo candidato".
          if (bj >= 0 && dist2(rif, j, rif, bj) > VICINO) sec = best;
          best = d; bj = j;
        } else if (d < sec && dist2(rif, j, rif, bj) > VICINO) sec = d;
      }
      if (bj < 0 || best > 70 || best >= 0.85 * sec) continue;
      // Controllo inverso: il punto trovato deve "scegliere" questo stesso punto.
      let rev = 999, ri = -1;
      for (let k = 0; k < q.n; k++) {
        const d = hamming(q.d, k * 8, rif.d, bj * 8);
        if (d < rev) { rev = d; ri = k; }
      }
      if (ri >= 0 && dist2(q, ri, q, i) <= VICINO) out.push([i, bj]);
    }
    return out;
  }

  function dist2(a, i, b, j) {
    const dx = a.x[i] - b.x[j], dy = a.y[i] - b.y[j];
    return dx * dx + dy * dy;
  }

  // Omografia che porta 4 punti (x,y) nei corrispondenti (u,v).
  function omografia(p) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const [x, y, u, v] = p[i];
      A.push([x, y, 1, 0, 0, 0, -x * u, -y * u, u]);
      A.push([0, 0, 0, x, y, 1, -x * v, -y * v, v]);
    }
    for (let c = 0; c < 8; c++) {
      let m = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      if (Math.abs(A[m][c]) < 1e-7) return null;
      const t = A[c]; A[c] = A[m]; A[m] = t;
      for (let r = 0; r < 8; r++) {
        if (r === c) continue;
        const k = A[r][c] / A[c][c];
        if (k) for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j];
      }
    }
    return A.map((r, i) => r[8] / r[i]);
  }

  function plausibile(h) {
    const det = h[0] * h[4] - h[1] * h[3];
    if (det <= 0.02 || det > 25) return false; // specchiata o scala assurda
    if (Math.abs(h[6]) > 1.2 || Math.abs(h[7]) > 1.2) return false; // prospettiva impossibile
    const a = Math.hypot(h[0], h[3]), b = Math.hypot(h[1], h[4]);
    return a / b < 3.5 && b / a < 3.5; // schiacciamento eccessivo
  }

  function confronta(rif, q) {
    const copp = abbina(rif, q), m = copp.length;
    if (m < 6) return { punteggio: 0, abbinati: m };

    const N = 320;
    const qx = new Float32Array(m), qy = new Float32Array(m), rx = new Float32Array(m), ry = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      qx[i] = q.x[copp[i][0]] / N; qy[i] = q.y[copp[i][0]] / N;
      rx[i] = rif.x[copp[i][1]] / N; ry[i] = rif.y[copp[i][1]] / N;
    }

    let seme = 12345;
    const caso = n => { seme = (Math.imul(seme, 1103515245) + 12345) & 0x7fffffff; return (seme >>> 8) % n; };
    const err2 = Math.pow(5 / N, 2), minSep = Math.pow(12 / N, 2);
    let migliore = 0;

    for (let it = 0; it < 1500; it++) {
      const s = [];
      let tent = 0;
      while (s.length < 4 && tent++ < 40) {
        const i = caso(m);
        if (s.every(j => Math.pow(qx[i] - qx[j], 2) + Math.pow(qy[i] - qy[j], 2) > minSep)) s.push(i);
      }
      if (s.length < 4) break;
      const h = omografia(s.map(i => [qx[i], qy[i], rx[i], ry[i]]));
      if (!h || !plausibile(h)) continue;

      // Conta celle distinte, cosi' tanti punti ammassati valgono come uno solo.
      const celleR = new Set(), celleQ = new Set();
      for (let i = 0; i < m; i++) {
        const z = h[6] * qx[i] + h[7] * qy[i] + 1;
        if (z <= 0.05) continue;
        const u = (h[0] * qx[i] + h[1] * qy[i] + h[2]) / z - rx[i];
        const v = (h[3] * qx[i] + h[4] * qy[i] + h[5]) / z - ry[i];
        if (u * u + v * v < err2) {
          celleR.add(Math.floor(rx[i] * N / 12) * 4096 + Math.floor(ry[i] * N / 12));
          celleQ.add(Math.floor(qx[i] * N / 12) * 4096 + Math.floor(qy[i] * N / 12));
        }
      }
      const p = Math.min(celleR.size, celleQ.size);
      if (p > migliore) migliore = p;
    }
    return { punteggio: migliore, abbinati: m };
  }

  function qualita(f) {
    if (f.forti < 120) return { livello: 'scarsa', testo: 'Scarsa: oggetto troppo liscio o foto sfocata. Avvicinati o scegli un oggetto con disegni o scritte.' };
    if (f.forti < 350) return { livello: 'discreta', testo: 'Discreta: provala con il tasto "Prova una foto".' };
    return { livello: 'ottima', testo: 'Ottima: tanti dettagli riconoscibili.' };
  }

  g.Matcher = { estrai, codifica, decodifica, confronta, qualita, TOLLERANZA };
})(window);
