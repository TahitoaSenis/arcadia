// Arcadia Casino : une partie de Casino Hold'em à la table (le moteur est dans engine/games/holdem.js).
// L'ante est débité à la donne, la mise de suivi (2 × l'ante) quand on suit ; le gain est crédité dès que la donne
// est jouée, le solde affiché attendant que turn, river et cartes de la banque soient retournées.
import * as HO from '../engine/games/holdem.js';
import { cardText } from '../engine/cards.js';
import { mountTable } from '../view/table-ui.js';

const ACTIONS = [
  { id: 'deal', label: 'Distribuer', key: 'Space', hint: 'Espace' },
  { id: 'call', label: 'Suivre (2 × ante)', key: 'Space', hint: 'Espace' },
  { id: 'fold', label: 'Se coucher', key: 'KeyF', hint: 'F' },
];
const HELP = `<p>Tu poses l'<b>ante</b>. Tu reçois 2 cartes, la banque 2 cartes cachées, et 3 cartes communes sont retournées (le flop).</p>
<p><b>Suivre</b> : tu mises 2 × l'ante, puis 2 cartes communes de plus. <b>Se coucher</b> : tu perds l'ante.</p>
<p>Meilleure main de 5 cartes parmi tes 2 et les 5 communes. La banque doit avoir <b>une paire de 4 ou mieux</b> pour se qualifier : sinon l'ante est payé selon la table et le suivi rendu.</p>
<table><thead><tr><th></th><th>Ante</th></tr></thead><tbody>
<tr><td>Quinte flush royale</td><td>100 pour 1</td></tr><tr><td>Quinte flush</td><td>20 pour 1</td></tr><tr><td>Carré</td><td>10 pour 1</td></tr>
<tr><td>Full</td><td>3 pour 1</td></tr><tr><td>Couleur</td><td>2 pour 1</td></tr><tr><td>Suite ou moins</td><td>1 pour 1</td></tr></tbody></table>
<p>Le suivi paie 1 pour 1 quand tu bats une banque qualifiée.</p>
<p class="rtp">Retour au joueur : environ 95 % des sommes misées.</p>`;
const OUT = { noqual: 'la banque ne se qualifie pas', win: 'tu bats la banque', push: 'égalité', lose: 'la banque gagne', fold: 'couché' };

export function playHoldem(ctx) {
  let g = null, staked = 0, busy = false;
  const ui = mountTable(ctx.root, { title: "Casino Hold'em", chips: HO.CHIPS, chip: ctx.chip, actions: ACTIONS, help: HELP, sfx: ctx.sfx, onAction: act, onClose: ctx.onClose });

  function hands() {
    if (!g) return '';
    const done = g.phase === 'over';
    const board = g.board.slice(0, done ? 5 : 3).map(cardText).join(' ');
    return `<div class="tb-line">Banque : ${done ? `${g.dealer.map(cardText).join(' ')} <small>(${g.bank.name}${g.qualifies ? '' : ', pas qualifiée'})</small>` : '🂠 🂠'}</div>`
      + `<div class="tb-line">Tapis : ${board}</div>`
      + `<div class="tb-line">Toi : ${g.player.map(cardText).join(' ')}${done ? ` <small>(${g.mine.name})</small>` : ` <small>(${HO.best([...g.player, ...g.board.slice(0, 3)]).name})</small>`}</div>`;
  }
  function refresh(msg) {
    ui.set({ msg, hands: hands(), enabled: busy ? [] : g && g.phase === 'decide' ? ['call', 'fold'] : ['deal'], lock: !!(g && g.phase === 'decide') });
  }
  function show(events, then) {
    busy = true; refresh();
    const wait = ctx.table(events);
    setTimeout(() => { busy = false; then && then(); refresh(); }, wait + 80);
  }
  function act(a) {
    if (busy) return;
    if (a === 'deal') {
      const ante = ui.chip;
      if (!ctx.bank.can(ante)) { ctx.sfx.play('deny'); return refresh('Pas assez pour cet ante.'); }
      ctx.bank.wager(ante, 'holdem'); staked = ante;
      g = HO.deal(ante, ctx.randInt);
      ctx.sfx.play('coin');
      return show([{ k: 'clear' }, { k: 'bet', a: ante }, ...g.events], () => refresh(`Suivre pour ${ctx.fmt(ante * 2)}, ou se coucher ?`));
    }
    if (a === 'call' && !ctx.bank.can(g.ante * 2)) { ctx.sfx.play('deny'); return refresh('Pas assez pour suivre : tu peux te coucher.'); }
    if (a === 'call') { ctx.bank.wager(g.ante * 2, 'holdem'); staked += g.ante * 2; }
    HO.act(g, a);
    if (g.back) ctx.bank.credit(g.back, 'holdem', staked);
    ctx.bank.hold(g.back);
    ctx.sfx.play('ui');
    show(a === 'call' ? [{ k: 'bet', a: staked }, ...g.events] : g.events, () => {
      ctx.bank.show();
      const net = g.back - staked;
      ctx.sfx.play(net > 0 ? (g.mine.rank[0] >= 6 ? 'big' : 'win') : net === 0 ? 'coin' : 'deny');
      refresh(`${OUT[g.out][0].toUpperCase()}${OUT[g.out].slice(1)} : ${net > 0 ? `tu récupères <b>${ctx.fmt(g.back)}</b> (+${ctx.fmt(net)})` : net === 0 ? 'mise rendue' : `perdu (${ctx.fmt(-net)})`}.`);
    });
  }
  refresh("Choisis ton ante et distribue.");
  return {
    key: (code) => ui.key(code),
    // se lever en pleine donne : on se couche (l'ante est perdu)
    close() {
      if (g && g.phase === 'decide') { HO.act(g, 'fold'); ctx.bank.show(); ctx.table(g.events); }
      ui.dispose();
    },
  };
}
