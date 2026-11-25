// Arcadia Casino : roulette européenne (un seul zéro). Moteur pur : numéros, couleurs, mises permises et gains.
// Une mise est une clé (texte) qui désigne un ensemble de numéros ; elle paie 36 / (nombre de numéros) fois la mise,
// mise comprise : plein 35 pour 1, cheval 17, transversale 11, carré 8, sixain 5, douzaine et colonne 2, chances simples 1.
// Le taux de retour est donc le même pour toutes les mises : 36 / 37 ≈ 97,3 %.

// ordre des cases sur le cylindre, dans le sens des aiguilles d'une montre
export const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colorOf = (n) => (n === 0 ? 'vert' : RED.has(n) ? 'rouge' : 'noir');
export const RTP = 36 / 37;

// durée des phases d'une manche (ms) : mises, bille lancée, résultat affiché
export const PHASES = { bets: 20000, spin: 9000, result: 6000 };
export const CHIPS = [10, 50, 100, 200, 500]; // jetons : 0,10 € · 0,50 € · 1 € · 2 € · 5 €
export const MAX_TABLE = 5000;                // 50 € de mises au plus par manche et par joueur

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const isNum = (n) => Number.isInteger(n) && n >= 1 && n <= 36;
// le tapis : 12 colonnes de 3 numéros ; n et n+1 sont l'un au-dessus de l'autre dans la même colonne, n et n+3 côte à côte
const col = (n) => Math.ceil(n / 3);

// numéros couverts par une clé, ou null si la mise n'existe pas
export function betNums(key) {
  if (typeof key !== 'string' || key.length > 24) return null;
  const [kind, arg = ''] = key.split(':');
  const xs = arg ? arg.split('-').map(Number) : [];
  switch (kind) {
    case 'n': return xs.length === 1 && Number.isInteger(xs[0]) && xs[0] >= 0 && xs[0] <= 36 ? xs : null;
    case 'split': {
      if (xs.length !== 2 || !xs.every(isNum)) return null;
      const [a, b] = xs[0] < xs[1] ? xs : [xs[1], xs[0]];
      return (b - a === 3 || (b - a === 1 && col(a) === col(b))) ? [a, b] : null;
    }
    case 'street': return xs.length === 1 && isNum(xs[0]) && xs[0] % 3 === 1 ? range(xs[0], xs[0] + 2) : null;
    case 'corner': return xs.length === 1 && isNum(xs[0]) && xs[0] % 3 !== 0 && xs[0] <= 32 ? [xs[0], xs[0] + 1, xs[0] + 3, xs[0] + 4] : null;
    case 'six': return xs.length === 1 && isNum(xs[0]) && xs[0] % 3 === 1 && xs[0] <= 31 ? range(xs[0], xs[0] + 5) : null;
    case 'dozen': return xs.length === 1 && [1, 2, 3].includes(xs[0]) ? range(xs[0] * 12 - 11, xs[0] * 12) : null;
    case 'col': return xs.length === 1 && [1, 2, 3].includes(xs[0]) ? range(1, 36).filter((n) => (n - xs[0]) % 3 === 0) : null;
    case 'red': return arg ? null : range(1, 36).filter((n) => RED.has(n));
    case 'black': return arg ? null : range(1, 36).filter((n) => !RED.has(n));
    case 'even': return arg ? null : range(1, 36).filter((n) => n % 2 === 0);
    case 'odd': return arg ? null : range(1, 36).filter((n) => n % 2 === 1);
    case 'low': return arg ? null : range(1, 18);
    case 'high': return arg ? null : range(19, 36);
    default: return null;
  }
}

// multiplicateur du gain (mise non comprise) : 35 pour un plein, 1 pour une chance simple
export const payoutOf = (key) => { const n = betNums(key); return n ? 36 / n.length - 1 : 0; };

// ce que rapportent des mises { clé: montant en centimes } quand sort le numéro n (mises gagnantes comprises)
export function settle(bets, n) {
  let back = 0;
  for (const [key, amt] of Object.entries(bets)) {
    const nums = betNums(key);
    if (nums && nums.includes(n)) back += amt * (36 / nums.length);
  }
  return back;
}

export const draw = (randInt) => randInt(37);

const NAMES = { red: 'Rouge', black: 'Noir', even: 'Pair', odd: 'Impair', low: 'Manque (1-18)', high: 'Passe (19-36)' };
export function labelOf(key) {
  const nums = betNums(key); if (!nums) return '?';
  const [kind] = key.split(':');
  if (NAMES[kind]) return NAMES[kind];
  if (kind === 'n') return `Plein ${nums[0]}`;
  if (kind === 'split') return `Cheval ${nums.join('-')}`;
  if (kind === 'street') return `Transversale ${nums[0]}-${nums[2]}`;
  if (kind === 'corner') return `Carré ${nums[0]}-${nums[3]}`;
  if (kind === 'six') return `Sixain ${nums[0]}-${nums[5]}`;
  if (kind === 'dozen') return `${['1re', '2e', '3e'][nums[0] === 1 ? 0 : nums[0] === 13 ? 1 : 2]} douzaine`;
  return `Colonne ${nums[0]}`;
}
