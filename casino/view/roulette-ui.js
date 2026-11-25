// Arcadia Casino : le tapis de la roulette, en bas de l'écran quand on est assis dans les gradins (la roue tourne sur
// le grand écran). Un clic sur un numéro : plein ; sur un trait entre deux numéros : cheval ; au croisement de quatre :
// carré ; sous une colonne de trois : transversale ; sous le trait entre deux colonnes : sixain. Puis douzaines,
// colonnes (2 pour 1) et chances simples. Au clavier : R / N rouge-noir, P / I pair-impair, M / S manque-passe,
// des chiffres puis Entrée pour un plein, ← → le jeton, Retour arrière pour annuler.
import { RED, CHIPS, labelOf, betNums } from '../engine/games/roulette.js';
import { fmt } from '../engine/economy.js';

const chipTxt = (c) => (c >= 100 ? `${c / 100}€` : `${c}c`);
const cellOf = (n) => ({ c: Math.ceil(n / 3) - 1, r: 2 - ((n - 1) % 3) }); // colonne 0..11, rangée 0 (haut) à 2 (bas)

export function mountRoulette(root, { sfx, onBet, onUndo, onClear, onRepeat, onClose }) {
  let chip = CHIPS[1], digits = '', digitT = 0;
  const pct = (v) => `${v}%`;
  // zones entre les numéros : position en % de la grille des numéros (12 colonnes × 3 rangées)
  const zones = [];
  for (let n = 1; n <= 36; n++) {
    const { c, r } = cellOf(n);
    if (n <= 33) zones.push({ key: `split:${n}-${n + 3}`, x: (c + 1) / 12, y: (r + 0.5) / 3, cls: 'zv' });
    if (n % 3 !== 0) zones.push({ key: `split:${n}-${n + 1}`, x: (c + 0.5) / 12, y: r / 3, cls: 'zh' });
    if (n % 3 !== 0 && n <= 32) zones.push({ key: `corner:${n}`, x: (c + 1) / 12, y: r / 3, cls: 'zc' });
    if (n % 3 === 1) zones.push({ key: `street:${n}`, x: (c + 0.5) / 12, y: 1, cls: 'zh' });
    if (n % 3 === 1 && n <= 31) zones.push({ key: `six:${n}`, x: (c + 1) / 12, y: 1, cls: 'zc' });
  }
  const nums = [];
  for (let n = 1; n <= 36; n++) { const { c, r } = cellOf(n); nums.push(`<button class="rn ${RED.has(n) ? 'red' : 'blk'}" data-k="n:${n}" style="grid-column:${c + 1};grid-row:${r + 1}">${n}</button>`); }

  root.innerHTML = `
  <div class="rl-bar">
    <div class="sb-head"><b>Roulette</b><span class="rl-phase" aria-live="polite"></span><span class="slot-msg rl-msg"></span>
      <button class="ghost" data-act="undo" title="Retour arrière">↶ Annuler</button><button class="ghost" data-act="clear">Effacer</button>
      <button class="ghost" data-act="repeat" title="Entrée">↻ Rejouer</button><button class="x" data-act="close" aria-label="Se lever (Échap)">✕</button></div>
    <div class="rl-table">
      <button class="rn zero" data-k="n:0">0</button>
      <div class="rl-nums">${nums.join('')}${zones.map((z) => `<button class="rz ${z.cls}" data-k="${z.key}" title="${labelOf(z.key)}" style="left:${pct(z.x * 100)};top:${pct(z.y * 100)}"></button>`).join('')}</div>
      <div class="rl-cols">${[3, 2, 1].map((k) => `<button class="rn out" data-k="col:${k}">2:1</button>`).join('')}</div>
      <div class="rl-doz">${[1, 2, 3].map((k) => `<button class="rn out" data-k="dozen:${k}">${['1re', '2e', '3e'][k - 1]} 12</button>`).join('')}</div>
      <div class="rl-even">${[['low', '1-18'], ['even', 'Pair'], ['red', '◆'], ['black', '◆'], ['odd', 'Impair'], ['high', '19-36']].map(([k, t]) => `<button class="rn out ${k === 'red' ? 'red' : k === 'black' ? 'blk' : ''}" data-k="${k}">${t}</button>`).join('')}</div>
    </div>
    <div class="slot-ctl">
      <div class="ctl-group"><span>Jeton <small>← →</small></span><div class="bets" role="radiogroup" aria-label="Valeur du jeton">${CHIPS.map((c) => `<button role="radio" data-chip="${c}">${fmt(c)}</button>`).join('')}</div></div>
      <div class="ctl-total"><span>Tes mises</span><b data-total>0,00 €</b></div>
      <div class="ctl-total"><span>Dernier numéro</span><b data-last>—</b></div>
    </div>
  </div>`;

  const $ = (s) => root.querySelector(s);
  const els = new Map([...root.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, e]));

  function render(st) {
    for (const b of root.querySelectorAll('[data-chip]')) b.setAttribute('aria-checked', +b.dataset.chip === chip);
    const open = st.phase === 'bets';
    root.classList.toggle('closed', !open);
    const left = Math.max(0, Math.ceil((st.endsAt - Date.now()) / 1000));
    $('.rl-phase').textContent = open ? `Faites vos jeux · ${left} s` : st.phase === 'spin' ? 'Rien ne va plus' : 'Résultat';
    $('[data-total]').textContent = fmt(st.total);
    $('[data-last]').innerHTML = st.last == null ? '—' : `<i class="dot ${st.last === 0 ? 'grn' : RED.has(st.last) ? 'red' : 'blk'}"></i>${st.last}`;
    if (st.msg != null) $('.rl-msg').innerHTML = st.msg;
    for (const [k, e] of els) {
      const amt = st.bets.get(k) || 0;
      let c = e.querySelector('.chip');
      if (!amt) { if (c) c.remove(); } else { if (!c) { c = document.createElement('i'); c.className = 'chip'; e.appendChild(c); } c.textContent = chipTxt(amt); }
      e.classList.toggle('win', st.last != null && st.phase === 'result' && betNums(k).includes(st.last));
    }
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k) onBet(b.dataset.k, chip);
    else if (b.dataset.chip) { chip = +b.dataset.chip; sfx.play('ui'); onBet(null); }
    else if (b.dataset.act === 'undo') onUndo();
    else if (b.dataset.act === 'clear') onClear();
    else if (b.dataset.act === 'repeat') onRepeat();
    else if (b.dataset.act === 'close') onClose();
  });

  const QUICK = { KeyR: 'red', KeyN: 'black', KeyP: 'even', KeyI: 'odd', KeyM: 'low', KeyS: 'high' };
  return {
    render,
    key(code) {
      if (QUICK[code]) { onBet(QUICK[code], chip); return true; }
      if (/^(Digit|Numpad)\d$/.test(code)) {
        digits = (Date.now() - digitT < 1500 ? digits : '') + code.slice(-1); digitT = Date.now();
        if (digits.length > 2) digits = code.slice(-1);
        $('.rl-msg').textContent = +digits <= 36 ? `Plein ${+digits} ? Entrée pour miser` : 'Numéro de 0 à 36';
        return true;
      }
      if (code === 'Enter' || code === 'NumpadEnter') {
        if (digits && Date.now() - digitT < 4000 && +digits <= 36) { onBet(`n:${+digits}`, chip); digits = ''; } else onRepeat();
        return true;
      }
      if (code === 'Backspace') { onUndo(); return true; }
      const i = CHIPS.indexOf(chip);
      if (code === 'ArrowRight') { chip = CHIPS[Math.min(CHIPS.length - 1, i + 1)]; sfx.play('ui'); onBet(null); return true; }
      if (code === 'ArrowLeft') { chip = CHIPS[Math.max(0, i - 1)]; sfx.play('ui'); onBet(null); return true; }
      return false;
    },
    dispose() { root.innerHTML = ''; root.classList.remove('closed'); },
  };
}
