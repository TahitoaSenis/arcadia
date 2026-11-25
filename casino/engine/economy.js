// Arcadia Casino : le porte-monnaie du joueur (argent fictif). Tout est en centimes entiers : jamais d'erreur d'arrondi.
// Un bonus de 5 € par jour (date locale) et la grande roue toutes les 3 h, qui s'ajoutent au solde ;
// le gain net compare le solde à tout ce qu'on a reçu (bonus et roue).
// Moteur pur : pas de DOM, pas de localStorage (c'est app.js qui sauvegarde ce que load / save donnent).

export const DAILY = 500;           // 5,00 €
export const WHEEL_EVERY = 3 * 3600 * 1000; // la grande roue : une fois toutes les 3 h
export const MIN_BET = 10;          // plus petite mise du casino (0,10 €) : en dessous, on est à sec
export const FORTUNE = 10000;       // 100 € et plus : statut « Fortune »
const HISTORY_MAX = 60, BIG_MAX = 10;
const BIG_MIN_MULT = 10;            // un gain d'au moins 10 × la mise entre dans les gros gains

export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// prochain minuit local
export function nextClaimAt(t = Date.now()) {
  const d = new Date(t);
  d.setHours(24, 0, 0, 0);
  return d.getTime();
}

export function newWallet() {
  return { v: 1, capital: 0, totalClaimed: 0, totalWagered: 0, totalWon: 0, lastClaim: '', lastWheel: 0, bigWins: [], history: [] };
}

const log = (w, e) => { w.history.unshift(e); if (w.history.length > HISTORY_MAX) w.history.length = HISTORY_MAX; };

// donne le bonus du jour s'il n'a pas encore été pris ; renvoie la somme versée (0 sinon)
export function claimDaily(w, t = Date.now()) {
  const k = dayKey(t);
  if (w.lastClaim === k) return 0;
  w.lastClaim = k;
  w.capital += DAILY;
  w.totalClaimed += DAILY;
  log(w, { t, game: 'bonus', kind: 'daily', amount: DAILY, cap: w.capital });
  return DAILY;
}

// grande roue : prête quand 3 h se sont écoulées depuis le dernier tour
export const wheelReadyAt = (w) => (w.lastWheel ? w.lastWheel + WHEEL_EVERY : 0);
export const canWheel = (w, t = Date.now()) => t >= wheelReadyAt(w);

// verse le lot tiré par la roue ; compte comme un cadeau reçu (il n'entre pas dans le gain net)
export function claimWheel(w, amount, t = Date.now()) {
  if (!canWheel(w, t)) throw new Error("La roue n'est pas prête");
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Lot invalide');
  w.lastWheel = t;
  w.capital += amount;
  w.totalClaimed += amount;
  log(w, { t, game: 'wheel', kind: 'wheel', amount, cap: w.capital });
}

export const canBet = (w, amount) => Number.isInteger(amount) && amount > 0 && amount <= w.capital;

export function wager(w, amount, game, t = Date.now()) {
  if (!canBet(w, amount)) throw new Error('Solde insuffisant');
  w.capital -= amount;
  w.totalWagered += amount;
  log(w, { t, game, kind: 'bet', amount: -amount, cap: w.capital });
}

// gain (mise comprise) ; bet sert à repérer les gros gains
export function credit(w, amount, game, { bet = 0, label = '', t = Date.now() } = {}) {
  if (!Number.isInteger(amount) || amount <= 0) return;
  w.capital += amount;
  w.totalWon += amount;
  log(w, { t, game, kind: 'win', amount, cap: w.capital });
  if (bet > 0 && amount >= bet * BIG_MIN_MULT) {
    w.bigWins.push({ t, game, amount, bet, label });
    w.bigWins.sort((a, b) => b.amount - a.amount);
    if (w.bigWins.length > BIG_MAX) w.bigWins.length = BIG_MAX;
  }
}

export const isBroke = (w, minBet = MIN_BET) => w.capital < minBet;

export function stats(w) {
  const netProfit = w.capital - w.totalClaimed;
  return {
    capital: w.capital, totalClaimed: w.totalClaimed, totalWagered: w.totalWagered, netProfit,
    roi: w.totalClaimed > 0 ? (netProfit / w.totalClaimed) * 100 : 0,
  };
}

export function status(w, playing = false) {
  if (isBroke(w)) return 'sec';
  if (w.capital >= FORTUNE) return 'fortune';
  return playing ? 'jeu' : 'salle';
}
export const STATUS_LABEL = { sec: 'À sec', fortune: 'Fortune', jeu: 'En jeu', salle: 'Dans la salle' };

// relit une sauvegarde : tout champ abîmé repart de zéro plutôt que de planter
export function load(raw, now = Date.now()) {
  const w = newWallet();
  if (!raw || typeof raw !== 'object') return w;
  const int = (v) => (Number.isInteger(v) && v >= 0 && v < 1e12 ? v : 0);
  w.capital = int(raw.capital); w.totalClaimed = int(raw.totalClaimed);
  w.totalWagered = int(raw.totalWagered); w.totalWon = int(raw.totalWon);
  w.lastClaim = typeof raw.lastClaim === 'string' && /^\d{4}-\d\d-\d\d$/.test(raw.lastClaim) ? raw.lastClaim : '';
  // un tour de roue daté du futur (horloge trafiquée) n'empêche pas de rejouer plus de 3 h
  w.lastWheel = Number.isFinite(raw.lastWheel) && raw.lastWheel > 0 && raw.lastWheel <= now + 60000 ? raw.lastWheel : 0;
  const okEntry = (e) => e && typeof e === 'object' && Number.isFinite(e.t) && Number.isInteger(e.amount);
  if (Array.isArray(raw.history)) w.history = raw.history.filter(okEntry).slice(0, HISTORY_MAX);
  if (Array.isArray(raw.bigWins)) w.bigWins = raw.bigWins.filter(okEntry).slice(0, BIG_MAX);
  return w;
}

export const fmt = (c) => (c < 0 ? '−' : '') + (Math.abs(c) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
export const fmtPct = (p) => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %';
