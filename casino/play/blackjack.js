// Arcadia Casino : une partie de blackjack à la table (le moteur est dans engine/games/blackjack.js).
// Les mises sont débitées au moment où on les pose (donne, doubler, séparer, assurance) ; ce que rapporte la donne est
// crédité dès qu'elle est jouée, mais le solde affiché attend que les cartes soient posées sur le tapis.
import * as BJ from '../engine/games/blackjack.js';
import { cardText } from '../engine/cards.js';
import { mountTable } from '../view/table-ui.js';

const OUT = { blackjack: 'Blackjack !', win: 'gagné', push: 'égalité', lose: 'perdu', bust: 'sauté' };
const ACTIONS = [
  { id: 'deal', label: 'Distribuer', key: 'Space', hint: 'Espace' },
  { id: 'hit', label: 'Tirer', key: 'Space', hint: 'Espace' },
  { id: 'stand', label: 'Rester', key: 'Enter', hint: 'Entrée' },
  { id: 'double', label: 'Doubler', key: 'KeyD', hint: 'D' },
  { id: 'split', label: 'Séparer', key: 'KeyS', hint: 'S' },
  { id: 'insure', label: 'Assurance', key: 'KeyA', hint: 'A' },
  { id: 'noinsure', label: 'Pas d\'assurance', key: 'KeyN', hint: 'N' },
];
const HELP = `<p>Approche-toi de 21 sans le dépasser. Les figures valent 10, l'as 1 ou 11.</p>
<p><b>Blackjack</b> (as + figure ou 10 d'entrée) : payé <b>3 pour 2</b>. Main gagnante : 1 pour 1. Égalité : mise rendue.</p>
<p>La banque tire jusqu'à 17 et <b>reste sur 17</b>. Sabot de 6 jeux.</p>
<p><b>Doubler</b> : la mise double, une seule carte de plus. <b>Séparer</b> deux cartes de même rang : deux mains (une fois). <b>Assurance</b> quand la banque montre un as : moitié de la mise, payée 2 pour 1 si elle a blackjack.</p>
<p class="rtp">Retour au joueur : environ 99 % avec une bonne stratégie.</p>`;

export function playBlackjack(ctx) {
  let shoe = null, g = null, staked = 0, busy = false;
  const ui = mountTable(ctx.root, { title: 'Blackjack', chips: BJ.CHIPS, chip: ctx.chip, actions: ACTIONS, help: HELP, sfx: ctx.sfx, onAction: act, onClose: ctx.onClose });

  const val = (cards) => { const v = BJ.handValue(cards); return v.soft && v.total < 21 ? `${v.total - 10}/${v.total}` : String(v.total); };
  function hands() {
    if (!g) return '';
    const hidden = g.phase !== 'over';
    const dealer = hidden ? `${cardText(g.dealer[0])} 🂠 <small>(${BJ.cardValue(g.dealer[0])})</small>` : `${g.dealer.map(cardText).join(' ')} <small>(${val(g.dealer)})</small>`;
    const mine = g.hands.map((h, i) => `<span class="${i === g.active && g.phase === 'play' ? 'cur' : ''}">${g.hands.length > 1 ? `Main ${i + 1} : ` : 'Toi : '}${h.cards.map(cardText).join(' ')} <small>(${val(h.cards)})</small>${h.doubled ? ' ×2' : ''}${g.results ? ` · <b>${OUT[g.results[i].out]}</b>` : ''}</span>`).join('');
    return `<div class="tb-line">Banque : ${dealer}</div><div class="tb-line">${mine}</div>`;
  }
  function refresh(msg) {
    const en = busy ? [] : g && g.phase !== 'over' ? BJ.actions(g) : ['deal'];
    ui.set({ msg, hands: hands(), enabled: en, lock: !!(g && g.phase !== 'over') });
  }
  function show(events, then) {
    busy = true; refresh();
    const wait = ctx.table(events);
    setTimeout(() => { busy = false; then && then(); refresh(); }, wait + 80);
  }
  function over() {
    const back = g.back;
    if (back) ctx.bank.credit(back, 'blackjack', staked);
    ctx.bank.hold(back);
    show(g.events, () => {
      ctx.bank.show();
      const net = back - staked;
      ctx.sfx.play(net > 0 ? (g.results.some((r) => r.out === 'blackjack') ? 'big' : 'win') : net === 0 ? 'coin' : 'deny');
      refresh(net > 0 ? `Gagné : tu récupères <b>${ctx.fmt(back)}</b> (+${ctx.fmt(net)})` : net === 0 ? 'Égalité : mise rendue.' : `Perdu (${ctx.fmt(-net)}).${g.insuranceBack ? ' L\'assurance a payé.' : ''}`);
    });
  }
  function act(a) {
    if (busy) return;
    if (a === 'deal') {
      const bet = ui.chip;
      if (!ctx.bank.can(bet)) { ctx.sfx.play('deny'); return refresh('Pas assez pour cette mise.'); }
      ctx.bank.wager(bet, 'blackjack'); staked = bet;
      g = BJ.deal(shoe, bet, ctx.randInt); shoe = g.shoe;
      const evs = [{ k: 'clear' }, { k: 'bet', a: bet }, ...g.events];
      if (g.reshuffled) ctx.hud.toast('Le croupier bat un nouveau sabot.', 2);
      ctx.sfx.play('coin');
      if (g.phase === 'over') { g.events = evs; return over(); }
      return show(evs, () => refresh(g.phase === 'insurance' ? 'La banque montre un as : assurance ?' : 'Tirer ou rester ?'));
    }
    const cost = BJ.costOf(g, a);
    if (cost && !ctx.bank.can(cost)) { ctx.sfx.play('deny'); return refresh('Pas assez pour ça.'); }
    if (cost) { ctx.bank.wager(cost, 'blackjack'); staked += cost; }
    BJ.act(g, a);
    ctx.sfx.play('ui');
    if (cost && a !== 'insure') g.events.unshift({ k: 'bet', a: staked });
    if (g.phase === 'over') return over();
    show(g.events, () => refresh(g.hands.length > 1 ? `Main ${g.active + 1} : tirer ou rester ?` : 'Tirer ou rester ?'));
  }
  refresh('Choisis ta mise et distribue.');
  return {
    key: (code) => ui.key(code),
    // se lever en pleine donne : les mains restantes s'arrêtent là (rester), la donne est réglée
    close() {
      if (g && g.phase !== 'over') {
        while (g.phase !== 'over') BJ.act(g, g.phase === 'insurance' ? 'noinsure' : 'stand');
        if (g.back) ctx.bank.credit(g.back, 'blackjack', staked);
        ctx.bank.show();
        ctx.table(g.events);
      }
      ui.dispose();
    },
  };
}
