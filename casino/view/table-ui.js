// Arcadia Casino : la barre de commandes d'une table de cartes (blackjack, Hold'em), en bas de l'écran quand on est
// assis ; les cartes sont distribuées en 3D sur le tapis. Un choix de jeton (la mise), des boutons d'action avec leur
// touche, un message, et un encadré d'aide (table des gains) qui s'ouvre à la demande.
import { fmt } from '../engine/economy.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// actions : [{ id, label, key (code clavier), hint (texte de la touche) }]
export function mountTable(root, { title, chips, chip: chip0, actions, help, sfx, onAction, onClose }) {
  let chip = chips.includes(chip0) ? chip0 : chips[1];
  let enabled = new Set(), chipLocked = false;
  root.innerHTML = `
  <aside class="paytable" hidden><h3>Règles <button class="x" data-help aria-label="Fermer l'aide">✕</button></h3>${help}</aside>
  <div class="slot-bar tb-bar">
    <div class="sb-head"><b>${esc(title)}</b><span class="slot-msg" aria-live="polite"></span>
      <button class="ghost" data-help>📜 Règles</button><button class="x" data-close aria-label="Se lever (Échap)">✕</button></div>
    <div class="tb-hands"></div>
    <div class="slot-ctl">
      <div class="ctl-group"><span>Mise <small>← →</small></span>
        <div class="bets" role="radiogroup" aria-label="Mise">${chips.map((c) => `<button role="radio" data-chip="${c}">${fmt(c)}</button>`).join('')}</div></div>
      <div class="tb-acts">${actions.map((a) => `<button class="spin tb-act" data-a="${a.id}">${esc(a.label)}<small>${esc(a.hint)}</small></button>`).join('')}</div>
    </div>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const pay = $('.paytable');

  function paint() {
    for (const b of root.querySelectorAll('[data-chip]')) { b.setAttribute('aria-checked', +b.dataset.chip === chip); b.disabled = chipLocked; }
    for (const b of root.querySelectorAll('[data-a]')) { const on = enabled.has(b.dataset.a); b.disabled = !on; b.hidden = !on && b.dataset.a !== actions[0].id; }
  }
  // msg : message (HTML) ; hands : lignes de l'état de la donne (HTML) ; enabled : actions possibles ; lock : mise figée
  function set({ msg, hands, enabled: en, lock }) {
    if (msg != null) $('.slot-msg').innerHTML = msg;
    if (hands != null) $('.tb-hands').innerHTML = hands;
    if (en) enabled = new Set(en);
    if (lock != null) chipLocked = lock;
    paint();
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.chip && !chipLocked) { chip = +b.dataset.chip; sfx.play('ui'); paint(); }
    else if (b.dataset.a && enabled.has(b.dataset.a)) onAction(b.dataset.a);
    else if (b.hasAttribute('data-help')) { pay.hidden = !pay.hidden; sfx.play('ui'); }
    else if (b.hasAttribute('data-close')) onClose();
  });
  paint();
  return {
    get chip() { return chip; },
    set,
    key(code) {
      // plusieurs actions peuvent partager une touche (Espace : distribuer puis tirer) : celle qui est possible passe devant
      const hits = actions.filter((x) => x.key === code), a = hits.find((x) => enabled.has(x.id)) || hits[0];
      if (a) { if (enabled.has(a.id)) onAction(a.id); return true; }
      const i = chips.indexOf(chip);
      if ((code === 'ArrowRight' || code === 'ArrowLeft') && !chipLocked) { chip = chips[Math.max(0, Math.min(chips.length - 1, i + (code === 'ArrowRight' ? 1 : -1)))]; sfx.play('ui'); paint(); return true; }
      if (code === 'KeyG') { pay.hidden = !pay.hidden; return true; }
      return false;
    },
    dispose() { root.innerHTML = ''; },
  };
}
