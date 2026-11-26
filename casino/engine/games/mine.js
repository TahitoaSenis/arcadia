// Arcadia Casino : « Ruée vers l'or », grande machine à bonus. 5 rouleaux, 3 rangées, 50 lignes fixes, une mise par lancer.
//  - Lignes : 3 à 5 symboles identiques depuis la gauche (le joker remplace tout sauf la roue et la pépite).
//  - Roue : 3 symboles roue (rouleaux 2, 3, 4) lancent la roue bonus : des gains en multiples de la mise, ou un jackpot.
//  - Pépites : chacune porte une valeur (ou un jackpot). 6 pépites ou plus lancent le garde et relance : les pépites restent,
//    3 relances ; une pépite qui tombe sur une case vide s'ajoute, une pépite qui retombe sur une case déjà prise la fait monter
//    d'un cran (pépite → lingot → coffre → filon) ; chaque arrivée remet les relances à 3. 15 cases remplies : Grand jackpot en plus.
//  - Jackpots fixes en multiples de la mise : Mini, Minor, Major, Grand.
// Tout le lancer, bonus compris, est tiré d'un coup : spin() rend un script que l'écran rejoue (chez soi et chez les autres).
import { makeLines, lineWin } from './slots.js';

export const BETS = [20, 50, 100, 200, 500]; // 0,20 € à 5 € par lancer
export const LINES = makeLines(50);
export const JACKPOTS = { mini: 10, minor: 25, major: 100, grand: 1000 }; // × la mise
export const JP_NAME = { mini: 'MINI', minor: 'MINOR', major: 'MAJOR', grand: 'GRAND' };
export const LEVELS = ['Paille', 'Bois', 'Brique', 'Manoir'];
const LEVEL_MULT = [1, 2, 5, 15];           // valeur d'une case selon son cran
const JP_UP = { mini: 'minor', minor: 'major', major: 'major' };

export const SYMBOLS = {
  mineur: 'Cochon bâtisseur', chariot: 'Cochon notable', lanterne: 'Caisse à outils', dynamite: 'Mètre ruban',
  A: 'As', K: 'Roi', Q: 'Dame', J: 'Valet', wild: 'Grand Loup', roue: 'Scie circulaire', pepite: 'Casque de chantier',
};
// multiplicateurs de la mise par ligne (mise / 50) pour 3, 4 et 5 symboles alignés
export const PAYS = {
  wild: [88, 438, 1750], mineur: [70, 350, 1400], chariot: [52, 210, 875], lanterne: [44, 140, 525], dynamite: [35, 105, 350],
  A: [18, 70, 210], K: [18, 70, 210], Q: [14, 52, 175], J: [14, 52, 175],
  x: [0, 0, 0], // roue et pépite ne paient pas sur les lignes
};

const strip = (counts) => {
  const out = [], left = { ...counts };
  let total = Object.values(counts).reduce((a, b) => a + b, 0);
  while (total > 0) for (const k of Object.keys(counts)) if (left[k] > 0) { out.push(k); left[k]--; total--; }
  return out;
};
// les pépites sont posées en piles (comme sur les vraies machines) : sinon il ne pourrait jamais y en avoir 6 à l'écran
const stacked = (counts, piles) => {
  const out = strip(counts), step = out.length / piles.length;
  piles.forEach((n, i) => out.splice(Math.floor(i * step) + i * 0, 0, ...Array(n).fill('pepite')));
  return out;
};
// la roue n'est que sur les rouleaux 2 à 4 ; le joker sur les rouleaux 2 à 5
const base = { mineur: 2, chariot: 3, lanterne: 3, dynamite: 4, A: 6, K: 6, Q: 7, J: 7 };
const PILES = [2, 1, 1];
export const REELS = [
  stacked({ ...base }, PILES),
  stacked({ ...base, wild: 1, roue: 2 }, PILES),
  stacked({ ...base, wild: 1, roue: 2 }, PILES),
  stacked({ ...base, wild: 1, roue: 2 }, PILES),
  stacked({ ...base, wild: 1 }, PILES),
];
export const MACHINE = { id: 'mine', name: "Huff N' More Puff", rows: 3, reels: REELS, lines: LINES, pays: PAYS };

// valeur d'une pépite tirée (× la mise), ou un jackpot
const PEPITE_TABLE = [[1, 30], [2, 24], [3, 16], [5, 12], [8, 7], [10, 5], ['mini', 4], ['minor', 2]];
const PEPITE_W = PEPITE_TABLE.reduce((a, [, w]) => a + w, 0);
function drawPepite(randInt) {
  let x = randInt(PEPITE_W);
  for (const [v, w] of PEPITE_TABLE) { x -= w; if (x < 0) return v; }
  return 1;
}
// valeur en centimes d'une case du garde et relance
export function cellValue(c, bet) {
  if (typeof c.v === 'string') return JACKPOTS[c.v] * bet;
  return c.v * LEVEL_MULT[c.lvl] * bet;
}
function upgrade(c) {
  if (typeof c.v === 'string') { if (c.v !== 'major') c.v = JP_UP[c.v]; }
  else if (c.lvl < 3) c.lvl++;
  return c;
}

// la roue : 20 cases de même taille, tirées au hasard ; les gains sont en multiples de la mise
export const WHEEL = [5, 'mini', 8, 10, 'minor', 5, 12, 15, 8, 'major', 10, 20, 5, 25, 'mini', 8, 'grand', 10, 15, 50];
export const wheelAmount = (seg, bet) => (typeof seg === 'string' ? JACKPOTS[seg] * bet : seg * bet);

// probabilités du garde et relance (par case, à chaque relance)
const P_NEW = 50, P_UP = 28; // sur 1000

export function spin(bet, randInt) {
  if (!BETS.includes(bet)) throw new Error('Mise refusée');
  const stops = REELS.map((r) => randInt(r.length));
  const grid = REELS.map((r, i) => [0, 1, 2].map((row) => r[(stops[i] + row) % r.length]));
  // valeurs des pépites visibles (case = rouleau × 3 + rangée)
  const cells = Array(15).fill(null);
  grid.forEach((col, reel) => col.forEach((s, row) => { if (s === 'pepite') cells[reel * 3 + row] = { v: drawPepite(randInt), lvl: 0 }; }));
  // lignes
  let mult = 0;
  const wins = [];
  for (let i = 0; i < LINES.length; i++) {
    const syms = LINES[i].map((row, reel) => { const s = grid[reel][row]; return s === 'roue' || s === 'pepite' ? 'x' : s; });
    const w = lineWin(MACHINE, syms);
    if (w && w.mult > 0) { wins.push({ line: i, sym: w.sym, count: w.count, mult: w.mult }); mult += w.mult; }
  }
  const lineTotal = Math.floor((bet * mult) / LINES.length);
  for (const w of wins) w.amount = Math.floor((bet * w.mult) / LINES.length);
  // roue
  const roues = grid.filter((col) => col.includes('roue')).length;
  let wheel = null;
  if (roues >= 3) { const seg = randInt(WHEEL.length); wheel = { seg, prize: WHEEL[seg], amount: wheelAmount(WHEEL[seg], bet) }; }
  // garde et relance
  let hold = null;
  const start = cells.filter(Boolean).length;
  if (start >= 6) {
    const board = cells.map((c) => (c ? { ...c } : null));
    const steps = [];
    let left = 3;
    while (left > 0 && board.some((c) => !c || (typeof c.v !== 'string' ? c.lvl < 3 : c.v !== 'major'))) {
      const landed = [];
      for (let k = 0; k < 15; k++) {
        const c = board[k];
        if (!c) { if (randInt(1000) < P_NEW) { board[k] = { v: drawPepite(randInt), lvl: 0 }; landed.push([k, 'new', board[k].v, 0]); } }
        else if (randInt(1000) < P_UP) { const before = JSON.stringify(c); upgrade(c); if (JSON.stringify(c) !== before) landed.push([k, 'up', c.v, c.lvl]); }
      }
      steps.push(landed);
      left = landed.length ? 3 : left - 1;
      if (board.every(Boolean) && landed.length === 0) break;
      if (steps.length > 60) break; // garde-fou : ne peut pas arriver avec ces probabilités
    }
    const full = board.every(Boolean);
    const amount = board.reduce((a, c) => a + (c ? cellValue(c, bet) : 0), 0) + (full ? JACKPOTS.grand * bet : 0);
    hold = { start: cells.map((c) => (c ? { ...c } : null)), steps, final: board, full, amount };
  }
  const total = lineTotal + (wheel ? wheel.amount : 0) + (hold ? hold.amount : 0);
  return { bet, stops, grid, cells, wins, lineTotal, wheel, hold, total };
}

// retour au joueur estimé par simulation (tests et affichage) ; n lancers avec un tirage reproductible
export function simulate(randInt, n = 200000, bet = 100) {
  let won = 0, wheels = 0, holds = 0, grands = 0;
  for (let i = 0; i < n; i++) {
    const r = spin(bet, randInt);
    won += r.total; if (r.wheel) wheels++; if (r.hold) holds++;
    if ((r.wheel && r.wheel.prize === 'grand') || (r.hold && r.hold.full)) grands++;
  }
  return { rtp: won / (n * bet), wheelEvery: n / Math.max(1, wheels), holdEvery: n / Math.max(1, holds), grands };
}
