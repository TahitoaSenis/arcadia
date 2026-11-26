// Arcadia Casino : la barre de la borne « Ruée vers l'or » (tout le jeu, bonus compris, se joue sur l'écran de la borne).
// Une mise par lancer, la table des gains et les règles des bonus à la demande.
import { BETS, PAYS, JACKPOTS, JP_NAME } from '../engine/games/mine.js';
import { fmt } from '../engine/economy.js';

const NAMES = { wild: 'Joker (WILD)', mineur: 'Mineur', chariot: 'Chariot', lanterne: 'Lampe', dynamite: 'Dynamite', A: 'As', K: 'Roi', Q: 'Dame', J: 'Valet' };

export function mountMine(root, { title, sfx, capital, onSpin, onClose, onBet, bet: bet0 }) {
  let bet = BETS.includes(bet0) ? bet0 : BETS[2], busy = false, onSpinEnd = null;
  const rows = Object.keys(NAMES).map((k) => `<tr><td>${NAMES[k]}</td>${PAYS[k].map((x) => `<td>× ${x}</td>`).join('')}</tr>`).join('');
  root.innerHTML = `
  <aside class="paytable" hidden>
    <h3>Règles <button class="x" data-pay aria-label="Fermer les règles">✕</button></h3>
    <p><b>Roue bonus</b> : 3 symboles roue (rouleaux 2, 3 et 4) lancent la roue : de 5 à 50 fois la mise, ou un jackpot.</p>
    <p><b>Garde et relance</b> : 6 pépites ou plus. Elles restent en place et tu as 3 relances. Une pépite qui tombe sur une case vide s'ajoute ; une pépite qui retombe sur une case prise la fait monter : pépite ×1, lingot ×2, coffre ×5, filon ×15. Chaque arrivée remet les relances à 3. Les 15 cases remplies : <b>GRAND</b> en plus.</p>
    <p>Jackpots : ${Object.keys(JACKPOTS).map((k) => `${JP_NAME[k]} ${JACKPOTS[k]} × la mise`).join(' · ')}.</p>
    <table><thead><tr><th>50 lignes</th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>${rows}</tbody></table>
    <p>Gains des lignes en multiples de la mise ÷ 50, depuis le rouleau de gauche ; le joker remplace tout sauf la roue et la pépite.</p>
    <p class="rtp">Retour au joueur : environ 96 % (mesuré sur un million de lancers).</p>
  </aside>
  <div class="slot-bar mine-bar">
    <div class="sb-head"><b>Ruée vers l'or</b> <small>${title || ''}</small><span class="slot-msg" aria-live="polite">Choisis ta mise et lance !</span>
      <button class="ghost" data-pay>📜 Règles</button><button class="x" data-close aria-label="Se lever (Échap)">✕</button></div>
    <div class="slot-ctl">
      <div class="ctl-group"><span>Mise par lancer <small>← →</small></span>
        <div class="bets" role="radiogroup" aria-label="Mise">${BETS.map((b) => `<button role="radio" data-bet="${b}">${fmt(b)}</button>`).join('')}</div></div>
      <button class="spin" data-spin>LANCER <small>Espace</small></button>
    </div>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const msg = $('.slot-msg'), pay = $('.paytable');
  function refresh() {
    for (const b of root.querySelectorAll('[data-bet]')) { b.setAttribute('aria-checked', +b.dataset.bet === bet); b.disabled = busy; }
    $('[data-spin]').disabled = busy || bet > capital();
  }
  function setBet(v) { if (busy || !BETS.includes(v)) return; bet = v; sfx.play('ui'); refresh(); onBet && onBet(bet); }
  function spin() {
    if (busy) return;
    if (bet > capital()) { sfx.play('deny'); msg.textContent = 'Pas assez pour cette mise.'; return; }
    if (!onSpin(bet)) { sfx.play('deny'); return; }
    busy = true; refresh(); root.classList.remove('won', 'bigwon');
    msg.textContent = 'Ça tourne…'; sfx.play('lever');
  }
  function finish(res) {
    busy = false;
    const big = res.total >= res.bet * 20;
    if (res.total > 0) {
      root.classList.add(big ? 'bigwon' : 'won');
      const what = [res.wheel && 'roue bonus', res.hold && 'garde et relance'].filter(Boolean).join(' + ');
      msg.innerHTML = `${big ? '<b>GROS GAIN !</b> ' : ''}Gagné <b>${fmt(res.total)}</b>${what ? ` <small>· ${what}</small>` : ''}`;
    } else msg.textContent = 'Perdu… on retente ?';
    refresh();
    onSpinEnd && onSpinEnd(res);
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.bet) setBet(+b.dataset.bet);
    else if (b.hasAttribute('data-spin')) spin();
    else if (b.hasAttribute('data-pay')) { pay.hidden = !pay.hidden; sfx.play('ui'); }
    else if (b.hasAttribute('data-close')) onClose();
  });
  refresh(); onBet && onBet(bet);
  const i = () => BETS.indexOf(bet);
  return {
    get busy() { return busy; },
    get bet() { return bet; },
    onEnd(fn) { onSpinEnd = fn; },
    finish, refresh,
    key(code) {
      if (code === 'Space' || code === 'Enter') { spin(); return true; }
      if (code === 'ArrowRight' || code === 'ArrowUp') { setBet(BETS[Math.min(BETS.length - 1, i() + 1)]); return true; }
      if (code === 'ArrowLeft' || code === 'ArrowDown') { setBet(BETS[Math.max(0, i() - 1)]); return true; }
      if (code === 'KeyG') { pay.hidden = !pay.hidden; return true; }
      return false;
    },
    dispose() { root.innerHTML = ''; root.classList.remove('won', 'bigwon'); },
  };
}
