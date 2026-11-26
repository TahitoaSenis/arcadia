// Arcadia Casino : démarrage, marche dans la salle, machines à sous, porte-monnaie et classement du salon.
// Chaque joueur tient son porte-monnaie chez lui ; l'hôte rassemble les comptes de tous et renvoie le classement.
import * as E from './engine/economy.js';
import { MACHINES, spin, totalBet, validBet, gridAt, evaluate } from './engine/games/slots.js';
import { spinWheel } from './engine/games/wheel.js';
import { randInt, seeded } from './engine/rng.js';
import * as MI from './engine/games/mine.js';
import { mountMine } from './view/mine-ui.js';
import { createCasino } from './view/casino3d.js';
import { mountSlots } from './view/slots-ui.js';
import { mountRoulette } from './view/roulette-ui.js';
import * as RL from './engine/games/roulette.js';
import * as CA from './engine/games/cases.js';
import { isCard } from './engine/cards.js';
import { playBlackjack } from './play/blackjack.js';
import { playHoldem } from './play/holdem.js';
import { playCases } from './play/cases.js';
import { Sfx } from './view/sfx.js';
import { HUD, welcomeHtml, brokeHtml, teleportHtml, statsHtml, boardHtml, countdown } from './view/hud.js';

const H = window.HubBridge;
const QS = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
// shortcut: porte-monnaie dans localStorage (modifiable par le joueur, partagé entre onglets) ; à passer sur la sauvegarde en ligne du compte Hub
const SAVE_KEY = 'casino_wallet_v1';
// mode sans souris (comme les Backrooms) : ZQSD pour marcher, les flèches tournent la vue
const TURN = 2.2, TILT = 1.4; // vitesse de la vue aux flèches (rad/s)
const KB_KEY = 'casino_kb';
const PALETTE = ['#ffd34d', '#ff3fa4', '#33e6ff', '#5dff9a', '#ff8a3d', '#b98bff'];

const S = {
  role: 'solo', myId: 0, mode: 'walk', alive: true, sort: 'net',
  wallet: null, disp: 0, ui: null, spotId: null, lastLines: 10, lastCoin: 1,
  kb: (() => { try { return localStorage.getItem(KB_KEY) === '1'; } catch (e) { return false; } })(),
  bloom: (() => { try { return localStorage.getItem('casino_bloom') !== '0'; } catch (e) { return true; } })(),
  rows: new Map(), board: [], sendT: 0, dirty: true, seats: new Map(),
  keys: new Set(), look: { dx: 0, dy: 0 }, touch: { move: null, look: null }, near: null,
};

// ------------------------------------------------------------------ porte-monnaie
function loadWallet() {
  try { return E.load(JSON.parse(localStorage.getItem(SAVE_KEY) || 'null')); } catch (e) { return E.newWallet(); }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S.wallet)); } catch (e) { hud.toast('Sauvegarde impossible dans ce navigateur', 4); }
  S.dirty = true;
}

// ------------------------------------------------------------------ montage
const hud = new HUD();
const sfx = new Sfx();
S.wallet = loadWallet();
const claimed = E.claimDaily(S.wallet);
save();
S.disp = S.wallet.capital;
let casino = null;
try { casino = createCasino($('#stage'), { onLost: () => hud.toast('Affichage 3D interrompu : recharge la page', 8), onTick: () => sfx.play('peg') }); }
catch (e) { console.error(e); hud.toast('Ton navigateur n\'affiche pas la 3D.', 10); }
casino && casino.setBloom(S.bloom);

const SETTINGS = {
  accent: '#ffd34d',
  hint: 'Touche <kbd>M</kbd> : couper ou remettre le son.',
  test: () => { sfx.unlock(); sfx.play('coin'); },
  sections: [{ title: 'Jeu', items: [
    { label: 'Commandes', get: () => (S.kb ? 'kb' : 'mouse'), set: (v) => setKb(v === 'kb'), options: [['mouse', 'Souris'], ['kb', 'Sans souris']] },
    { label: 'Halo lumineux (plus beau, plus lourd)', get: () => S.bloom, set: (v) => { S.bloom = v; try { localStorage.setItem('casino_bloom', v ? '1' : '0'); } catch (e) { /* non retenu */ } casino && casino.setBloom(v); } },
  ] }, { title: 'Commandes', hidden: () => S.kb, items: [{ keys: [
    ['Marcher', '<kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd> ou flèches'],
    ['Courir', '<kbd>Maj</kbd>'],
    ['Regarder', 'souris (clic)'],
    ['Jouer, tourner la roue', '<kbd>E</kbd> ou clic'],
    ['Lancer · auto · mise · lignes', '<kbd>Espace</kbd> · <kbd>A</kbd> · <kbd>←</kbd><kbd>→</kbd> · <kbd>↑</kbd><kbd>↓</kbd>'],
    ['Roulette : rouge, noir, pair, impair, manque, passe', '<kbd>R</kbd> <kbd>N</kbd> <kbd>P</kbd> <kbd>I</kbd> <kbd>M</kbd> <kbd>S</kbd>'],
    ['Roulette : plein · jeton · annuler', 'chiffres puis <kbd>Entrée</kbd> · <kbd>←</kbd><kbd>→</kbd> · <kbd>⌫</kbd>'],
    ['Se lever', '<kbd>Échap</kbd>'],
    ['Aller à un jeu', '<kbd>Tab</kbd>'],
    ['Classement · comptes', '<kbd>L</kbd> · <kbd>C</kbd>'],
  ] }] }, { title: 'Sans souris', hidden: () => !S.kb, items: [{ keys: [
    ['Marcher', '<kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd>'],
    ['Tourner la vue', '<kbd>←</kbd><kbd>→</kbd>'],
    ['Lever, baisser la tête', '<kbd>↑</kbd><kbd>↓</kbd>'],
    ['Courir', '<kbd>Maj</kbd>'],
    ['Jouer, tourner la roue', '<kbd>E</kbd> ou <kbd>Entrée</kbd>'],
    ['Lancer · auto · mise · lignes', '<kbd>Espace</kbd> · <kbd>A</kbd> · <kbd>←</kbd><kbd>→</kbd> · <kbd>↑</kbd><kbd>↓</kbd>'],
    ['Roulette : rouge, noir, pair, impair, manque, passe', '<kbd>R</kbd> <kbd>N</kbd> <kbd>P</kbd> <kbd>I</kbd> <kbd>M</kbd> <kbd>S</kbd>'],
    ['Roulette : plein · jeton · annuler', 'chiffres puis <kbd>Entrée</kbd> · <kbd>←</kbd><kbd>→</kbd> · <kbd>⌫</kbd>'],
    ['Se lever', '<kbd>Échap</kbd>'],
    ['Aller à un jeu', '<kbd>Tab</kbd>'],
    ['Classement · comptes', '<kbd>L</kbd> · <kbd>C</kbd>'],
  ] }] }],
};
function setKb(on) {
  S.kb = on;
  try { localStorage.setItem(KB_KEY, on ? '1' : '0'); } catch (e) { /* le choix ne sera pas retenu */ }
  if (on && document.pointerLockElement) document.exitPointerLock();
  S.keys.clear();
}
$('#btnSet').innerHTML = DDVolume.ICON;
DDVolume.panel($('#btnSet'), SETTINGS);

// ------------------------------------------------------------------ fenêtres
function openPanel(html, cls) {
  if (document.pointerLockElement) document.exitPointerLock();
  closeSlots(); closeRoulette(); closeTable();
  S.mode = 'panel';
  hud.open(html, cls);
}
function closePanel() { hud.close(); S.mode = 'walk'; }

function showBroke() { openPanel(brokeHtml(E.nextClaimAt(), E.canWheel(S.wallet) ? 0 : E.wheelReadyAt(S.wallet)), 'dim'); }
function showStats() { openPanel(statsHtml(S.wallet)); }
function showBoard() { openPanel(boardHtml(sortedRows(), S.sort, S.myId)); }
function showTeleport() { if (casino) openPanel(teleportHtml(casino.spots.filter((s) => s.tp !== false))); }

hud.panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  sfx.unlock(); sfx.play('ui');
  if (b.dataset.act === 'close') closePanel();
  else if (b.dataset.sort) { S.sort = b.dataset.sort; S.dirty = true; showBoard(); }
  else if (b.dataset.tp) {
    const s = casino.spots.find((x) => x.id === b.dataset.tp);
    closePanel(); casino.teleport(s);
    if (s.ready) interact(s);
  }
});
$('#btnBoard').addEventListener('click', () => { sfx.unlock(); showBoard(); });
$('#btnStats').addEventListener('click', () => { sfx.unlock(); showStats(); });
$('#btnGo').addEventListener('click', () => { sfx.unlock(); showTeleport(); });
$('#btnExit').addEventListener('click', () => exit());
$('#prompt').addEventListener('click', () => { sfx.unlock(); if (S.near) interact(S.near); });

// ------------------------------------------------------------------ jeux
function interact(s) {
  if (!s) return;
  if (s.kind === 'board') return showBoard();
  if (s.kind === 'place') return;
  if (s.kind === 'wheel') return spinBigWheel();
  if (s.kind === 'bar') { hud.toast(BAR_LINES[Math.floor(Math.random() * BAR_LINES.length)], 4); sfx.play('coin'); return; }
  if (!s.ready) { hud.toast(`<b>${s.title}</b> ouvre bientôt !`); sfx.play('deny'); return; }
  if (s.kind === 'slots') openSlots(s);
  if (s.kind === 'roulette') openRoulette();
  if (PLAY[s.kind === 'poker' ? 'poker' : s.kind]) openTable(s);
}

function openSlots(s) {
  if (E.isBroke(S.wallet)) return showBroke();
  const owner = S.seats.get(s.id);
  if (owner != null && owner !== S.myId) { hud.toast(`Machine occupée par <b>${esc(playerName(owner))}</b>`, 3); sfx.play('deny'); return; }
  if (document.pointerLockElement) document.exitPointerLock();
  hud.close();
  S.mode = 'slots'; S.spotId = s.id; S.dirty = true;
  document.body.classList.add('seated');
  casino && casino.sit(s.id);
  takeSeat(s.id);
  const root = $('#game'); root.hidden = false;
  if (s.machine === 'mine') return openMine(s, root);
  const machine = MACHINES[s.machine];
  S.ui = mountSlots(root, {
    machine, title: s.title, sfx, lines: S.lastLines, coin: S.lastCoin,
    capital: () => S.wallet.capital,
    onClose: () => closeSlots(),
    onSpin: ({ lines, coin }) => {
      const bet = totalBet(lines, coin);
      if (!validBet(machine, lines, coin) || !E.canBet(S.wallet, bet)) return null;
      E.wager(S.wallet, bet, 'slots');
      const res = spin(machine, lines, coin, randInt);
      // le gain est crédité tout de suite (rien ne se perd si la page se ferme pendant que les rouleaux tournent) ;
      // le solde affiché, lui, attend l'arrêt des rouleaux
      E.credit(S.wallet, res.total, 'slots', { bet, label: machine.name });
      S.disp = S.wallet.capital - res.total;
      S.lastLines = lines; S.lastCoin = coin;
      save();
      // les rouleaux tournent sur la borne ; le salon voit le même lancer (les arrêts suffisent pour le rejouer)
      const ui = S.ui;
      casino.spinMachine(s.id, res, { onTick: () => sfx.play('tick'), onStop: () => sfx.play('stop'), onDone: () => ui.finish(res) });
      netSend({ t: 'sp', m: s.id, stops: res.stops, lines, coin });
      return res;
    },
  });
  S.ui.onEnd((res) => {
    S.disp = S.wallet.capital; S.dirty = true;
    if (res.total >= res.bet * 10) hud.toast(`🎉 Gros gain : <b>${E.fmt(res.total)}</b> !`, 4);
    if (E.isBroke(S.wallet)) setTimeout(() => { if (S.mode === 'slots' && !S.ui.busy) showBroke(); }, 1400);
  });
}

// la grande borne « Ruée vers l'or » : le lancer entier (bonus compris) sort d'une graine tirée au hasard ;
// le salon reçoit la mise et la graine, et rejoue exactement le même lancer sur l'écran de la borne
const MINE_SFX = { win: 'win', big: 'big', feature: 'chime', peg: 'peg', land: 'coin', up: 'win', empty: 'tick', tease: 'tease', bigwin: 'bigwin', huff: 'huff' };
function openMine(s, root) {
  S.ui = mountMine(root, {
    title: s.title, sfx, bet: S.lastMineBet,
    onBet: (b) => casino && casino.setMineBet(s.id, b),
    capital: () => S.wallet.capital,
    onClose: () => closeSlots(),
    onSpin: (bet) => {
      if (!MI.BETS.includes(bet) || !E.canBet(S.wallet, bet)) return false;
      E.wager(S.wallet, bet, 'slots');
      const seed = randInt(0x100000000), res = MI.spin(bet, seeded(seed));
      // crédité tout de suite (rien ne se perd si la page se ferme pendant le bonus), montré à la fin de l'écran
      E.credit(S.wallet, res.total, 'slots', { bet, label: MI.MACHINE.name });
      S.disp = S.wallet.capital - res.total; S.lastMineBet = bet;
      save();
      const ui = S.ui;
      casino.spinMachine(s.id, res, { onTick: () => sfx.play('tick'), onStop: () => sfx.play('stop'), onEvent: (k) => MINE_SFX[k] && sfx.play(MINE_SFX[k]), onDone: () => ui.finish(res) });
      netSend({ t: 'sp', m: s.id, bet, seed });
      return true;
    },
  });
  S.ui.onEnd((res) => {
    S.disp = S.wallet.capital; S.dirty = true;
    if (res.total >= res.bet * 20) hud.toast(`🎉 Huff N' More Puff : <b>${E.fmt(res.total)}</b> !`, 4);
    if (E.isBroke(S.wallet)) setTimeout(() => { if (S.mode === 'slots' && !S.ui.busy) showBroke(); }, 1400);
  });
}

// la grande roue : le lot est tiré et versé tout de suite (sauvegardé), le solde affiché attend l'arrêt de la roue
const BAR_LINES = ['🍸 Le barman te sert un cocktail sans alcool, offert par la maison.', '☕ Un café serré pour garder la tête froide.', '🥤 Un diabolo menthe, et la tête reste claire.', '🍋 Une citronnade bien fraîche : sans alcool, ici on joue lucide.'];
function spinBigWheel() {
  if (!casino || casino.wheelBusy || S.wheelSpin) return;
  const now = Date.now();
  if (!E.canWheel(S.wallet, now)) { hud.toast(`🎡 La grande roue revient dans <b>${countdown(E.wheelReadyAt(S.wallet) - now)}</b>`, 3); sfx.play('deny'); return; }
  const res = spinWheel(randInt);
  E.claimWheel(S.wallet, res.amount, now);
  S.disp = S.wallet.capital - res.amount; S.wheelSpin = true;
  save();
  sfx.play('lever');
  hud.toast('🎡 La roue tourne…', 3);
  casino.spinWheelTo(res.index, () => {
    S.wheelSpin = false; S.disp = S.wallet.capital; S.dirty = true;
    hud.toast(`🎉 La grande roue t'offre <b>${E.fmt(res.amount)}</b> !`, 5);
    sfx.play(res.amount >= 1000 ? 'big' : 'win');
    if (S.mode === 'panel' && hud.panel.querySelector('.broke')) closePanel();
  });
}

function closeSlots() {
  if (!S.ui) return;
  S.ui.dispose(); S.ui = null;
  $('#game').hidden = true;
  document.body.classList.remove('seated');
  casino && casino.stand();
  takeSeat(null);
  S.disp = S.wallet.capital;
  S.mode = 'walk'; S.spotId = null; S.dirty = true;
}

// ------------------------------------------------------------------ bornes partagées avec le salon
// Un invité n'écrit qu'à l'hôte : il lui envoie ses lancers et sa place, l'hôte les renvoie à tous.
// Le lancer voyage sous forme d'arrêts des rouleaux : chacun recalcule la grille et les lignes gagnantes pour l'afficher.
// Rien de tout ça ne touche aux porte-monnaie : c'est du spectacle.
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const playerName = (id) => (H.embedded ? H.playerName(id) : 'Toi');
function netSend(m) {
  if (!H.embedded) return;
  if (S.role === 'host') H.send('all', { ...m, from: S.myId });
  else H.send('host', m);
}
function takeSeat(id) {
  if (!H.embedded) return;
  if (S.role === 'host') { seatFor(S.myId, id); broadcastSeats(); } else H.send('host', { t: 'seat', m: id });
}
function seatFor(pid, id) {
  for (const [k, v] of S.seats) if (v === pid) S.seats.delete(k);
  if (id && casino && casino.seatIds().includes(id) && !S.seats.has(id)) S.seats.set(id, pid);
}
function broadcastSeats() {
  if (S.role !== 'host' || !H.embedded) return;
  const ids = new Set(H.players.map((p) => p.id));
  for (const [k, v] of S.seats) if (!ids.has(v)) S.seats.delete(k);
  H.send('all', { t: 'seats', s: [...S.seats] });
  showSeats();
}
// les noms au-dessus des bornes occupées par les autres ; si quelqu'un a pris ma place avant moi, je me lève
function showSeats() {
  if (!casino) return;
  for (const id of casino.seatIds()) {
    const pid = S.seats.get(id);
    const p = pid != null && pid !== S.myId && H.players.find((q) => q.id === pid);
    casino.setOccupant(id, p ? p.name : null, p && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : undefined);
  }
  if (S.mode === 'slots' && S.spotId && S.seats.has(S.spotId) && S.seats.get(S.spotId) !== S.myId && !(S.ui && S.ui.busy)) {
    closeSlots(); hud.toast('Quelqu\'un s\'est assis à cette machine juste avant toi.', 4);
  }
  if (S.mode === 'table' && S.tableId && S.seats.has(S.tableId) && S.seats.get(S.tableId) !== S.myId) {
    closeTable(); hud.toast('Quelqu\'un s\'est assis à cette table juste avant toi.', 4);
  }
}
const validMine = (m) => casino && typeof m.m === 'string' && casino.machineIds().includes(m.m) && casino.machineKind(m.m) === 'mine'
  && MI.BETS.includes(m.bet) && Number.isInteger(m.seed) && m.seed >= 0 && m.seed < 0x100000000;
const validSpin = (m) => {
  if (casino && casino.machineKind(m.m) === 'mine') return validMine(m);
  const def = MACHINES.fruits;
  return casino && typeof m.m === 'string' && casino.machineIds().includes(m.m) && validBet(def, m.lines, m.coin)
    && Array.isArray(m.stops) && m.stops.length === def.reels.length && m.stops.every((v, i) => Number.isInteger(v) && v >= 0 && v < def.reels[i].length);
};
function playRemoteSpin(m) {
  if (casino.machineKind(m.m) === 'mine') { casino.spinMachine(m.m, MI.spin(m.bet, seeded(m.seed)), {}); return; }
  const def = MACHINES.fruits, grid = gridAt(def, m.stops);
  casino.spinMachine(m.m, { stops: m.stops, grid, ...evaluate(def, grid, m.lines, m.coin) }, {});
}

// ------------------------------------------------------------------ roulette : des manches partagées par le salon
// L'hôte (ou le joueur seul) mène les manches : mises (20 s), bille lancée (9 s), résultat (6 s), et tire le numéro.
// Chacun mise avec son propre porte-monnaie : au « rien ne va plus », ses mises sont débitées et ce qu'elles rapportent
// est crédité tout de suite (rien ne se perd si la page se ferme), le solde affiché attendant l'arrêt de la bille.
const RLR = { n: 0, phase: 'bets', endsAt: 0, result: null, history: [], players: new Map() }; // état mené par l'hôte
const RLC = { n: -1, phase: '', endsAt: 0, result: null, history: [], bets: new Map(), stack: [], last: new Map(), staked: 0, back: 0, msg: '' };
const isLeader = () => !H.embedded || S.role === 'host';
const rlTotal = () => [...RLC.bets.values()].reduce((a, b) => a + b, 0);

function rlLead(now = Date.now()) {
  if (!isLeader()) return;
  if (!RLR.endsAt) { RLR.endsAt = now + RL.PHASES.bets; rlBroadcast(); return; }
  if (now < RLR.endsAt) return;
  if (RLR.phase === 'bets') { RLR.phase = 'spin'; RLR.result = RL.draw(randInt); RLR.endsAt = now + RL.PHASES.spin; }
  else if (RLR.phase === 'spin') { RLR.phase = 'result'; RLR.history = [RLR.result, ...RLR.history].slice(0, 12); RLR.endsAt = now + RL.PHASES.result; }
  else { RLR.phase = 'bets'; RLR.n++; RLR.result = null; RLR.players.clear(); RLR.endsAt = now + RL.PHASES.bets; }
  rlBroadcast();
}
function rlState() {
  return { t: 'rl', n: RLR.n, phase: RLR.phase, left: Math.max(0, RLR.endsAt - Date.now()), result: RLR.phase === 'bets' ? null : RLR.result, history: RLR.history, players: [...RLR.players.values()] };
}
function rlBroadcast() {
  const st = rlState();
  if (H.embedded) H.send('all', st);
  rlApply(st);
}
// un nouvel hôte reprend la manche là où il l'a vue
function rlTakeOver() {
  Object.assign(RLR, { n: Math.max(0, RLC.n), phase: RLC.phase || 'bets', endsAt: RLC.endsAt || 0, result: RLC.result, history: RLC.history });
  if (RLR.phase !== 'bets' && RLR.result == null) RLR.phase = 'result';
}

// tout le monde (l'hôte compris) applique l'état reçu
function rlApply(st) {
  const fresh = st.n !== RLC.n || st.phase !== RLC.phase;
  RLC.endsAt = Date.now() + Math.max(0, Math.min(60000, st.left | 0));
  if (Array.isArray(st.history)) RLC.history = st.history.filter((v) => Number.isInteger(v) && v >= 0 && v <= 36).slice(0, 12);
  const players = Array.isArray(st.players) ? st.players.slice(0, 8) : [];
  casino && casino.setRoulette({ phase: st.phase, endsAt: RLC.endsAt, history: RLC.history, players });
  if (!fresh) { rlRender(); return; }
  const prev = RLC.phase;
  RLC.n = st.n; RLC.phase = st.phase;
  if (st.phase === 'bets') {
    RLC.result = null; RLC.staked = 0; RLC.back = 0; RLC.bets.clear(); RLC.stack = [];
    RLC.msg = 'Clique sur le tapis pour miser.';
  } else if (st.phase === 'spin' && Number.isInteger(st.result) && st.result >= 0 && st.result <= 36) {
    RLC.result = st.result;
    rlSettle();
    casino && casino.rouletteSpin(st.result, RLC.endsAt - Date.now(), () => { if (S.mode === 'roulette') sfx.play('tick'); });
    if (S.mode === 'roulette') sfx.play('lever');
  } else if (st.phase === 'result') {
    if (prev === 'spin' || RLC.result == null) RLC.result = Number.isInteger(st.result) ? st.result : RLC.result;
    casino && casino.setRoulette({ result: RLC.result });
    rlReveal();
  }
  rlRender();
}

// « rien ne va plus » : les mises partent, le gain est calculé et crédité, mais affiché à l'arrêt de la bille
function rlSettle() {
  const total = rlTotal();
  if (!total) return;
  if (!E.canBet(S.wallet, total)) { RLC.bets.clear(); RLC.msg = 'Mises annulées : ton solde ne suffit plus.'; return; }
  E.wager(S.wallet, total, 'roulette');
  const bets = Object.fromEntries(RLC.bets);
  const back = RL.settle(bets, RLC.result);
  E.credit(S.wallet, back, 'roulette', { bet: total, label: 'Roulette' });
  RLC.staked = total; RLC.back = back; RLC.last = new Map(RLC.bets);
  S.disp = S.wallet.capital - back;
  save();
  rlTell({ t: 'rb', n: RLC.n, total });
}
function rlReveal() {
  if (!RLC.staked) { RLC.msg = RLC.result == null ? '' : `Le ${RLC.result} ${RL.colorOf(RLC.result)}.`; return; }
  S.disp = S.wallet.capital; S.dirty = true;
  const net = RLC.back - RLC.staked;
  RLC.msg = RLC.back ? `Le ${RLC.result} ! Tu récupères <b>${E.fmt(RLC.back)}</b> (${net >= 0 ? '+' : '−'}${E.fmt(Math.abs(net))})` : `Le ${RLC.result} ${RL.colorOf(RLC.result)}… perdu.`;
  if (S.mode === 'roulette') sfx.play(RLC.back >= RLC.staked * 10 ? 'big' : RLC.back ? 'win' : 'deny');
  if (RLC.back >= RLC.staked * 10) hud.toast(`🎉 Roulette : <b>${E.fmt(RLC.back)}</b> !`, 4);
  rlTell({ t: 'rw', n: RLC.n, won: RLC.back });
  RLC.staked = 0;
}
// mises et gains annoncés au salon (affichés sur le grand écran) ; l'hôte les range lui-même
function rlTell(m) {
  if (!H.embedded) { rlNote(S.myId, m); return; }
  if (S.role === 'host') rlNote(S.myId, m); else H.send('host', m);
}
function rlNote(pid, m) {
  if (m.n !== RLR.n) return;
  const p = H.embedded ? H.players.find((q) => q.id === pid) : null;
  const e = RLR.players.get(pid) || { name: p ? p.name : 'Toi', color: p && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#ffd34d', total: 0, won: null };
  if (m.t === 'rb') e.total = Math.max(0, Math.min(RL.MAX_TABLE, m.total | 0));
  if (m.t === 'rw') e.won = Math.max(0, Math.min(RL.MAX_TABLE * 36, m.won | 0));
  RLR.players.set(pid, e);
  const st = rlState();
  if (H.embedded) H.send('all', { t: 'rlp', n: RLR.n, players: st.players });
  casino && casino.setRoulette({ players: st.players });
}

// mises du joueur pendant les « faites vos jeux »
function rlBet(key, chip) {
  if (!key) return rlRender();
  if (RLC.phase !== 'bets' || RLC.endsAt - Date.now() < 300) { sfx.play('deny'); RLC.msg = 'Les jeux sont faits : attends la prochaine manche.'; return rlRender(); }
  if (!RL.betNums(key) || !RL.CHIPS.includes(chip)) return;
  const total = rlTotal() + chip;
  if (total > S.wallet.capital) { sfx.play('deny'); RLC.msg = 'Pas assez pour ce jeton.'; return rlRender(); }
  if (total > RL.MAX_TABLE) { sfx.play('deny'); RLC.msg = `Pas plus de ${E.fmt(RL.MAX_TABLE)} de mises par manche.`; return rlRender(); }
  RLC.bets.set(key, (RLC.bets.get(key) || 0) + chip); RLC.stack.push([key, chip]);
  RLC.msg = `${RL.labelOf(key)} : ${E.fmt(RLC.bets.get(key))} (paie ${RL.payoutOf(key)} pour 1)`;
  sfx.play('coin'); rlRender();
}
function rlUndo() {
  if (RLC.phase !== 'bets' || !RLC.stack.length) return;
  const [k, c] = RLC.stack.pop(), v = RLC.bets.get(k) - c;
  if (v > 0) RLC.bets.set(k, v); else RLC.bets.delete(k);
  sfx.play('ui'); RLC.msg = 'Dernier jeton repris.'; rlRender();
}
function rlClear() { if (RLC.phase !== 'bets') return; RLC.bets.clear(); RLC.stack = []; sfx.play('ui'); RLC.msg = 'Tapis vidé.'; rlRender(); }
function rlRepeat() {
  if (RLC.phase !== 'bets' || !RLC.last.size) return;
  const sum = [...RLC.last.values()].reduce((a, b) => a + b, 0);
  if (sum > S.wallet.capital) { sfx.play('deny'); RLC.msg = 'Pas assez pour rejouer la même mise.'; return rlRender(); }
  RLC.bets = new Map(RLC.last); RLC.stack = [...RLC.last].map(([k, v]) => [k, v]);
  sfx.play('coin'); RLC.msg = 'Mêmes mises qu\'à la manche d\'avant.'; rlRender();
}
function rlRender() {
  if (!S.rlui) return;
  S.rlui.render({ phase: RLC.phase, endsAt: RLC.endsAt, bets: RLC.bets, total: RLC.staked || rlTotal(), last: RLC.phase === 'result' ? RLC.result : RLC.history[0] ?? null, msg: RLC.msg });
}

function openRoulette() {
  if (document.pointerLockElement) document.exitPointerLock();
  hud.close(); closeSlots();
  S.mode = 'roulette'; S.dirty = true;
  document.body.classList.add('seated');
  // une place au milieu des gradins, face au grand écran
  casino && casino.sitAt({ x: 16, y: 1.95, z: -8.3, yaw: 0, pitch: 0.09 }, { x: 16, z: -5.6 });
  const root = $('#game'); root.hidden = false;
  S.rlui = mountRoulette(root, { sfx, onBet: rlBet, onUndo: rlUndo, onClear: rlClear, onRepeat: rlRepeat, onClose: () => closeRoulette() });
  if (!RLC.msg) RLC.msg = 'Clique sur le tapis pour miser.';
  rlRender();
}
function closeRoulette() {
  if (!S.rlui) return;
  S.rlui.dispose(); S.rlui = null;
  $('#game').hidden = true;
  document.body.classList.remove('seated');
  casino && casino.stand();
  S.mode = 'walk'; S.dirty = true;
  if (RLC.bets.size && RLC.phase === 'bets') hud.toast('Tes mises restent sur le tapis pour cette manche.', 3);
}

// ------------------------------------------------------------------ tables de cartes et caisses
// Blackjack et Hold'em : une place par table, les cartes posées sur le tapis 3D partent au salon (message `tv`, relayé
// par l'hôte si l'envoyeur est bien assis à cette table). Caisses : un gros lot (rouge ou or) est annoncé à tous (`drop`).
const TABLE_POSE = {
  blackjack: { x: 18.75, y: 1.5, z: 4.6, yaw: -Math.PI / 2, pitch: -0.78 },
  poker: { x: 18.95, y: 1.5, z: 11.4, yaw: -Math.PI / 2, pitch: -0.72 },
  cases: { x: 6, y: 1.65, z: -15.4, yaw: 0, pitch: 0.02 },
};
const PLAY = { blackjack: playBlackjack, poker: playHoldem, cases: playCases };
let tablePend = 0; // gains déjà crédités mais pas encore montrés (cartes ou carrousel en cours)
function openTable(s) {
  if (!casino) return;
  const owner = S.seats.get(s.id);
  if (owner != null && owner !== S.myId) { hud.toast(`<b>${esc(playerName(owner))}</b> est déjà à cette table`, 3); sfx.play('deny'); return; }
  if (E.isBroke(S.wallet)) return showBroke();
  if (document.pointerLockElement) document.exitPointerLock();
  hud.close(); closeSlots(); closeRoulette();
  S.mode = 'table'; S.tableId = s.id; S.dirty = true;
  document.body.classList.add('seated');
  casino.sitAt(TABLE_POSE[s.id], s.stand);
  takeSeat(s.id);
  const root = $('#game'); root.hidden = false;
  const id = s.id;
  S.tbl = PLAY[id]({
    root, sfx, hud, randInt, fmt: E.fmt, chip: S.lastChip, caseId: S.lastCase,
    bank: {
      can: (a) => E.canBet(S.wallet, a),
      wager: (a, game) => { E.wager(S.wallet, a, game); S.disp -= a; save(); },
      credit: (a, game, bet) => { E.credit(S.wallet, a, game, { bet, label: s.title }); tablePend += a; save(); },
      hold: () => {},
      show: () => { S.disp += tablePend; tablePend = 0; S.dirty = true; if (E.isBroke(S.wallet)) setTimeout(() => { if (S.mode === 'table') showBroke(); }, 1500); },
    },
    table: (evs) => { netSend({ t: 'tv', m: id, evs }); return casino.tableEvents(id, evs); },
    announce: (c, it) => netSend({ t: 'drop', c: c.id, i: c.items.indexOf(it) }),
    onClose: () => closeTable(),
  });
}
function closeTable() {
  if (!S.tbl) return;
  if (S.tbl.caseId) S.lastCase = S.tbl.caseId;
  S.tbl.close(); S.tbl = null;
  if (tablePend) { S.disp += tablePend; tablePend = 0; }
  $('#game').hidden = true;
  document.body.classList.remove('seated');
  casino && casino.stand();
  takeSeat(null);
  S.mode = 'walk'; S.tableId = null; S.dirty = true;
}
const TV_SLOT = /^(d\d{1,2}|p[01](\.\d{1,2})?|c[0-4])$/;
const validTv = (m) => (m.m === 'blackjack' || m.m === 'poker') && Array.isArray(m.evs) && m.evs.length <= 24 && m.evs.every((e) => e && (
  e.k === 'clear' || e.k === 'split' || (e.k === 'bet' && Number.isInteger(e.a) && e.a >= 0 && e.a < 1e7)
  || ((e.k === 'card' || e.k === 'flip') && typeof e.s === 'string' && TV_SLOT.test(e.s) && (e.c === 'XX' || isCard(e.c)))));
function dropToast(pid, m) {
  const c = CA.CASES[m.c], it = c && c.items[m.i];
  if (!it || (it.rarity !== 'or' && it.rarity !== 'rouge')) return false;
  hud.toast(`🎁 <b>${esc(playerName(pid))}</b> a sorti ${it.icon} <b>${esc(it.name)}</b> (${E.fmt(it.value)}) d'une ${esc(c.name)} !`, 5);
  return true;
}

// ------------------------------------------------------------------ classement du salon
const me = () => {
  const p = H.embedded && H.players.find((q) => q.id === S.myId);
  return { name: p ? p.name : 'Toi', color: p && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : PALETTE[0] };
};
const int = (v) => (Number.isInteger(v) && v >= 0 && v < 1e12 ? v : 0);
function rowOf(id, name, color, r) {
  const capital = int(r.capital), claimedSum = int(r.claimed), net = capital - claimedSum;
  return { id, name, color, capital, wagered: int(r.wagered), net, roi: claimedSum ? (net / claimedSum) * 100 : 0, status: E.STATUS_LABEL[r.status] ? r.status : 'salle' };
}
function myReport() {
  const w = S.wallet;
  // le solde affiché : un gain n'apparaît au classement qu'à l'arrêt des rouleaux
  return { capital: Math.min(S.disp, w.capital), wagered: w.totalWagered, claimed: w.totalClaimed, status: E.status(w, S.mode === 'slots' || S.mode === 'roulette' || S.mode === 'table') };
}
function sortedRows() {
  const rows = [...S.rows.values()];
  const k = S.sort === 'capital' ? 'capital' : 'net';
  return rows.sort((a, b) => b[k] - a[k] || b.capital - a.capital);
}
function publish() {
  const m = me();
  if (S.role === 'guest') { H.send('host', { t: 'me', r: myReport() }); return; }
  S.rows.set(S.myId, rowOf(S.myId, m.name, m.color, myReport()));
  if (H.embedded) {
    const ids = new Set(H.players.map((p) => p.id));
    for (const id of S.rows.keys()) if (!ids.has(id)) S.rows.delete(id);
    H.send('all', { t: 'board', rows: [...S.rows.values()] });
    H.send('all', { t: 'seats', s: [...S.seats] });
    H.send('all', rlState()); // un joueur qui arrive voit la manche en cours
  }
  redrawBoard();
}
function redrawBoard() {
  casino && casino.setBoard(sortedRows(), S.sort === 'capital' ? 'capital' : 'gain net');
}

function onMsg(from, m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'sp') {
    // un lancer : l'hôte le reçoit d'un invité et le renvoie à tous ; un invité le reçoit de l'hôte
    if (S.role === 'host') {
      if (!validSpin(m) || S.seats.get(m.m) !== from) return; // seul celui qui est assis fait tourner sa borne
      playRemoteSpin(m);
      H.send('all', { t: 'sp', m: m.m, stops: m.stops, lines: m.lines, coin: m.coin, bet: m.bet, seed: m.seed, from });
    } else if (m.from !== S.myId && validSpin(m)) playRemoteSpin(m);
    return;
  }
  if (m.t === 'rl' && S.role === 'guest') { rlApply(m); return; }
  if (m.t === 'rlp' && S.role === 'guest' && Array.isArray(m.players)) { if (m.n === RLC.n) casino && casino.setRoulette({ players: m.players.slice(0, 8) }); return; }
  if ((m.t === 'rb' || m.t === 'rw') && S.role === 'host' && H.players.some((q) => q.id === from)) { rlNote(from, m); return; }
  if (m.t === 'tv') {
    if (S.role === 'host') { if (validTv(m) && S.seats.get(m.m) === from) { casino && casino.tableEvents(m.m, m.evs); H.send('all', { t: 'tv', m: m.m, evs: m.evs, from }); } }
    else if (m.from !== S.myId && validTv(m)) casino && casino.tableEvents(m.m, m.evs);
    return;
  }
  if (m.t === 'drop') {
    if (S.role === 'host') { if (H.players.some((q) => q.id === from) && dropToast(from, m)) H.send('all', { t: 'drop', c: m.c, i: m.i, from }); }
    else if (m.from !== S.myId) dropToast(m.from, m);
    return;
  }
  if (m.t === 'seat' && S.role === 'host') { seatFor(from, typeof m.m === 'string' ? m.m : null); broadcastSeats(); return; }
  if (m.t === 'seats' && S.role === 'guest' && Array.isArray(m.s)) {
    S.seats = new Map(m.s.filter((e) => Array.isArray(e) && typeof e[0] === 'string' && Number.isInteger(e[1])));
    showSeats();
    return;
  }
  if (m.t === 'me' && S.role === 'host' && m.r && typeof m.r === 'object') {
    // l'identité vient du salon (from), jamais du message
    const p = H.players.find((q) => q.id === from);
    if (!p) return;
    S.rows.set(from, rowOf(from, p.name, /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : PALETTE[H.players.indexOf(p) % PALETTE.length], m.r));
    S.dirty = true;
  } else if (m.t === 'board' && S.role === 'guest' && Array.isArray(m.rows)) {
    S.rows = new Map(m.rows.slice(0, 6).filter((r) => r && typeof r.name === 'string').map((r) => [r.id, rowOf(r.id, r.name.slice(0, 24), String(r.color).slice(0, 7), { capital: r.capital, wagered: r.wagered, claimed: r.capital - r.net, status: r.status })]));
    redrawBoard();
    if (S.mode === 'panel' && hud.panel.querySelector('.board')) showBoard();
  }
}

// ------------------------------------------------------------------ commandes
const canvas = casino ? casino.canvas : document.body;
addEventListener('keydown', (e) => {
  sfx.unlock();
  if (DDVolume.isOpen()) return;
  if (S.mode === 'table') {
    if (e.code === 'Escape') { e.preventDefault(); closeTable(); return; }
    if (S.tbl && S.tbl.key(e.code)) e.preventDefault();
    return;
  }
  if (S.mode === 'roulette') {
    if (e.code === 'Escape') { e.preventDefault(); closeRoulette(); return; }
    if (S.rlui && S.rlui.key(e.code)) { e.preventDefault(); return; } // M y veut dire « manque », pas « couper le son »
  }
  if (e.code === 'KeyM') { DDVolume.toggle(); return; }
  if (S.mode === 'slots') {
    if (e.code === 'Escape') { e.preventDefault(); closeSlots(); return; }
    if (S.ui && S.ui.key(e.code)) e.preventDefault();
    return;
  }
  if (S.mode === 'roulette') return;
  if (S.mode === 'panel') {
    if (e.code === 'Escape' || (e.code === 'Tab' && hud.panel.querySelector('.tp'))) { e.preventDefault(); closePanel(); }
    return;
  }
  if (e.code === 'Tab') { e.preventDefault(); showTeleport(); return; }
  if (e.code === 'KeyE' || e.code === 'Enter') { interact(S.near); return; }
  if (e.code === 'KeyL') { showBoard(); return; }
  if (e.code === 'KeyC') { showStats(); return; }
  S.keys.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => S.keys.delete(e.code));
addEventListener('blur', () => S.keys.clear());

canvas.addEventListener('click', () => {
  sfx.unlock();
  if (S.mode !== 'walk' || S.touchUsed) return;
  if (document.pointerLockElement === canvas || S.kb) { if (S.near) interact(S.near); return; }
  try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* pas de verrou (iframe sans droit) : on regarde au glisser */ }
});
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas) { S.look.dx += e.movementX * 0.0022; S.look.dy += e.movementY * 0.0022; }
});

// tactile : moitié gauche = se déplacer, moitié droite = regarder
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || S.mode !== 'walk') return;
  S.touchUsed = true; sfx.unlock();
  const left = e.clientX < innerWidth / 2;
  S.touch[left ? 'move' : 'look'] = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', (e) => {
  const t = S.touch;
  if (t.move && t.move.id === e.pointerId) { t.move.x = e.clientX; t.move.y = e.clientY; }
  if (t.look && t.look.id === e.pointerId) { S.look.dx += (e.clientX - t.look.x) * 0.005; S.look.dy += (e.clientY - t.look.y) * 0.005; t.look.x = e.clientX; t.look.y = e.clientY; }
});
const endTouch = (e) => { for (const k of ['move', 'look']) if (S.touch[k] && S.touch[k].id === e.pointerId) S.touch[k] = null; };
addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);

function moveInput() {
  const k = S.keys;
  const ar = !S.kb; // sans souris, les flèches tournent la vue au lieu de marcher
  let f = (k.has('KeyW') || (ar && k.has('ArrowUp')) ? 1 : 0) - (k.has('KeyS') || (ar && k.has('ArrowDown')) ? 1 : 0);
  let s = (k.has('KeyD') || (ar && k.has('ArrowRight')) ? 1 : 0) - (k.has('KeyA') || (ar && k.has('ArrowLeft')) ? 1 : 0);
  const tm = S.touch.move;
  if (tm) { const dx = tm.x - tm.x0, dy = tm.y - tm.y0, d = Math.hypot(dx, dy); if (d > 12) { s = dx / Math.max(d, 60); f = -dy / Math.max(d, 60); } }
  return { f, s, run: k.has('ShiftLeft') || k.has('ShiftRight') };
}

// ------------------------------------------------------------------ boucle
let raf = 0, last = performance.now(), slow = 0;
function frame(now) {
  if (!S.alive) return;
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const walking = S.mode === 'walk';
  if (walking && S.kb) {
    const k = S.keys;
    S.look.dx += ((k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0)) * TURN * dt;
    S.look.dy += ((k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0)) * TILT * dt;
  }
  if (casino) casino.step(dt, walking ? moveInput() : null, walking ? S.look : null);
  S.look.dx = S.look.dy = 0;
  S.near = walking && casino ? casino.nearest() : null;
  hud.hint(S.near ? `<kbd>E</kbd> ${hintOf(S.near)}` : '');
  slow += dt;
  if (slow >= 0.25) { slow = 0; tick(); }
}
function hintOf(s) {
  if (s.kind === 'board') return 'Voir le classement';
  if (s.kind === 'cases') return 'Ouvrir des caisses';
  if (s.kind === 'roulette') return `S'asseoir à la roulette · ${RLC.phase === 'bets' ? `mises encore ${Math.max(0, Math.ceil((RLC.endsAt - Date.now()) / 1000))} s` : 'la bille tourne'}`;
  if (s.kind === 'bar') return 'Commander au bar';
  if (s.kind === 'wheel') return S.wheelSpin ? 'La roue tourne…' : E.canWheel(S.wallet) ? 'Tourner la grande roue' : `Grande roue dans ${countdown(E.wheelReadyAt(S.wallet) - Date.now())}`;
  return s.ready ? `Jouer · ${s.title}` : `${s.title} · bientôt`;
}
function tick() {
  const now = Date.now();
  rlLead(now);
  if (S.rlui && RLC.phase === 'bets') rlRender();
  // minuit passé pendant qu'on joue : le bonus tombe tout seul
  const got = E.claimDaily(S.wallet, now);
  if (got) {
    save(); if (!(S.ui && S.ui.busy)) S.disp = S.wallet.capital;
    hud.toast(`🎁 Nouveau jour : <b>+${E.fmt(got)}</b>`, 5); sfx.play('chime');
    if (S.mode === 'panel' && hud.panel.querySelector('.broke')) closePanel();
    S.ui && S.ui.refresh();
  }
  hud.wallet(S.disp, E.nextClaimAt(now), now, E.wheelReadyAt(S.wallet));
  const cd = hud.panel.querySelector('[data-countdown]');
  if (cd) cd.textContent = countdown(+cd.dataset.countdown - now);
  if (S.dirty || now - S.sendT > 4000) { S.dirty = false; S.sendT = now; publish(); }
}

// ------------------------------------------------------------------ rôle et réseau
function exit() {
  if (!H.embedded) { location.reload(); return; }
  teardown(); H.exit();
}
function teardown() {
  if (!S.alive) return;
  S.alive = false;
  cancelAnimationFrame(raf);
  closeSlots();
  casino && casino.dispose();
  sfx.dispose();
}
addEventListener('pagehide', teardown);

function boot(info) {
  S.role = H.embedded ? info.role : 'solo';
  S.myId = H.embedded ? info.myId : 0;
  if (H.embedded) {
    H.on('msg', onMsg);
    H.on('roster', () => {
      if (H.info.role === 'host' && S.role !== 'host') { S.role = 'host'; rlTakeOver(); } // l'hôte est parti : je rassemble les comptes et mène la roulette à mon tour
      S.dirty = true;
      if (S.role === 'host') broadcastSeats(); // les places des joueurs partis se libèrent
      else if (S.spotId || S.tableId) H.send('host', { t: 'seat', m: S.spotId || S.tableId }); // un nouvel hôte apprend où je suis assis
    });
    H.signalReady();
  }
  if (QS.has('debug')) window.__casino = { S, E, casino, hud, RLR, RLC }; // RLR.endsAt = 0 : passer à la phase suivante
  if (E.isBroke(S.wallet)) showBroke(); else openPanel(welcomeHtml(claimed, S.wallet, S.kb));
  if (claimed) sfx.play('chime');
  tick();
  raf = requestAnimationFrame(frame);
}
if (H.embedded) H.on('init', boot); else boot({ role: 'solo', myId: 0 });
