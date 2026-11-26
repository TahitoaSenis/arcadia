// Arcadia Casino : l'écran vertical de la borne « Ruée vers l'or ». Il rejoue un lancer tiré par engine/games/mine.js,
// comme une vraie machine : rouleaux flous qui ralentissent et rebondissent à l'arrêt, suspense quand le bonus est
// presque là, symboles gagnants qui pulsent, lignes une à une, roue bonus, garde et relance (pépites qui tombent,
// crans qui montent), puis BIG / MEGA / EPIC WIN avec pluie de pièces et compteur qui défile. Le même script est
// rejoué chez tous les joueurs. Symboles dessinés une fois au canvas (aucune image externe).
import { MACHINE, WHEEL, JACKPOTS, JP_NAME, LEVELS, wheelAmount } from '../engine/games/mine.js';
import { fmt } from '../engine/economy.js';

export const SCREEN_W = 540, SCREEN_H = 942;
const TAU = Math.PI * 2;
const REEL_X = 18, REEL_Y = 482, CELL_W = 100.8, CELL_H = 118; // rouleaux en bas de l'écran, la roue en éventail au-dessus
const BASE_DUR = [0.75, 1.0, 1.25, 1.5, 1.75], FILL = [12, 16, 20, 24, 28], TEASE = 1.4;
const LV_COLOR = ['#e8b84a', '#f5d36b', '#c98a2c', '#fff1b0'];
const JP_COLOR = { mini: '#5dd6ff', minor: '#5dff9a', major: '#ff6bd5', grand: '#ffd34d' };
export const TIERS = [[50, 'EPIC WIN'], [25, 'MEGA WIN'], [10, 'BIG WIN']];
export const tierOf = (res) => { const x = res.total / res.bet; const t = TIERS.find(([m]) => x >= m); return t ? t[1] : null; };

// ---------------------------------------------------------------- symboles dessinés (une fois, puis copiés)
const SPR = 200, sprites = {};
function grad(g, y0, y1, stops) { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function badge(g, c1, c2) {
  g.fillStyle = grad(g, -80, 80, [[0, c1], [1, c2]]); g.beginPath(); g.arc(0, 0, 82, 0, TAU); g.fill();
  g.lineWidth = 7; g.strokeStyle = grad(g, -80, 80, [[0, '#fff1b0'], [0.5, '#c98a2c'], [1, '#6a3d0c']]); g.stroke();
}
const DRAW = {
  mineur(g) {
    badge(g, '#4a2a12', '#1c0e06');
    g.fillStyle = '#f2c9a0'; g.beginPath(); g.ellipse(0, 18, 46, 50, 0, 0, TAU); g.fill();
    g.fillStyle = '#2a1608'; g.beginPath(); g.arc(-16, 14, 6, 0, TAU); g.arc(16, 14, 6, 0, TAU); g.fill();
    g.fillStyle = '#6b3a1a'; g.beginPath(); g.ellipse(0, 40, 30, 10, 0, 0, TAU); g.fill();
    g.fillStyle = grad(g, -70, -10, [[0, '#ffe36b'], [1, '#d99a12']]);
    g.beginPath(); g.ellipse(0, -14, 58, 50, 0, Math.PI, TAU); g.fill(); g.fillRect(-64, -16, 128, 12);
    g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(0, -40, 14, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,240,170,.35)'; g.beginPath(); g.moveTo(0, -40); g.lineTo(-60, -95); g.lineTo(60, -95); g.closePath(); g.fill();
  },
  chariot(g) {
    badge(g, '#3a3a44', '#15151b');
    g.fillStyle = '#c99a2c';
    for (const [x, y, r] of [[-30, -28, 20], [0, -40, 24], [28, -26, 20], [-10, -20, 16], [16, -18, 15]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.fillStyle = grad(g, -20, 40, [[0, '#9aa0aa'], [1, '#4a4e58']]);
    g.beginPath(); g.moveTo(-62, -18); g.lineTo(62, -18); g.lineTo(48, 40); g.lineTo(-48, 40); g.closePath(); g.fill();
    g.strokeStyle = '#2a2c33'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#d8dce4'; for (const x of [-40, -14, 14, 40]) { g.beginPath(); g.arc(x, -6, 4, 0, TAU); g.fill(); }
    g.fillStyle = '#1a1a1f'; for (const x of [-30, 30]) { g.beginPath(); g.arc(x, 50, 15, 0, TAU); g.fill(); }
    g.fillStyle = '#8a8e98'; for (const x of [-30, 30]) { g.beginPath(); g.arc(x, 50, 6, 0, TAU); g.fill(); }
  },
  lanterne(g) {
    badge(g, '#26324a', '#0c121e');
    const glow = g.createRadialGradient(0, 8, 4, 0, 8, 70); glow.addColorStop(0, 'rgba(255,210,110,.9)'); glow.addColorStop(1, 'rgba(255,210,110,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(0, 8, 70, 0, TAU); g.fill();
    g.strokeStyle = '#2a1a0c'; g.lineWidth = 6; g.beginPath(); g.arc(0, -56, 18, Math.PI, TAU); g.stroke();
    g.fillStyle = '#6a3d14'; g.fillRect(-34, -56, 68, 14); g.fillRect(-38, 46, 76, 16);
    g.fillStyle = 'rgba(255,240,190,.55)'; g.fillRect(-28, -42, 56, 88);
    g.fillStyle = '#ffb02e'; g.beginPath(); g.ellipse(0, 10, 10, 22, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff3c4'; g.beginPath(); g.ellipse(0, 14, 5, 12, 0, 0, TAU); g.fill();
    g.strokeStyle = '#4a2a10'; g.lineWidth = 5; for (const x of [-30, 30]) { g.beginPath(); g.moveTo(x, -42); g.lineTo(x, 46); g.stroke(); }
  },
  dynamite(g) {
    badge(g, '#4a1414', '#1a0606');
    for (const x of [-26, 0, 26]) { g.fillStyle = grad(g, -40, 50, [[0, '#ff5a4a'], [1, '#9a1414']]); g.fillRect(x - 12, -40, 24, 90); g.fillStyle = '#ffd0c0'; g.fillRect(x - 12, -40, 24, 6); }
    g.fillStyle = '#3a2a1a'; g.fillRect(-42, 0, 84, 14);
    g.strokeStyle = '#d8c8a0'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -40); g.quadraticCurveTo(20, -70, 40, -64); g.stroke();
    g.fillStyle = '#fff3a0'; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.beginPath(); g.moveTo(40, -64); g.lineTo(40 + Math.cos(a) * 18, -64 + Math.sin(a) * 18); g.lineTo(40 + Math.cos(a + 0.3) * 6, -64 + Math.sin(a + 0.3) * 6); g.fill(); }
  },
  wild(g) {
    g.fillStyle = grad(g, -50, 50, [[0, '#fff3b0'], [0.45, '#f5c542'], [1, '#8a5a10']]);
    g.beginPath(); g.moveTo(-70, 40); g.lineTo(-50, -38); g.lineTo(50, -38); g.lineTo(70, 40); g.closePath(); g.fill();
    g.strokeStyle = '#5a3606'; g.lineWidth = 5; g.stroke();
    g.font = '400 40px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#5a3606'; g.fillText('WILD', 2, 6); g.fillStyle = '#fffbe0'; g.fillText('WILD', 0, 3);
  },
  roue(g) {
    for (let k = 0; k < 10; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 72, (k / 10) * TAU, ((k + 1) / 10) * TAU); g.fillStyle = k % 2 ? '#c0142e' : '#f5c542'; g.fill(); }
    g.lineWidth = 8; g.strokeStyle = '#fff6d0'; g.beginPath(); g.arc(0, 0, 74, 0, TAU); g.stroke();
    g.fillStyle = '#fff6d0'; for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; g.beginPath(); g.arc(Math.cos(a) * 74, Math.sin(a) * 74, 5, 0, TAU); g.fill(); }
    g.fillStyle = '#2a1400'; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
    g.fillStyle = '#ffd34d'; g.font = '400 18px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BONUS', 0, 1);
  },
  pepite(g) {
    const gr = g.createRadialGradient(-20, -24, 6, 0, 0, 80); gr.addColorStop(0, '#fffbe0'); gr.addColorStop(0.35, '#f5c542'); gr.addColorStop(1, '#7a4a08');
    g.fillStyle = '#2a1604'; g.beginPath(); g.ellipse(4, 10, 74, 56, 0, 0, TAU); g.fill();
    g.fillStyle = gr; g.beginPath();
    for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU, r = 62 + ((k * 7) % 4) * 6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.78); }
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-22, -22, 14, 7, -0.6, 0, TAU); g.fill();
  },
};
for (const [k, col] of Object.entries({ A: '#e04848', K: '#3b82f6', Q: '#a855f7', J: '#22a861' })) {
  DRAW[k] = (g) => {
    const t = { A: 'A', K: 'R', Q: 'D', J: 'V' }[k];
    g.font = '900 120px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#1a0c04'; g.strokeText(t, 0, 8);
    g.lineWidth = 6; g.strokeStyle = '#e8b84a'; g.strokeText(t, 0, 8);
    g.fillStyle = grad(g, -50, 60, [[0, '#ffffff'], [0.25, col], [1, '#1a0c04']]); g.fillText(t, 0, 8);
  };
}
// symboles rendus en 3D par view/casino3d.js (or, reflets) : ils remplacent les dessins
const art3d = new Set();
export function setSymbolArt(arts) { for (const [k, c] of Object.entries(arts)) { sprites[k] = c; art3d.add(k); } }
function sprite(s) {
  if (!sprites[s]) {
    const c = document.createElement('canvas'); c.width = c.height = SPR;
    const g = c.getContext('2d'); g.translate(SPR / 2, SPR / 2); DRAW[s](g);
    sprites[s] = c;
  }
  return sprites[s];
}
// les polices arrivent après le premier dessin : on redessine les symboles qui portent du texte
if (typeof document !== 'undefined' && document.fonts) document.fonts.ready.then(() => { for (const k of ['wild', 'roue']) if (!art3d.has(k)) delete sprites[k]; });

// ---------------------------------------------------------------- l'écran
export function createMineScreen(stops0) {
  const canvas = document.createElement('canvas'); canvas.width = SCREEN_W; canvas.height = SCREEN_H;
  const g = canvas.getContext('2d');
  const R = MACHINE.reels;
  const st = { bet: 100, grid: R.map((r, i) => [0, 1, 2].map((row) => r[(stops0[i] + row) % r.length])), cells: Array(15).fill(null), anim: null, msg: '', msgUntil: 0 };

  function sym(s, x, y, scale = 1, cell = null, alpha = 1) {
    const size = Math.min(CELL_W, CELL_H) * 0.9 * scale;
    g.globalAlpha = alpha;
    g.drawImage(sprite(s), x + CELL_W / 2 - size / 2, y + CELL_H / 2 - size / 2, size, size);
    g.globalAlpha = 1;
    if (s === 'pepite' && cell) {
      const jp = typeof cell.v === 'string', t = jp ? JP_NAME[cell.v] : `×${cell.v * [1, 2, 5, 15][cell.lvl]}`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 ${jp ? 18 : 24}px Bungee, Impact, sans-serif`;
      g.lineWidth = 5; g.strokeStyle = '#2a1400'; g.strokeText(t, x + CELL_W / 2, y + CELL_H / 2 + 4);
      g.fillStyle = jp ? JP_COLOR[cell.v] : '#fff'; g.fillText(t, x + CELL_W / 2, y + CELL_H / 2 + 4);
    }
  }
  // roue dessinée (en éventail au-dessus des rouleaux, ou en grand pendant le bonus)
  function wheelDisc(cx, cy, rad, angle) {
    const n = WHEEL.length, step = TAU / n;
    g.save(); g.translate(cx, cy); g.rotate(angle);
    WHEEL.forEach((p, i) => {
      const a0 = -Math.PI / 2 + (i - 0.5) * step;
      const col = typeof p === 'string' ? JP_COLOR[p] : ['#b8121e', '#d9961a', '#6a2a0c'][i % 3];
      const gr = g.createRadialGradient(0, 0, rad * 0.25, 0, 0, rad); gr.addColorStop(0, '#2a0e04'); gr.addColorStop(0.55, col); gr.addColorStop(1, '#fff1c0');
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rad, a0, a0 + step); g.closePath(); g.fillStyle = gr; g.fill();
      g.strokeStyle = '#f5d36b'; g.lineWidth = 3; g.stroke();
      g.save(); g.rotate(i * step); g.textAlign = 'center'; g.textBaseline = 'middle';
      const t = typeof p === 'string' ? JP_NAME[p] : `×${p}`, fs = Math.round(rad * (typeof p === 'string' ? 0.075 : 0.1));
      g.font = `400 ${fs}px Bungee, Impact, sans-serif`; g.lineWidth = 5; g.strokeStyle = '#1a0a02'; g.strokeText(t, 0, -rad * 0.78); g.fillStyle = typeof p === 'string' ? JP_COLOR[p] : '#fff'; g.fillText(t, 0, -rad * 0.78);
      g.restore();
    });
    g.strokeStyle = '#c98a2c'; g.lineWidth = rad * 0.04; g.beginPath(); g.arc(0, 0, rad, 0, TAU); g.stroke();
    g.fillStyle = '#2a1404'; g.beginPath(); g.arc(0, 0, rad * 0.22, 0, TAU); g.fill();
    g.fillStyle = '#f5c542'; g.font = `400 ${Math.round(rad * 0.08)}px Bungee, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BONUS', 0, 2);
    g.restore();
    // ampoules du pourtour
    for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU; g.fillStyle = (k + Math.floor(performance.now() / 140)) % 2 ? '#fff6c0' : '#7a5a20'; g.beginPath(); g.arc(cx + Math.cos(a) * (rad + 10), cy + Math.sin(a) * (rad + 10), rad * 0.018 + 2, 0, TAU); g.fill(); }
  }
  function plate(x, y, w, h, label, value, color, big) {
    g.fillStyle = '#0c0603'; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
    g.strokeStyle = color; g.lineWidth = 4; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (label) { g.fillStyle = color; g.font = `400 ${big ? 22 : 16}px Bungee, Impact, sans-serif`; g.fillText(label, x + w / 2, y + (big ? 20 : 16)); }
    g.font = `900 ${big ? 46 : 22}px Nunito, sans-serif`; g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(value, x + w / 2, y + h - (big ? 30 : 18));
    g.fillStyle = big ? '#ffe27a' : '#fff'; g.fillText(value, x + w / 2, y + h - (big ? 30 : 18));
  }
  function header(now) {
    // décor : ciel du soir, montagnes, entrée de la mine, rails qui s'enfoncent, lanternes
    g.fillStyle = grad(g, 0, REEL_Y, [[0, '#2a3a6a'], [0.45, '#d9824a'], [1, '#3a1e0c']]); g.fillRect(0, 0, SCREEN_W, REEL_Y);
    g.fillStyle = '#4a2c18'; g.beginPath(); g.moveTo(0, 330); g.lineTo(90, 230); g.lineTo(170, 300); g.lineTo(270, 200); g.lineTo(380, 290); g.lineTo(460, 220); g.lineTo(540, 300); g.lineTo(540, REEL_Y); g.lineTo(0, REEL_Y); g.fill();
    g.fillStyle = '#1a0c04'; g.beginPath(); g.moveTo(205, REEL_Y); g.lineTo(215, 330); g.quadraticCurveTo(270, 290, 325, 330); g.lineTo(335, REEL_Y); g.fill();
    g.fillStyle = '#7a4a1e'; g.fillRect(200, 318, 16, 170); g.fillRect(324, 318, 16, 170); g.fillRect(192, 308, 156, 18);
    g.strokeStyle = '#8a8a90'; g.lineWidth = 4; g.beginPath(); g.moveTo(240, 350); g.lineTo(150, REEL_Y); g.moveTo(300, 350); g.lineTo(390, REEL_Y); g.stroke();
    // la grande roue en éventail, qui tourne doucement
    g.save(); g.beginPath(); g.rect(0, 176, SCREEN_W, REEL_Y - 176); g.clip();
    wheelDisc(SCREEN_W / 2, REEL_Y + 120, 330, now / 9000);
    g.restore();
    const lamp = 0.6 + 0.4 * Math.abs(Math.sin(now / 700));
    for (const x of [30, 510]) { const gl = g.createRadialGradient(x, 300, 2, x, 300, 50); gl.addColorStop(0, `rgba(255,200,90,${lamp})`); gl.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = gl; g.fillRect(x - 50, 250, 100, 100); }
    // bandeau du haut : SUPER, et le GRAND au milieu ; MAJOR et MINOR dessous ; MINI sur le côté
    g.fillStyle = grad(g, 0, 118, [[0, '#3a1206'], [1, '#120402']]); g.fillRect(0, 0, SCREEN_W, 118);
    for (const x of [8, SCREEN_W - 92]) { g.fillStyle = '#c0141e'; g.beginPath(); g.roundRect(x, 18, 84, 44, 8); g.fill(); g.fillStyle = '#ffe27a'; g.font = '400 22px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SUPER', x + 42, 41); }
    plate(100, 8, SCREEN_W - 200, 102, 'GRAND', fmt(JACKPOTS.grand * st.bet), JP_COLOR.grand, true);
    plate(12, 120, 250, 54, 'MAJOR', fmt(JACKPOTS.major * st.bet), JP_COLOR.major);
    plate(278, 120, 250, 54, 'MINOR', fmt(JACKPOTS.minor * st.bet), JP_COLOR.minor);
    plate(12, 186, 110, 54, 'MINI', fmt(JACKPOTS.mini * st.bet), JP_COLOR.mini);
    // titre du jeu, avec un reflet qui le balaie
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const tg = grad(g, 190, 250, [[0, '#fff3b0'], [0.5, '#f5c542'], [1, '#a8650e']]);
    g.font = '400 34px Bungee, Impact, sans-serif'; g.lineWidth = 8; g.strokeStyle = '#2a1400'; g.strokeText("RUÉE VERS L'OR", 330, 214); g.fillStyle = tg; g.fillText("RUÉE VERS L'OR", 330, 214);
    const sx = ((now / 6) % (SCREEN_W + 400)) - 200;
    g.save(); g.globalCompositeOperation = 'lighter'; const sh = g.createLinearGradient(sx - 60, 0, sx + 60, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,250,220,.4)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(0, 0, SCREEN_W, 118); g.restore();
  }
  function footer(text, sub, win = 0) {
    const y0 = REEL_Y + CELL_H * 3 + 6;
    g.fillStyle = '#0a0503'; g.fillRect(0, y0, SCREEN_W, SCREEN_H - y0);
    g.textBaseline = 'middle';
    g.fillStyle = '#a58a6a'; g.font = '800 13px Nunito, sans-serif'; g.textAlign = 'left'; g.fillText('MISE', 14, y0 + 20); g.textAlign = 'right'; g.fillText('GAIN', SCREEN_W - 14, y0 + 20);
    g.fillStyle = '#5dff9a'; g.font = '900 22px Nunito, sans-serif'; g.textAlign = 'left'; g.fillText(fmt(st.bet), 14, y0 + 46); g.textAlign = 'right'; g.fillText(fmt(win), SCREEN_W - 14, y0 + 46);
    g.textAlign = 'center';
    g.fillStyle = '#ffd34d'; g.font = `400 ${(text || '').length > 16 ? 22 : 28}px Bungee, Impact, sans-serif`; g.fillText(text || '', SCREEN_W / 2, y0 + 30);
    g.fillStyle = '#f7ead2'; g.font = '800 15px Nunito, sans-serif'; g.fillText(sub || '6 PÉPITES = GARDE ET RELANCE · 3 ROUES = ROUE BONUS', SCREEN_W / 2, y0 + 66);
  }
  function reelsBg(tease, now) {
    g.fillStyle = '#c98a2c'; g.fillRect(6, REEL_Y - 8, SCREEN_W - 12, CELL_H * 3 + 14);
    g.fillStyle = '#0c0603'; g.fillRect(10, REEL_Y - 4, SCREEN_W - 20, CELL_H * 3 + 6);
    for (let r = 0; r < 5; r++) {
      g.fillStyle = grad(g, REEL_Y, REEL_Y + CELL_H * 3, [[0, '#2a1608'], [0.5, '#4a2c12'], [1, '#2a1608']]);
      g.fillRect(REEL_X + r * CELL_W + 2, REEL_Y, CELL_W - 4, CELL_H * 3);
      if (tease === r) { // suspense : le rouleau qui peut donner le bonus s'entoure de feu
        g.strokeStyle = `rgba(255,${150 + 80 * Math.sin(now / 60)},40,.95)`; g.lineWidth = 7;
        g.strokeRect(REEL_X + r * CELL_W + 4, REEL_Y + 2, CELL_W - 8, CELL_H * 3 - 4);
      }
    }
  }
  function shade() { // ombre en haut et en bas des rouleaux : effet de cylindre
    for (const [y0, y1, a, b] of [[REEL_Y, REEL_Y + 40, 0.6, 0], [REEL_Y + CELL_H * 3 - 40, REEL_Y + CELL_H * 3, 0, 0.6]]) {
      g.fillStyle = grad(g, y0, y1, [[0, `rgba(0,0,0,${a})`], [1, `rgba(0,0,0,${b})`]]); g.fillRect(REEL_X, y0, CELL_W * 5, y1 - y0);
    }
    g.fillStyle = '#c98a2c'; for (let r = 1; r < 5; r++) g.fillRect(REEL_X + r * CELL_W - 2, REEL_Y, 4, CELL_H * 3);
  }
  function grid(gr, cells, pulse, now) {
    for (let r = 0; r < 5; r++) for (let row = 0; row < 3; row++) {
      const k = r * 3 + row, x = REEL_X + r * CELL_W, y = REEL_Y + row * CELL_H, on = pulse && pulse.has(k);
      if (on) { g.fillStyle = `rgba(255,211,77,${0.25 + 0.15 * Math.sin(now / 90)})`; g.fillRect(x + 3, y + 2, CELL_W - 6, CELL_H - 4); }
      sym(gr[r][row], x, y, on ? 1 + 0.12 * Math.abs(Math.sin(now / 160)) : 1, cells[k], pulse && !on ? 0.45 : 1);
    }
  }
  function line(w, n) {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ['#ffd34d', '#ff6b4a', '#5dd6ff', '#5dff9a', '#ff6bd5', '#fff'][n % 6];
    g.lineWidth = 7; g.shadowColor = g.strokeStyle; g.shadowBlur = 14; g.beginPath();
    MACHINE.lines[w.line].slice(0, w.count).forEach((row, reel) => { const x = REEL_X + reel * CELL_W + CELL_W / 2, y = REEL_Y + row * CELL_H + CELL_H / 2; if (reel) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke(); g.shadowBlur = 0;
  }
  const cellsOf = (w) => new Set(MACHINE.lines[w.line].slice(0, w.count).map((row, reel) => reel * 3 + row));
  function hold(board, fx, left, title) {
    g.fillStyle = '#0c0603'; g.fillRect(8, REEL_Y - 10, SCREEN_W - 16, CELL_H * 3 + 20);
    for (let k = 0; k < 15; k++) {
      const r = Math.floor(k / 3), row = k % 3, x = REEL_X + r * CELL_W, y = REEL_Y + row * CELL_H, c = board[k], f = fx && fx.get(k);
      g.fillStyle = c ? '#3a2208' : '#1a0d05'; g.fillRect(x + 3, y + 3, CELL_W - 6, CELL_H - 6);
      if (!c) continue;
      let dy = -6, sc = 1;
      if (f) { // une pépite qui tombe d'en haut, ou un éclat de lumière quand elle monte d'un cran
        if (f.kind === 'new') { dy = -6 - (1 - f.p) * 260; sc = 1 + 0.25 * Math.max(0, 1 - Math.abs(f.p - 1) * 6); }
        else {
          sc = 1 + 0.35 * Math.sin(f.p * Math.PI);
          const burst = g.createRadialGradient(x + CELL_W / 2, y + CELL_H / 2, 4, x + CELL_W / 2, y + CELL_H / 2, 90 * f.p + 10);
          burst.addColorStop(0, `rgba(255,250,200,${1 - f.p})`); burst.addColorStop(1, 'rgba(255,250,200,0)'); g.fillStyle = burst; g.fillRect(x - 40, y - 40, CELL_W + 80, CELL_H + 80);
        }
      }
      g.save(); g.beginPath(); g.rect(x, REEL_Y - 10, CELL_W, CELL_H * 3 + 20); g.clip();
      sym('pepite', x, y + dy, sc, c); g.restore();
      g.fillStyle = LV_COLOR[c.lvl]; g.font = '800 15px Nunito, sans-serif'; g.textAlign = 'center';
      g.fillText(typeof c.v === 'string' ? 'JACKPOT' : LEVELS[c.lvl].toUpperCase(), x + CELL_W / 2, y + CELL_H - 14);
    }
    footer(title, `RELANCES : ${'●'.repeat(Math.max(0, left))}${'○'.repeat(3 - Math.max(0, left))}`);
  }
  function wheelBonus(angle, prize) {
    g.fillStyle = 'rgba(8,4,2,.9)'; g.fillRect(0, 176, SCREEN_W, REEL_Y + CELL_H * 3 - 176);
    const cx = SCREEN_W / 2, cy = 520, rad = 225;
    wheelDisc(cx, cy, rad, angle);
    g.fillStyle = '#fff'; g.strokeStyle = '#c0141e'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx - 22, cy - rad - 26); g.lineTo(cx + 22, cy - rad - 26); g.lineTo(cx, cy - rad + 16); g.closePath(); g.fill(); g.stroke();
    footer(prize == null ? 'ROUE BONUS !' : typeof prize === 'string' ? `JACKPOT ${JP_NAME[prize]} !` : `ROUE : ×${prize}`, prize == null ? 'Elle tourne…' : fmt(wheelAmount(prize, st.bet)), prize == null ? 0 : wheelAmount(prize, st.bet));
  }
  // grande célébration : rayons qui tournent, pièces qui tombent en tournoyant, titre qui rebondit, compteur qui défile
  function celebrate(tier, amount, p, now) {
    g.fillStyle = `rgba(10,4,2,${Math.min(0.85, p * 4)})`; g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    const cx = SCREEN_W / 2, cy = 470;
    g.save(); g.translate(cx, cy); g.rotate(now / 1400);
    for (let k = 0; k < 16; k++) { g.rotate(TAU / 16); g.fillStyle = k % 2 ? 'rgba(255,200,60,.18)' : 'rgba(255,120,30,.12)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-70, -700); g.lineTo(70, -700); g.closePath(); g.fill(); }
    g.restore();
    for (let i = 0; i < 46; i++) {
      const sp = 260 + (i * 37) % 220, x = (i * 113) % SCREEN_W, y = ((now / 1000) * sp + i * 97) % (SCREEN_H + 120) - 60;
      g.save(); g.translate(x, y); g.scale(Math.abs(Math.cos(now / 180 + i)) + 0.05, 1);
      g.fillStyle = '#f5c542'; g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill(); g.strokeStyle = '#a8650e'; g.lineWidth = 3; g.stroke();
      g.restore();
    }
    const pop = Math.min(1, p * 5), s = 1 + 0.25 * Math.sin(pop * Math.PI) + 0.04 * Math.sin(now / 120);
    g.save(); g.translate(cx, cy - 60); g.scale(s, s); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '400 70px Bungee, Impact, sans-serif'; g.lineWidth = 14; g.strokeStyle = '#3a1400'; g.strokeText(tier, 0, 0);
    g.fillStyle = grad(g, -40, 40, [[0, '#fffbe0'], [0.5, '#ffd34d'], [1, '#e0701a']]); g.fillText(tier, 0, 0); g.restore();
    const shown = Math.round(amount * Math.min(1, p / 0.8));
    g.textAlign = 'center'; g.font = '900 54px Nunito, sans-serif'; g.lineWidth = 10; g.strokeStyle = '#2a1400';
    g.strokeText(fmt(shown), cx, cy + 50); g.fillStyle = '#fff'; g.fillText(fmt(shown), cx, cy + 50);
  }

  // script d'un lancer : des phases (durées en ms) dessinées selon le temps écoulé
  function start(res, cb = {}) {
    st.bet = res.bet;
    // suspense : le rouleau qui peut encore donner la roue (2 roues déjà posées) ou la 6e pépite tourne plus longtemps
    const pepBy = (n) => res.grid.slice(0, n).flat().filter((s) => s === 'pepite').length;
    let tease = -1;
    if (res.grid[1].includes('roue') && res.grid[2].includes('roue')) tease = 3;
    else if (pepBy(4) >= 4 && pepBy(4) < 6) tease = 4;
    const dur = BASE_DUR.map((d, i) => d + (tease >= 0 && i >= tease ? TEASE : 0));
    const seq = res.grid.map((col, i) => {
      const reel = R[i], F = FILL[i] + (tease >= 0 && i >= tease ? 14 : 0);
      return [...st.grid[i], ...Array.from({ length: F }, (_, k) => reel[(res.stops[i] + reel.length * 4 - F + k) % reel.length]), ...col];
    });
    const phases = [{ k: 'reels', dur: dur[4] * 1000 + 200 }];
    const lw = res.wins.slice().sort((x, y) => y.amount - x.amount);
    if (lw.length) { phases.push({ k: 'lines', dur: 900 }); lw.slice(0, 4).forEach((w, i) => phases.push({ k: 'line', i, dur: 650 })); }
    if (res.wheel) phases.push({ k: 'wheelIntro', dur: 1100 }, { k: 'wheel', dur: 4600 }, { k: 'wheelWin', dur: 1700 });
    if (res.hold) {
      phases.push({ k: 'holdIntro', dur: 1500 });
      res.hold.steps.forEach((s, i) => phases.push({ k: 'holdStep', i, dur: s.length ? 1150 : 650 }));
      phases.push({ k: 'holdEnd', dur: 2200 });
    }
    const tier = tierOf(res);
    if (tier) phases.push({ k: 'celebrate', tier, dur: tier === 'EPIC WIN' ? 7000 : tier === 'MEGA WIN' ? 5500 : 4200 });
    else if (res.total > 0) phases.push({ k: 'total', dur: 1300 });
    let t = 0; for (const p of phases) { p.t0 = t; t += p.dur; }
    const boards = [], before = [], after = [];
    if (res.hold) {
      let b = res.hold.start.map((c) => (c ? { ...c } : null)); boards.push(b);
      let l = 3;
      for (const s of res.hold.steps) {
        b = b.map((c) => c && { ...c });
        for (const [k, kind, v, lvl] of s) b[k] = kind === 'new' ? { v, lvl: 0 } : { v, lvl };
        boards.push(b); before.push(l); l = s.length ? 3 : l - 1; after.push(l);
      }
    }
    st.anim = { t0: performance.now(), res, seq, dur, tease, phases, lw, total: t, boards, before, after, cb, last: [], stopped: [], fired: new Set() };
    st.cells = res.cells;
  }
  const fire = (a, key, ...ev) => { if (!a.fired.has(key)) { a.fired.add(key); a.cb.onEvent && a.cb.onEvent(...ev); } };
  // rebond à l'arrêt : la bande dépasse un peu puis revient (courbe « back »)
  const settle = (p) => { const c = 1.6, q = p - 1; return 1 + (c + 1) * q * q * q + c * q * q; };

  function paint(now = performance.now()) {
    const a = st.anim;
    header(now);
    if (!a) {
      reelsBg(-1, now); grid(st.grid, st.cells, null, now); shade();
      footer(st.msg && now < st.msgUntil ? st.msg : 'BONNE CHANCE', '', st.lastWin || 0);
      return false;
    }
    const el = now - a.t0, res = a.res;
    const ph = a.phases.find((p) => el < p.t0 + p.dur) || a.phases[a.phases.length - 1];
    const pt = Math.min(1, (el - ph.t0) / ph.dur);
    if (ph.k === 'reels') {
      const live = a.stopped.filter(Boolean).length;
      reelsBg(a.tease >= 0 && live >= a.tease && !a.stopped[a.tease] ? a.tease : -1, now);
      for (let r = 0; r < 5; r++) {
        const p = Math.min(1, el / 1000 / a.dur[r]), n = a.seq[r].length - 3;
        const off = settle(p) * n * CELL_H, first = Math.floor(off / CELL_H), fast = p < 0.75;
        g.save(); g.beginPath(); g.rect(REEL_X + r * CELL_W, REEL_Y, CELL_W, CELL_H * 3); g.clip();
        for (let k = Math.max(0, first - 1); k <= first + 3 && k < a.seq[r].length; k++) {
          const s = a.seq[r][k], row = k - n, y = REEL_Y + k * CELL_H - off;
          const cell = s === 'pepite' ? (row >= 0 ? res.cells[r * 3 + row] : { v: 1 + (k % 3), lvl: 0 }) : null;
          if (fast) { sym(s, REEL_X + r * CELL_W, y - 18, 1, null, 0.25); sym(s, REEL_X + r * CELL_W, y + 18, 1, null, 0.25); sym(s, REEL_X + r * CELL_W, y, 1, cell, 0.7); }
          else sym(s, REEL_X + r * CELL_W, y, 1, cell);
        }
        g.restore();
        if (first !== a.last[r]) { a.last[r] = first; if (!a.stopped[r] && first % 2 === 0) a.cb.onTick && a.cb.onTick(); }
        if (p >= 1 && !a.stopped[r]) { a.stopped[r] = true; a.cb.onStop && a.cb.onStop(r); }
        if (r === a.tease && !a.stopped[r] && a.stopped[r - 1]) fire(a, 'tease', 'tease');
      }
      shade(); footer('', '');
    } else if (ph.k === 'lines' || ph.k === 'line') {
      reelsBg(-1, now);
      const w = ph.k === 'line' ? a.lw[ph.i] : null;
      grid(res.grid, res.cells, w ? cellsOf(w) : new Set(a.lw.flatMap((x) => [...cellsOf(x)])), now); shade();
      if (w) line(w, ph.i); else a.lw.slice(0, 6).forEach(line);
      footer(`GAIN ${fmt(Math.round(res.lineTotal * Math.min(1, (el - a.phases[1].t0) / 900)))}`, w ? `${w.count} × ${w.sym === 'wild' ? 'WILD' : w.sym.toUpperCase()} · ${fmt(w.amount)}` : `${res.wins.length} ligne${res.wins.length > 1 ? 's' : ''}`);
      fire(a, 'lines', 'win');
    } else if (ph.k === 'wheelIntro') {
      reelsBg(-1, now); grid(res.grid, res.cells, new Set(res.grid.flatMap((col, r) => col.map((s, row) => (s === 'roue' ? r * 3 + row : -1)))), now); shade();
      footer('3 ROUES !', 'La roue bonus arrive');
      fire(a, 'wi', 'feature');
    } else if (ph.k === 'wheel' || ph.k === 'wheelWin') {
      const n = WHEEL.length, target = res.wheel.seg * (TAU / n), e = ph.k === 'wheel' ? 1 - Math.pow(1 - pt, 4) : 1;
      const angle = -(target + TAU * 5) * e, seg = Math.floor(-angle / (TAU / n) + 0.5);
      if (ph.k === 'wheel' && seg !== a.lastSeg) { a.lastSeg = seg; a.cb.onEvent && a.cb.onEvent('peg'); }
      wheelBonus(angle, ph.k === 'wheelWin' ? res.wheel.prize : null);
      if (ph.k === 'wheelWin') fire(a, 'ww', typeof res.wheel.prize === 'string' ? 'big' : 'win');
    } else if (ph.k === 'holdIntro') {
      reelsBg(-1, now); grid(res.grid, res.cells, new Set(res.cells.map((c, k) => (c ? k : -1))), now); shade();
      footer('GARDE ET RELANCE !', `${res.cells.filter(Boolean).length} pépites · 3 relances`);
      fire(a, 'hi', 'feature');
    } else if (ph.k === 'holdStep') {
      const s = res.hold.steps[ph.i], landed = pt >= 0.35, p = Math.min(1, (pt - 0.35) / 0.4);
      const fx = landed ? new Map(s.map(([k, kind]) => [k, { kind, p }])) : null;
      hold(landed ? a.boards[ph.i + 1] : a.boards[ph.i], fx, landed ? a.after[ph.i] : a.before[ph.i], s.length && landed ? (s.some((x) => x[1] === 'up') ? 'ÇA MONTE !' : 'NOUVELLE PÉPITE !') : 'RELANCE…');
      if (landed) fire(a, 'h' + ph.i, s.length ? (s.some((x) => x[1] === 'up') ? 'up' : 'land') : 'empty');
    } else if (ph.k === 'holdEnd') {
      hold(a.boards[a.boards.length - 1], null, 0, res.hold.full ? 'GRILLE PLEINE : GRAND !' : `BONUS ${fmt(Math.round(res.hold.amount * pt))}`);
      fire(a, 'he', res.hold.full ? 'big' : 'win');
    } else if (ph.k === 'celebrate') {
      reelsBg(-1, now); grid(res.grid, res.cells, null, now); shade(); footer('', '');
      celebrate(ph.tier, res.total, pt, now);
      fire(a, 'cel', 'bigwin', ph.tier);
    } else if (ph.k === 'total') {
      reelsBg(-1, now); grid(res.grid, res.cells, null, now); shade();
      footer(`TOTAL ${fmt(res.total)}`, '', res.total);
    }
    if (el >= a.total) {
      st.anim = null; st.grid = res.grid; st.cells = res.cells;
      st.msg = res.total ? `GAGNÉ ${fmt(res.total)}` : ''; st.msgUntil = now + 2500; st.lastWin = res.total;
      a.cb.onDone && a.cb.onDone(res);
    }
    return true;
  }
  // la mise choisie sur la borne : les jackpots affichés suivent tout de suite (pas pendant un lancer)
  const setBet = (b) => { if (!st.anim) st.bet = b; };
  return { canvas, start, paint, setBet, get busy() { return !!st.anim; }, finish() { if (st.anim) st.anim.t0 = -1e9; } };
}
