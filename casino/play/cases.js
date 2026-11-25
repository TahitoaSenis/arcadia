// Arcadia Casino : la borne des caisses. On choisit une caisse, on l'ouvre : un carrousel de lots défile, ralentit et
// s'arrête sur le lot tiré (le tirage est fait avant, par engine/games/cases.js ; le carrousel n'est que du spectacle).
// Le prix est débité et le lot crédité tout de suite ; le solde affiché attend l'arrêt du carrousel.
// Chaque caisse affiche la chance de chaque lot et son taux de retour.
import * as CA from '../engine/games/cases.js';

const WIN_AT = 52, STRIP = 60, DUR = 5600;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function playCases(ctx) {
  const ids = Object.keys(CA.CASES);
  let current = ids.includes(ctx.caseId) ? ctx.caseId : ids[0], busy = false, raf = 0;
  const root = ctx.root;
  const pct = (x) => (x * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  const itemHtml = (it) => `<div class="cs-item" style="--rc:${CA.RARITY[it.rarity].color}"><span>${it.icon}</span><b>${ctx.fmt(it.value)}</b><small>${esc(it.name)}</small></div>`;

  root.innerHTML = `
  <div class="slot-bar cs-bar">
    <div class="sb-head"><b>Caisses</b><span class="slot-msg" aria-live="polite"></span><button class="x" data-close aria-label="Se lever (Échap)">✕</button></div>
    <div class="cs-tabs">${ids.map((id, i) => `<button data-case="${id}" style="--rc:${CA.CASES[id].color}"><b>${esc(CA.CASES[id].name)}</b><small>${ctx.fmt(CA.CASES[id].price)} · touche ${i + 1}</small></button>`).join('')}</div>
    <div class="cs-window"><div class="cs-strip"></div><i class="cs-mark"></i></div>
    <div class="cs-foot"><div class="cs-odds"></div><button class="spin" data-open>OUVRIR<small>Espace</small></button></div>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const strip = $('.cs-strip'), msg = $('.slot-msg');

  function paint() {
    const c = CA.CASES[current];
    for (const b of root.querySelectorAll('[data-case]')) { b.setAttribute('aria-pressed', b.dataset.case === current); b.disabled = busy; }
    $('[data-open]').disabled = busy || !ctx.bank.can(c.price);
    $('[data-open]').firstChild.textContent = `OUVRIR · ${ctx.fmt(c.price)}`;
    $('.cs-odds').innerHTML = `<table>${c.items.map((it) => `<tr style="--rc:${CA.RARITY[it.rarity].color}"><td><i></i>${it.icon} ${esc(it.name)}</td><td>${ctx.fmt(it.value)}</td><td>${pct(CA.chance(c, it))} %</td></tr>`).join('')}</table>`
      + `<p>Taux de retour : <b>${pct(CA.rtp(c))} %</b> · ${CA.RARITY.or.name} et ${CA.RARITY.rouge.name} : annoncés à tout le salon</p>`;
  }
  // bande au repos : quelques lots de la caisse, pour qu'on voie ce qu'elle contient
  function idle() {
    const c = CA.CASES[current];
    strip.style.transform = 'translateX(0)';
    strip.innerHTML = Array.from({ length: 12 }, (_, i) => itemHtml(c.items[(i * 5) % c.items.length])).join('');
  }
  // lot au hasard pour décorer la bande (le vrai tirage est déjà fait)
  const filler = (c) => { let x = Math.random() * c.items.reduce((a, it) => a + it.weight, 0); for (const it of c.items) { x -= it.weight; if (x < 0) return it; } return c.items[0]; };

  function openCase() {
    if (busy) return;
    const c = CA.CASES[current];
    if (!ctx.bank.can(c.price)) { ctx.sfx.play('deny'); msg.textContent = 'Pas assez pour cette caisse.'; return; }
    ctx.bank.wager(c.price, 'cases');
    const k = CA.open(c, ctx.randInt), it = c.items[k];
    ctx.bank.credit(it.value, 'cases', c.price);
    ctx.bank.hold(it.value);
    busy = true; paint();
    msg.textContent = 'Ça tourne…';
    ctx.sfx.play('lever');
    const items = Array.from({ length: STRIP }, (_, i) => (i === WIN_AT ? it : filler(c)));
    strip.innerHTML = items.map(itemHtml).join('');
    const win = $('.cs-window').clientWidth;
    // arrêt quelque part sur le lot gagnant (pas toujours pile au milieu : un peu de suspense)
    // positions mesurées (la taille des lots change sur petit écran)
    const target = strip.children[WIN_AT], step = strip.children[1].offsetLeft - strip.children[0].offsetLeft, x0 = strip.children[0].offsetLeft;
    const end = target.offsetLeft + target.offsetWidth / 2 - win / 2 + (Math.random() - 0.5) * (target.offsetWidth - 24);
    const t0 = performance.now();
    let last = -1;
    const frame = (now) => {
      const t = Math.min(1, (now - t0) / DUR), x = end * (1 - Math.pow(1 - t, 4));
      strip.style.transform = `translateX(${-x}px)`;
      const idx = Math.floor((x + win / 2 - x0) / step);
      if (idx !== last) { last = idx; ctx.sfx.play('tick'); }
      if (t < 1) { raf = requestAnimationFrame(frame); return; }
      busy = false;
      strip.children[WIN_AT].classList.add('won');
      ctx.bank.show();
      const r = CA.RARITY[it.rarity], net = it.value - c.price;
      msg.innerHTML = `<span style="color:${r.color}">${r.name}</span> : ${it.icon} <b>${esc(it.name)}</b>, ${ctx.fmt(it.value)} (${net >= 0 ? '+' : '−'}${ctx.fmt(Math.abs(net))})`;
      ctx.sfx.play(it.rarity === 'or' || it.rarity === 'rouge' ? 'big' : net > 0 ? 'win' : 'coin');
      if (it.rarity === 'or' || it.rarity === 'rouge') ctx.announce(c, it);
      paint();
    };
    raf = requestAnimationFrame(frame);
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.case && !busy) { current = b.dataset.case; ctx.sfx.play('ui'); paint(); idle(); }
    else if (b.hasAttribute('data-open')) openCase();
    else if (b.hasAttribute('data-close')) ctx.onClose();
  });
  paint(); idle();
  msg.textContent = 'Choisis une caisse et ouvre-la.';
  return {
    get caseId() { return current; },
    key(code) {
      if (code === 'Space' || code === 'Enter') { openCase(); return true; }
      const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[code];
      if (n != null && !busy) { current = ids[n]; ctx.sfx.play('ui'); paint(); idle(); return true; }
      return false;
    },
    // se lever pendant que ça tourne : le lot est déjà crédité, on montre juste le solde
    close() { cancelAnimationFrame(raf); if (busy) ctx.bank.show(); root.innerHTML = ''; },
  };
}
