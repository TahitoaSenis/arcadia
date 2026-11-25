// Arcadia Casino : cartes à jouer communes au blackjack et au Hold'em. Une carte = deux lettres : rang puis couleur
// ('AS' as de pique, 'TH' dix de cœur…). Un sabot = plusieurs jeux de 52 cartes battus (Fisher-Yates sur randInt).
export const RANKS = '23456789TJQKA';
export const SUITS = 'SHDC'; // pique, cœur, carreau, trèfle
export const SUIT_ICON = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const RANK_TXT = { T: '10', J: 'V', Q: 'D', K: 'R', A: 'A' }; // valet, dame, roi à la française
export const isCard = (c) => typeof c === 'string' && c.length === 2 && RANKS.includes(c[0]) && SUITS.includes(c[1]);
export const rankOf = (c) => RANKS.indexOf(c[0]) + 2; // 2 à 14 (as)
export const isRed = (c) => c[1] === 'H' || c[1] === 'D';
export const cardText = (c) => `${RANK_TXT[c[0]] || c[0]}${SUIT_ICON[c[1]]}`;

export function shoe(randInt, decks = 1) {
  const cards = [];
  for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of RANKS) cards.push(r + s);
  for (let i = cards.length - 1; i > 0; i--) { const j = randInt(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}
