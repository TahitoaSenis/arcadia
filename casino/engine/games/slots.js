// Arcadia Casino : machines à sous à 5 rouleaux et 3 rangées. Le joueur choisit combien de lignes il joue
// (10, 20, 30 ou 50) et sa mise par ligne : mise totale = lignes × mise par ligne.
// Une ligne gagne avec 3, 4 ou 5 symboles identiques à partir du rouleau de gauche (le joker ⭐ remplace tout) ;
// gain = mise par ligne × multiplicateur. Ajouter un thème, c'est ajouter une entrée à MACHINES.
// Taux de retour : chaque ligne voit sur chaque rouleau un symbole tiré uniformément de la bande, indépendamment des
// autres rouleaux ; le RTP est donc l'espérance d'une ligne, la même quel que soit le nombre de lignes (calcul exact, rtp).

export const SYMBOLS = {
  cherry: { icon: '🍒', name: 'Cerise' },
  lemon: { icon: '🍋', name: 'Citron' },
  bell: { icon: '🔔', name: 'Cloche' },
  bar: { icon: 'BAR', name: 'Bar' },
  seven: { icon: '7', name: 'Sept' },
  wild: { icon: '⭐', name: 'Joker' },
};

const strip = (counts) => {
  // répartit les symboles le long de la bande au lieu de les grouper
  const out = [], left = { ...counts };
  let total = Object.values(counts).reduce((a, b) => a + b, 0);
  while (total > 0) for (const k of Object.keys(counts)) if (left[k] > 0) { out.push(k); left[k]--; total--; }
  return out;
};

// toutes les lignes de 5 cases qui ne sautent jamais plus d'une rangée d'un rouleau à l'autre, des plus simples aux plus tordues,
// les dix lignes classiques en tête ; une machine prend les n premières
export function makeLines(n) {
  const classic = ['11111', '00000', '22222', '01210', '21012', '00122', '22100', '10001', '12221', '10101'];
  const all = [];
  for (let k = 0; k < 243; k++) {
    const l = []; let t = k;
    for (let r = 0; r < 5; r++) { l.push(t % 3); t = Math.floor(t / 3); }
    if (l.every((v, i) => i === 0 || Math.abs(v - l[i - 1]) <= 1)) all.push(l);
  }
  const key = (l) => l.join('');
  const turns = (l) => l.reduce((a, v, i) => a + (i && v !== l[i - 1] ? 1 : 0), 0);
  const rest = all.filter((l) => !classic.includes(key(l))).sort((a, b) => turns(a) - turns(b) || key(a).localeCompare(key(b)));
  return [...classic.map((s) => [...s].map(Number)), ...rest].slice(0, n);
}

const REEL = { cherry: 8, lemon: 7, bell: 6, bar: 4, seven: 2, wild: 1 };

export const MACHINES = {
  fruits: {
    id: 'fruits',
    name: 'Fruit Royal',
    rows: 3,
    lineOptions: [10, 20, 30, 50],
    coins: [1, 2, 5, 10],            // mise par ligne : 0,01 € · 0,02 € · 0,05 € · 0,10 €
    lines: makeLines(50),
    reels: [strip(REEL), strip(REEL), strip(REEL), strip(REEL), strip(REEL)],
    // multiplicateurs de la mise par ligne pour 3, 4 et 5 symboles alignés depuis la gauche
    pays: {
      wild: [50, 200, 1000], seven: [40, 150, 500], bar: [15, 50, 150],
      bell: [8, 25, 80], lemon: [5, 15, 60], cherry: [3, 10, 30],
    },
  },
};

export const totalBet = (lines, coin) => lines * coin;
export const validBet = (m, lines, coin) => m.lineOptions.includes(lines) && m.coins.includes(coin);

// gain d'une ligne (symboles de gauche à droite) : { sym, count, mult } ou null
export function lineWin(machine, syms) {
  const P = machine.pays;
  let w = 0;
  while (w < syms.length && syms[w] === 'wild') w++;
  let best = w >= 3 ? { sym: 'wild', count: w, mult: P.wild[w - 3] } : null;
  const first = syms.find((s) => s !== 'wild');
  if (first) {
    let c = 0;
    while (c < syms.length && (syms[c] === first || syms[c] === 'wild')) c++;
    if (c >= 3 && (!best || P[first][c - 3] > best.mult)) best = { sym: first, count: c, mult: P[first][c - 3] };
  }
  return best;
}

// grille [rouleau][rangée] à partir des arrêts
export function gridAt(machine, stops) {
  return machine.reels.map((r, i) => Array.from({ length: machine.rows }, (_, row) => r[(stops[i] + row) % r.length]));
}

export function evaluate(machine, grid, lines, coin) {
  const wins = [];
  for (let i = 0; i < lines; i++) {
    const w = lineWin(machine, machine.lines[i].map((row, reel) => grid[reel][row]));
    if (w) wins.push({ line: i, sym: w.sym, count: w.count, mult: w.mult, amount: coin * w.mult });
  }
  return { wins, total: wins.reduce((a, w) => a + w.amount, 0) };
}

export function spin(machine, lines, coin, randInt) {
  if (!validBet(machine, lines, coin)) throw new Error('Mise refusée');
  const stops = machine.reels.map((r) => randInt(r.length));
  const grid = gridAt(machine, stops);
  return { stops, grid, bet: totalBet(lines, coin), ...evaluate(machine, grid, lines, coin) };
}

// taux de retour exact : espérance d'une ligne, symboles indépendants d'un rouleau à l'autre
export function rtp(machine) {
  const freq = machine.reels.map((r) => {
    const f = {};
    for (const s of r) f[s] = (f[s] || 0) + 1 / r.length;
    return Object.entries(f);
  });
  let sum = 0;
  const walk = (i, syms, p) => {
    if (i === freq.length) { const w = lineWin(machine, syms); if (w) sum += p * w.mult; return; }
    for (const [s, q] of freq[i]) walk(i + 1, [...syms, s], p * q);
  };
  walk(0, [], 1);
  return sum;
}

// part des lancers qui rapportent quelque chose, selon le nombre de lignes (estimée sur un tirage fixe, gardée en cache)
const hitCache = new Map();
export function hitRate(machine, lines, n = 20000) {
  const k = machine.id + ':' + lines;
  if (hitCache.has(k)) return hitCache.get(k);
  let a = 12345, hits = 0;
  const rnd = (m) => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return (a >>> 16) % m; };
  for (let i = 0; i < n; i++) {
    const grid = gridAt(machine, machine.reels.map((r) => rnd(r.length)));
    if (evaluate(machine, grid, lines, 1).total > 0) hits++;
  }
  hitCache.set(k, hits / n);
  return hits / n;
}
