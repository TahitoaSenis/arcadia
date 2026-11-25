// Arcadia Casino : caisses à ouvrir. Chaque caisse a un prix et une liste de lots (valeur en centimes, rareté, poids) ;
// un lot sort avec une chance proportionnelle à son poids. Taux de retour = valeur moyenne d'un lot / prix (calcul
// exact, affiché sur la borne avec la chance de chaque lot). Raretés, de la plus courante à la plus rare :
// bleu, violet, rose, rouge, or.

export const RARITY = {
  bleu: { name: 'Commun', color: '#3b82f6' },
  violet: { name: 'Rare', color: '#8b5cf6' },
  rose: { name: 'Épique', color: '#ec4899' },
  rouge: { name: 'Légendaire', color: '#ef4444' },
  or: { name: 'Mythique', color: '#f5c542' },
};

const lot = (name, icon, value, rarity, weight) => ({ name, icon, value, rarity, weight });

export const CASES = {
  debutant: {
    id: 'debutant', name: 'Caisse Débutant', price: 50, color: '#3b82f6',
    items: [
      lot('Jeton fêlé', '⚪', 10, 'bleu', 395),
      lot('Dé en bois', '🎲', 25, 'bleu', 280),
      lot('Trèfle à quatre feuilles', '🍀', 50, 'violet', 160),
      lot('Fer à cheval', '🧲', 100, 'violet', 100),
      lot('Montre de poche', '⌚', 200, 'rose', 45),
      lot('Lingot miniature', '🥇', 500, 'rouge', 20),
    ],
  },
  risquee: {
    id: 'risquee', name: 'Caisse Risquée', price: 200, color: '#ec4899',
    items: [
      lot('Ticket froissé', '🎟️', 20, 'bleu', 560),
      lot('Paire de dés', '🎲', 50, 'bleu', 180),
      lot('Carte porte-bonheur', '🃏', 200, 'violet', 110),
      lot('Bague en argent', '💍', 500, 'rose', 85),
      lot('Montre en or', '⌚', 1200, 'rouge', 42),
      lot('Diamant brut', '💎', 2500, 'or', 23),
    ],
  },
  highroller: {
    id: 'highroller', name: 'Caisse High-Roller', price: 1000, color: '#f5c542',
    items: [
      lot('Haut-de-forme', '🎩', 100, 'bleu', 425),
      lot('Boutons de manchette', '🔘', 300, 'bleu', 260),
      lot('Stylo plume en or', '🖋️', 800, 'violet', 160),
      lot('Statuette de jade', '🗿', 2000, 'rose', 100),
      lot('Couronne sertie', '👑', 6000, 'rouge', 42),
      lot('Couteau doré', '🔪', 20000, 'or', 13),
    ],
  },
};

const totalWeight = (c) => c.items.reduce((a, it) => a + it.weight, 0);
export const chance = (c, it) => it.weight / totalWeight(c);
export const rtp = (c) => c.items.reduce((a, it) => a + it.value * it.weight, 0) / totalWeight(c) / c.price;

// tire un lot : son numéro dans la liste
export function open(c, randInt) {
  let x = randInt(totalWeight(c));
  for (let i = 0; i < c.items.length; i++) { x -= c.items[i].weight; if (x < 0) return i; }
  return c.items.length - 1;
}
