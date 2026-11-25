// Arcadia Casino : blackjack contre la banque. Sabot de 6 jeux, rebattu quand il reste moins de 78 cartes.
// Règles : la banque tire jusqu'à 17 et reste sur tous les 17 (même souples) ; blackjack payé 3 pour 2 ;
// doubler sur les deux premières cartes ; séparer une fois deux cartes de même rang (les as séparés ne reçoivent
// qu'une carte chacun, et un 21 après séparation n'est pas un blackjack) ; assurance quand la banque montre un as
// (moitié de la mise, payée 2 pour 1), puis la banque regarde sa carte cachée.
// Moteur pur : la partie est un objet que act() fait avancer ; les montants rendus comprennent la mise.
import { shoe as makeShoe } from '../cards.js';

export const DECKS = 6, CUT = 78;
export const CHIPS = [10, 50, 100, 200, 500];

export const cardValue = (c) => (c[0] === 'A' ? 11 : 'TJQK'.includes(c[0]) ? 10 : +c[0]);
export function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) { total += cardValue(c); if (c[0] === 'A') aces++; }
  while (total > 21 && aces) { total -= 10; aces--; }
  return { total, soft: aces > 0 };
}
export const isBlackjack = (cards) => cards.length === 2 && handValue(cards).total === 21;

export function newShoe(randInt) { return { cards: makeShoe(randInt, DECKS), pos: 0 }; }
function draw(g) {
  if (g.shoe.pos >= g.shoe.cards.length) throw new Error('sabot vide');
  return g.shoe.cards[g.shoe.pos++];
}

// nouvelle donne : g.events liste ce qui s'est passé, pour l'affichage (cartes distribuées, carte retournée…)
export function deal(shoeState, bet, randInt) {
  let sh = shoeState;
  if (!sh || sh.cards.length - sh.pos < CUT) sh = newShoe(randInt);
  const g = { shoe: sh, dealer: [], hands: [{ cards: [], bet, doubled: false, split: false, done: false }], active: 0, insurance: 0, phase: 'play', events: [], reshuffled: sh !== shoeState };
  const give = (who) => {
    const c = draw(g);
    if (who === 'd') { g.dealer.push(c); g.events.push({ k: 'card', s: `d${g.dealer.length - 1}`, c: g.dealer.length === 2 ? 'XX' : c }); }
    else { g.hands[0].cards.push(c); g.events.push({ k: 'card', s: `p0.${g.hands[0].cards.length - 1}`, c }); }
  };
  give('p'); give('d'); give('p'); give('d');
  if (g.dealer[0][0] === 'A') g.phase = 'insurance';
  else peek(g);
  return g;
}

// la banque regarde sa carte cachée : blackjack, la donne s'arrête ; sinon le joueur joue (sauf s'il a blackjack)
function peek(g) {
  if (isBlackjack(g.dealer) || isBlackjack(g.hands[0].cards)) return finish(g);
  g.phase = 'play';
}

export function actions(g) {
  if (g.phase === 'insurance') return ['insure', 'noinsure'];
  if (g.phase !== 'play') return [];
  const h = g.hands[g.active], two = h.cards.length === 2;
  const out = ['hit', 'stand'];
  if (two && !(h.split && h.cards[0][0] === 'A')) out.push('double');
  if (two && g.hands.length === 1 && h.cards[0][0] === h.cards[1][0]) out.push('split');
  return out;
}

// coût supplémentaire d'une action (mise à débiter avant de l'appliquer)
export function costOf(g, a) {
  if (a === 'double' || a === 'split') return g.hands[g.active].bet;
  if (a === 'insure') return Math.floor(g.hands[0].bet / 2);
  return 0;
}

export function act(g, a) {
  if (!actions(g).includes(a)) throw new Error('Action impossible');
  g.events = [];
  if (a === 'insure' || a === 'noinsure') {
    if (a === 'insure') g.insurance = Math.floor(g.hands[0].bet / 2);
    peek(g);
    return g;
  }
  const h = g.hands[g.active];
  const give = (hand, i) => { const c = draw(g); hand.cards.push(c); g.events.push({ k: 'card', s: `p${i}.${hand.cards.length - 1}`, c }); };
  if (a === 'hit') { give(h, g.active); if (handValue(h.cards).total >= 21) next(g); }
  else if (a === 'stand') next(g);
  else if (a === 'double') { h.bet *= 2; h.doubled = true; give(h, g.active); next(g); }
  else if (a === 'split') {
    const second = { cards: [h.cards.pop()], bet: h.bet, doubled: false, split: true, done: false };
    h.split = true;
    g.hands.push(second);
    g.events.push({ k: 'split' });
    give(h, 0); give(second, 1);
    if (h.cards[0][0] === 'A') { h.done = second.done = true; g.active = 1; next(g); }
    else if (handValue(h.cards).total === 21) next(g);
  }
  return g;
}

function next(g) {
  g.hands[g.active].done = true;
  while (g.active < g.hands.length && g.hands[g.active].done) g.active++;
  if (g.active < g.hands.length) {
    if (handValue(g.hands[g.active].cards).total === 21) return next(g);
    return;
  }
  g.active = g.hands.length - 1;
  // la banque ne tire que si au moins une main n'a pas sauté
  if (g.hands.some((h) => handValue(h.cards).total <= 21)) {
    g.events.push({ k: 'flip', s: 'd1', c: g.dealer[1] });
    while (handValue(g.dealer).total < 17) { const c = draw(g); g.dealer.push(c); g.events.push({ k: 'card', s: `d${g.dealer.length - 1}`, c }); }
  }
  finish(g);
}

function finish(g) {
  if (!g.events.some((e) => e.k === 'flip')) g.events.push({ k: 'flip', s: 'd1', c: g.dealer[1] });
  g.phase = 'over';
  const d = handValue(g.dealer).total, dbj = isBlackjack(g.dealer);
  g.results = g.hands.map((h) => {
    const p = handValue(h.cards).total, pbj = !h.split && isBlackjack(h.cards);
    if (pbj && !dbj) return { out: 'blackjack', back: h.bet * 2.5 };
    if (dbj) return { out: pbj ? 'push' : 'lose', back: pbj ? h.bet : 0 };
    if (p > 21) return { out: 'bust', back: 0 };
    if (d > 21 || p > d) return { out: 'win', back: h.bet * 2 };
    if (p === d) return { out: 'push', back: h.bet };
    return { out: 'lose', back: 0 };
  });
  g.insuranceBack = g.insurance && dbj ? g.insurance * 3 : 0;
  g.back = Math.floor(g.results.reduce((a, r) => a + r.back, 0) + g.insuranceBack);
  return g;
}

// stratégie de base simplifiée (pour les tests et l'aide) : une action conseillée
export function basic(g) {
  const acts = actions(g);
  if (g.phase === 'insurance') return 'noinsure';
  const h = g.hands[g.active], { total, soft } = handValue(h.cards), up = cardValue(g.dealer[0]);
  if (acts.includes('split') && ['A', '8'].includes(h.cards[0][0])) return 'split';
  if (acts.includes('double') && !soft && (total === 11 || (total === 10 && up < 10))) return 'double';
  if (soft) return total >= 19 || (total === 18 && up < 9) ? 'stand' : 'hit';
  if (total >= 17) return 'stand';
  if (total >= 13 && up < 7) return 'stand';
  if (total === 12 && up >= 4 && up <= 6) return 'stand';
  return 'hit';
}
