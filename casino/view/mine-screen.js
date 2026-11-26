// Arcadia Casino : l'écran vertical de la borne « Huff N' More Puff », fidèle au design des vraies machines :
// bandeau noir/or à bandes de chantier SUPER, GRAND rouge, MAJOR bleu, MINOR vert, MINI rose ; allée bordée d'arbres
// sous ciel bleu ; Grande Roue avec le Loup penché par-dessus ; rouleaux vert prairie bordés d'herbe ; maisons Paille,
// Bois (porte bleue), Brique et Manoir soufflées par le Loup à la fin pour révéler les gains.
// Mêmes règles et mathématiques (engine/games/mine.js) ; symboles 3D fournis par view/casino3d.js.
import { MACHINE, WHEEL, JACKPOTS, JP_NAME, LEVELS, wheelAmount, cellValue } from '../engine/games/mine.js';
import { fmt } from '../engine/economy.js';

export const SCREEN_W = 540, SCREEN_H = 942;
const TAU = Math.PI * 2;
const REEL_X = 18, REEL_Y = 486, CELL_W = 100.8, CELL_H = 116; // rouleaux vert forêt en bas, grande roue et allée au-dessus
const BASE_DUR = [0.75, 1.0, 1.25, 1.5, 1.75], FILL = [12, 16, 20, 24, 28], TEASE = 1.4;
const LV_COLOR = ['#fde047', '#fb923c', '#f87171', '#fffbeb'];
const JP_COLOR = { mini: '#f472b6', minor: '#4ade80', major: '#38bdf8', grand: '#f87171' };
export const TIERS = [[50, 'EPIC WIN'], [25, 'MEGA WIN'], [10, 'BIG WIN']];
export const tierOf = (res) => { const x = res.total / res.bet; const t = TIERS.find(([m]) => x >= m); return t ? t[1] : null; };

// ---------------------------------------------------------------- symboles dessinés (fallback, enrichis par 3D)
const SPR = 200, sprites = {};
function grad(g, y0, y1, stops) { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function drawPigFace(g, hatCol, brimCol, suitCol, tieCol) {
  g.fillStyle = suitCol; g.beginPath(); g.ellipse(0, 56, 56, 36, 0, Math.PI, TAU); g.fill();
  if (tieCol) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-16, 30); g.lineTo(16, 30); g.lineTo(0, 54); g.closePath(); g.fill(); g.fillStyle = tieCol; g.fillRect(-5, 36, 10, 36); }
  g.fillStyle = '#ffa6be';
  for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * 20, -24); g.lineTo(sx * 44, -56); g.lineTo(sx * 50, -14); g.closePath(); g.fill(); }
  g.fillStyle = '#ffb8cc'; g.beginPath(); g.arc(0, 4, 46, 0, TAU); g.fill();
  g.fillStyle = '#2a120a'; for (const sx of [-16, 16]) { g.beginPath(); g.arc(sx, -6, 6, 0, TAU); g.fill(); }
  g.fillStyle = '#ff7fa6'; g.beginPath(); g.ellipse(0, 14, 21, 14, 0, 0, TAU); g.fill();
  g.fillStyle = '#802042'; for (const sx of [-7, 7]) { g.beginPath(); g.ellipse(sx, 14, 4, 6, 0, 0, TAU); g.fill(); }
  if (hatCol) {
    g.fillStyle = hatCol; g.beginPath(); g.ellipse(0, -24, 42, 26, 0, Math.PI, TAU); g.fill();
    g.fillStyle = brimCol; g.fillRect(-46, -26, 92, 9);
  }
}
function drawWolfHead(g, scale = 1, blow = 0, paws = false) {
  g.save(); g.scale(scale, scale);
  g.fillStyle = '#374151';
  for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * 18, -28); g.lineTo(sx * 48, -74); g.lineTo(sx * 54, -16); g.closePath(); g.fill(); }
  g.fillStyle = '#d1d5db';
  for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * 24, -30); g.lineTo(sx * 44, -58); g.lineTo(sx * 46, -24); g.closePath(); g.fill(); }
  g.fillStyle = grad(g, -50, 50, [[0, '#6b7280'], [1, '#1f2937']]);
  g.beginPath(); g.ellipse(0, 0, 56, 48, 0, 0, TAU); g.fill();
  g.fillStyle = '#cbd5e1'; g.beginPath(); g.ellipse(0, 18, 29, 24, 0, 0, TAU); g.fill();
  g.fillStyle = '#111827'; g.beginPath(); g.ellipse(0, 8, 12, 9, 0, 0, TAU); g.fill();
  if (blow > 0) {
    // yeux fermés qui plissent + joues gonflées (photo 5)
    g.strokeStyle = '#111827'; g.lineWidth = 4;
    for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * 22, -10, 10, 0.2, Math.PI - 0.2); g.stroke(); }
    g.fillStyle = '#9ca3af'; g.beginPath(); g.arc(-20, 22, 16, 0, TAU); g.arc(20, 22, 16, 0, TAU); g.fill();
    g.fillStyle = '#111827'; g.beginPath(); g.arc(0, 28, 9, 0, TAU); g.fill();
  } else {
    for (const sx of [-1, 1]) {
      g.fillStyle = '#fde047'; g.beginPath(); g.ellipse(sx * 21, -12, 11, 8, sx * -0.25, 0, TAU); g.fill();
      g.fillStyle = '#111827'; g.beginPath(); g.arc(sx * 20, -12, 4, 0, TAU); g.fill();
    }
    g.strokeStyle = '#111827'; g.lineWidth = 4; g.beginPath(); g.arc(0, 22, 18, 0.15, Math.PI - 0.15); g.stroke();
    g.fillStyle = '#fff';
    for (const sx of [-10, 10]) { g.beginPath(); g.moveTo(sx - 4, 28); g.lineTo(sx, 39); g.lineTo(sx + 4, 28); g.closePath(); g.fill(); }
  }
  if (paws) {
    for (const sx of [-1, 1]) {
      g.fillStyle = '#4b5563'; g.beginPath(); g.ellipse(sx * 68, 34, 20, 14, sx * 0.2, 0, TAU); g.fill();
      g.fillStyle = '#e5e7eb';
      for (let c = -1; c <= 1; c++) { g.beginPath(); g.arc(sx * 68 + c * 9, 44, 4, 0, TAU); g.fill(); }
    }
  }
  g.restore();
}

const DRAW = {
  mineur(g) { drawPigFace(g, '#2563eb', '#1d4ed8', '#1d4ed8', null); },
  chariot(g) { drawPigFace(g, null, null, '#4338ca', '#dc2626'); },
  lanterne(g) { // caisse en bois remplie d'outils (photo 4)
    g.fillStyle = '#cbd5e1'; g.fillRect(-30, -54, 20, 44); g.fillRect(16, -58, 12, 46);
    g.fillStyle = grad(g, -20, 50, [[0, '#d9964a'], [1, '#78441a']]);
    g.beginPath(); g.roundRect(-58, -14, 116, 66, 6); g.fill();
    g.strokeStyle = '#451a03'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#925222'; g.fillRect(-26, -34, 52, 12);
  },
  dynamite(g) { // mètre ruban orange/jaune (photos 1 & 5)
    g.fillStyle = grad(g, -46, 46, [[0, '#fb923c'], [1, '#c2410c']]);
    g.beginPath(); g.roundRect(-48, -42, 86, 86, 22); g.fill();
    g.strokeStyle = '#451a03'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#1f2937'; g.beginPath(); g.arc(-5, 0, 22, 0, TAU); g.fill();
    g.fillStyle = '#facc15'; g.fillRect(22, 26, 46, 16);
    g.fillStyle = '#cbd5e1'; g.fillRect(62, 22, 8, 24);
  },
  wild(g) {
    drawWolfHead(g, 0.92, 0);
    g.fillStyle = grad(g, 28, 72, [[0, '#fff3b0'], [0.45, '#f5c542'], [1, '#a8650e']]);
    g.beginPath(); g.roundRect(-64, 32, 128, 36, 8); g.fill();
    g.strokeStyle = '#3a1400'; g.lineWidth = 4; g.stroke();
    g.font = '400 28px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#3a1400'; g.fillText('WILD', 0, 51);
  },
  roue(g) { // scie circulaire jaune & noire (photo 1)
    const teeth = 16;
    g.fillStyle = '#e2e8f0'; g.strokeStyle = '#475569'; g.lineWidth = 4;
    g.beginPath();
    for (let k = 0; k < teeth; k++) {
      const a0 = (k / teeth) * TAU, a1 = ((k + 0.55) / teeth) * TAU, a2 = ((k + 1) / teeth) * TAU;
      g.lineTo(Math.cos(a0) * 62, Math.sin(a0) * 62);
      g.lineTo(Math.cos(a1) * 82, Math.sin(a1) * 82);
      g.lineTo(Math.cos(a2) * 62, Math.sin(a2) * 62);
    }
    g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#facc15'; g.lineWidth = 22; g.beginPath(); g.arc(0, 0, 44, -2.5, 0.6); g.stroke();
    g.fillStyle = '#dc2626'; g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill();
  },
  pepite(g) { // casque jaune avec écusson cochon au milieu (photos 1 & 4)
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(4, 34, 72, 22, 0, 0, TAU); g.fill();
    g.fillStyle = grad(g, -60, 30, [[0, '#fff799'], [0.4, '#ffd01a'], [1, '#c47b08']]);
    g.beginPath(); g.ellipse(0, 14, 58, 56, 0, Math.PI, TAU); g.fill();
    g.strokeStyle = '#6b3e04'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#ffeb55'; g.beginPath(); g.roundRect(-12, -44, 24, 54, 10); g.fill(); g.stroke();
    g.fillStyle = '#eab308'; g.beginPath(); g.ellipse(0, 18, 76, 18, 0, 0, TAU); g.fill(); g.stroke();
    // petit écusson rond du cochon
    g.fillStyle = '#991b1b'; g.beginPath(); g.arc(0, -4, 22, 0, TAU); g.fill();
    g.strokeStyle = '#ffd34d'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#ffa8c4'; g.beginPath(); g.arc(0, -2, 13, 0, TAU); g.fill();
    g.fillStyle = '#ff6b9a'; g.beginPath(); g.ellipse(0, 2, 7, 5, 0, 0, TAU); g.fill();
  },
};
for (const [k, badgeTxt] of [['A', '♦'], ['K', '♛'], ['Q', '♔'], ['J', '⚜']]) {
  DRAW[k] = (g) => { // lettres vert émeraude à contour or/crème (photos 1 & 4)
    const t = { A: 'A', K: 'R', Q: 'D', J: 'V' }[k];
    g.font = '900 118px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 18; g.strokeStyle = '#07240d'; g.strokeText(t, 0, 8);
    g.lineWidth = 7; g.strokeStyle = '#f5e6b3'; g.strokeText(t, 0, 8);
    g.fillStyle = grad(g, -50, 50, [[0, '#86efac'], [0.45, '#16a34a'], [1, '#064e22']]); g.fillText(t, 0, 8);
    g.font = '400 32px serif'; g.fillStyle = '#fde047'; g.fillText(badgeTxt, -44, -40);
  };
}

// symboles rendus en 3D par view/casino3d.js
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
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 ${jp ? 16 : 21}px Bungee, Impact, sans-serif`;
      g.lineWidth = 5; g.strokeStyle = '#3a1a00'; g.strokeText(t, x + CELL_W / 2, y + CELL_H / 2 + 16);
      g.fillStyle = jp ? JP_COLOR[cell.v] : '#fff'; g.fillText(t, x + CELL_W / 2, y + CELL_H / 2 + 16);
    }
  }

  // bandes de chantier rayées jaune & noir (photos 1, 5, 6)
  function hazardBar(x, y, w, h) {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#eab308'; g.fillRect(x, y, w, h);
    g.fillStyle = '#181004';
    for (let sx = -h; sx < w + h; sx += 18) {
      g.beginPath(); g.moveTo(x + sx, y); g.lineTo(x + sx + 9, y); g.lineTo(x + sx - h + 9, y + h); g.lineTo(x + sx - h, y + h); g.closePath(); g.fill();
    }
    g.restore();
  }

  // double roue concentrique façon Huff N' More Puff (anneau extérieur SUPER + anneau intérieur avec UPGRADE)
  const UPGRADE_PRIZES = new Set(['major', 'grand', 20, 25, 50]);
  const OUTER_IDX = { grand: 0, 20: 1, 25: 2, major: 3, 50: 4 };
  const OUTER_SLICES = [
    { k: 'grand', c1: '#451a03', c2: '#0c0402', title: 'SUPER', sub: 'JACKPOT', hazard: true, tCol: '#ef4444' },
    { k: 20, c1: '#fb923c', c2: '#c2410c', title: 'SUPER', sub: 'MEGA HAT', sym: 'pepite', tCol: '#fef08a' },
    { k: 25, c1: '#ef4444', c2: '#7f1d1d', title: 'SUPER', sub: 'BUZZ SAW', sym: 'roue', tCol: '#f472b6' },
    { k: 'major', c1: '#3b82f6', c2: '#1e3a8a', title: 'MAJOR', sub: 'JACKPOT', medal: '#93c5fd', tCol: '#eff6ff' },
    { k: 50, c1: '#c026d3', c2: '#581c87', title: 'SUPER', sub: 'MANSIONS', house: 3, tCol: '#fde047' },
  ];
  const INNER_COLS = ['#dc2626', '#16a34a', '#0284c7', '#ea580c'];

  function wheelDisc(cx, cy, rad, innerAngle, outerAngle = 0) {
    const rIn = rad * 0.56;
    // 1) Anneau extérieur (10 grandes parts SUPER)
    g.save(); g.translate(cx, cy); g.rotate(outerAngle);
    g.fillStyle = '#e2e8f0'; g.beginPath(); g.arc(0, 0, rad + 13, 0, TAU); g.fill();
    g.strokeStyle = '#475569'; g.lineWidth = 4; g.stroke();
    const nOut = 10, stepOut = TAU / nOut;
    for (let i = 0; i < nOut; i++) {
      const sl = OUTER_SLICES[i % 5], a0 = -Math.PI / 2 + (i - 0.5) * stepOut;
      const gr = g.createRadialGradient(0, 0, rIn, 0, 0, rad);
      gr.addColorStop(0, sl.c2); gr.addColorStop(0.55, sl.c1); gr.addColorStop(1, sl.c2);
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rad, a0, a0 + stepOut); g.closePath(); g.fillStyle = gr; g.fill();
      g.strokeStyle = '#fde047'; g.lineWidth = 4; g.stroke();
      g.save(); g.rotate(i * stepOut); g.textAlign = 'center'; g.textBaseline = 'middle';
      const midR = (rIn + rad) / 2;
      if (sl.hazard) {
        hazardBar(-rad * 0.2, -rad + 6, rad * 0.4, rad * 0.065);
      } else if (sl.sym) {
        const sSz = rad * 0.29;
        g.drawImage(sprite(sl.sym), -sSz / 2, -midR - sSz * 0.56, sSz, sSz);
      } else if (sl.house) {
        drawHouse(-CELL_W / 2, -midR - CELL_H * 0.48, 3, 0, 0);
      } else if (sl.medal) {
        g.fillStyle = grad(g, -midR - rad * 0.14, -midR + rad * 0.14, [[0, '#fef08a'], [1, '#b45309']]);
        g.beginPath(); g.arc(0, -midR, rad * 0.145, 0, TAU); g.fill();
        g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke();
      }
      const fs1 = Math.round(rad * 0.072), fs2 = Math.round(rad * 0.052);
      g.font = `400 ${fs1}px Bungee, Impact, sans-serif`; g.lineWidth = 5; g.strokeStyle = '#140604';
      const ty = sl.sym || sl.house ? -midR + rad * 0.09 : -midR - rad * 0.025;
      g.strokeText(sl.title, 0, ty); g.fillStyle = sl.tCol; g.fillText(sl.title, 0, ty);
      g.font = `400 ${fs2}px Bungee, Impact, sans-serif`; g.lineWidth = 4;
      g.strokeText(sl.sub, 0, ty + fs1 * 0.92); g.fillStyle = '#fff'; g.fillText(sl.sub, 0, ty + fs1 * 0.92);
      g.restore();
    }
    g.restore();

    // 2) Anneau intérieur (20 parts WHEEL, avec UPGRADE vers la roue extérieure pour les 5 gros lots)
    g.save(); g.translate(cx, cy); g.rotate(innerAngle);
    const nIn = WHEEL.length, stepIn = TAU / nIn;
    WHEEL.forEach((p, i) => {
      const a0 = -Math.PI / 2 + (i - 0.5) * stepIn, isUp = UPGRADE_PRIZES.has(p);
      const col = isUp ? '#eab308' : p === 'mini' ? '#db2777' : p === 'minor' ? '#16a34a' : INNER_COLS[i % INNER_COLS.length];
      const gr = g.createRadialGradient(0, 0, rIn * 0.25, 0, 0, rIn);
      gr.addColorStop(0, isUp ? '#78350f' : '#180c04'); gr.addColorStop(0.65, col); gr.addColorStop(1, isUp ? '#fef9c3' : '#fde047');
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rIn, a0, a0 + stepIn); g.closePath(); g.fillStyle = gr; g.fill();
      g.strokeStyle = '#fde047'; g.lineWidth = 2.5; g.stroke();
      g.save(); g.rotate(i * stepIn); g.textAlign = 'center'; g.textBaseline = 'middle';
      if (isUp) {
        g.fillStyle = '#fff'; g.font = `400 ${Math.round(rad * 0.044)}px Bungee, Impact, sans-serif`;
        g.lineWidth = 4; g.strokeStyle = '#78350f';
        g.strokeText('▲', 0, -rIn * 0.86); g.fillText('▲', 0, -rIn * 0.86);
        g.save(); g.translate(0, -rIn * 0.56); g.rotate(-Math.PI / 2);
        g.font = `400 ${Math.round(rad * 0.046)}px Bungee, Impact, sans-serif`;
        g.strokeText('UPGRADE', 0, 0); g.fillStyle = '#fef08a'; g.fillText('UPGRADE', 0, 0);
        g.restore();
      } else {
        const jp = typeof p === 'string';
        if (jp) {
          g.fillStyle = grad(g, -rIn * 0.85, -rIn * 0.55, [[0, '#fef08a'], [1, '#b45309']]);
          g.beginPath(); g.arc(0, -rIn * 0.72, rIn * 0.18, 0, TAU); g.fill();
          g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
        }
        const t = jp ? JP_NAME[p] : `×${p}`, fs = Math.round(rad * (jp ? 0.05 : 0.064));
        g.font = `400 ${fs}px Bungee, Impact, sans-serif`; g.lineWidth = 4; g.strokeStyle = '#140604';
        g.strokeText(t, 0, -rIn * 0.72); g.fillStyle = jp ? '#fff' : '#fef9c3'; g.fillText(t, 0, -rIn * 0.72);
      }
      g.restore();
    });
    // double anneau doré séparant la roue intérieure et extérieure + moyeu BONUS
    g.strokeStyle = '#78350f'; g.lineWidth = rad * 0.036; g.beginPath(); g.arc(0, 0, rIn, 0, TAU); g.stroke();
    g.strokeStyle = '#fde047'; g.lineWidth = rad * 0.018; g.beginPath(); g.arc(0, 0, rIn, 0, TAU); g.stroke();
    g.fillStyle = '#b91c1c'; g.beginPath(); g.arc(0, 0, rIn * 0.28, 0, TAU); g.fill();
    g.strokeStyle = '#ffd34d'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#fff6d0'; g.font = `400 ${Math.round(rad * 0.055)}px Bungee, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BONUS', 0, 1);
    g.restore();
    // ampoules brillantes sur le pourtour chromé
    for (let k = 0; k < 44; k++) { const a = (k / 44) * TAU; g.fillStyle = (k + Math.floor(performance.now() / 130)) % 2 ? '#ffffff' : '#64748b'; g.beginPath(); g.arc(cx + Math.cos(a) * (rad + 6), cy + Math.sin(a) * (rad + 6), rad * 0.013 + 1.5, 0, TAU); g.fill(); }
  }

  function meterBox(x, y, w, h, tag, value, cTop, cBot, tagBg, valCol = '#fff', big = false) {
    g.fillStyle = grad(g, y, y + h, [[0, cTop], [1, cBot]]);
    g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill();
    g.strokeStyle = '#ffd34d'; g.lineWidth = 3; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (tag) {
      g.fillStyle = tagBg; g.beginPath(); g.roundRect(x + w * 0.14, y - 12, w * 0.72, 22, 5); g.fill();
      g.strokeStyle = '#ffd34d'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#fff'; g.font = '400 14px Bungee, Impact, sans-serif'; g.fillText(tag, x + w / 2, y - 1);
    }
    g.font = `900 ${big ? 38 : 22}px Nunito, sans-serif`; g.lineWidth = 5; g.strokeStyle = '#000';
    g.strokeText(value, x + w / 2, y + h / 2 + (tag ? 4 : 1));
    g.fillStyle = valCol; g.fillText(value, x + w / 2, y + h / 2 + (tag ? 4 : 1));
  }

  function header(now) {
    // allée bordée de grands arbres verts vers l'horizon sous ciel bleu (photos 1, 3, 6)
    g.fillStyle = grad(g, 0, REEL_Y, [[0, '#1d7be0'], [0.48, '#6cc8ff'], [1, '#d8f4ff']]);
    g.fillRect(0, 0, SCREEN_W, REEL_Y);
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 3; i++) {
      const cx = ((now / (75 + i * 20) + i * 190) % (SCREEN_W + 160)) - 80, cy = 148 + (i % 2) * 26;
      g.beginPath(); g.arc(cx, cy, 22, 0, TAU); g.arc(cx + 20, cy - 5, 18, 0, TAU); g.arc(cx - 20, cy + 2, 16, 0, TAU); g.fill();
    }
    // allée d'herbe en perspective
    g.fillStyle = '#409e2d'; g.fillRect(0, 210, SCREEN_W, REEL_Y - 210);
    g.fillStyle = '#a3cc66'; g.beginPath(); g.moveTo(260, 210); g.lineTo(280, 210); g.lineTo(350, REEL_Y); g.lineTo(190, REEL_Y); g.closePath(); g.fill();
    // rangées d'arbres verts arrondis de chaque côté de l'allée
    for (let d = 0; d < 4; d++) {
      const k = d / 3, y = 215 + k * 75, r = 24 + k * 34, spread = 46 + k * 145;
      for (const sx of [-1, 1]) {
        const ax = SCREEN_W / 2 + sx * spread;
        g.fillStyle = '#5a3818'; g.fillRect(ax - 5, y, 10, 40 + k * 30);
        g.fillStyle = grad(g, y - r * 1.4, y + r * 0.4, [[0, '#84cc16'], [1, '#15803d']]);
        g.beginPath(); g.ellipse(ax, y - r * 0.4, r * 0.8, r * 1.15, 0, 0, TAU); g.fill();
      }
    }
    // Grand Loup qui guette derrière le haut de la roue sans cacher les cases SUPER, puis la double roue en éventail
    g.save(); g.translate(SCREEN_W / 2 + 64, 212 + Math.sin(now / 800) * 2); g.rotate(0.22); drawWolfHead(g, 0.56, 0, false); g.restore();
    g.save(); g.beginPath(); g.rect(0, 174, SCREEN_W, REEL_Y - 174); g.clip();
    wheelDisc(SCREEN_W / 2, REEL_Y + 132, 316, now / 9500, -now / 13500);
    g.restore();

    // bandeau tout en haut : SUPER (bandes de chantier) + GRAND compteur doré
    hazardBar(0, 0, SCREEN_W, 74);
    g.fillStyle = '#140808'; g.fillRect(6, 4, SCREEN_W - 12, 66);
    for (const x of [10, SCREEN_W - 94]) {
      hazardBar(x, 8, 84, 58);
      g.fillStyle = '#b91c1c'; g.fillRect(x + 4, 18, 76, 38);
      g.fillStyle = '#ffe27a'; g.font = '400 18px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SUPER', x + 42, 38);
    }
    meterBox(100, 8, SCREEN_W - 200, 58, null, fmt(JACKPOTS.grand * st.bet), '#2a1208', '#0a0404', '#b91c1c', '#fde047', true);
    // GRAND (rouge) à gauche, MAJOR (bleu) à droite
    meterBox(10, 88, 212, 42, 'GRAND', fmt(JACKPOTS.grand * st.bet), '#7f1d1d', '#240505', '#dc2626', '#fca5a5');
    meterBox(SCREEN_W - 222, 88, 212, 42, 'MAJOR', fmt(JACKPOTS.major * st.bet), '#1e3a8a', '#0a1438', '#2563eb', '#93c5fd');
    // MINOR (vert) à gauche, MINI (rose) à droite
    meterBox(10, 152, 114, 42, 'MINOR', fmt(JACKPOTS.minor * st.bet), '#14532d', '#062010', '#16a34a', '#86efac');
    meterBox(SCREEN_W - 124, 152, 114, 42, 'MINI', fmt(JACKPOTS.mini * st.bet), '#831843', '#2e0618', '#db2777', '#f9a8d4');
  }

  function footer(text, sub, win = 0) {
    const y0 = REEL_Y + CELL_H * 3 + 6;
    g.fillStyle = '#071a0b'; g.fillRect(0, y0, SCREEN_W, SCREEN_H - y0);
    hazardBar(0, y0, SCREEN_W, 6);
    g.textBaseline = 'middle';
    g.fillStyle = '#86efac'; g.font = '800 13px Nunito, sans-serif'; g.textAlign = 'left'; g.fillText('MISE', 14, y0 + 24); g.textAlign = 'right'; g.fillText('GAIN', SCREEN_W - 14, y0 + 24);
    g.fillStyle = '#5dff9a'; g.font = '900 22px Nunito, sans-serif'; g.textAlign = 'left'; g.fillText(fmt(st.bet), 14, y0 + 50); g.textAlign = 'right'; g.fillText(fmt(win), SCREEN_W - 14, y0 + 50);
    g.textAlign = 'center';
    g.fillStyle = '#ffd34d'; g.font = `400 ${(text || '').length > 16 ? 19 : 25}px Bungee, Impact, sans-serif`; g.fillText(text || '', SCREEN_W / 2, y0 + 34);
    g.fillStyle = '#e2f5e6'; g.font = '800 13px Nunito, sans-serif'; g.fillText(sub || '6 CASQUES = MAISONS · 3 SCIES = ROUE BONUS', SCREEN_W / 2, y0 + 70);
  }

  function reelsBg(tease, now) {
    // herbe verte tout autour du cadre des rouleaux (photos 1 & 4)
    g.fillStyle = '#2e8b24'; g.fillRect(0, REEL_Y - 12, SCREEN_W, CELL_H * 3 + 18);
    g.fillStyle = '#4ade80';
    for (let x = 4; x < SCREEN_W; x += 14) { g.beginPath(); g.moveTo(x, REEL_Y - 10); g.lineTo(x + 6, REEL_Y - 22); g.lineTo(x + 12, REEL_Y - 10); g.fill(); }
    g.fillStyle = '#ffd34d'; g.fillRect(10, REEL_Y - 4, SCREEN_W - 20, CELL_H * 3 + 8);
    g.fillStyle = '#06200b'; g.fillRect(14, REEL_Y, SCREEN_W - 28, CELL_H * 3);
    for (let r = 0; r < 5; r++) {
      g.fillStyle = grad(g, REEL_Y, REEL_Y + CELL_H * 3, [[0, '#0a2e10'], [0.5, '#195c24'], [1, '#0a2e10']]);
      g.fillRect(REEL_X + r * CELL_W + 2, REEL_Y, CELL_W - 4, CELL_H * 3);
      if (tease === r) {
        g.strokeStyle = `rgba(255,${150 + 100 * Math.sin(now / 60)},20,.95)`; g.lineWidth = 7;
        g.strokeRect(REEL_X + r * CELL_W + 4, REEL_Y + 2, CELL_W - 8, CELL_H * 3 - 4);
      }
    }
  }
  function shade() {
    for (const [y0, y1, a, b] of [[REEL_Y, REEL_Y + 26, 0.45, 0], [REEL_Y + CELL_H * 3 - 26, REEL_Y + CELL_H * 3, 0, 0.45]]) {
      g.fillStyle = grad(g, y0, y1, [[0, `rgba(0,0,0,${a})`], [1, `rgba(0,0,0,${b})`]]); g.fillRect(REEL_X, y0, CELL_W * 5, y1 - y0);
    }
    g.fillStyle = 'rgba(255,211,77,.45)'; for (let r = 1; r < 5; r++) g.fillRect(REEL_X + r * CELL_W - 1, REEL_Y, 2, CELL_H * 3);
  }
  function grid(gr, cells, pulse, now) {
    for (let r = 0; r < 5; r++) for (let row = 0; row < 3; row++) {
      const k = r * 3 + row, x = REEL_X + r * CELL_W, y = REEL_Y + row * CELL_H, on = pulse && pulse.has(k);
      if (on) { g.fillStyle = `rgba(255,211,77,${0.32 + 0.18 * Math.sin(now / 90)})`; g.fillRect(x + 3, y + 2, CELL_W - 6, CELL_H - 4); }
      sym(gr[r][row], x, y, on ? 1 + 0.12 * Math.abs(Math.sin(now / 160)) : 1, cells[k], pulse && !on ? 0.5 : 1);
    }
  }
  function line(w, n) {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ['#ffd34d', '#ff3fa4', '#38bdf8', '#4ade80', '#f97316', '#fff'][n % 6];
    g.lineWidth = 7; g.shadowColor = '#000'; g.shadowBlur = 10; g.beginPath();
    MACHINE.lines[w.line].slice(0, w.count).forEach((row, reel) => { const x = REEL_X + reel * CELL_W + CELL_W / 2, y = REEL_Y + row * CELL_H + CELL_H / 2; if (reel) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke(); g.shadowBlur = 0;
  }
  const cellsOf = (w) => new Set(MACHINE.lines[w.line].slice(0, w.count).map((row, reel) => reel * 3 + row));

  // maisons fidèles à la photo 5 : Paille dorée, Rondins porte bleue, Brique rouge, Grand Manoir rouge & blanc
  function drawHouse(x, y, lvl, shakeX = 0, roofLift = 0) {
    const cx = x + CELL_W / 2 + shakeX, by = y + CELL_H - 22;
    const hw = lvl === 3 ? 72 : 64, hh = lvl === 3 ? 52 : 44;
    g.save();
    if (lvl === 0) { // paille : botte arrondie dorée + toit de chaume touffu
      g.fillStyle = '#e6b832'; g.strokeStyle = '#6b4208'; g.lineWidth = 2.5;
      g.beginPath(); g.rect(cx - hw / 2, by - hh, hw, hh); g.fill(); g.stroke();
      g.strokeStyle = '#9a6810'; g.lineWidth = 1.5;
      for (let i = -24; i <= 24; i += 7) { g.beginPath(); g.moveTo(cx + i, by - hh + 4); g.lineTo(cx + i - 2, by - 4); g.stroke(); }
      g.fillStyle = '#783f12'; g.fillRect(cx - 9, by - 24, 18, 24);
      g.save(); g.translate(0, -roofLift); g.rotate(roofLift * 0.008);
      g.fillStyle = '#facc15'; g.strokeStyle = '#784808'; g.beginPath(); g.moveTo(cx - hw * 0.65, by - hh + 2); g.quadraticCurveTo(cx, by - hh - 32, cx + hw * 0.65, by - hh + 2); g.closePath(); g.fill(); g.stroke();
      g.restore();
    } else if (lvl === 1) { // chalet en rondins orange-brun avec PORTE BLEUE et deux fenêtres bleutées (photo 5)
      g.fillStyle = '#b45309'; g.strokeStyle = '#451a03'; g.lineWidth = 2.5;
      g.beginPath(); g.rect(cx - hw / 2, by - hh, hw, hh); g.fill(); g.stroke();
      g.strokeStyle = '#78350f'; g.lineWidth = 2;
      for (let i = 9; i < hh; i += 9) { g.beginPath(); g.moveTo(cx - hw / 2, by - i); g.lineTo(cx + hw / 2, by - i); g.stroke(); }
      g.fillStyle = '#1d4ed8'; g.fillRect(cx - 9, by - 32, 18, 32);
      g.fillStyle = '#bae6fd'; g.fillRect(cx - 26, by - 32, 11, 14); g.fillRect(cx + 15, by - 32, 11, 14);
      g.save(); g.translate(0, -roofLift); g.rotate(roofLift * 0.008);
      g.fillStyle = '#9a3412'; g.beginPath(); g.moveTo(cx - hw * 0.62, by - hh); g.lineTo(cx, by - hh - 26); g.lineTo(cx + hw * 0.62, by - hh); g.closePath(); g.fill(); g.stroke();
      g.restore();
    } else if (lvl === 2) { // maison en briques rouges avec cheminée
      g.fillStyle = '#b91c1c'; g.strokeStyle = '#450a0a'; g.lineWidth = 2.5;
      g.beginPath(); g.rect(cx - hw / 2, by - hh, hw, hh); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.5;
      for (let i = 10; i < hh; i += 10) { g.beginPath(); g.moveTo(cx - hw / 2, by - i); g.lineTo(cx + hw / 2, by - i); g.stroke(); }
      g.fillStyle = '#334155'; g.fillRect(cx - 8, by - 24, 16, 24);
      g.fillStyle = '#fef08a'; g.fillRect(cx - 25, by - 34, 11, 12); g.fillRect(cx + 14, by - 34, 11, 12);
      g.save(); g.translate(0, -roofLift); g.rotate(roofLift * 0.008);
      g.fillStyle = '#334155'; g.beginPath(); g.moveTo(cx - hw * 0.62, by - hh); g.lineTo(cx, by - hh - 26); g.lineTo(cx + hw * 0.62, by - hh); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#7f1d1d'; g.fillRect(cx + 14, by - hh - 24, 9, 14);
      g.restore();
    } else { // Grand Manoir rouge & blanc à pignons (photos 1 & 5)
      g.fillStyle = '#dc2626'; g.strokeStyle = '#450a0a'; g.lineWidth = 2.5;
      g.beginPath(); g.rect(cx - hw / 2, by - hh, hw, hh); g.fill(); g.stroke();
      g.fillStyle = '#ffffff'; g.fillRect(cx - 18, by - hh, 36, hh);
      g.fillStyle = '#1e293b'; g.fillRect(cx - 10, by - 24, 20, 24);
      g.fillStyle = '#fef08a';
      for (const [wx, wy] of [[-30, 42], [-30, 22], [20, 42], [20, 22], [-6, 44]]) g.fillRect(cx + wx, by - wy, 10, 12);
      g.save(); g.translate(0, -roofLift); g.rotate(roofLift * 0.008);
      g.fillStyle = '#334155';
      g.beginPath(); g.moveTo(cx - hw * 0.58, by - hh); g.lineTo(cx, by - hh - 28); g.lineTo(cx + hw * 0.58, by - hh); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.moveTo(cx - 20, by - hh); g.lineTo(cx, by - hh - 24); g.lineTo(cx + 20, by - hh); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    g.restore();
  }

  function hold(board, fx, left, title, { blow = 0, reveal = 0, bet = st.bet } = {}) {
    g.fillStyle = '#072a10'; g.fillRect(8, REEL_Y - 10, SCREEN_W - 16, CELL_H * 3 + 20);
    g.strokeStyle = '#eab308'; g.lineWidth = 4; g.strokeRect(8, REEL_Y - 10, SCREEN_W - 16, CELL_H * 3 + 20);
    for (let k = 0; k < 15; k++) {
      const r = Math.floor(k / 3), row = k % 3, x = REEL_X + r * CELL_W, y = REEL_Y + row * CELL_H, c = board[k], f = fx && fx.get(k);
      g.fillStyle = c ? '#144a20' : '#08240e'; g.fillRect(x + 3, y + 3, CELL_W - 6, CELL_H - 6);
      if (!c) continue;
      let dy = 0, sc = 1;
      if (f) {
        if (f.kind === 'new') { dy = -(1 - f.p) * 200; sc = 1 + 0.2 * Math.max(0, 1 - Math.abs(f.p - 1) * 5); }
        else {
          sc = 1 + 0.25 * Math.sin(f.p * Math.PI);
          const burst = g.createRadialGradient(x + CELL_W / 2, y + CELL_H / 2, 4, x + CELL_W / 2, y + CELL_H / 2, 85 * f.p + 10);
          burst.addColorStop(0, `rgba(255,245,160,${1 - f.p})`); burst.addColorStop(1, 'rgba(255,245,160,0)'); g.fillStyle = burst; g.fillRect(x - 40, y - 40, CELL_W + 80, CELL_H + 80);
        }
      }
      g.save(); g.beginPath(); g.rect(x + 2, REEL_Y - 10, CELL_W - 4, CELL_H * 3 + 20); g.clip();
      if (reveal > 0) {
        // gains en gros chiffres blancs/bleus bordés de noir comme sur la photo 5
        const val = cellValue(c, bet), jp = typeof c.v === 'string';
        g.fillStyle = 'rgba(15, 23, 42, .85)'; g.beginPath(); g.roundRect(x + 7, y + 14, CELL_W - 14, CELL_H - 34, 8); g.fill();
        g.strokeStyle = jp ? JP_COLOR[c.v] : '#38bdf8'; g.lineWidth = 3; g.stroke();
        g.textAlign = 'center'; g.textBaseline = 'middle';
        if (jp) {
          g.fillStyle = JP_COLOR[c.v]; g.font = '400 14px Bungee, Impact, sans-serif'; g.fillText(JP_NAME[c.v], x + CELL_W / 2, y + 34);
        }
        g.font = '900 20px Nunito, sans-serif'; g.lineWidth = 5; g.strokeStyle = '#000';
        const txt = fmt(val);
        g.strokeText(txt, x + CELL_W / 2, y + (jp ? 62 : 52));
        g.fillStyle = '#e0f2fe'; g.fillText(txt, x + CELL_W / 2, y + (jp ? 62 : 52));
      } else {
        const shake = blow > 0 ? Math.sin(blow * 45 + k) * 6 : 0;
        const lift = blow > 0 ? blow * 42 : 0;
        if (f && f.kind === 'new' && f.p < 0.7) {
          sym('pepite', x, y + dy, sc * 0.8, null);
        } else {
          drawHouse(x, y, c.lvl, shake, lift);
          if (f) sym('pepite', x + 22, y - 28 + dy * 0.4, 0.42 * sc, null);
        }
      }
      g.restore();
      g.fillStyle = LV_COLOR[c.lvl]; g.font = '800 12px Nunito, sans-serif'; g.textAlign = 'center';
      g.fillText(typeof c.v === 'string' && !reveal ? 'JACKPOT' : LEVELS[c.lvl].toUpperCase(), x + CELL_W / 2, y + CELL_H - 10);
    }
    if (blow > 0) {
      g.save();
      g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - blow * 0.35)})`; g.lineWidth = 5; g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const wy = REEL_Y + 20 + i * 38, wx = -40 + ((blow * 680 + i * 70) % (SCREEN_W + 80));
        g.beginPath(); g.moveTo(wx - 70, wy); g.quadraticCurveTo(wx, wy - 14, wx + 80, wy + 4); g.stroke();
      }
      g.translate(78, REEL_Y + CELL_H * 1.5); drawWolfHead(g, 0.78, 1);
      g.restore();
    }
    footer(title, blow > 0 ? 'LE LOUP SOUFFLE SUR LES MAISONS !' : reveal > 0 ? 'GAINS RÉVÉLÉS !' : `RELANCES : ${'●'.repeat(Math.max(0, left))}${'○'.repeat(3 - Math.max(0, left))}`);
  }

  function wheelBonus(innerAngle, outerAngle, mode, prize) {
    g.fillStyle = 'rgba(6, 20, 14, .92)'; g.fillRect(0, 174, SCREEN_W, REEL_Y + CELL_H * 3 - 174);
    const cx = SCREEN_W / 2, cy = 515, rad = 236, rIn = rad * 0.56;
    wheelDisc(cx, cy, rad, innerAngle, outerAngle);
    // pointeur intérieur (sur la bordure or) ou grand pointeur extérieur (en haut de la roue SUPER)
    const py = mode === 'outer' ? cy - rad : cy - rIn;
    g.fillStyle = mode === 'outer' ? '#fde047' : '#fff'; g.strokeStyle = '#dc2626'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx - 18, py - 24); g.lineTo(cx + 18, py - 24); g.lineTo(cx, py + 12); g.closePath(); g.fill(); g.stroke();
    const title = prize != null ? (typeof prize === 'string' ? `JACKPOT ${JP_NAME[prize]} !` : `ROUE : ×${prize}`)
      : mode === 'up' ? 'UPGRADE !' : mode === 'outer' ? 'ROUE SUPER !' : 'ROUE BONUS !';
    const sub = prize != null ? fmt(wheelAmount(prize, st.bet))
      : mode === 'up' ? 'Passage à la grande roue !' : mode === 'outer' ? 'La roue SUPER tourne…' : 'La roue tourne…';
    footer(title, sub, prize == null ? 0 : wheelAmount(prize, st.bet));
  }

  function celebrate(tier, amount, p, now) {
    g.fillStyle = `rgba(6,16,8,${Math.min(0.85, p * 4)})`; g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    const cx = SCREEN_W / 2, cy = 470;
    g.save(); g.translate(cx, cy); g.rotate(now / 1400);
    for (let k = 0; k < 16; k++) { g.rotate(TAU / 16); g.fillStyle = k % 2 ? 'rgba(255,211,77,.2)' : 'rgba(74,222,128,.14)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-70, -700); g.lineTo(70, -700); g.closePath(); g.fill(); }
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

  function start(res, cb = {}) {
    st.bet = res.bet;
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
    if (res.wheel) {
      if (UPGRADE_PRIZES.has(res.wheel.prize)) phases.push({ k: 'wheelIntro', dur: 1000 }, { k: 'wheel', dur: 3000 }, { k: 'wheelUp', dur: 900 }, { k: 'wheelOuter', dur: 3400 }, { k: 'wheelWin', dur: 1700 });
      else phases.push({ k: 'wheelIntro', dur: 1000 }, { k: 'wheel', dur: 4200 }, { k: 'wheelWin', dur: 1700 });
    }
    if (res.hold) {
      phases.push({ k: 'holdIntro', dur: 1500 });
      res.hold.steps.forEach((s, i) => phases.push({ k: 'holdStep', i, dur: s.length ? 1150 : 650 }));
      phases.push({ k: 'holdEnd', dur: 2800 });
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
      footer(`GAIN ${fmt(Math.round(res.lineTotal * Math.min(1, (el - a.phases[1].t0) / 900)))}`, w ? `${w.count} × ${({ wild: 'LOUP WILD', mineur: 'COCHON BLEU', chariot: 'COCHON NOTABLE', lanterne: 'CAISSE OUTILS', dynamite: 'MÈTRE', A: 'AS', K: 'ROI', Q: 'DAME', J: 'VALET' }[w.sym] || w.sym)} · ${fmt(w.amount)}` : `${res.wins.length} ligne${res.wins.length > 1 ? 's' : ''}`);
      fire(a, 'lines', 'win');
    } else if (ph.k === 'wheelIntro') {
      reelsBg(-1, now); grid(res.grid, res.cells, new Set(res.grid.flatMap((col, r) => col.map((s, row) => (s === 'roue' ? r * 3 + row : -1)))), now); shade();
      footer('3 SCIES !', 'La roue bonus arrive');
      fire(a, 'wi', 'feature');
    } else if (ph.k === 'wheel' || ph.k === 'wheelUp' || ph.k === 'wheelOuter' || ph.k === 'wheelWin') {
      const nIn = WHEEL.length, inEnd = -(res.wheel.seg * (TAU / nIn) + TAU * 5);
      const up = UPGRADE_PRIZES.has(res.wheel.prize);
      const outIdx = up ? OUTER_IDX[res.wheel.prize] : 0, outEnd = -(outIdx * (TAU / 10) + TAU * 4);
      let inAng = inEnd, outAng = up ? 0 : -pt * 0.4, mode = up ? 'outer' : 'inner', prize = null;
      if (ph.k === 'wheel') {
        const e = 1 - Math.pow(1 - pt, 4);
        inAng = inEnd * e; outAng = pt * 0.8; mode = 'inner';
        const seg = Math.floor(-inAng / (TAU / nIn) + 0.5);
        if (seg !== a.lastSeg) { a.lastSeg = seg; a.cb.onEvent && a.cb.onEvent('peg'); }
      } else if (ph.k === 'wheelUp') {
        outAng = 0.8; mode = 'up'; fire(a, 'wup', 'feature');
      } else if (ph.k === 'wheelOuter') {
        const e = 1 - Math.pow(1 - pt, 4);
        outAng = 0.8 + (outEnd - 0.8) * e; mode = 'outer';
        const seg = Math.floor(-outAng / (TAU / 10) + 0.5);
        if (seg !== a.lastOut) { a.lastOut = seg; a.cb.onEvent && a.cb.onEvent('peg'); }
      } else {
        outAng = up ? outEnd : 0; prize = res.wheel.prize;
        fire(a, 'ww', typeof prize === 'string' ? 'big' : 'win');
      }
      wheelBonus(inAng, outAng, mode, prize);
    } else if (ph.k === 'holdIntro') {
      reelsBg(-1, now); grid(res.grid, res.cells, new Set(res.cells.map((c, k) => (c ? k : -1))), now); shade();
      footer('MAISONS EN CHANTIER !', `${res.cells.filter(Boolean).length} casques · 3 relances`);
      fire(a, 'hi', 'feature');
    } else if (ph.k === 'holdStep') {
      const s = res.hold.steps[ph.i], landed = pt >= 0.35, p = Math.min(1, (pt - 0.35) / 0.4);
      const fx = landed ? new Map(s.map(([k, kind]) => [k, { kind, p }])) : null;
      hold(landed ? a.boards[ph.i + 1] : a.boards[ph.i], fx, landed ? a.after[ph.i] : a.before[ph.i], s.length && landed ? (s.some((x) => x[1] === 'up') ? 'MAISON AMÉLIORÉE !' : 'NOUVELLE MAISON !') : 'RELANCE…');
      if (landed) fire(a, 'h' + ph.i, s.length ? (s.some((x) => x[1] === 'up') ? 'up' : 'land') : 'empty');
    } else if (ph.k === 'holdEnd') {
      const blowing = pt < 0.48;
      if (blowing) {
        hold(a.boards[a.boards.length - 1], null, 0, "HUFF N' MORE PUFF !", { blow: pt / 0.48 });
        fire(a, 'huff', 'huff');
      } else {
        const rp = Math.max(0.001, (pt - 0.48) / 0.52);
        hold(a.boards[a.boards.length - 1], null, 0, res.hold.full ? '15 MAISONS : GRAND !' : `TOTAL WIN ${fmt(Math.round(res.hold.amount * rp))}`, { reveal: rp, bet: res.bet });
        fire(a, 'he', res.hold.full ? 'big' : 'win');
      }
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
  const setBet = (b) => { if (!st.anim) st.bet = b; };
  return { canvas, start, paint, setBet, get busy() { return !!st.anim; }, finish() { if (st.anim) st.anim.t0 = -1e9; } };
}
