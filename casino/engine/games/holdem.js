// Arcadia Casino : Casino Hold'em contre la banque. Le joueur pose une mise de départ (ante) ; il reçoit 2 cartes,
// la banque 2 cartes cachées, et le flop (3 cartes communes) est retourné. Il se couche (perd l'ante) ou suit
// (mise 2 × l'ante). Puis turn et river, et chacun forme sa meilleure main de 5 cartes parmi 7.
// La banque se qualifie avec une paire de 4 ou mieux. Banque non qualifiée : l'ante est payé selon la table,
// la mise de suivi est rendue. Banque qualifiée : si le joueur gagne, ante selon la table et suivi 1 pour 1 ;
// égalité : tout est rendu ; sinon tout est perdu. Moteur pur ; montants rendus mise comprise.
import { shoe, rankOf } from '../cards.js';

export const CHIPS = [10, 50, 100, 200, 500];
export const CAT_NAMES = ['Hauteur', 'Paire', 'Double paire', 'Brelan', 'Suite', 'Couleur', 'Full', 'Carré', 'Quinte flush', 'Quinte flush royale'];
// gain de l'ante (pour 1) selon la main du joueur, quand il l'emporte ou que la banque ne se qualifie pas
export const ANTE_PAY = { 9: 100, 8: 20, 7: 10, 6: 3, 5: 2 };
export const antePay = (cat) => ANTE_PAY[cat] || 1;

// valeur d'une main de 5 cartes : [catégorie, départages…] (plus grand = meilleur)
function eval5(cards) {
  const r = cards.map(rankOf).sort((a, b) => b - a);
  const flush = cards.every((c) => c[1] === cards[0][1]);
  let straightHigh = 0;
  const u = [...new Set(r)];
  if (u.length === 5) {
    if (u[0] - u[4] === 4) straightHigh = u[0];
    else if (u.join() === '14,5,4,3,2') straightHigh = 5; // la roue : A-2-3-4-5
  }
  const count = {};
  for (const x of r) count[x] = (count[x] || 0) + 1;
  const groups = Object.entries(count).map(([v, n]) => [n, +v]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const kick = groups.map((g) => g[1]);
  if (straightHigh && flush) return [straightHigh === 14 ? 9 : 8, straightHigh];
  if (groups[0][0] === 4) return [7, ...kick];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...kick];
  if (flush) return [5, ...r];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][0] === 3) return [3, ...kick];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...kick];
  if (groups[0][0] === 2) return [1, ...kick];
  return [0, ...r];
}
export function compare(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; }
  return 0;
}
// meilleure main de 5 parmi 5 à 7 cartes : { rank, cards, name }
export function best(cards) {
  let top = null, topCards = null;
  const n = cards.length;
  const pick = (start, chosen) => {
    if (chosen.length === 5) { const v = eval5(chosen); if (!top || compare(v, top) > 0) { top = v; topCards = chosen; } return; }
    for (let i = start; i <= n - (5 - chosen.length); i++) pick(i + 1, [...chosen, cards[i]]);
  };
  pick(0, []);
  return { rank: top, cards: topCards, name: CAT_NAMES[top[0]] };
}
export const qualifies = (rank) => rank[0] >= 2 || (rank[0] === 1 && rank[1] >= 4);

export function deal(ante, randInt) {
  const d = shoe(randInt, 1);
  const g = { ante, call: 0, player: [d[0], d[2]], dealer: [d[1], d[3]], board: d.slice(4, 9), phase: 'decide', events: [] };
  g.events.push({ k: 'card', s: 'p0', c: g.player[0] }, { k: 'card', s: 'd0', c: 'XX' }, { k: 'card', s: 'p1', c: g.player[1] }, { k: 'card', s: 'd1', c: 'XX' });
  for (let i = 0; i < 3; i++) g.events.push({ k: 'card', s: `c${i}`, c: g.board[i] });
  return g;
}

export function act(g, a) {
  if (g.phase !== 'decide' || !['call', 'fold'].includes(a)) throw new Error('Action impossible');
  g.events = [];
  if (a === 'call') g.call = g.ante * 2;
  for (let i = 3; i < 5; i++) g.events.push({ k: 'card', s: `c${i}`, c: g.board[i] });
  g.events.push({ k: 'flip', s: 'd0', c: g.dealer[0] }, { k: 'flip', s: 'd1', c: g.dealer[1] });
  g.phase = 'over';
  g.mine = best([...g.player, ...g.board]);
  g.bank = best([...g.dealer, ...g.board]);
  g.qualifies = qualifies(g.bank.rank);
  if (a === 'fold') { g.out = 'fold'; g.back = 0; return g; }
  const cmp = compare(g.mine.rank, g.bank.rank);
  const anteWin = g.ante * (1 + antePay(g.mine.rank[0]));
  if (!g.qualifies) { g.out = 'noqual'; g.back = anteWin + g.call; }
  else if (cmp > 0) { g.out = 'win'; g.back = anteWin + g.call * 2; }
  else if (cmp === 0) { g.out = 'push'; g.back = g.ante + g.call; }
  else { g.out = 'lose'; g.back = 0; }
  return g;
}

// conseil simple (pour les tests et l'aide) : suivre avec une paire, un tirage, ou deux cartes hautes ; sinon se coucher
export function advice(g) {
  const cards = [...g.player, ...g.board.slice(0, 3)];
  const b = best(cards);
  if (b.rank[0] >= 1) return 'call';
  const suits = {}; for (const c of cards) suits[c[1]] = (suits[c[1]] || 0) + 1;
  if (Math.max(...Object.values(suits)) >= 4) return 'call';
  return g.player.every((c) => rankOf(c) >= 10) || g.player.some((c) => rankOf(c) === 14) ? 'call' : 'fold';
}
