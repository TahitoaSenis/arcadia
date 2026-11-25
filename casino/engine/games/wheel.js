// Arcadia Casino : la grande roue gratuite, une fois toutes les 3 h. 24 cases de même taille, toutes équiprobables :
// ce qu'on voit sur la roue, c'est exactement la chance de chaque lot. 3 € le plus souvent, 20 € le plus rare.
const C = (e) => e * 100;
// ordre des cases autour de la roue (les grosses sommes éloignées les unes des autres)
export const SLICES = [
  C(3), C(20), C(4), C(3), C(5), C(7), C(3), C(4), C(10), C(3), C(5), C(4),
  C(3), C(15), C(4), C(3), C(5), C(7), C(3), C(4), C(10), C(3), C(5), C(3),
];

export function spinWheel(randInt) {
  const index = randInt(SLICES.length);
  return { index, amount: SLICES[index] };
}

// { montant: probabilité }, pour l'affichage et les tests
export function odds() {
  const o = {};
  for (const a of SLICES) o[a] = (o[a] || 0) + 1 / SLICES.length;
  return o;
}

export const expected = () => SLICES.reduce((a, b) => a + b, 0) / SLICES.length;

// couleur de chaque lot sur la roue
export const SLICE_COLOR = { 300: '#2f6fd6', 400: '#16a05a', 500: '#7b2cc9', 700: '#e07a1e', 1000: '#d6246e', 1500: '#c0142e', 2000: '#ffd34d' };
