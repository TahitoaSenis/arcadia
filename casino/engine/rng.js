// Arcadia Casino : tirages équitables. crypto.getRandomValues (navigateur et Node 19+), tirage par rejet pour éviter le biais du modulo.
// Un jeu reçoit toujours une fonction randInt(n) → entier dans [0, n[ : les tests peuvent en passer une autre (reproductible).
const buf = new Uint32Array(1);

export function randInt(n) {
  if (!(n >= 1 && n <= 0x100000000)) throw new RangeError('randInt: n hors bornes');
  const lim = 0x100000000 - (0x100000000 % n); // au-delà, le modulo favoriserait les petits nombres
  let x;
  do { globalThis.crypto.getRandomValues(buf); x = buf[0]; } while (x >= lim);
  return x % n;
}

// aléa reproductible (mulberry32), pour les tests et les rejeux
export function seeded(seed) {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}
