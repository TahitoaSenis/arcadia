// Arcadia Casino : tests du moteur (porte-monnaie, tirages, machine à sous). node tools/test-casino.mjs
import * as E from '../casino/engine/economy.js';
import * as S from '../casino/engine/games/slots.js';
import { randInt, seeded } from '../casino/engine/rng.js';
import * as W from '../casino/engine/games/wheel.js';
import * as RL from '../casino/engine/games/roulette.js';
import * as BJ from '../casino/engine/games/blackjack.js';
import * as HO from '../casino/engine/games/holdem.js';
import * as CA from '../casino/engine/games/cases.js';
import * as MI from '../casino/engine/games/mine.js';
import { shoe, isCard } from '../casino/engine/cards.js';

let fails = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { fails++; console.error('ÉCHEC :', msg); } };

// --- tirages
{
  const counts = new Array(6).fill(0);
  for (let i = 0; i < 60000; i++) counts[randInt(6)]++;
  ok(counts.every((c) => c > 9300 && c < 10700), 'randInt est uniforme sur 6 faces ' + counts);
  let bad = false;
  for (let i = 0; i < 2000; i++) { const x = randInt(21); if (!(x >= 0 && x < 21 && Number.isInteger(x))) bad = true; }
  ok(!bad, 'randInt reste dans ses bornes');
  const a = seeded(42), b = seeded(42);
  ok([...Array(20)].every(() => a(1000) === b(1000)), 'seeded est reproductible');
}

// --- porte-monnaie
{
  const day1 = new Date(2026, 10, 25, 9, 0).getTime();
  const day1b = new Date(2026, 10, 25, 23, 59).getTime();
  const day2 = new Date(2026, 10, 26, 0, 1).getTime();
  const w = E.newWallet();
  ok(E.DAILY === 500, 'bonus du jour : 5 €');
  ok(E.claimDaily(w, day1) === E.DAILY && w.capital === 500, 'premier bonus du jour');
  w.capital = 1000; w.totalClaimed = 1000; // la suite raisonne sur 10 € reçus
  ok(E.claimDaily(w, day1b) === 0 && w.capital === 1000, 'pas de second bonus le même jour');
  ok(E.nextClaimAt(day1) === new Date(2026, 10, 26).getTime(), 'prochain bonus à minuit');
  let threw = false;
  try { E.wager(w, 1001, 'slots'); } catch (e) { threw = true; }
  ok(threw && w.capital === 1000, 'on ne mise pas plus que son solde');
  threw = false;
  try { E.wager(w, 12.5, 'slots'); } catch (e) { threw = true; }
  ok(threw, 'mise non entière refusée');
  E.wager(w, 200, 'slots', day1);
  E.credit(w, 2500, 'slots', { bet: 200, label: 'test', t: day1 });
  ok(w.capital === 3300 && w.totalWagered === 200 && w.totalWon === 2500, 'mise et gain comptés');
  ok(w.bigWins.length === 1 && w.bigWins[0].amount === 2500, 'gros gain retenu (≥ 10 × la mise)');
  E.credit(w, 300, 'slots', { bet: 200 });
  ok(w.bigWins.length === 1, 'petit gain non retenu comme gros gain');
  const st = E.stats(w);
  ok(st.netProfit === 2600 - 300 + 300 && Math.abs(st.roi - 260) < 1e-9, 'gain net et ROI : ' + JSON.stringify(st));
  ok(E.claimDaily(w, day2) === E.DAILY && w.totalClaimed === 1500, 'bonus du lendemain');
  ok(Math.abs(E.stats(w).roi - (4100 - 1500) / 1500 * 100) < 1e-9, 'ROI après deux bonus');
  for (let i = 0; i < 100; i++) E.credit(w, 1, 'x');
  ok(w.history.length === 60, 'historique borné');
  // ruine
  const r = E.newWallet(); E.claimDaily(r, day1); E.wager(r, 495, 'slots');
  ok(E.isBroke(r) && E.status(r) === 'sec', 'à sec sous la plus petite mise');
  ok(!E.isBroke(w) && E.status(w, true) === 'jeu', 'statut en jeu');
  // sauvegarde abîmée
  const l = E.load({ capital: -5, totalClaimed: 'x', lastClaim: '<script>', history: [null, { t: 1, amount: 3 }], bigWins: 'non' });
  ok(l.capital === 0 && l.totalClaimed === 0 && l.lastClaim === '' && l.history.length === 1 && l.bigWins.length === 0, 'sauvegarde abîmée nettoyée');
  const back = E.load(JSON.parse(JSON.stringify(w)));
  ok(back.capital === w.capital && back.lastClaim === w.lastClaim && back.history.length === 60, 'sauvegarde relue à l\'identique');
  ok(E.fmt(1234).replace(/\s/g, ' ') === '12,34 €' && E.fmt(-50).startsWith('−'), 'format en euros : ' + E.fmt(1234));
}

// --- grande roue
{
  const t0 = new Date(2026, 10, 25, 9, 0).getTime(), H3 = 3 * 3600 * 1000;
  const w = E.newWallet();
  ok(E.canWheel(w, t0), 'roue prête au premier passage');
  E.claimWheel(w, 300, t0);
  ok(w.capital === 300 && w.totalClaimed === 300 && E.stats(w).netProfit === 0, 'le lot de la roue est un cadeau : gain net inchangé');
  ok(!E.canWheel(w, t0 + H3 - 1000), 'pas de second tour avant 3 h');
  let threw = false; try { E.claimWheel(w, 300, t0 + 1000); } catch (e) { threw = true; }
  ok(threw && w.capital === 300, 'tour refusé avant 3 h');
  ok(E.canWheel(w, t0 + H3) && E.wheelReadyAt(w) === t0 + H3, 'roue prête 3 h après');
  ok(E.load({ lastWheel: t0 + 10 * H3 }, t0).lastWheel === 0, 'un tour daté du futur est oublié');
  ok(E.load(JSON.parse(JSON.stringify(w)), t0).lastWheel === t0, 'le dernier tour est sauvegardé');
  const o = W.odds(), amounts = Object.keys(o).map(Number).sort((a, b) => a - b);
  ok(amounts[0] === 300 && amounts[amounts.length - 1] === 2000, 'lots de 3 € à 20 €');
  ok(Object.values(o).every((p) => p <= o[300]) && o[300] > 1 / 3, '3 € est le lot le plus courant');
  ok(Object.entries(o).every(([a, p]) => +a === 2000 || p >= o[2000]) && o[2000] < 0.05, '20 € est le lot le plus rare');
  ok(W.SLICES.every((a) => W.SLICE_COLOR[a]), 'chaque lot a sa couleur');
  const rnd = seeded(3), seen = new Set();
  for (let i = 0; i < 2000; i++) { const r = W.spinWheel(rnd); ok(W.SLICES[r.index] === r.amount, 'case et lot concordent'); seen.add(r.amount); }
  ok(seen.size === amounts.length, 'tous les lots sortent');
  console.log(`roue : espérance ${(W.expected() / 100).toFixed(2)} € par tour`);
}

// --- machine à sous (5 rouleaux, 3 rangées, 10 à 50 lignes)
for (const m of Object.values(S.MACHINES)) {
  const r = S.rtp(m);
  ok(r >= 0.95 && r <= 0.98, `${m.name} : RTP ${(r * 100).toFixed(2)} % entre 95 et 98 %`);
  ok(m.reels.length === 5 && m.rows === 3, `${m.name} : 5 rouleaux, 3 rangées`);
  ok(m.reels.every((s) => s.every((k) => S.SYMBOLS[k] && m.pays[k])), `${m.name} : symboles connus et payés`);
  const keys = m.lines.map((l) => l.join(''));
  ok(m.lines.length >= Math.max(...m.lineOptions) && new Set(keys).size === keys.length, `${m.name} : ${m.lines.length} lignes toutes différentes`);
  ok(m.lines.every((l) => l.length === 5 && l.every((v) => v >= 0 && v < 3)), `${m.name} : chaque ligne passe par une case de chaque rouleau`);
  ok(m.lineOptions.join() === '10,20,30,50', 'on joue 10, 20, 30 ou 50 lignes');
  ok(Math.min(...m.lineOptions) * Math.min(...m.coins) >= E.MIN_BET, 'la plus petite mise totale atteint la mise minimum du casino');
  // le tirage simulé suit le calcul exact, quel que soit le nombre de lignes
  for (const lines of m.lineOptions) {
    const rnd = seeded(lines);
    let bet = 0, won = 0;
    for (let i = 0; i < 60000; i++) { const s = S.spin(m, lines, 1, rnd); bet += s.bet; won += s.total; }
    ok(Math.abs(won / bet - r) < 0.04, `${m.name}, ${lines} lignes : la simulation colle au RTP (${(won / bet * 100).toFixed(1)} %)`);
  }
  const rnd = seeded(9);
  const s = S.spin(m, 20, 5, rnd);
  ok(s.bet === 100 && s.wins.every((w) => w.line < 20 && w.amount === 5 * w.mult), '20 lignes à 0,05 € : mise de 1 €, gains à la mise par ligne');
  let threw = false; try { S.spin(m, 15, 1, rnd); } catch (e) { threw = true; }
  ok(threw, 'nombre de lignes hors de la liste refusé');
  threw = false; try { S.spin(m, 10, 3, rnd); } catch (e) { threw = true; }
  ok(threw, 'mise par ligne hors de la liste refusée');
}
{
  const m = S.MACHINES.fruits;
  ok(S.lineWin(m, ['seven', 'wild', 'seven', 'bell', 'bar']).mult === m.pays.seven[0], 'le joker complète trois 7');
  ok(S.lineWin(m, ['seven', 'seven', 'seven', 'seven', 'wild']).count === 5, 'cinq 7 avec un joker au bout');
  ok(S.lineWin(m, ['wild', 'wild', 'wild', 'bell', 'bar']).sym === 'wild', 'trois jokers payés comme jokers');
  ok(S.lineWin(m, ['wild', 'wild', 'wild', 'wild', 'cherry']).sym === 'wild', 'quatre jokers valent mieux que cinq cerises');
  ok(S.lineWin(m, ['wild', 'seven', 'seven', 'seven', 'seven']).mult === m.pays.seven[2], 'joker en tête puis quatre 7 : cinq 7');
  ok(S.lineWin(m, ['bell', 'cherry', 'cherry', 'cherry', 'cherry']) === null, 'les symboles comptent depuis la gauche');
  ok(S.lineWin(m, ['bar', 'bar', 'bell', 'bar', 'bar']) === null, 'pas de gain sans trois à la suite');
  const all7 = Array.from({ length: 5 }, () => ['seven', 'seven', 'seven']);
  ok(S.evaluate(m, all7, 50, 2).total === 50 * 2 * m.pays.seven[2], 'grille de 7 sur 50 lignes : chaque ligne paie cinq 7');
}

// --- roulette européenne
{
  ok([...RL.WHEEL_ORDER].sort((a, b) => a - b).join() === Array.from({ length: 37 }, (_, i) => i).join(), 'le cylindre porte les 37 numéros, une fois chacun');
  ok(RL.RED.size === 18 && RL.colorOf(0) === 'vert' && RL.colorOf(1) === 'rouge' && RL.colorOf(2) === 'noir', '18 rouges, 18 noirs, le zéro vert');
  // sur le cylindre, rouge et noir alternent après le zéro
  ok(RL.WHEEL_ORDER.slice(1).every((n, i, a) => i === 0 || RL.colorOf(n) !== RL.colorOf(a[i - 1])), 'rouge et noir alternent sur le cylindre');
  const keys = ['n:0', 'n:17', 'split:17-18', 'split:17-20', 'street:16', 'corner:13', 'six:13', 'dozen:2', 'col:3', 'red', 'black', 'even', 'odd', 'low', 'high'];
  const pay = { n: 35, split: 17, street: 11, corner: 8, six: 5, dozen: 2, col: 2, red: 1, black: 1, even: 1, odd: 1, low: 1, high: 1 };
  for (const k of keys) {
    ok(RL.payoutOf(k) === pay[k.split(':')[0]], `${RL.labelOf(k)} paie ${pay[k.split(':')[0]]} pour 1`);
    // taux de retour exact : on parcourt les 37 numéros
    let back = 0; for (let n = 0; n <= 36; n++) back += RL.settle({ [k]: 100 }, n);
    ok(Math.abs(back / 37 / 100 - RL.RTP) < 1e-12, `${RL.labelOf(k)} : retour 36/37`);
  }
  for (const bad of ['n:37', 'n:-1', 'split:17-19', 'split:18-19', 'split:0-1', 'street:2', 'corner:3', 'corner:33', 'six:34', 'dozen:4', 'col:0', 'red:1', 'zero', '', 'n:1.5', 'x'.repeat(40)]) ok(RL.betNums(bad) === null, `mise refusée : « ${bad.slice(0, 12)} »`);
  ok(RL.betNums('split:20-17').join() === '17,20', "cheval dans un sens ou dans l'autre");
  ok(RL.betNums('col:1').join() === '1,4,7,10,13,16,19,22,25,28,31,34', 'colonne 1');
  ok(RL.settle({ 'n:17': 100, black: 200, 'corner:13': 50 }, 17) === 3600 + 400 + 450, 'le 17 noir : plein, noir et carré gagnent');
  ok(RL.settle({ red: 100, even: 100, 'dozen:1': 100 }, 0) === 0, 'le zéro : les chances simples et les douzaines perdent');
  ok(RL.CHIPS.every((c) => Number.isInteger(c) && c >= E.MIN_BET) && RL.MAX_TABLE > 0, 'jetons en centimes entiers');
  const seen = new Set(); const rnd = seeded(5); for (let i = 0; i < 3000; i++) seen.add(RL.draw(rnd));
  ok(seen.size === 37, 'le tirage sort tous les numéros de 0 à 36');
}

// --- cartes, blackjack
{
  const s6 = shoe(seeded(2), 6);
  ok(s6.length === 312 && s6.every(isCard) && new Set(s6).size === 52 && s6.filter((c) => c === 'AS').length === 6, 'sabot de 6 jeux : 312 cartes, 6 fois chacune');
  const v = (...c) => BJ.handValue(c);
  ok(v('AS', '6D').total === 17 && v('AS', '6D').soft, 'as + 6 : 17 souple');
  ok(v('AS', '6D', 'TC').total === 17 && !v('AS', '6D', 'TC').soft, 'as + 6 + 10 : 17 dur');
  ok(v('AS', 'AD', '9C').total === 21, 'deux as et un 9 : 21');
  ok(v('KS', 'QD', '5C').total === 25, 'sauté au-delà de 21');
  ok(BJ.isBlackjack(['AS', 'KD']) && !BJ.isBlackjack(['AS', '5D', '5C']), 'blackjack = 21 en deux cartes');
  // donnes truquées : le sabot est posé dans l'ordre joueur, banque, joueur, banque, puis la suite
  const rig = (cards) => ({ cards: [...cards, ...shoe(seeded(9), 6)], pos: 0 });
  let g = BJ.deal(rig(['AS', '9D', 'KH', '7C']), 100, seeded(1));
  ok(g.phase === 'over' && g.results[0].out === 'blackjack' && g.back === 250, 'blackjack payé 3 pour 2');
  g = BJ.deal(rig(['TS', '9D', '8H', '7C', 'AC']), 100, seeded(1));
  ok(g.phase === 'play' && BJ.actions(g).includes('double') && !BJ.actions(g).includes('split'), 'on peut doubler sur deux cartes');
  ok(g.events.filter((e) => e.k === 'card').length === 4 && g.events[3].c === 'XX', 'la deuxième carte de la banque est cachée');
  BJ.act(g, 'stand');
  ok(g.phase === 'over' && BJ.handValue(g.dealer).total === 17 && g.results[0].out === 'win', 'la banque tire sur 16 et s\'arrête à 17 : 18 gagne');
  g = BJ.deal(rig(['TS', 'AD', '8H', '6C', 'TC']), 100, seeded(1));
  ok(g.phase === 'insurance' && BJ.actions(g).join() === 'insure,noinsure', 'as de la banque : assurance proposée');
  ok(BJ.costOf(g, 'insure') === 50, 'l\'assurance coûte la moitié de la mise');
  BJ.act(g, 'noinsure');
  ok(g.phase === 'play', 'pas de blackjack chez la banque : on joue');
  BJ.act(g, 'stand');
  ok(BJ.handValue(g.dealer).total === 17 && g.dealer.length === 2 && g.results[0].out === 'win', 'la banque reste sur 17 souple (as + 6)');
  g = BJ.deal(rig(['TS', 'AD', '8H', 'KC']), 100, seeded(1));
  BJ.act(g, 'insure');
  ok(g.phase === 'over' && g.results[0].out === 'lose' && g.back === 150, 'blackjack de la banque : l\'assurance rend 3 fois son prix');
  g = BJ.deal(rig(['8S', '9D', '8H', '7C', '3C', 'TD', 'TH']), 100, seeded(1));
  ok(BJ.actions(g).includes('split'), 'deux 8 : on peut séparer');
  BJ.act(g, 'split');
  ok(g.hands.length === 2 && g.hands[0].cards.join() === '8S,3C' && g.hands[1].cards.join() === '8H,TD', 'séparer : une carte de plus sur chaque main');
  ok(!BJ.actions(g).includes('split'), 'on ne sépare qu\'une fois');
  BJ.act(g, 'double');
  ok(g.hands[0].bet === 200 && g.hands[0].cards.length === 3 && g.active === 1, 'doubler après séparation : une carte et on passe à la main suivante');
  BJ.act(g, 'stand');
  ok(g.phase === 'over' && g.results.length === 2, 'deux mains réglées');
  g = BJ.deal(rig(['AS', '9D', 'AH', '7C', 'KC', 'QD', 'TS']), 100, seeded(1)); // la banque (16) tire le 10 et saute
  BJ.act(g, 'split');
  ok(g.phase === 'over' && g.results.every((r) => r.out === 'win' && r.back === 200), 'as séparés : une carte chacun, et 21 n\'est pas un blackjack');
  let threw = false; try { BJ.act(g, 'hit'); } catch (e) { threw = true; }
  ok(threw, 'plus d\'action après la fin');
  // stratégie de base sur 100 000 donnes : un taux de retour de vrai casino
  const rnd = seeded(4); let sh = null, bet = 0, back = 0, reshuffles = 0;
  for (let i = 0; i < 100000; i++) {
    const d = BJ.deal(sh, 10, rnd); if (d.reshuffled) reshuffles++; sh = d.shoe; let st = 10;
    while (d.phase !== 'over') { const a = BJ.basic(d); st += BJ.costOf(d, a); BJ.act(d, a); }
    bet += st; back += d.back;
  }
  ok(back / bet > 0.96 && back / bet < 1.01, `blackjack, stratégie de base : retour ${(back / bet * 100).toFixed(1)} %`);
  ok(reshuffles > 100, 'le sabot est rebattu au fil des donnes');
}

// --- Casino Hold'em
{
  const name = (cs) => HO.best(cs).name;
  ok(name(['AS', 'KS', 'QS', 'JS', 'TS', '2D', '3C']) === 'Quinte flush royale', 'quinte flush royale');
  ok(name(['5H', '4H', '3H', '2H', 'AH', 'KD', 'KC']) === 'Quinte flush', 'quinte flush à l\'as (la roue)');
  ok(name(['9C', '9D', '9H', '9S', '2D', '3C', '4H']) === 'Carré', 'carré');
  ok(name(['9C', '9D', '9H', '2S', '2D', '3C', '4H']) === 'Full', 'full');
  ok(name(['AC', '2C', '7C', '9C', 'JC', '3D', '4H']) === 'Couleur', 'couleur');
  ok(name(['AC', '2D', '3H', '4S', '5C', 'KD', 'QH']) === 'Suite', 'suite (as en bas)');
  ok(name(['9C', '9D', '4H', '4S', 'KC', '2D', '3H']) === 'Double paire', 'double paire');
  const r = (cs) => HO.best(cs).rank;
  ok(HO.compare(r(['9C', '9D', '4H', '4S', 'KC']), r(['9H', '9S', '4D', '4C', 'QC'])) > 0, 'double paire égale : le kicker départage');
  ok(HO.compare(r(['AC', 'KC', 'QC', 'JC', '9C']), r(['AD', 'KD', 'QH', 'JS', 'TC'])) > 0, 'la couleur bat la suite');
  ok(HO.compare(r(['5C', '4C', '3D', '2H', 'AS']), r(['6C', '5D', '4H', '3S', '2C'])) < 0, 'la roue est la plus petite suite');
  ok(HO.qualifies(r(['4C', '4D', '9H', 'JS', 'KC'])) && !HO.qualifies(r(['3C', '3D', '9H', 'JS', 'KC'])) && !HO.qualifies(r(['AC', 'KD', '9H', 'JS', '2C'])), 'la banque se qualifie avec une paire de 4');
  const fix = (player, dealer, board, a) => HO.act({ ante: 100, call: 0, player, dealer, board, phase: 'decide', events: [] }, a);
  let g = fix(['AS', 'AD'], ['2C', '7D'], ['AH', 'KC', '5S', '9D', '3H'], 'call');
  ok(g.out === 'noqual' && g.back === 100 * 2 + 200, 'banque non qualifiée : ante payé (brelan 1 pour 1), suivi rendu');
  g = fix(['AS', 'AD'], ['5C', '5D'], ['AH', 'KC', '9S', '9D', '3H'], 'call');
  ok(g.out === 'win' && g.mine.name === 'Full' && g.back === 100 * 4 + 400, 'full gagnant : ante 3 pour 1, suivi 1 pour 1');
  g = fix(['2S', '7D'], ['KC', 'KD'], ['AH', 'QC', '9S', '4D', '3H'], 'call');
  ok(g.out === 'lose' && g.back === 0, 'banque meilleure : tout est perdu');
  g = fix(['2S', '7D'], ['KC', 'KD'], ['AH', 'QC', '9S', '4D', '3H'], 'fold');
  ok(g.out === 'fold' && g.back === 0 && g.call === 0, 'se coucher : l\'ante est perdu, rien d\'autre');
  g = fix(['2S', '3D'], ['2C', '3H'], ['AH', 'KC', 'QS', 'JD', 'TH'], 'call');
  ok(g.out === 'push' && g.back === 300, 'même suite sur le tapis : tout est rendu');
  g = HO.deal(100, seeded(3));
  ok(g.events.length === 7 && g.events.filter((e) => e.c === 'XX').length === 2 && new Set([...g.player, ...g.dealer, ...g.board]).size === 9, 'la donne : 2 + 2 cachées + flop, 9 cartes différentes');
  const rnd = seeded(6); let staked = 0, back = 0;
  for (let i = 0; i < 100000; i++) { const d = HO.deal(10, rnd); HO.act(d, HO.advice(d)); staked += 10 + d.call; back += d.back; }
  ok(back / staked > 0.9 && back / staked < 1, `Hold'em, conseil simple : retour ${(back / staked * 100).toFixed(1)} % des sommes misées`);
}

// --- caisses
for (const c of Object.values(CA.CASES)) {
  const r = CA.rtp(c);
  ok(r >= 0.95 && r <= 0.97, `${c.name} : retour ${(r * 100).toFixed(2)} %`);
  ok(c.items.every((it) => CA.RARITY[it.rarity] && Number.isInteger(it.value) && it.weight > 0), `${c.name} : lots valides`);
  const order = Object.keys(CA.RARITY);
  ok(c.items.every((it, i) => i === 0 || (it.value > c.items[i - 1].value && order.indexOf(it.rarity) >= order.indexOf(c.items[i - 1].rarity))), `${c.name} : plus c'est rare, plus ça vaut`);
  ok(c.items.every((it, i) => i === 0 || it.weight <= c.items[i - 1].weight), `${c.name} : les gros lots sortent moins souvent`);
  const rnd = seeded(c.price), seen = new Array(c.items.length).fill(0);
  let won = 0; const N = 100000;
  for (let i = 0; i < N; i++) { const k = CA.open(c, rnd); seen[k]++; won += c.items[k].value; }
  ok(Math.abs(won / N / c.price - r) < 0.04, `${c.name} : la simulation colle (${(won / N / c.price * 100).toFixed(1)} %)`);
  ok(seen.every((m, i) => Math.abs(m / N - CA.chance(c, c.items[i])) < 0.01), `${c.name} : chaque lot sort à sa chance affichée`);
}
ok(CA.CASES.debutant.price === 50 && CA.CASES.risquee.price === 200 && CA.CASES.highroller.price === 1000, 'prix : 0,50 €, 2 €, 10 €');
ok(CA.CASES.risquee.items.at(-1).value === 2500 && CA.CASES.highroller.items.at(-1).value === 20000 && CA.CASES.debutant.items.at(-1).value === 500, 'gros lots : 5 €, 25 €, 200 €');

// --- Ruée vers l'or (roue, garde et relance, jackpots)
{
  ok(MI.REELS.length === 5 && MI.LINES.length === 50, 'Ruée vers l\'or : 5 rouleaux, 50 lignes');
  ok(!MI.REELS[0].includes('roue') && !MI.REELS[4].includes('roue') && [1, 2, 3].every((i) => MI.REELS[i].includes('roue')), 'la roue seulement sur les rouleaux 2 à 4');
  ok(!MI.REELS[0].includes('wild'), 'pas de joker sur le premier rouleau');
  ok(MI.REELS.every((r) => r.some((s, i) => s === 'pepite' && r[(i + 1) % r.length] === 'pepite')), 'des pépites empilées sur chaque rouleau');
  let threw = false; try { MI.spin(30, seeded(1)); } catch (e) { threw = true; }
  ok(threw, 'mise hors de la liste refusée');
  const a = MI.spin(100, seeded(11)), b = MI.spin(100, seeded(11));
  ok(JSON.stringify(a) === JSON.stringify(b), 'même tirage, même lancer (le salon le rejoue à l\'identique)');
  const rnd = seeded(12);
  let wheels = 0, holds = 0, holdOk = true, wheelOk = true, lineOk = true, full = 0;
  for (let i = 0; i < 150000; i++) {
    const r = MI.spin(100, rnd);
    const roues = r.grid.filter((c) => c.includes('roue')).length, pep = r.cells.filter(Boolean).length;
    if ((roues >= 3) !== !!r.wheel) wheelOk = false;
    if (r.wheel) { wheels++; if (r.wheel.amount !== MI.wheelAmount(MI.WHEEL[r.wheel.seg], 100)) wheelOk = false; }
    if ((pep >= 6) !== !!r.hold) holdOk = false;
    if (r.lineTotal !== r.wins.reduce((s, w) => s + w.amount, 0) && Math.abs(r.lineTotal - r.wins.reduce((s, w) => s + w.amount, 0)) > r.wins.length) lineOk = false;
    if (r.hold) {
      holds++;
      const h = r.hold;
      // les relances : on s'arrête après 3 relances vides d'affilée (ou grille pleine et sans rien de neuf)
      let empty = 0; for (const st of h.steps) empty = st.length ? 0 : empty + 1;
      if (empty !== 3 && !h.full && h.final.some((c) => !c || (typeof c.v !== 'string' ? c.lvl < 3 : c.v !== 'major'))) holdOk = false;
      if (h.final.filter(Boolean).length < h.start.filter(Boolean).length) holdOk = false;
      if (!h.final.every((c) => !c || (c.lvl >= 0 && c.lvl <= 3))) holdOk = false;
      const sum = h.final.reduce((s, c) => s + (c ? MI.cellValue(c, 100) : 0), 0) + (h.full ? MI.JACKPOTS.grand * 100 : 0);
      if (sum !== h.amount) holdOk = false;
      if (h.full) full++;
    }
    if (r.total !== r.lineTotal + (r.wheel ? r.wheel.amount : 0) + (r.hold ? r.hold.amount : 0)) lineOk = false;
  }
  ok(wheelOk && wheels > 100, `3 roues lancent la roue, et seulement elles (${wheels} roues)`);
  ok(holdOk && holds > 100, `6 pépites lancent le garde et relance ; relances, crans et total justes (${holds} bonus, ${full} grilles pleines)`);
  ok(lineOk, 'le gain d\'un lancer = lignes + roue + garde et relance');
  // une case qui monte : pépite → lingot → coffre → filon, valeur × 1, 2, 5, 15
  ok([0, 1, 2, 3].map((lvl) => MI.cellValue({ v: 2, lvl }, 100)).join() === '200,400,1000,3000', 'crans du garde et relance : ×1, ×2, ×5, ×15');
  ok(MI.cellValue({ v: 'major', lvl: 0 }, 100) === 10000, 'une pépite Major vaut 100 × la mise');
  // taux de retour sur un million de lancers (les jackpots rendent le résultat variable)
  const s = MI.simulate(seeded(13), 1000000);
  ok(s.rtp > 0.9 && s.rtp < 1.02, `Ruée vers l'or : retour ${(s.rtp * 100).toFixed(1)} % sur un million de lancers (roue 1/${s.wheelEvery | 0}, garde et relance 1/${s.holdEvery | 0})`);
}

console.log(fails ? `${fails} échec(s) sur ${n}` : `OK : ${n} vérifications`);
process.exit(fails ? 1 : 0);
