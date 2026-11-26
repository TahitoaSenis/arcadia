// Arcadia Casino : la salle en 3D (Three.js) et la marche à la première personne.
// Plan (x vers l'est, z vers le sud) :
//   - le hall d'entrée au sud (marbre, colonnes, tapis rouge, cordons de velours, caisse), on y arrive ;
//   - la grande salle (48 × 36 m, 7 m sous plafond) : la grande roue au centre, les machines à sous au nord-ouest,
//     le bar et le restaurant au sud-ouest, l'arène de la roulette au nord-est et celle des cartes au sud-est
//     (des rangées de fauteuils face à un écran géant), le tableau des scores et les caisses au nord.
// Meubles : modèles Poly Haven (CC0, casino/models et backrooms/models) ; machines, tables, roue et gradins faits ici,
// habillés de vraies matières (marbre, noyer, velours) et de motifs dessinés au canvas.
import * as THREE from '../../shared/vendor/three/three.module.min.js';
import { RoomEnvironment } from '../../shared/vendor/three/RoomEnvironment.js';
import { gltfLoader } from '../../shared/vendor/three/gltf-draco.js';
import { EffectComposer } from '../../shared/vendor/three/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../../shared/vendor/three/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../shared/vendor/three/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../shared/vendor/three/jsm/postprocessing/OutputPass.js';
import { SYMBOLS, MACHINES, gridAt } from '../engine/games/slots.js';
import { MACHINE as MINE } from '../engine/games/mine.js';
import { createMineScreen, setSymbolArt } from './mine-screen.js';
import { SLICES, SLICE_COLOR } from '../engine/games/wheel.js';
import { fmt, fmtPct, STATUS_LABEL } from '../engine/economy.js';
import { WHEEL_ORDER, colorOf } from '../engine/games/roulette.js';

const EYE = 1.65, R = 0.3, WALK = 3.4, RUN = 6.2;
const SPAWN = { x: 0, z: 24.5, yaw: 0 };
const HALL_H = 7, LOBBY_H = 6;
const BR = '../backrooms/';
const TAU = Math.PI * 2;
const WHEEL = { x: 0, z: 2, y: 3.1, r: 2.4 };
const STEP = TAU / SLICES.length;
// rouleaux sur l'écran des bornes : durée de chaque rouleau, symboles qui défilent avant l'arrêt, taille d'une case (px)
const REEL_DUR = [0.9, 1.2, 1.5, 1.8, 2.1], REEL_FILL = [14, 20, 26, 32, 38], RC = 128;
// ombre du haut et du bas d'un rouleau (effet de cylindre), dessinée une fois
let shadeCanvas = null;
function reelShade() {
  if (shadeCanvas) return shadeCanvas;
  const c = document.createElement('canvas'); c.width = 4; c.height = RC * 3;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, c.height);
  gr.addColorStop(0, 'rgba(60,20,0,.45)'); gr.addColorStop(0.18, 'rgba(60,20,0,0)'); gr.addColorStop(0.82, 'rgba(60,20,0,0)'); gr.addColorStop(1, 'rgba(60,20,0,.45)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, c.height);
  return (shadeCanvas = c);
}
export const LINE_COLORS = ['#ffd34d', '#ff3fa4', '#33e6ff', '#5dff9a', '#ff8a3d', '#b98bff', '#ffffff'];

// dessine un symbole de machine dans un canvas (écran des bornes)
export function drawSymbol(g, key, x, y, size) {
  const s = SYMBOLS[key];
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
  if (key === 'bar') {
    g.fillStyle = '#1b1b1b'; g.fillRect(x - size * 0.42, y - size * 0.2, size * 0.84, size * 0.4);
    g.fillStyle = '#ffd34d'; g.font = `900 ${size * 0.3}px Bungee, Impact, sans-serif`; g.fillText('BAR', x, y + size * 0.02);
  } else if (key === 'seven') {
    g.font = `900 ${size * 0.8}px Bungee, Impact, sans-serif`; g.fillStyle = '#e8173a'; g.strokeStyle = '#ffd34d'; g.lineWidth = size * 0.05;
    g.strokeText('7', x, y + size * 0.05); g.fillText('7', x, y + size * 0.05);
  } else {
    g.font = `${size * 0.7}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`; g.fillText(s.icon, x, y + size * 0.05);
  }
  g.restore();
}

export function createCasino(stage, { onLost, onTick } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  stage.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost && onLost(); });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#120910');
  scene.fog = new THREE.Fog('#120910', 30, 70);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = pmrem.fromScene(new RoomEnvironment(), 0.04); // en attendant la vraie salle (tex/salle.jpg)
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.5; // reflets du marbre, de l'or et du chrome ; la lumière vient surtout des lampes
  pmrem.dispose();
  new THREE.TextureLoader().load('tex/salle.jpg', (t) => {
    if (!alive) return;
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromEquirectangular(t);
    envRT.dispose(); envRT = rt; scene.environment = rt.texture; pm.dispose(); t.dispose();
    makeSymbolArt();
  }, undefined, () => makeSymbolArt());
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 120);
  camera.rotation.order = 'YXZ';
  let alive = true;
  // halo lumineux autour de ce qui brille (lustres, LED, néons, écrans), comme sur une photo de casino ; réglable
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.45, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let bloomOn = true;

  // ---------- outils
  const redraws = [];
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    const paint = () => { draw(c.getContext('2d'), w, h); t.needsUpdate = true; };
    paint(); redraws.push(paint);
    return t;
  }
  // les polices du site arrivent après le premier dessin : on repeint les enseignes quand elles sont là
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) redraws.forEach((f) => f()); });
  const loader = new THREE.TextureLoader();
  const photos = {};
  function photo(name, rx = 1, ry = 1) {
    if (!photos[name]) { const t = loader.load(BR + 'tex/' + name); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; photos[name] = t; }
    const t = photos[name].clone(); t.repeat.set(rx, ry); t.needsUpdate = true;
    return t;
  }
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const basic = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const geoBox = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function add(geo, mat, x, y, z, parent = scene) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
  const box = (w, h, d, mat, x, y, z, parent) => add(geoBox(w, h, d), mat, x, y, z, parent);
  const colliders = [];
  const solid = (cx, cz, hw, hd) => colliders.push({ x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd });

  // ---------- matières
  const M = {
    gold: std({ color: '#d9a93a', metalness: 1, roughness: 0.28 }),
    chrome: std({ color: '#dfe3ea', metalness: 1, roughness: 0.15 }),
    marbleW: std({ map: photo('l5_marbre_blanc.jpg', 1, 2), roughness: 0.18 }),
    marbleB: std({ map: photo('l5_marbre_noir.jpg', 1, 1), roughness: 0.15 }),
    walnut: std({ map: photo('l5_noyer.jpg', 1, 1), roughness: 0.45 }),
    velvet: std({ map: photo('l5_velours.jpg', 1, 1), color: '#c21f3a', roughness: 0.9 }),
    felt: std({ color: '#0d6b3c', roughness: 0.95 }),
    black: std({ color: '#121014', roughness: 0.5 }),
    neonGold: basic('#c9a066'), // gorges et filets : une lumière chaude et douce, pas un néon d'arcade
    neonPink: basic('#ff3fa4'), neonCyan: basic('#33e6ff'),
  };

  // ---------- lumières : peu nombreuses et sans ombres (les petites cartes graphiques suivent)
  scene.add(new THREE.HemisphereLight('#ffe0bf', '#2a1014', 0.65));
  for (const [x, y, z, c, i] of [
    [0, 5.4, 21, '#ffe0b0', 40], [0, 6.4, 3, '#ffd59a', 70], [-16, 6.3, -10, '#ffd59a', 55],
    [-17, 5.8, 9.5, '#ffbf80', 45], [16, 6.3, -12, '#ffd59a', 50], [16, 6.3, 8, '#ffd59a', 50],
  ]) { const l = new THREE.PointLight(c, i, 24, 1.4); l.position.set(x, y, z); scene.add(l); }

  // ---------- sols et plafonds
  // moquette de casino, sobre : fond lie-de-vin, médaillons et rinceaux dorés éteints, grain du tissu
  const carpet = canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#3a0f1a'; g.fillRect(0, 0, w, w);
    for (let k = 0; k < 5000; k++) { g.fillStyle = `rgba(${k % 2 ? 0 : 120},${k % 2 ? 0 : 40},${k % 2 ? 0 : 50},.08)`; g.fillRect((k * 7919) % w, (k * 104729) % w, 2, 2); }
    const c = w / 2;
    for (const [x, y] of [[0, 0], [w, 0], [0, w], [w, w], [c, c]]) {
      g.strokeStyle = '#8c6a34'; g.lineWidth = 3;
      for (let k = 0; k < 8; k++) { g.save(); g.translate(x, y); g.rotate((k / 8) * TAU); g.beginPath(); g.ellipse(0, -46, 14, 34, 0, 0, TAU); g.stroke(); g.restore(); }
      g.strokeStyle = '#2f4f52'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 92, 0, TAU); g.stroke();
      g.fillStyle = '#8c6a34'; g.beginPath(); g.arc(x, y, 10, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(140,106,52,.55)'; g.lineWidth = 2;
    for (const [x, y] of [[c, 0], [0, c], [w, c], [c, w]]) { g.beginPath(); g.moveTo(x - 30, y); g.quadraticCurveTo(x, y - 30, x + 30, y); g.quadraticCurveTo(x, y + 30, x - 30, y); g.stroke(); }
  }, [20, 15]);
  // le dessin de la moquette, et le tissage d'un vrai jacquard (Poly Haven) pour le relief et la matière
  const weave = new THREE.TextureLoader().load('tex/moquette_relief.jpg'); weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(70, 52);
  const hallFloor = add(new THREE.PlaneGeometry(48, 36), std({ map: carpet, bumpMap: weave, bumpScale: 1.2, roughness: 0.92 }), 0, 0, -2);
  hallFloor.rotation.x = -Math.PI / 2;
  const lobbyFloor = add(new THREE.PlaneGeometry(20, 10), std({ map: photo('l5_marbre_blanc.jpg', 5, 2.5), roughness: 0.12 }), 0, 0, 21);
  lobbyFloor.rotation.x = -Math.PI / 2;
  // bandes de marbre noir et tapis rouge du hall
  for (const x of [-9.4, 9.4]) box(1.2, 0.01, 10, M.marbleB, x, 0.005, 21);
  box(3, 0.015, 10, std({ map: photo('l5_velours.jpg', 2, 8), color: '#b0142c', roughness: 0.9 }), 0, 0.008, 21);
  box(3.4, 0.012, 10, M.gold, 0, 0.004, 21);
  // parquet du bar-restaurant
  const parquet = add(new THREE.PlaneGeometry(13.6, 12), std({ map: photo('l5_noyer.jpg', 4, 4), roughness: 0.35 }), -17.2, 0.01, 9.6);
  parquet.rotation.x = -Math.PI / 2;

  const coffer = canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#1c0f1a'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#2b1726'; g.fillRect(18, 18, w - 36, w - 36);
    g.strokeStyle = '#b88a2e'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, w - 20);
    g.strokeStyle = 'rgba(232,184,74,.45)'; g.lineWidth = 2; g.strokeRect(30, 30, w - 60, w - 60);
  }, [16, 12]);
  const ceil = add(new THREE.PlaneGeometry(48, 36), std({ map: coffer, roughness: 0.8 }), 0, HALL_H, -2); ceil.rotation.x = Math.PI / 2;
  const lceil = add(new THREE.PlaneGeometry(20, 10), std({ map: coffer, roughness: 0.8 }), 0, LOBBY_H, 21); lceil.rotation.x = Math.PI / 2;
  // gorges lumineuses au plafond
  for (const [x, z, w, d] of [[0, -19.6, 47, 0.1], [0, 15.6, 47, 0.1], [-23.6, -2, 0.1, 35], [23.6, -2, 0.1, 35]]) box(w, 0.08, d, M.neonGold, x, HALL_H - 0.25, z);

  // ---------- murs : papier peint, lambris de noyer, cimaise dorée
  const wallpaper = canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#2c0d16'; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(214,166,64,.16)'; g.lineWidth = 2;
    for (let k = -w; k < w * 2; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + w, w); g.moveTo(k + w, 0); g.lineTo(k, w); g.stroke(); }
    g.fillStyle = 'rgba(232,184,74,.26)';
    for (let x = 0; x <= w; x += 128) for (let y = 0; y <= w; y += 128) {
      const cx = x + 64, cy = y + 64;
      g.beginPath(); g.ellipse(cx, cy - 14, 8, 18, 0, 0, TAU); g.ellipse(cx - 14, cy + 6, 14, 7, -0.6, 0, TAU); g.ellipse(cx + 14, cy + 6, 14, 7, 0.6, 0, TAU); g.fill();
    }
  });
  function wall(x0, z0, x1, z1, h, y0 = 0) {
    const len = Math.hypot(x1 - x0, z1 - z0), alongX = Math.abs(z1 - z0) < 0.01;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rot = alongX ? 0 : Math.PI / 2;
    const wp = wallpaper.clone(); wp.wrapS = wp.wrapT = THREE.RepeatWrapping; wp.repeat.set(len / 2.6, (h - y0) / 2.6); wp.needsUpdate = true;
    box(len, h - y0, 0.3, std({ map: wp, roughness: 0.85 }), cx, y0 + (h - y0) / 2, cz).rotation.y = rot;
    if (y0 === 0) {
      box(len, 1.3, 0.42, std({ map: photo('l5_noyer.jpg', len / 2, 1), roughness: 0.4 }), cx, 0.65, cz).rotation.y = rot;
      box(len, 0.07, 0.48, M.gold, cx, 1.32, cz).rotation.y = rot;
      box(len, 0.12, 0.46, M.marbleB, cx, 0.06, cz).rotation.y = rot;
      if (alongX) solid(cx, cz, len / 2, 0.25); else solid(cx, cz, 0.25, len / 2);
    }
    box(len, 0.12, 0.42, M.gold, cx, h - 0.06, cz).rotation.y = rot;
  }
  wall(-24, -20, 24, -20, HALL_H); wall(-24, -20, -24, 16, HALL_H); wall(24, -20, 24, 16, HALL_H);
  wall(-24, 16, -6, 16, HALL_H); wall(6, 16, 24, 16, HALL_H); wall(-6, 16, 6, 16, HALL_H, 5);
  wall(-10, 16, -10, 26, LOBBY_H); wall(10, 16, 10, 26, LOBBY_H); wall(-10, 26, 10, 26, LOBBY_H);

  // ---------- enseignes
  function sign(text, sub, color, w = 6, h = 1.4) {
    const t = canvasTex(1024, Math.round(1024 * h / w), (g, Wd, Hd) => {
      g.clearRect(0, 0, Wd, Hd);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = Hd * (sub ? 0.5 : 0.7); g.font = `400 ${size}px Bungee, Impact, sans-serif`;
      while (g.measureText(text).width > Wd * 0.92 && size > 10) { size -= 4; g.font = `400 ${size}px Bungee, Impact, sans-serif`; }
      const y = sub ? Hd * 0.38 : Hd / 2;
      g.shadowColor = color; g.shadowBlur = 30; g.fillStyle = color; g.fillText(text, Wd / 2, y);
      g.shadowBlur = 8; g.fillStyle = '#fff6dc'; g.fillText(text, Wd / 2, y);
      if (sub) { g.shadowBlur = 0; g.fillStyle = '#f7ead2'; g.font = `800 ${Hd * 0.2}px Nunito, sans-serif`; g.fillText(sub, Wd / 2, Hd * 0.82); }
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  }
  const place = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };

  // ---------- modèles (Poly Haven) : chargés en arrière-plan, posés quand ils arrivent
  const gl = gltfLoader(), cache = new Map();
  const model = (url) => {
    if (!cache.has(url)) cache.set(url, new Promise((ok) => gl.load(url, (g) => ok(g.scene), undefined, (e) => { console.warn('modèle absent', url, e); ok(null); })));
    return cache.get(url);
  };
  function put(url, list, { hang = 0 } = {}) {
    model(url).then((src) => {
      if (!src || !alive) return;
      const bb = new THREE.Box3().setFromObject(src);
      for (const [x, y, z, ry = 0, s = 1] of list) {
        const o = src.clone(true); o.scale.setScalar(s); o.rotation.y = ry;
        o.position.set(x, hang ? hang - bb.max.y * s : y, z);
        scene.add(o);
      }
    });
  }
  const MD = 'models/', HOTEL = BR + 'models/hotel/', MALL = BR + 'models/mall/';

  const spots = [];
  const spot = (o) => { spots.push(o); return o; };

  // =============================================================== hall d'entrée
  for (const [x, z] of [[-6.6, 16.7], [6.6, 16.7], [-4.5, 19.5], [4.5, 19.5], [-4.5, 23.5], [4.5, 23.5]]) {
    add(new THREE.CylinderGeometry(0.42, 0.42, LOBBY_H, 24), M.marbleW, x, LOBBY_H / 2, z);
    add(new THREE.CylinderGeometry(0.58, 0.58, 0.35, 24), M.gold, x, 0.17, z);
    add(new THREE.CylinderGeometry(0.62, 0.45, 0.4, 24), M.gold, x, LOBBY_H - 0.2, z);
    solid(x, z, 0.5, 0.5);
  }
  // cordons de velours le long du tapis rouge
  const rope = std({ color: '#a3122b', roughness: 0.7 });
  for (const side of [-1, 1]) {
    const xs = side * 1.9, posts = [17.5, 19.5, 21.5, 23.5];
    for (const z of posts) {
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 12), M.gold, xs, 0.5, z);
      add(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 20), M.gold, xs, 0.03, z);
      add(new THREE.SphereGeometry(0.07, 14, 10), M.gold, xs, 1.0, z);
    }
    for (let i = 0; i < posts.length - 1; i++) {
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(xs, 0.92, posts[i]), new THREE.Vector3(xs, 0.7, (posts[i] + posts[i + 1]) / 2), new THREE.Vector3(xs, 0.92, posts[i + 1])]);
      add(new THREE.TubeGeometry(c, 16, 0.03, 8), rope, 0, 0, 0);
    }
  }
  // portes vitrées de l'entrée (la nuit dehors)
  const nightTex = canvasTex(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1430'); gr.addColorStop(0.7, '#1c2a52'); gr.addColorStop(1, '#3a2a40');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 30; k++) { g.fillStyle = `rgba(255,${180 + (k * 7) % 70},120,${0.3 + (k % 5) * 0.1})`; g.beginPath(); g.arc((k * 53) % w, h * 0.6 + ((k * 37) % 120), 2 + (k % 3), 0, TAU); g.fill(); }
  });
  const glass = std({ map: nightTex, emissive: '#ffffff', emissiveMap: nightTex, emissiveIntensity: 0.6, roughness: 0.05, metalness: 0.3 });
  for (const x of [-4, 0, 4]) {
    box(3.2, 4.2, 0.1, M.gold, x, 2.1, 25.8);
    box(1.45, 3.9, 0.05, glass, x - 0.77, 2.0, 25.72); box(1.45, 3.9, 0.05, glass, x + 0.77, 2.0, 25.72);
    box(0.06, 0.6, 0.12, M.chrome, x - 0.12, 1.1, 25.65); box(0.06, 0.6, 0.12, M.chrome, x + 0.12, 1.1, 25.65);
  }
  place(sign('ENTRÉE', null, '#ffcc55', 2.4, 0.5), 0, 4.75, 25.6, Math.PI);
  // grande enseigne au-dessus de l'arche, côté hall
  place(sign('ARCADIA CASINO', 'Machines · Roulette · Cartes · Grande roue', '#ffcc55', 9, 1.4), 0, 5.2, 16.2);
  // caisse (accueil) à l'ouest, salon d'attente à l'est
  box(1.0, 1.1, 4, M.walnut, -8.3, 0.55, 21);
  box(1.2, 0.06, 4.2, M.marbleB, -8.3, 1.13, 21);
  box(1.02, 0.08, 4.02, M.gold, -8.3, 0.95, 21);
  solid(-8.3, 21, 0.65, 2.1);
  place(sign('CAISSE', null, '#33e6ff', 2, 0.45), -9.82, 3.1, 21, Math.PI / 2);
  put(HOTEL + 'CashRegister_01.glb', [[-8.3, 1.16, 20.2, Math.PI / 2]]);
  put(HOTEL + 'sofa_02.glb', [[8.6, 0, 19.6, -Math.PI / 2], [8.6, 0, 22.6, -Math.PI / 2]]);
  solid(8.6, 21.1, 0.6, 2.6);
  put(HOTEL + 'potted_plant_02.glb', [[-9.2, 0, 17], [9.2, 0, 17], [-9.2, 0, 25.2], [9.2, 0, 25.2], [-5.2, 0, 15.4], [5.2, 0, 15.4]]);
  put(HOTEL + 'Chandelier_01.glb', [[0, 0, 19.5, 0, 1.4], [0, 0, 23, 0, 1.4]], { hang: LOBBY_H });
  // bustes sur colonnes de marbre noir, devant l'arche
  for (const x of [-8, 8]) { box(0.6, 1.2, 0.6, M.marbleB, x, 0.6, 17.2); solid(x, 17.2, 0.35, 0.35); }
  put(HOTEL + 'marble_bust_01.glb', [[-8, 1.2, 17.2, 0], [8, 1.2, 17.2, 0]]);
  spot({ id: 'entree', kind: 'place', title: 'Entrée', x: 0, z: 24, reach: 0, stand: { x: 0, z: 24.5, yaw: 0 }, ready: true });

  // =============================================================== la grande roue (centre)
  const wheelG = new THREE.Group(); wheelG.position.set(WHEEL.x, 0, WHEEL.z); scene.add(wheelG);
  add(new THREE.CylinderGeometry(4.6, 4.8, 0.22, 64), M.marbleB, 0, 0.11, 0, wheelG);
  add(new THREE.TorusGeometry(4.7, 0.05, 8, 96), M.gold, 0, 0.23, 0, wheelG).rotation.x = Math.PI / 2;
  box(1.8, 0.9, 1.2, M.gold, 0, 0.67, 0, wheelG);
  box(0.5, 1.6, 0.6, M.gold, 0, 1.8, 0, wheelG);
  const wheelFace = canvasTex(1024, 1024, (g, Wd) => {
    const c = Wd / 2, r = Wd / 2 - 4;
    SLICES.forEach((amt, i) => {
      const a0 = -Math.PI / 2 + i * STEP, a1 = a0 + STEP;
      g.beginPath(); g.moveTo(c, c); g.arc(c, c, r, a0, a1); g.closePath();
      g.fillStyle = SLICE_COLOR[amt]; g.fill();
      g.strokeStyle = '#f7d77a'; g.lineWidth = 6; g.stroke();
      g.save(); g.translate(c, c); g.rotate(a0 + STEP / 2);
      g.textAlign = 'right'; g.textBaseline = 'middle';
      g.fillStyle = amt === 2000 ? '#3a1a00' : '#fff'; g.font = `400 ${amt >= 1000 ? 52 : 60}px Bungee, Impact, sans-serif`;
      g.fillText(`${amt / 100} €`, r - 30, 0);
      g.restore();
    });
    g.fillStyle = '#1a0b12'; g.beginPath(); g.arc(c, c, r * 0.3, 0, TAU); g.fill();
    g.strokeStyle = '#f7d77a'; g.lineWidth = 12; g.beginPath(); g.arc(c, c, r * 0.3, 0, TAU); g.stroke();
    g.fillStyle = '#ffd34d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 54px Bungee, Impact, sans-serif'; g.fillText('ARCADIA', c, c - 8);
    g.font = '800 34px Nunito, sans-serif'; g.fillStyle = '#f7ead2'; g.fillText('toutes les 3 h', c, c + 46);
  });
  const spinner = new THREE.Group(); spinner.position.set(0, WHEEL.y, 0.45); wheelG.add(spinner);
  add(new THREE.CylinderGeometry(WHEEL.r + 0.12, WHEEL.r + 0.12, 0.3, 72), M.walnut, 0, 0, 0, spinner).rotation.x = Math.PI / 2;
  add(new THREE.CircleGeometry(WHEEL.r, 96), std({ map: wheelFace, roughness: 0.35, emissive: '#ffffff', emissiveMap: wheelFace, emissiveIntensity: 0.35 }), 0, 0, 0.16, spinner);
  for (let i = 0; i < SLICES.length; i++) { // tétons dorés entre les cases
    const a = Math.PI / 2 - i * STEP;
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 8), M.gold, Math.cos(a) * (WHEEL.r - 0.08), Math.sin(a) * (WHEEL.r - 0.08), 0.24, spinner).rotation.x = Math.PI / 2;
  }
  add(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 24), M.gold, 0, 0, 0.26, spinner).rotation.x = Math.PI / 2;
  // couronne d'ampoules (fixe) et pointeur
  const bulbOn = basic('#fff3c4'), bulbOff = std({ color: '#7a5a20', roughness: 0.4 });
  const bulbs = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    bulbs.push(add(new THREE.SphereGeometry(0.075, 10, 8), i % 2 ? bulbOn : bulbOff, Math.cos(a) * (WHEEL.r + 0.32), WHEEL.y + Math.sin(a) * (WHEEL.r + 0.32), 0.5, wheelG));
  }
  add(new THREE.TorusGeometry(WHEEL.r + 0.32, 0.09, 10, 96), M.gold, 0, WHEEL.y, 0.42, wheelG);
  // pointeur : un triangle rouge cerclé d'or, pointe vers le bas, posé devant la roue
  const tri = (w, h) => new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, h), new THREE.Vector2(w / 2, h), new THREE.Vector2(0, 0)]));
  add(tri(0.56, 0.62), M.gold, 0, WHEEL.y + WHEEL.r - 0.2, 0.7, wheelG);
  add(tri(0.42, 0.5), std({ color: '#e8173a', metalness: 0.3, roughness: 0.3 }), 0, WHEEL.y + WHEEL.r - 0.13, 0.71, wheelG);
  add(new THREE.SphereGeometry(0.1, 14, 10), M.gold, 0, WHEEL.y + WHEEL.r + 0.4, 0.66, wheelG);
  place(sign('GRANDE ROUE', null, '#ffcc55', 4.4, 0.75), WHEEL.x, HALL_H - 0.5, WHEEL.z + 0.5);
  place(sign('GRATUITE', 'toutes les 3 h · de 3 € à 20 €', '#ffcc55', 1.7, 0.6), WHEEL.x, 0.75, WHEEL.z + 0.62);
  solid(WHEEL.x, WHEEL.z, 1.3, 0.8);
  spot({ id: 'wheel', kind: 'wheel', title: 'Grande roue', x: WHEEL.x, z: WHEEL.z, reach: 6.5, stand: { x: WHEEL.x, z: WHEEL.z + 6.5, yaw: 0 }, ready: true });
  put(MD + 'Chandelier_02.glb', [[-7, 0, 3, 0, 1.3], [7, 0, 3, 0, 1.3]], { hang: HALL_H });

  const W = { angle: 0, from: 0, to: 0, t: 0, dur: 0, done: null, lastSlice: 0, blink: 0, ph: -1 };
  function spinWheelTo(index, done, dur = 6.5) {
    // la case i a son centre à (i + ½) × pas, dans le sens des aiguilles d'une montre depuis le haut ;
    // tourner la roue de +φ (sens inverse) l'amène sous le pointeur quand φ = (i + ½) × pas (modulo un tour)
    const target = (index + 0.5) * STEP;
    let to = W.angle - (W.angle % TAU) + target;
    while (to - W.angle < TAU * 4) to += TAU;
    Object.assign(W, { from: W.angle, to, t: 0, dur, done });
  }

  // =============================================================== machines à sous (nord-ouest)
  const screens = new Map();
  const machineMats = ['#b3122c', '#1f4fb8', '#128a4c', '#6c22b5', '#c0661a', '#0f7f8f'].map((c) => std({ color: c, metalness: 0.4, roughness: 0.25 }));
  const ledMats = ['#c4587a', '#5a9fb8', '#c9a95a'].map(basic);
  const marquee = canvasTex(512, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a0b14'); gr.addColorStop(1, '#100408');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ffcc55'; g.shadowBlur = 18;
    g.fillStyle = '#ffd34d'; g.font = '400 66px Bungee, Impact, sans-serif'; g.fillText('FRUIT ROYAL', w / 2, h / 2 + 4);
  });
  const marqueeMat = new THREE.MeshBasicMaterial({ map: marquee, toneMapped: false });
  const glassMat = std({ color: '#ffffff', transparent: true, opacity: 0.08, roughness: 0, metalness: 1 });
  // ---- symboles de la grande borne Huff N' More Puff, rendus une fois en vraie 3D (vernis, chrome, reflets de la salle)
  // dans une petite scène à part, puis copiés en images pour l'écran de la borne (view/mine-screen.js : setSymbolArt).
  const SYM_PX = 256;
  function symbolObject(key) {
    const o = new THREE.Group();
    const gold = new THREE.MeshPhysicalMaterial({ color: '#f2b53a', metalness: 1, roughness: 0.22, clearcoat: 0.4 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.95, roughness: 0.16 });
    const pigBase = () => {
      const skin = new THREE.MeshPhysicalMaterial({ color: '#ffa8c4', roughness: 0.45, clearcoat: 0.25 });
      const snoutMat = new THREE.MeshPhysicalMaterial({ color: '#ff709a', roughness: 0.4 });
      const dark = new THREE.MeshStandardMaterial({ color: '#1e100c', roughness: 0.3 });
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 36, 24), skin); head.position.y = 0.08; o.add(head);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.16, 28), snoutMat);
      snout.rotation.x = Math.PI / 2; snout.scale.set(1.25, 1, 0.9); snout.position.set(0, -0.02, 0.43); o.add(snout);
      for (const sx of [-0.09, 0.09]) {
        const nos = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 14), dark);
        nos.rotation.x = Math.PI / 2; nos.position.set(sx, -0.02, 0.51); o.add(nos);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), dark);
        eye.position.set(sx * 2.1, 0.16, 0.41); o.add(eye);
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 16), skin);
        ear.position.set(sx * 3.5, 0.46, 0.04); ear.rotation.z = -sx * 0.55; o.add(ear);
      }
    };
    if (key === 'pepite') { // casque de chantier jaune avec médaillon rouge & or du cochon devant
      const yellow = new THREE.MeshPhysicalMaterial({ color: '#ffd018', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 });
      o.add(new THREE.Mesh(new THREE.SphereGeometry(0.56, 40, 20, 0, TAU, 0, Math.PI / 2), yellow));
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.06, 40), yellow);
      brim.position.set(0, 0.02, 0.08); brim.scale.set(0.95, 1, 1.15); o.add(brim);
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 10, 32, Math.PI), yellow);
      ridge.rotation.y = Math.PI / 2; ridge.position.y = 0.2; o.add(ridge);
      // écusson rond du cochon sur le devant du casque
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#991b1b'; g.beginPath(); g.arc(64, 64, 60, 0, TAU); g.fill();
      g.strokeStyle = '#ffd34d'; g.lineWidth = 10; g.stroke();
      g.fillStyle = '#ffa8c4'; g.beginPath(); g.arc(64, 68, 34, 0, TAU); g.fill();
      g.fillStyle = '#ff6b9a'; g.beginPath(); g.ellipse(64, 76, 16, 11, 0, 0, TAU); g.fill();
      g.fillStyle = '#2a120a'; g.beginPath(); g.arc(52, 58, 5, 0, TAU); g.arc(76, 58, 5, 0, TAU); g.fill();
      const badge = new THREE.Mesh(new THREE.CircleGeometry(0.21, 24), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
      badge.position.set(0, 0.25, 0.52); badge.rotation.x = -0.35; o.add(badge);
      o.rotation.set(0.3, -0.32, 0); o.position.y = -0.15;
    } else if (key === 'mineur') { // cochon en salopette bleue, chemise rouge et casquette bleue
      pigBase();
      const blue = new THREE.MeshPhysicalMaterial({ color: '#1d4ed8', roughness: 0.35, clearcoat: 0.9 });
      const red = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16, 0, TAU, 0, Math.PI / 2), blue); dome.position.y = 0.28; o.add(dome);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.54, 0.05, 32), blue); brim.position.set(0, 0.28, 0.14); brim.scale.set(1, 1, 1.2); o.add(brim);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.42, 24), blue); body.position.y = -0.45; o.add(body);
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.2, 0.42), red); shirt.position.y = -0.3; o.add(shirt);
      o.rotation.set(0.1, -0.25, 0);
    } else if (key === 'chariot') { // cochon notable en costume violet/bleu et cravate rouge (photo 4)
      pigBase();
      const suit = new THREE.MeshStandardMaterial({ color: '#4338ca', roughness: 0.5 });
      const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
      const tieMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
      const hair = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.7 });
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), hair); tuft.scale.set(1.4, 0.6, 1); tuft.position.set(0, 0.53, 0.12); o.add(tuft);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.44, 24), suit); body.position.y = -0.44; o.add(body);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.36), white); collar.position.set(0, -0.35, 0.15); o.add(collar);
      const tie = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 4), tieMat); tie.position.set(0, -0.42, 0.34); tie.rotation.z = Math.PI; o.add(tie);
      o.rotation.set(0.1, 0.2, 0);
    } else if (key === 'lanterne') { // caisse en bois ouverte remplie d'outils (photo 4)
      const wood = new THREE.MeshStandardMaterial({ color: '#c4813d', roughness: 0.75 });
      const darkWood = new THREE.MeshStandardMaterial({ color: '#78441a', roughness: 0.85 });
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.58, 0.66), wood); crate.position.y = -0.18; o.add(crate);
      for (const sy of [-0.34, -0.18, -0.02]) { const slat = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.04, 0.7), darkWood); slat.position.y = sy; o.add(slat); }
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 12), darkWood); handle.rotation.z = Math.PI / 2; handle.position.y = 0.48; o.add(handle);
      for (const sx of [-0.52, 0.52]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.12), wood); post.position.set(sx, 0.25, 0); o.add(post); }
      // scie et marteau qui dépassent
      const saw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.03), chrome); saw.position.set(-0.2, 0.25, -0.05); saw.rotation.z = 0.22; o.add(saw);
      const ham = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.12), chrome); ham.position.set(0.22, 0.34, 0.1); ham.rotation.z = -0.35; o.add(ham);
      o.rotation.set(0.25, -0.35, 0);
    } else if (key === 'dynamite') { // mètre ruban carré arrondi orange/jaune (photos 1 & 5)
      const orange = new THREE.MeshPhysicalMaterial({ color: '#f97316', roughness: 0.28, clearcoat: 0.8 });
      const rubber = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.8 });
      const yellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.38, 28), orange);
      body.rotation.x = Math.PI / 2; body.scale.set(1.05, 1, 1); o.add(body);
      const side = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.42, 24), rubber); side.rotation.x = Math.PI / 2; o.add(side);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 0.38), orange); base.position.y = -0.28; o.add(base);
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.22), yellow); tape.position.set(0.55, -0.36, 0); o.add(tape);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.24), chrome); tip.position.set(0.83, -0.38, 0); o.add(tip);
      o.rotation.set(0.2, -0.4, 0);
    } else if (key === 'wild') { // Grand Méchant Loup 3D + plaque WILD
      const fur = new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.7 });
      const muzzleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      const dark = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.3 });
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 32, 24), fur); head.scale.set(1.05, 0.95, 1); head.position.y = 0.15; o.add(head);
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.56, 20), muzzleMat); snout.rotation.x = Math.PI / 2; snout.position.set(0, 0.06, 0.45); o.add(snout);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), dark); nose.position.set(0, 0.08, 0.72); o.add(nose);
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 16), fur); ear.position.set(sx * 0.32, 0.62, 0); ear.rotation.z = -sx * 0.25; o.add(ear);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), eyeMat); eye.position.set(sx * 0.2, 0.24, 0.44); o.add(eye);
      }
      const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#fff'; g.font = '400 72px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('WILD', 128, 70);
      const t = new THREE.CanvasTexture(c);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.36, 0.22), gold); bar.position.set(0, -0.4, 0.28); o.add(bar);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.32), new THREE.MeshPhysicalMaterial({ color: '#f2b53a', metalness: 1, roughness: 0.18, bumpMap: t, bumpScale: -6 }));
      top.position.set(0, -0.4, 0.395); o.add(top);
      o.rotation.set(0.15, -0.25, 0);
    } else if (key === 'roue') { // scie circulaire jaune & noire avec lame chromée (photo 1)
      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.05, 48), chrome); blade.rotation.x = Math.PI / 2; o.add(blade);
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 4), chrome);
        tooth.position.set(Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0); tooth.rotation.z = a - Math.PI / 2 - 0.35; o.add(tooth);
      }
      const guard = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.18, 12, 24, Math.PI * 1.1), new THREE.MeshPhysicalMaterial({ color: '#facc15', roughness: 0.25, clearcoat: 0.8 }));
      guard.rotation.z = 0.3; guard.position.z = 0.04; o.add(guard);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.28), new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6 }));
      grip.position.set(-0.25, 0.48, 0.06); grip.rotation.z = 0.4; o.add(grip);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 24), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3 }));
      hub.rotation.x = Math.PI / 2; o.add(hub);
      o.rotation.set(-0.1, 0.28, 0);
    }
    return o;
  }
  // rend chaque symbole dans une cible hors écran et le recopie dans un canvas (fond transparent)
  function renderSymbols(keys) {
    const rt = new THREE.WebGLRenderTarget(SYM_PX, SYM_PX, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene(); sc.environment = scene.environment; sc.environmentIntensity = 1.8;
    const key = new THREE.DirectionalLight('#fff2dc', 4.2); key.position.set(-2, 3, 3); sc.add(key);
    sc.add(new THREE.AmbientLight('#ffffff', 0.8));
    const rim = new THREE.DirectionalLight('#ffb070', 2.2); rim.position.set(2.5, 1, -2); sc.add(rim);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 20); cam.position.set(0, 0, 4.2); cam.lookAt(0, 0, 0);
    const buf = new Uint8Array(SYM_PX * SYM_PX * 4), out = {};
    const prevColor = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    for (const k of keys) {
      const obj = symbolObject(k); if (!obj.children.length) continue;
      const bb = new THREE.Box3().setFromObject(obj), size = bb.getSize(new THREE.Vector3()), mid = bb.getCenter(new THREE.Vector3());
      const holder = new THREE.Group(); holder.add(obj); obj.position.sub(mid); holder.scale.setScalar(2.15 / Math.max(size.x, size.y, size.z * 0.8)); sc.add(holder);
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, SYM_PX, SYM_PX, buf);
      const c = document.createElement('canvas'); c.width = c.height = SYM_PX;
      const g = c.getContext('2d'), img = g.createImageData(SYM_PX, SYM_PX);
      for (let y = 0; y < SYM_PX; y++) img.data.set(buf.subarray((SYM_PX - 1 - y) * SYM_PX * 4, (SYM_PX - y) * SYM_PX * 4), y * SYM_PX * 4); // la cible est à l'envers
      g.putImageData(img, 0, 0);
      out[k] = c;
      sc.remove(holder);
      holder.traverse((o2) => { if (o2.geometry) o2.geometry.dispose(); });
    }
    renderer.setRenderTarget(null); renderer.setClearColor(prevColor, prevAlpha);
    rt.dispose();
    return out;
  }
  function makeSymbolArt() {
    if (!alive) return;
    setSymbolArt(renderSymbols(['pepite', 'mineur', 'chariot', 'lanterne', 'dynamite', 'wild', 'roue']));
  }

  // ---- les grandes bornes « Huff N' More Puff », comme les grandes machines de casino d'aujourd'hui :
  // une carrosserie sculptée d'une seule pièce (profil extrudé, arêtes arrondies : socle, pupitre qui avance,
  // colonne d'écran légèrement penchée, chapeau arrondi), un écran vertical concave, des LED qui courent le long
  // du profil, un fronton à ampoules, des boutons éclairés, un monnayeur, un halo de lumière au sol.
  // Les gros gains font jaillir des pièces en 3D et mettent les LED en fête (effets vus par tout le salon).
  const MINE_SEATS = [12, 13, 14]; // la rangée la plus proche de l'allée
  const SCR_W = 0.8, SCR_H = 1.36, SCR_Y = 1.74, BEND = 0.08;
  const bent = (w, h, bend) => {
    const geo = new THREE.PlaneGeometry(w, h, 1, 24), pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) { const t = pos.getY(k) / (h / 2); pos.setZ(k, bend * t * t); }
    geo.computeVertexNormals();
    return geo;
  };
  // profil de la carrosserie (u : vers le joueur, v : hauteur), extrudé sur la largeur de la borne
  const BODY_W = 0.92;
  const bodyGeo = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.36, 0); s.lineTo(0.3, 0); s.lineTo(0.34, 0.08); s.lineTo(0.36, 0.76);
    s.quadraticCurveTo(0.47, 0.82, 0.45, 0.9); s.lineTo(0.17, 1.02);
    s.lineTo(0.1, 1.04); s.quadraticCurveTo(0.02, 1.8, 0.02, 2.4); // colonne d'écran creusée : l'écran se pose devant
    s.quadraticCurveTo(-0.02, 2.5, -0.18, 2.5); s.quadraticCurveTo(-0.36, 2.48, -0.36, 2.3); s.lineTo(-0.36, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: BODY_W - 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 16 });
    geo.translate(0, 0, -(BODY_W - 0.04) / 2);
    geo.rotateY(-Math.PI / 2); // u → +z (vers le joueur), épaisseur → x
    return geo;
  })();
  // bord avant du profil, suivi par les LED (côtés gauche et droit)
  const ledPath = (x) => new THREE.CatmullRomCurve3([[0.31, 0.04], [0.37, 0.7], [0.46, 0.86], [0.18, 1.0], [0.11, 1.12], [0.08, 1.8], [0.03, 2.38], [-0.06, 2.49]].map(([u, v]) => new THREE.Vector3(x, v, u)));
  // texture des LED : des taches de lumière espacées, qu'on fait défiler pour les faire courir
  const chase = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 4;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 128, 0);
    gr.addColorStop(0, 'rgba(255,255,255,.15)'); gr.addColorStop(0.35, '#ffffff'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(0.65, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,.15)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 4);
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(10, 1); return t;
  })();
  const mineBody = std({ color: '#111216', metalness: 0.78, roughness: 0.24 });
  const mineTrim = std({ color: '#d8dee9', metalness: 1, roughness: 0.18 });
  const deckTex = canvasTex(512, 160, (g, w) => {
    g.fillStyle = '#0c1c0f'; g.fillRect(0, 0, w, 160);
    g.fillStyle = '#4ade80'; g.font = '800 24px Nunito, sans-serif'; g.textAlign = 'center'; g.fillText('CHOISIS TA MISE', w / 2, 36);
    ['0,20', '0,50', '1', '2', '5'].forEach((t, k) => {
      const x = 52 + k * 102; g.fillStyle = '#14381b'; g.beginPath(); g.arc(x, 100, 36, 0, TAU); g.fill();
      g.strokeStyle = '#4ade80'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#fff'; g.font = '900 22px Nunito, sans-serif'; g.fillText(t + ' €', x, 108);
    });
  });
  const panelTex = canvasTex(512, 384, (g, w, h) => { // façade du socle noir laqué, grille et plaque
    g.fillStyle = '#0e0f14'; g.fillRect(0, 0, w, h);
    for (const cx of [110, 402]) { g.fillStyle = '#050608'; g.beginPath(); g.arc(cx, 150, 70, 0, TAU); g.fill(); g.fillStyle = '#252834'; for (let y = -60; y <= 60; y += 12) for (let x = -60; x <= 60; x += 12) if (x * x + y * y < 3400) { g.beginPath(); g.arc(cx + x, 150 + y, 3, 0, TAU); g.fill(); } }
    g.fillStyle = '#d8dee9'; g.fillRect(150, 300, 212, 46); g.fillStyle = '#0e0f14'; g.font = '400 28px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('ARCADIA', w / 2, 334);
  });
  const topTex = canvasTex(512, 160, (g, w, h) => { // fronton ciel bleu et nuages avec le vrai logo HUFF N' MORE PUFF
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1874dc'); gr.addColorStop(0.7, '#76ccff'); gr.addColorStop(1, '#d8f4ff');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.92)';
    for (const [cx, cy, r] of [[40, 128, 42], [95, 134, 46], [420, 130, 45], [472, 124, 40], [180, 32, 24], [340, 28, 22]]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    // HUFF (jaune bloc) + N'
    g.font = '400 54px Bungee, Impact, sans-serif'; g.lineWidth = 10; g.strokeStyle = '#180c04'; g.strokeText('HUFF', 165, 50);
    const yg = g.createLinearGradient(0, 20, 0, 80); yg.addColorStop(0, '#fff799'); yg.addColorStop(0.5, '#facc15'); yg.addColorStop(1, '#ca8a04');
    g.fillStyle = yg; g.fillText('HUFF', 165, 50);
    g.font = '400 24px Bungee, Impact, sans-serif'; g.lineWidth = 6; g.strokeText("N'", 272, 54); g.fillStyle = '#fff'; g.fillText("N'", 272, 54);
    // MORE (rouge vif)
    g.font = '400 32px Bungee, Impact, sans-serif'; g.lineWidth = 8; g.strokeText('MORE', 155, 112);
    g.fillStyle = '#ef4444'; g.fillText('MORE', 155, 112);
    // PUFF (bleu glacier nuage)
    g.font = '400 56px Bungee, Impact, sans-serif'; g.lineWidth = 10; g.strokeStyle = '#1e3a8a'; g.strokeText('PUFF', 345, 102);
    const pg = g.createLinearGradient(0, 72, 0, 132); pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.55, '#bae6fd'); pg.addColorStop(1, '#38bdf8');
    g.fillStyle = pg; g.fillText('PUFF', 345, 102);
  });
  const glowTex = (() => { // halo de lumière posé au sol devant la borne
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const bulbGeo = new THREE.SphereGeometry(0.018, 8, 6), btnGeo = new THREE.BoxGeometry(0.08, 0.02, 0.05);
  function buildMine(g, i) {
    add(bodyGeo, mineBody, 0, 0, 0, g);
    // façade du socle, plaque et haut-parleurs ; monnayeur à voyant vert
    add(new THREE.PlaneGeometry(0.62, 0.46), std({ map: panelTex, roughness: 0.5, metalness: 0.3 }), 0, 0.42, 0.361, g);
    box(0.12, 0.05, 0.03, M.black, 0.3, 0.68, 0.37, g);
    add(new THREE.PlaneGeometry(0.06, 0.008), basic('#5dff9a'), 0.3, 0.68, 0.386, g);
    // pupitre : écran tactile des mises, boutons éclairés, gros bouton de lancer
    const deck = new THREE.Group(); deck.position.set(0, 0.95, 0.3); deck.rotation.x = -0.42; g.add(deck);
    add(new THREE.PlaneGeometry(0.42, 0.13), new THREE.MeshBasicMaterial({ map: deckTex, toneMapped: false }), -0.14, 0.012, 0.0, deck).rotation.x = -Math.PI / 2;
    const btnMats = ['#ff5a4a', '#5dd6ff', '#5dff9a', '#ffd34d'].map((c) => { const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); m.userData.base = c; return m; });
    btnMats.forEach((m, k) => add(btnGeo, m, -0.3 + k * 0.1, 0.012, 0.1, deck));
    const spinBtn = add(new THREE.CylinderGeometry(0.07, 0.075, 0.03, 28), new THREE.MeshBasicMaterial({ color: '#ffb02e', toneMapped: false }), 0.29, 0.02, 0.02, deck);
    add(new THREE.TorusGeometry(0.075, 0.008, 8, 28), mineTrim, 0.29, 0.03, 0.02, deck).rotation.x = Math.PI / 2;
    // écran vertical concave, légèrement penché comme la colonne, et sa vitre
    const scr = createMineScreen(MINE_STOPS(i));
    const tex = new THREE.CanvasTexture(scr.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const sg = new THREE.Group(); sg.position.set(0, SCR_Y, 0.1); sg.rotation.x = -0.055; g.add(sg);
    add(bent(SCR_W, SCR_H, BEND), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0, 0, sg);
    add(bent(SCR_W + 0.02, SCR_H + 0.02, BEND), std({ color: '#ffffff', transparent: true, opacity: 0.07, roughness: 0.03, metalness: 1 }), 0, 0, 0.004, sg);
    for (const sx of [-1, 1]) add(bent(0.025, SCR_H + 0.04, BEND), mineTrim, sx * (SCR_W / 2 + 0.012), 0, 0.002, sg);
    // LED qui courent le long des deux arêtes avant, et sous le pupitre
    const led = new THREE.MeshBasicMaterial({ map: chase.clone(), color: '#ffb02e', toneMapped: false });
    led.map.needsUpdate = true;
    for (const sx of [-1, 1]) add(new THREE.TubeGeometry(ledPath(sx * (BODY_W / 2 + 0.005)), 90, 0.013, 6), led, 0, 0, 0, g);
    box(0.84, 0.018, 0.02, led, 0, 0.8, 0.44, g);
    // fronton : enseigne et ampoules qui clignotent (deux groupes allumés tour à tour)
    const tg = new THREE.Group(); tg.position.set(0, 2.66, -0.12); g.add(tg);
    box(0.94, 0.3, 0.1, mineBody, 0, 0, 0, tg);
    add(new THREE.PlaneGeometry(0.86, 0.24), new THREE.MeshBasicMaterial({ map: topTex, toneMapped: false }), 0, 0, 0.052, tg);
    const pts = [];
    for (let k = 0; k < 14; k++) pts.push([-0.45 + k * (0.9 / 13), 0.14], [-0.45 + k * (0.9 / 13), -0.14]);
    for (let k = 1; k < 4; k++) pts.push([-0.47, -0.14 + k * 0.07], [0.47, -0.14 + k * 0.07]);
    const bulbs = [0, 1].map((h) => {
      const mesh = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial({ color: '#fff1c0', toneMapped: false }), pts.length);
      const o = new THREE.Object3D(); let n2 = 0;
      pts.forEach(([x, y], k) => { if (k % 2 === h) { o.position.set(x, y, 0.06); o.updateMatrix(); mesh.setMatrixAt(n2++, o.matrix); } });
      mesh.count = n2; tg.add(mesh); return mesh;
    });
    // halo au sol, de la couleur des LED
    const glow = add(new THREE.PlaneGeometry(1.8, 1.4), new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffb02e', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 0, 0.012, 0.75, g);
    glow.rotation.x = -Math.PI / 2;
    return { scr, tex, led, spinBtn, btnMats, bulbs, glow };
  }
  const MINE_STOPS = (i) => MINE.reels.map((r, k) => (i * 7 + k * 11) % r.length);

  // pièces en 3D qui jaillissent d'une borne sur un gros gain (un seul jeu d'instances pour tout le casino)
  const COINS = 90;
  const coinMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 16), std({ color: '#e8b84a', metalness: 1, roughness: 0.25 }), COINS);
  coinMesh.count = 0; coinMesh.frustumCulled = false; scene.add(coinMesh);
  const coins = [];
  function coinBurst(m, n) {
    for (let k = 0; k < n && coins.length < COINS; k++) {
      const a = Math.random() * TAU, sp = 1 + Math.random() * 2.2;
      coins.push({ x: m.x + (Math.random() - 0.5) * 0.5, y: 2.5, z: m.z + 0.2, vx: Math.cos(a) * sp * 0.6, vy: 2 + Math.random() * 3, vz: 0.8 + Math.random() * 1.8, rx: Math.random() * 6, ry: Math.random() * 6, life: 3.2 + Math.random() * 1.2, age: -k * 0.03 });
    }
  }
  const coinObj = new THREE.Object3D();
  function stepCoins(dt) {
    for (const c of coins) {
      c.age += dt; if (c.age < 0) continue;
      c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += dt * 9; c.ry += dt * 6;
      if (c.y < 0.01) { c.y = 0.01; c.vy = -c.vy * 0.35; c.vx *= 0.6; c.vz *= 0.6; c.rx *= 0.5; }
    }
    for (let k = coins.length - 1; k >= 0; k--) if (coins[k].age > coins[k].life) coins.splice(k, 1);
    let n2 = 0;
    for (const c of coins) {
      if (c.age < 0) continue;
      const fade = Math.min(1, (c.life - c.age) * 2);
      coinObj.position.set(c.x, c.y, c.z); coinObj.rotation.set(c.rx, c.ry, 0); coinObj.scale.setScalar(fade); coinObj.updateMatrix();
      coinMesh.setMatrixAt(n2++, coinObj.matrix);
    }
    coinMesh.count = n2; coinMesh.instanceMatrix.needsUpdate = true;
  }
  // ce qui se passe sur l'écran d'une borne se voit sur la borne : LED en fête, pièces, boutons
  function mineEffect(m, kind, tier) {
    const now = performance.now();
    if (kind === 'bigwin') { m.party = now + (tier === 'EPIC WIN' ? 7000 : tier === 'MEGA WIN' ? 5500 : 4200); coinBurst(m, tier === 'EPIC WIN' ? 90 : tier === 'MEGA WIN' ? 60 : 35); }
    else if (kind === 'feature') m.party = Math.max(m.party || 0, now + 2500);
    else if (kind === 'win' || kind === 'up' || kind === 'land') m.flash = now + 500;
  }


  const stools = [];
  let n = 0;
  for (const z of [-17.2, -11.2, -5.2]) for (let k = 0; k < 6; k++) {
    const x = -21 + k * 2.05, i = n++;
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    if (MINE_SEATS.includes(i)) {
      const id = 'slot' + i, b = buildMine(g, i);
      screens.set(id, { id, x, z, mine: b.scr, tex: b.tex, led: b.led, spinBtn: b.spinBtn, btnMats: b.btnMats, bulbs: b.bulbs, glow: b.glow, tag: null, lastPaint: 0,
        party: 0, flash: 0, seatPose: { x, y: 1.6, z: z + 1.62, yaw: 0, pitch: -0.07 } });
      b.scr.paint(); b.tex.needsUpdate = true;
      solid(x, z, 0.5, 0.42);
      stools.push([x, 0, z + 1.0, 0, 0.85]);
      spot({ id, kind: 'slots', machine: 'mine', title: `Huff N' More Puff n° ${MINE_SEATS.indexOf(i) + 1}`, x, z, reach: 1.9, stand: { x, z: z + 1.4, yaw: 0 }, ready: true, tp: i === MINE_SEATS[0] });
      continue;
    }
    const cab = machineMats[(i + Math.floor(i / 6)) % machineMats.length];
    box(0.86, 0.95, 0.72, cab, 0, 0.475, 0, g);
    box(0.9, 0.05, 0.76, M.chrome, 0, 0.97, 0, g);
    box(0.86, 0.1, 0.38, M.black, 0, 1.02, 0.3, g).rotation.x = -0.25;
    for (let b = 0; b < 3; b++) box(0.14, 0.03, 0.1, ledMats[b], -0.22 + b * 0.22, 1.08, 0.33, g);
    box(0.86, 1.0, 0.5, cab, 0, 1.55, -0.1, g);
    box(0.06, 1.0, 0.52, M.chrome, -0.44, 1.55, -0.1, g); box(0.06, 1.0, 0.52, M.chrome, 0.44, 1.55, -0.1, g);
    box(0.03, 1.9, 0.03, ledMats[i % 3], -0.475, 1.05, 0.2, g); box(0.03, 1.9, 0.03, ledMats[i % 3], 0.475, 1.05, 0.2, g);
    const scr = document.createElement('canvas'); scr.width = RC * 5; scr.height = RC * 3;
    const tex = new THREE.CanvasTexture(scr); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    add(new THREE.PlaneGeometry(0.75, 0.45), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 1.6, 0.155, g);
    add(new THREE.PlaneGeometry(0.77, 0.47), glassMat, 0, 1.6, 0.16, g);
    // fronton en demi-cylindre couché (axe le long de la largeur), aplati en profondeur, derrière l'enseigne
    const topper = add(new THREE.CylinderGeometry(0.43, 0.43, 0.86, 32, 1, false, 0, Math.PI), cab, 0, 2.05, -0.1, g);
    topper.rotation.set(0, 0, Math.PI / 2); topper.scale.set(0.6, 1, 0.5);
    add(new THREE.PlaneGeometry(0.8, 0.2), marqueeMat, 0, 2.16, 0.13, g);
    add(new THREE.CylinderGeometry(0.022, 0.022, 0.5, 8), M.chrome, 0.5, 1.4, 0, g).rotation.z = -0.15;
    add(new THREE.SphereGeometry(0.06, 12, 10), std({ color: '#e8173a', roughness: 0.2 }), 0.54, 1.66, 0, g);
    const id = 'slot' + i;
    // grille de départ propre à chaque borne (tirée de sa place, la même chez tous les joueurs)
    const def = MACHINES.fruits;
    screens.set(id, { id, canvas: scr, ctx: scr.getContext('2d'), tex, x, z, machine: def, grid: gridAt(def, def.reels.map((r, k) => (i * 5 + k * 7) % r.length)), anim: null, wins: [], banner: '', tag: null });
    paintScreen(screens.get(id));
    solid(x, z, 0.5, 0.42);
    stools.push([x, 0, z + 0.85, 0, 0.85]);
    spot({ id, kind: 'slots', machine: 'fruits', title: i === 0 ? 'Machines à sous' : `Machine n° ${i + 1}`, x, z, reach: 1.8, stand: { x, z: z + 1.35, yaw: 0 }, ready: true, tp: i === 0 });
  }
  put(MD + 'bar_chair_round_01.glb', stools);
  place(sign('MACHINES À SOUS', '5 rouleaux · 10 à 50 lignes', '#ff3fa4', 7, 1.5), -15.9, 5.4, -1.6);
  put(MD + 'Chandelier_02.glb', [[-16, 0, -14.2, 0, 1.1], [-16, 0, -8.2, 0, 1.1]], { hang: HALL_H });

  // l'écran d'une borne : 5 rouleaux de 3 cases ; pendant un lancer, chaque rouleau fait défiler sa bande et ralentit
  // jusqu'à son arrêt ; à l'arrêt, les lignes gagnantes et le gain s'affichent dessus. Les autres joueurs voient la même chose.
  function paintScreen(m, now = performance.now()) {
    const g = m.ctx, Wd = RC * 5, Hd = RC * 3, a = m.anim;
    g.fillStyle = '#1b0f26'; g.fillRect(0, 0, Wd, Hd);
    for (let r = 0; r < 5; r++) {
      const x0 = r * RC;
      g.save(); g.beginPath(); g.rect(x0 + 3, 0, RC - 6, Hd); g.clip();
      g.fillStyle = r % 2 ? '#fff3d6' : '#fffaf0'; g.fillRect(x0, 0, RC, Hd);
      if (a) {
        const p = Math.min(1, (now - a.t0) / 1000 / REEL_DUR[r]), e = 1 - Math.pow(1 - p, 3);
        const off = e * (REEL_FILL[r] + 3) * RC, first = Math.floor(off / RC), seq = a.seq[r];
        for (let k = first; k <= first + 3 && k < seq.length; k++) drawSymbol(g, seq[k], x0 + RC / 2, k * RC - off + RC / 2, RC * 0.86);
        if (first !== a.last[r]) { a.last[r] = first; if (!a.stopped[r] && a.cb.onTick && first % 2 === 0) a.cb.onTick(r); }
        if (p >= 1 && !a.stopped[r]) { a.stopped[r] = true; a.cb.onStop && a.cb.onStop(r); }
      } else for (let row = 0; row < 3; row++) drawSymbol(g, m.grid[r][row], x0 + RC / 2, row * RC + RC / 2, RC * 0.86);
      g.drawImage(reelShade(), x0, 0, RC, Hd);
      g.restore();
    }
    g.fillStyle = '#d9a93a'; for (let r = 1; r < 5; r++) g.fillRect(r * RC - 3, 0, 6, Hd);
    if (!a && m.wins.length) {
      g.lineCap = g.lineJoin = 'round';
      m.wins.forEach((w, k) => {
        g.strokeStyle = LINE_COLORS[k % LINE_COLORS.length]; g.lineWidth = 9; g.shadowColor = '#000'; g.shadowBlur = 6;
        g.beginPath();
        m.machine.lines[w.line].slice(0, w.count).forEach((row, reel) => { const x = reel * RC + RC / 2, y = row * RC + RC / 2; if (reel) g.lineTo(x, y); else g.moveTo(x, y); });
        g.stroke();
      });
      g.shadowBlur = 0;
    }
    if (!a && m.banner) {
      g.fillStyle = 'rgba(20,6,16,.85)'; g.fillRect(0, Hd - 86, Wd, 86);
      g.fillStyle = '#ffd34d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 50px Bungee, Impact, sans-serif';
      g.fillText(m.banner, Wd / 2, Hd - 42);
    }
    m.tex.needsUpdate = true;
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) for (const m of screens.values()) if (!m.mine && !m.anim) paintScreen(m); });

  // lance les rouleaux d'une borne : res = { stops, grid, wins, total } ; cb = { onTick, onStop, onDone }
  function spinMachine(id, res, cb = {}) {
    const m = screens.get(id); if (!m) return;
    if (m.mine) { m.mine.start(res, { ...cb, onEvent: (k, x) => { mineEffect(m, k, x); cb.onEvent && cb.onEvent(k, x); } }); return; }
    if (m.anim) finishSpin(m); // un nouveau lancer avant la fin du précédent : on termine celui-ci d'un coup
    const seq = res.grid.map((col, i) => {
      const reel = m.machine.reels[i], F = REEL_FILL[i];
      const filler = Array.from({ length: F }, (_, k) => reel[(res.stops[i] + reel.length * 4 - F + k) % reel.length]);
      return [...m.grid[i], ...filler, ...col];
    });
    m.anim = { t0: performance.now(), seq, last: [], stopped: [], cb, res };
    m.wins = []; m.banner = '';
  }
  function finishSpin(m) {
    const { res, cb } = m.anim;
    m.anim = null;
    m.grid = res.grid; m.wins = res.wins || [];
    m.banner = res.total > 0 ? `GAGNÉ ${fmt(res.total)}` : '';
    m.bannerUntil = performance.now() + 2500; // le bandeau s'efface pour laisser voir la rangée du bas
    paintScreen(m);
    cb.onDone && cb.onDone(res);
  }
  function stepScreens(now) {
    // grandes bornes : l'écran se redessine pendant un lancer, et quatre fois par seconde au repos ; les LED respirent
    const dt = Math.min(0.05, (now - (stepScreens.last || now)) / 1000); stepScreens.last = now;
    for (const m of screens.values()) if (m.mine) {
      // au repos, l'écran ne se redessine que 8 fois par seconde de près (une fois par seconde de loin) : les petites cartes graphiques suivent
      const near = Math.hypot(P.x - m.x, P.z - m.z) < 9;
      if (m.mine.busy || now - m.lastPaint > (near ? 125 : 1000)) { m.lastPaint = now; m.mine.paint(now); m.tex.needsUpdate = true; }
      const party = now < m.party, busy = m.mine.busy, flash = now < m.flash;
      m.led.map.offset.x -= dt * (party ? 3.2 : busy ? 1.4 : 0.25);
      if (party) m.led.color.setHSL((now / 900) % 1, 1, 0.55);
      else { const k = flash ? 1.0 : busy ? 0.85 : 0.62 + 0.14 * Math.sin(now / 900 + m.x); m.led.color.setRGB(0.14 * k, k, 0.32 * k); }
      m.glow.material.color.copy(m.led.color); m.glow.material.opacity = party ? 0.6 : busy ? 0.45 : 0.34;
      const blink = Math.floor(now / (party ? 110 : busy ? 260 : 700)) % 2;
      m.bulbs[0].visible = !!blink; m.bulbs[1].visible = !blink;
      const pulse = busy ? 0.45 : 0.65 + 0.35 * Math.abs(Math.sin(now / 500));
      m.spinBtn.material.color.setRGB(0.16 * pulse, pulse, 0.36 * pulse);
      m.btnMats.forEach((b, k) => { if (party) b.color.setHSL(((now / 300) + k / 4) % 1, 1, 0.55); else b.color.set(b.userData.base); });
    }
    stepCoins(dt);
    for (const m of screens.values()) if (!m.mine && !m.anim && m.banner && now > m.bannerUntil) { m.banner = ''; paintScreen(m, now); }
    for (const m of screens.values()) if (!m.mine && m.anim) {
      paintScreen(m, now);
      if (m.anim.stopped.length === 5 && m.anim.stopped.every(Boolean)) finishSpin(m);
    }
  }
  // nom du joueur assis à une borne (null : libre)
  function setOccupant(id, name, color = '#ffd34d') {
    const m = screens.get(id) || seatSpots.get(id); if (!m) return;
    if (m.tag) { scene.remove(m.tag); m.tag.material.map.dispose(); m.tag.material.dispose(); m.tag = null; }
    if (!name) return;
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(13,6,18,.8)'; g.beginPath(); g.roundRect(4, 8, 504, 80, 40); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(52, 48, 18, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.font = '800 44px Nunito, sans-serif'; g.textBaseline = 'middle'; g.fillText(String(name).slice(0, 16), 84, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    m.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
    m.tag.scale.set(1.1, 0.2, 1); m.tag.position.set(m.x, m.tagY || 2.62, m.z + 0.1);
    scene.add(m.tag);
  }

  // =============================================================== bar et restaurant (sud-ouest)
  box(0.9, 1.08, 10, M.walnut, -20.4, 0.54, 9.6);
  box(1.15, 0.07, 10.2, M.marbleB, -20.45, 1.12, 9.6);
  box(0.92, 0.06, 10.02, M.gold, -20.4, 0.2, 9.6);
  box(0.02, 0.05, 10, M.neonGold, -19.93, 0.95, 9.6);
  solid(-20.4, 9.6, 0.6, 5.1);
  // arrière-bar : meuble de noyer, miroir, étagères éclairées
  box(0.6, 3.2, 10, M.walnut, -23.5, 1.6, 9.6);
  box(0.04, 2.0, 9.4, std({ color: '#9fb4c8', metalness: 1, roughness: 0.05 }), -23.18, 2.3, 9.6);
  const shelfLevels = [1.45, 2.15, 2.85];
  for (const y of shelfLevels) { box(0.45, 0.04, 9.6, M.walnut, -23.0, y, 9.6); box(0.02, 0.02, 9.6, M.neonGold, -22.8, y - 0.03, 9.6); }
  const bottles = [];
  for (const y of shelfLevels) for (let z = 5.4; z <= 13.8; z += 1.05) bottles.push([-23.0, y + 0.02, z, Math.PI / 2]);
  put(MD + 'wine_bottles_01.glb', bottles);
  put(MD + 'bar_chair_round_01.glb', Array.from({ length: 8 }, (_, k) => [-19.3, 0, 5.6 + k * 1.15, 0, 0.9]));
  put(HOTEL + 'CashRegister_01.glb', [[-20.4, 1.16, 13.6, -Math.PI / 2]]);
  place(sign('BAR', 'Le Jackpot', '#ff3fa4', 3.4, 1.1), -23.15, 4.3, 9.6, Math.PI / 2);
  spot({ id: 'bar', kind: 'bar', title: 'Bar', x: -20.4, z: 9.6, reach: 2.4, stand: { x: -18.3, z: 9.6, yaw: Math.PI / 2 }, ready: true });
  // restaurant : tables rondes nappées et leurs chaises
  const tables = [], chairs = [];
  const cloth = std({ color: '#f4efe6', roughness: 0.9 });
  for (const x of [-15.8, -12.4]) for (const z of [5.6, 9.6, 13.6]) {
    tables.push([x, 0, z]);
    for (let c = 0; c < 4; c++) { const a = c * Math.PI / 2 + Math.PI / 4; chairs.push([x + Math.sin(a) * 0.95, 0, z + Math.cos(a) * 0.95, a + Math.PI]); }
    solid(x, z, 1.15, 1.15);
    add(new THREE.CylinderGeometry(0.66, 0.72, 0.3, 32), cloth, x, 0.62, z);
  }
  put(MALL + 'round_wooden_table_01.glb', tables);
  put(MD + 'dining_chair_02.glb', chairs);
  put(MALL + 'calathea_orbifolia_01.glb', [[-10.6, 0, 3.6], [-10.6, 0, 15.2], [-23, 0, 15.2]]);
  put(MD + 'Chandelier_02.glb', [[-14.1, 0, 7.6, 0, 1], [-14.1, 0, 11.6, 0, 1]], { hang: HALL_H });
  place(sign('RESTAURANT', 'Cuisine du sud', '#ffcc55', 5, 1.2), -14.1, 5.2, 15.75, Math.PI);

  // =============================================================== gradins face aux écrans géants
  const seatGeo = geoBox(0.52, 0.14, 0.5), backGeo = geoBox(0.52, 0.62, 0.1), armGeo = geoBox(0.06, 0.24, 0.48);
  const stepMat = std({ color: '#3a1424', roughness: 0.95 });
  // une rangée : premier fauteuil (x, z), pas (dx, dz), nombre n, hauteur de la marche y, cap (sens où l'on regarde)
  function seating(rows) {
    const all = rows.flatMap((r) => Array.from({ length: r.n }, (_, k) => ({ x: r.x + k * r.dx, z: r.z + k * r.dz, y: r.y, yaw: r.yaw })));
    const seat = new THREE.InstancedMesh(seatGeo, M.velvet, all.length);
    const back = new THREE.InstancedMesh(backGeo, M.velvet, all.length);
    const arm = new THREE.InstancedMesh(armGeo, M.gold, all.length * 2);
    const o = new THREE.Object3D();
    all.forEach((s, i) => {
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); // devant le fauteuil
      o.rotation.set(0, s.yaw, 0);
      o.position.set(s.x, s.y + 0.45, s.z); o.updateMatrix(); seat.setMatrixAt(i, o.matrix);
      o.position.set(s.x - fx * 0.22, s.y + 0.82, s.z - fz * 0.22); o.updateMatrix(); back.setMatrixAt(i, o.matrix);
      for (const side of [0, 1]) {
        const sx = side ? 1 : -1; // accoudoirs sur les côtés : perpendiculaire au regard
        o.position.set(s.x - fz * sx * 0.29, s.y + 0.6, s.z + fx * sx * 0.29); o.updateMatrix(); arm.setMatrixAt(i * 2 + side, o.matrix);
      }
    });
    scene.add(seat, back, arm);
  }
  function bigScreen(x, y, z, ry, w, h, draw) {
    const t = canvasTex(1024, Math.round(1024 * h / w), draw);
    box(w + 0.3, h + 0.3, 0.2, M.black, x, y, z).rotation.y = ry;
    // l'écran : 11 cm devant le cadre, du côté où il regarde
    place(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })), x + Math.sin(ry) * 0.11, y, z + Math.cos(ry) * 0.11, ry);
    for (const dy of [h / 2 + 0.2, -h / 2 - 0.2]) box(w + 0.5, 0.06, 0.3, M.neonGold, x, y + dy, z).rotation.y = ry;
    return t;
  }
  const cardsPaint = (g, Wd, Hd) => {
    const gr = g.createRadialGradient(Wd / 2, Hd / 2, 20, Wd / 2, Hd / 2, Wd * 0.7); gr.addColorStop(0, '#3a1030'); gr.addColorStop(1, '#0d0410');
    g.fillStyle = gr; g.fillRect(0, 0, Wd, Hd);
    [['A', '♠', '#111'], ['K', '♥', '#c0142e'], ['Q', '♦', '#c0142e'], ['J', '♣', '#111']].forEach(([v, s, col], i) => {
      g.save(); g.translate(Wd * 0.2 + i * 70, Hd * 0.52); g.rotate((i - 1.5) * 0.18);
      g.fillStyle = '#fffaf0'; g.fillRect(-60, -85, 120, 170); g.strokeStyle = '#c99a2e'; g.lineWidth = 4; g.strokeRect(-60, -85, 120, 170);
      g.fillStyle = col; g.font = '400 46px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.fillText(v, 0, -30); g.font = '60px serif'; g.fillText(s, 0, 40);
      g.restore();
    });
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffd34d'; g.shadowColor = '#ffcc55'; g.shadowBlur = 20;
    g.font = `400 ${Hd * 0.12}px Bungee, Impact, sans-serif`; g.fillText('BLACKJACK', Wd * 0.52, Hd * 0.32); g.fillText("HOLD'EM", Wd * 0.52, Hd * 0.5);
    g.shadowBlur = 0; g.fillStyle = '#f7ead2'; g.font = `800 ${Hd * 0.07}px Nunito, sans-serif`; g.fillText('Ouverture prochaine', Wd * 0.52, Hd * 0.7);
  };
  function table(x, z, sx, sz, half, ry = 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const geo = (r, h) => (half ? new THREE.CylinderGeometry(r, r, h, 48, 1, false, 0, Math.PI) : new THREE.CylinderGeometry(r, r, h, 48));
    const rim = add(geo(1, 0.12), M.walnut, 0, 0.86, 0, g); rim.scale.set(sx, 1, sz);
    const top = add(geo(0.9, 0.13), M.felt, 0, 0.87, 0, g); top.scale.set(sx, 1, sz);
    if (half) rim.rotation.y = top.rotation.y = -Math.PI / 2;
    add(new THREE.CylinderGeometry(0.2, 0.38, 0.82, 20), M.black, 0, 0.41, 0, g);
    return g;
  }

  // ---- la roulette sur grand écran : le cylindre tourne toujours un peu ; pendant un lancer il accélère puis ralentit,
  // la bille court en sens inverse sur le bord, puis descend se caler dans la case tirée (qui tourne avec le cylindre).
  // Tout est calculé à partir de l'instant du lancer : chaque joueur voit la même course.
  const RL_POCKET = TAU / 37, RL_IDLE = 0.35, RL_FAST = 2.4, RL_TAU = 2.6;
  const RLS = {
    phase: 'bets', endsAt: 0, history: [], players: [], result: null, mine: 0,
    wheelA: 0, spin: null, lastPaint: 0, ball: null, onTick: null,
  };
  const COLORS = { vert: '#0a8f3c', rouge: '#c0142e', noir: '#151515' };
  function drawWheel(g, cx, cy, r, a, numbers) {
    g.save(); g.translate(cx, cy); g.rotate(a);
    for (let i = 0; i < 37; i++) {
      const n = WHEEL_ORDER[i], a0 = (i - 0.5) * RL_POCKET - Math.PI / 2;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a0, a0 + RL_POCKET); g.closePath();
      g.fillStyle = COLORS[colorOf(n)]; g.fill();
      g.strokeStyle = '#d9a93a'; g.lineWidth = Math.max(1, r / 120); g.stroke();
      if (numbers) {
        g.save(); g.rotate(i * RL_POCKET); g.fillStyle = '#fff'; g.font = `800 ${Math.round(r * 0.1)}px Nunito, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 0, -r * 0.86); g.restore();
      }
    }
    g.fillStyle = '#5a3418'; g.beginPath(); g.arc(0, 0, r * 0.62, 0, TAU); g.fill();
    g.fillStyle = '#c99a2e'; g.beginPath(); g.arc(0, 0, r * 0.4, 0, TAU); g.fill();
    g.strokeStyle = '#e8c86a'; g.lineWidth = r * 0.04;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(k * Math.PI / 2) * r * 0.55, Math.sin(k * Math.PI / 2) * r * 0.55); g.stroke(); }
    g.restore();
  }
  // angle du cylindre t secondes après le début d'un lancer (vitesse qui retombe de RL_FAST à RL_IDLE)
  const wheelAt = (sp, t) => sp.w0 + RL_IDLE * t + (RL_FAST - RL_IDLE) * RL_TAU * (1 - Math.exp(-t / RL_TAU));
  function rouletteSpin(result, durMs, onTick) {
    const i = WHEEL_ORDER.indexOf(result);
    RLS.spin = { t0: performance.now(), dur: durMs / 1000, w0: RLS.wheelA, pocket: i, laps: 9 + (result % 4), lastP: null };
    RLS.result = null; RLS.onTick = onTick || null;
  }
  function stepRoulette(dt) {
    const sp = RLS.spin;
    if (sp) {
      const t = Math.min(sp.dur, (performance.now() - sp.t0) / 1000), u = t / sp.dur;
      RLS.wheelA = wheelAt(sp, t);
      // position de la bille par rapport au cylindre : beaucoup de tours en sens inverse au début, la case tirée à la fin
      const rel = sp.pocket * RL_POCKET - sp.laps * TAU * Math.pow(1 - u, 2);
      const drop = Math.max(0, (u - 0.62) / 0.38); // la bille quitte le bord et descend vers les cases
      const bounce = drop > 0 && drop < 1 ? Math.abs(Math.sin(drop * 9)) * (1 - drop) * 0.08 : 0;
      RLS.ball = { a: RLS.wheelA + rel, r: 0.95 - 0.17 * Math.min(1, drop * 1.4) + bounce };
      const p = Math.floor(rel / RL_POCKET);
      if (drop > 0 && p !== sp.lastP) { sp.lastP = p; RLS.onTick && RLS.onTick(); }
      if (u >= 1) { RLS.spin = null; RLS.ballRel = sp.pocket * RL_POCKET; }
    } else {
      RLS.wheelA += RL_IDLE * dt;
      if (RLS.ballRel != null) RLS.ball = { a: RLS.wheelA + RLS.ballRel, r: 0.78 };
    }
    const now = performance.now();
    if (sp || now - RLS.lastPaint > 200) { RLS.lastPaint = now; paintRoulette(rlTex.image.getContext('2d'), rlTex.image.width, rlTex.image.height); rlTex.needsUpdate = true; }
  }
  // état de la manche, tenu par l'hôte : phase, fin de la phase (horloge locale), derniers numéros, mises des joueurs
  function setRoulette(st) {
    Object.assign(RLS, st);
    if (st.phase === 'bets') { RLS.ballRel = null; RLS.ball = null; }
  }
  function paintRoulette(g, Wd, Hd) {
    const gr = g.createRadialGradient(Wd * 0.3, Hd / 2, 20, Wd / 2, Hd / 2, Wd * 0.75); gr.addColorStop(0, '#1d4a2c'); gr.addColorStop(1, '#06140c');
    g.fillStyle = gr; g.fillRect(0, 0, Wd, Hd);
    const cx = Hd * 0.52, cy = Hd / 2, r = Hd * 0.44;
    g.fillStyle = '#3a200e'; g.beginPath(); g.arc(cx, cy, r * 1.12, 0, TAU); g.fill();
    g.strokeStyle = '#d9a93a'; g.lineWidth = 6; g.stroke();
    drawWheel(g, cx, cy, r, RLS.wheelA || 0, true);
    if (RLS.ball) {
      const bx = cx + Math.sin(RLS.ball.a) * r * RLS.ball.r, by = cy - Math.cos(RLS.ball.a) * r * RLS.ball.r;
      g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 8; g.beginPath(); g.arc(bx, by, r * 0.045, 0, TAU); g.fill(); g.shadowBlur = 0;
    }
    // panneau de droite
    const x0 = Hd * 1.08, now = Date.now();
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd34d'; g.shadowColor = '#ffcc55'; g.shadowBlur = 16; g.font = `400 ${Hd * 0.1}px Bungee, Impact, sans-serif`;
    g.fillText('ROULETTE', x0, Hd * 0.1); g.shadowBlur = 0;
    const left = Math.max(0, Math.ceil((RLS.endsAt - now) / 1000));
    if (RLS.phase === 'bets') {
      g.fillStyle = '#f7ead2'; g.font = `800 ${Hd * 0.065}px Nunito, sans-serif`; g.fillText('Faites vos jeux', x0, Hd * 0.23);
      g.fillStyle = left <= 5 ? '#ff6b7f' : '#ffd34d'; g.font = `400 ${Hd * 0.16}px Bungee, Impact, sans-serif`; g.fillText(`0:${String(left).padStart(2, '0')}`, x0, Hd * 0.37);
    } else if (RLS.phase === 'spin') {
      g.fillStyle = '#ffd34d'; g.font = `400 ${Hd * 0.085}px Bungee, Impact, sans-serif`; g.fillText('RIEN NE VA PLUS', x0, Hd * 0.3);
    } else if (RLS.result != null) {
      const c = colorOf(RLS.result);
      g.fillStyle = COLORS[c]; g.beginPath(); g.roundRect(x0, Hd * 0.18, Hd * 0.26, Hd * 0.26, 18); g.fill();
      g.strokeStyle = '#d9a93a'; g.lineWidth = 5; g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `400 ${Hd * 0.15}px Bungee, Impact, sans-serif`; g.fillText(String(RLS.result), x0 + Hd * 0.13, Hd * 0.315);
      g.textAlign = 'left'; g.font = `400 ${Hd * 0.07}px Bungee, Impact, sans-serif`; g.fillStyle = '#f7ead2';
      g.fillText(c.toUpperCase(), x0 + Hd * 0.3, Hd * 0.26);
      if (RLS.result) { g.font = `800 ${Hd * 0.05}px Nunito, sans-serif`; g.fillText(`${RLS.result % 2 ? 'Impair' : 'Pair'} · ${RLS.result > 18 ? 'Passe' : 'Manque'}`, x0 + Hd * 0.3, Hd * 0.36); }
    }
    // derniers numéros
    g.textAlign = 'center';
    RLS.history.slice(0, 12).forEach((n, k) => {
      const x = x0 + 22 + k * 44, y = Hd * 0.53;
      g.fillStyle = COLORS[colorOf(n)]; g.beginPath(); g.arc(x, y, 19, 0, TAU); g.fill();
      g.strokeStyle = k ? 'rgba(217,169,58,.5)' : '#ffd34d'; g.lineWidth = k ? 2 : 4; g.stroke();
      g.fillStyle = '#fff'; g.font = '800 18px Nunito, sans-serif'; g.fillText(String(n), x, y + 1);
    });
    // mises des joueurs de la manche
    g.textAlign = 'left'; g.font = `800 ${Hd * 0.045}px Nunito, sans-serif`;
    if (!RLS.players.length) { g.fillStyle = 'rgba(247,234,210,.6)'; g.fillText('Personne n\'a misé pour l\'instant', x0, Hd * 0.68); }
    RLS.players.slice(0, 5).forEach((pl, k) => {
      const y = Hd * 0.67 + k * Hd * 0.065;
      g.fillStyle = pl.color || '#ffd34d'; g.beginPath(); g.arc(x0 + 8, y, 7, 0, TAU); g.fill();
      g.fillStyle = '#f7ead2'; g.fillText(`${String(pl.name).slice(0, 12)} · ${fmt(pl.total)}`, x0 + 24, y);
      if (pl.won != null) { g.fillStyle = pl.won > 0 ? '#5dff9a' : 'rgba(247,234,210,.5)'; g.fillText(pl.won > 0 ? `+${fmt(pl.won)}` : 'perdu', x0 + Hd * 0.85, y); }
    });
  }

  // ---- arène de la roulette (nord-est) : écran au mur nord, table sur une estrade, gradins face à l'écran
  const rlTex = bigScreen(16, 4.2, -19.6, 0, 9, 4.2, (g, Wd, Hd) => paintRoulette(g, Wd, Hd));
  box(8, 0.25, 4, M.marbleB, 16, 0.125, -16.6);
  box(8.1, 0.03, 4.1, M.gold, 16, 0.26, -16.6);
  const rt = new THREE.Group(); rt.position.set(16, 0.25, -16.4); scene.add(rt);
  box(3.4, 0.14, 1.6, M.walnut, 0, 0.86, 0, rt);
  const layoutTex = canvasTex(512, 240, (g, w) => {
    g.fillStyle = '#0f6a3a'; g.fillRect(0, 0, w, 240);
    g.strokeStyle = '#f5e9c8'; g.lineWidth = 2; g.font = '800 20px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    for (let k = 1; k <= 36; k++) {
      const c = Math.floor((k - 1) / 3), r = 2 - ((k - 1) % 3), x = 50 + c * 37, y = 20 + r * 52;
      g.fillStyle = RED.has(k) ? '#c0142e' : '#151515'; g.fillRect(x, y, 35, 50); g.strokeRect(x, y, 35, 50);
      g.fillStyle = '#fff'; g.fillText(k, x + 17, y + 25);
    }
    g.fillStyle = '#0a8f3c'; g.fillRect(8, 20, 40, 156); g.strokeRect(8, 20, 40, 156); g.fillStyle = '#fff'; g.fillText('0', 28, 98);
  });
  add(new THREE.PlaneGeometry(2.3, 1.3), std({ map: layoutTex, roughness: 0.9 }), 0.5, 0.935, 0, rt).rotation.x = -Math.PI / 2;
  add(new THREE.CylinderGeometry(0.6, 0.5, 0.18, 40), M.walnut, -1.2, 1.02, 0, rt);
  const wheelTex = canvasTex(256, 256, (g, w) => drawWheel(g, w / 2, w / 2, w / 2, 0, false));
  const rwheel = add(new THREE.CircleGeometry(0.52, 37), std({ map: wheelTex, roughness: 0.3 }), -1.2, 1.115, 0, rt); rwheel.rotation.x = -Math.PI / 2;
  for (const [dx, dz] of [[-1.5, -0.65], [1.5, -0.65], [-1.5, 0.65], [1.5, 0.65]]) box(0.1, 0.8, 0.1, M.black, dx, 0.4, dz, rt);
  solid(16, -16.6, 4.1, 2.1);
  spot({ id: 'roulette', kind: 'roulette', title: 'Roulette', x: 16, z: -12, reach: 7.5, stand: { x: 16, z: -5.6, yaw: 0 }, ready: true });
  // gradins : 4 rangées, deux blocs de part et d'autre de l'allée centrale, en marches qui montent vers le sud
  const rRows = [];
  for (let r = 0; r < 4; r++) {
    const z = -11.2 + r * 1.5, y = r * 0.3;
    for (const x0 of [9.6, 17.8]) {
      if (r) box(9 * 0.6 + 0.3, y, 1.5, stepMat, x0 + 8 * 0.3, y / 2, z);
      rRows.push({ x: x0, z, dx: 0.6, dz: 0, n: 9, y, yaw: 0 });
    }
  }
  seating(rRows);
  solid(12, -7.4, 2.75, 4.6); solid(20.2, -7.4, 2.75, 4.6);
  put(MD + 'Chandelier_02.glb', [[16, 0, -9.5, 0, 1.2]], { hang: HALL_H });

  // ---- arène des cartes (sud-est) : écran au mur est, blackjack et hold'em devant, gradins face à l'est
  bigScreen(23.6, 4.2, 8, -Math.PI / 2, 9, 4.2, cardsPaint);
  // demi-lune : le côté rond vers les joueurs (ouest), le croupier derrière le côté droit
  table(20.2, 4.6, 1.4, 1.4, true, -Math.PI / 2);
  solid(19.6, 4.6, 0.65, 1.3);
  spot({ id: 'blackjack', kind: 'blackjack', title: 'Blackjack', x: 20.2, z: 4.6, reach: 3, stand: { x: 17.6, z: 4.6, yaw: -Math.PI / 2 }, ready: true });
  box(0.3, 0.12, 0.2, M.black, 20.0, 1.0, 3.85); // sabot
  table(20.2, 11.4, 1.6, 1.0, false, Math.PI / 2);
  solid(20.2, 11.4, 1.1, 1.7);
  spot({ id: 'poker', kind: 'poker', title: "Casino Hold'em", x: 20.2, z: 11.4, reach: 3, stand: { x: 17.6, z: 11.4, yaw: -Math.PI / 2 }, ready: true });
  box(0.3, 0.12, 0.2, M.black, 20.6, 1.0, 10.75); // paquet
  const cRows = [];
  for (let r = 0; r < 3; r++) {
    const x = 14.2 - r * 1.5, y = r * 0.3;
    for (const z0 of [1.4, 9.6]) {
      if (r) box(1.5, y, 9 * 0.6 + 0.3, stepMat, x, y / 2, z0 + 8 * 0.3);
      cRows.push({ x, z: z0, dx: 0, dz: 0.6, n: 9, y, yaw: -Math.PI / 2 });
    }
  }
  seating(cRows);
  solid(12.7, 3.8, 2.3, 2.75); solid(12.7, 12.0, 2.3, 2.75);
  put(MD + 'Chandelier_02.glb', [[13, 0, 8, 0, 1.2]], { hang: HALL_H });

  // ---- cartes en 3D sur les tables : chaque carte part du sabot, glisse jusqu'à sa place sur le tapis et se retourne.
  // Une table reçoit des événements (tableEvents) : 'card' (place, carte ou 'XX' face cachée), 'flip', 'split', 'bet', 'clear'.
  // Les autres joueurs reçoivent les mêmes événements : ils voient la même donne.
  const CARD_W = 0.15, CARD_H = 0.21, FELT_Y = 0.94; // un peu plus grandes que nature : on les lit d'une chaise
  const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
  const cardMats = new Map();
  function cardMat(code) {
    if (cardMats.has(code)) return cardMats.get(code);
    const c = document.createElement('canvas'); c.width = 160; c.height = 224;
    const g = c.getContext('2d');
    g.fillStyle = '#fffdf6'; g.beginPath(); g.roundRect(2, 2, 156, 220, 14); g.fill();
    if (code === 'XX') {
      g.fillStyle = '#9b1023'; g.beginPath(); g.roundRect(12, 12, 136, 200, 10); g.fill();
      g.strokeStyle = '#e8c86a'; g.lineWidth = 3;
      for (let k = -200; k < 200; k += 18) { g.beginPath(); g.moveTo(12 + k, 12); g.lineTo(212 + k, 212); g.moveTo(148 - k, 12); g.lineTo(-52 - k, 212); g.stroke(); }
      g.strokeRect(12, 12, 136, 200);
    } else {
      const red = code[1] === 'H' || code[1] === 'D', suit = { S: '♠', H: '♥', D: '♦', C: '♣' }[code[1]];
      const rank = { T: '10', J: 'V', Q: 'D', K: 'R' }[code[0]] || code[0];
      g.fillStyle = red ? '#c8102e' : '#141414';
      g.font = '800 44px Nunito, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(rank, 12, 8);
      g.font = '36px serif'; g.fillText(suit, 14, 54);
      g.font = '96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(suit, 86, 134);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = std({ map: t, roughness: 0.55 });
    cardMats.set(code, m);
    return m;
  }
  const chipGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.007, 20);
  const chipMats = ['#c0142e', '#1f4fb8', '#128a4c', '#121014'].map((c) => std({ color: c, roughness: 0.4 }));
  // tables : centre, sabot, et place de chaque carte (u : vers la banque, v : de côté), à partir du nom de la place
  const TABLES = {
    blackjack: { x: 20.2, z: 4.6, shoe: [-0.2, -0.75], bet: [-0.95, -0.3], slot(s, st) {
      if (s[0] === 'd') { const n = +s.slice(1); return [-0.3, -0.12 + n * 0.17]; }
      const [h, n] = s.slice(1).split('.').map(Number);
      const base = st.split ? (h ? 0.34 : -0.34) : 0;
      return [-0.8 + n * 0.035, base - 0.04 + n * 0.08];
    } },
    poker: { x: 20.2, z: 11.4, shoe: [0.4, -0.65], bet: [-0.72, -0.35], slot(s) {
      const n = +s.slice(1);
      if (s[0] === 'd') return [0.42, -0.09 + n * 0.18];
      if (s[0] === 'p') return [-0.5, -0.09 + n * 0.18];
      return [0, -0.4 + n * 0.2];
    } },
  };
  const tableState = new Map(Object.keys(TABLES).map((id) => [id, { cards: new Map(), chips: [], split: false, busyUntil: 0, tweens: [] }]));
  const tablePos = (id, u, v, y) => new THREE.Vector3(TABLES[id].x + u, y, TABLES[id].z + v);
  function tableEvents(id, events) {
    const T = TABLES[id], st = tableState.get(id);
    if (!T || !st) return 0;
    const now = performance.now();
    for (const ev of events) {
      if (ev.k === 'clear') {
        for (const c of st.cards.values()) scene.remove(c);
        for (const c of st.chips) scene.remove(c);
        st.cards.clear(); st.chips = []; st.split = false; st.tweens = []; st.busyUntil = now;
      } else if (ev.k === 'card') {
        const grp = new THREE.Group(), mesh = new THREE.Mesh(cardGeo, cardMat(ev.c));
        mesh.rotation.x = -Math.PI / 2; grp.add(mesh); grp.rotation.y = -Math.PI / 2;
        const [u, v] = T.slot(ev.s, st);
        const from = tablePos(id, T.shoe[0], T.shoe[1], FELT_Y + 0.08), to = tablePos(id, u, v, FELT_Y + st.cards.size * 0.0008);
        grp.position.copy(from); grp.visible = false; scene.add(grp);
        st.cards.set(ev.s, grp);
        const t0 = Math.max(now, st.busyUntil); st.busyUntil = t0 + 260;
        st.tweens.push({ grp, from, to, t0, dur: 300 });
      } else if (ev.k === 'flip') {
        const grp = st.cards.get(ev.s); if (!grp) continue;
        const t0 = Math.max(now, st.busyUntil); st.busyUntil = t0 + 320;
        st.tweens.push({ grp, flip: ev.c, t0, dur: 300 });
      } else if (ev.k === 'split') {
        st.split = true;
        const moved = st.cards.get('p0.1'); st.cards.delete('p0.1'); if (moved) st.cards.set('p1.0', moved);
        for (const [s, grp] of st.cards) if (s[0] === 'p') { const [u, v] = T.slot(s, st); grp.position.copy(tablePos(id, u, v, grp.position.y)); }
      } else if (ev.k === 'bet') {
        for (const c of st.chips) scene.remove(c);
        st.chips = [];
        const n = Math.max(1, Math.min(12, Math.round(ev.a / 50)));
        for (let i = 0; i < n; i++) {
          const c = new THREE.Mesh(chipGeo, chipMats[Math.floor(i / 3) % chipMats.length]);
          c.position.copy(tablePos(id, T.bet[0], T.bet[1] + Math.floor(i / 6) * 0.06, FELT_Y + 0.004 + (i % 6) * 0.0075));
          scene.add(c); st.chips.push(c);
        }
      }
    }
    return Math.max(0, st.busyUntil - now);
  }
  function stepTables(now) {
    for (const st of tableState.values()) {
      st.tweens = st.tweens.filter((tw) => {
        if (now < tw.t0) return true;
        const k = Math.min(1, (now - tw.t0) / tw.dur), e = k * k * (3 - 2 * k);
        if (tw.flip) {
          const mesh = tw.grp.children[0];
          tw.grp.scale.x = Math.abs(Math.cos(k * Math.PI)) || 0.01; // la carte se retourne sur sa longueur
          if (k >= 0.5 && !tw.done) { tw.done = true; mesh.material = cardMat(tw.flip); }
        } else {
          tw.grp.visible = true;
          tw.grp.position.lerpVectors(tw.from, tw.to, e);
          tw.grp.position.y += Math.sin(k * Math.PI) * 0.06;
        }
        if (k >= 1) { tw.grp.scale.x = 1; return false; }
        return true;
      });
    }
  }
  // les places des tables et de la borne des caisses, pour les noms au-dessus
  const seatSpots = new Map([['blackjack', { x: 20.2, z: 4.6, tag: null, tagY: 2.1 }], ['poker', { x: 20.2, z: 11.4, tag: null, tagY: 2.1 }], ['cases', { x: 6, z: -17.5, tag: null, tagY: 3.0 }]]);

  // =============================================================== nord : tableau des scores et caisses
  const boardCanvas = document.createElement('canvas'); boardCanvas.width = 1024; boardCanvas.height = 480;
  const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.anisotropy = 8;
  box(7.4, 3.6, 0.2, M.black, 0, 4.4, -19.75);
  add(new THREE.PlaneGeometry(7, 3.28), new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false }), 0, 4.4, -19.63);
  box(7.6, 0.08, 0.3, M.gold, 0, 6.24, -19.7); box(7.6, 0.08, 0.3, M.gold, 0, 2.56, -19.7);
  spot({ id: 'board', kind: 'board', title: 'Classement', x: 0, z: -19.7, reach: 9, stand: { x: 0, z: -13, yaw: 0 }, ready: true });
  // cabine des caisses (vitrée, néons cyan)
  const kg = new THREE.Group(); kg.position.set(6, 0, -17.5); scene.add(kg);
  box(3, 0.2, 2.4, M.marbleB, 0, 0.1, 0, kg);
  const kGlass = std({ color: '#9fe8ff', transparent: true, opacity: 0.18, roughness: 0, metalness: 0.5 });
  for (const [x, z, w, d] of [[0, -1.15, 3, 0.06], [-1.47, 0, 0.06, 2.4], [1.47, 0, 0.06, 2.4]]) box(w, 2.6, d, kGlass, x, 1.5, z, kg);
  for (const [x, z] of [[-1.47, -1.15], [1.47, -1.15], [-1.47, 1.15], [1.47, 1.15]]) box(0.06, 2.6, 0.06, M.neonCyan, x, 1.5, z, kg);
  const crate = std({ color: '#e08a1e', metalness: 0.2, roughness: 0.5 });
  for (const [dx, dz, s] of [[-0.6, -0.3, 0.55], [0.3, -0.4, 0.7], [0.8, 0.4, 0.45], [-0.3, 0.5, 0.4]]) {
    box(s, s, s, crate, dx, 0.2 + s / 2, dz, kg).rotation.y = dx * 2;
    box(s + 0.02, 0.06, s + 0.02, M.gold, dx, 0.2 + s * 0.7, dz, kg).rotation.y = dx * 2;
  }
  place(sign('CAISSES', '0,50 € · 2 € · 10 €', '#33e6ff', 3, 0.9), 6, 3.4, -16.3);
  solid(6, -17.5, 1.6, 1.3);
  spot({ id: 'cases', kind: 'cases', title: 'Caisses', x: 6, z: -17.5, reach: 3, stand: { x: 6, z: -15, yaw: 0 }, ready: true });
  put(HOTEL + 'ArmChair_01.glb', [[-4.5, 0, -16.5, Math.PI / 6], [-6.5, 0, -16.5, -Math.PI / 6]]);
  put(HOTEL + 'potted_plant_02.glb', [[-8.5, 0, -19], [9, 0, -19], [-23, 0, -19], [23, 0, 15], [23, 0, -1.5], [-23, 0, 2]]);

  function setBoard(rows, sortLabel) {
    const g = boardCanvas.getContext('2d'), Wd = 1024, Hd = 480;
    g.fillStyle = '#0b0610'; g.fillRect(0, 0, Wd, Hd);
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd34d'; g.font = '400 40px Bungee, Impact, sans-serif'; g.textAlign = 'left'; g.fillText('CLASSEMENT', 28, 38);
    g.fillStyle = '#c9b6e0'; g.font = '800 22px Nunito, sans-serif'; g.textAlign = 'right'; g.fillText('trié par ' + sortLabel, Wd - 28, 40);
    const cols = [[28, 'left', '#'], [70, 'left', 'Joueur'], [440, 'right', 'Capital'], [575, 'right', 'Misé'], [725, 'right', 'Gain net'], [845, 'right', 'ROI'], [996, 'right', 'Statut']];
    g.font = '800 20px Nunito, sans-serif'; g.fillStyle = '#8f7aa8';
    for (const [x, a, t] of cols) { g.textAlign = a; g.fillText(t, x, 88); }
    rows.slice(0, 8).forEach((r, i) => {
      const y = 130 + i * 44;
      if (i % 2 === 0) { g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(16, y - 21, Wd - 32, 42); }
      g.font = '900 24px Nunito, sans-serif';
      g.textAlign = 'left'; g.fillStyle = i === 0 ? '#ffd34d' : '#fff'; g.fillText(String(i + 1), 28, y);
      g.fillStyle = r.color || '#fff'; g.beginPath(); g.arc(84, y, 9, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.fillText(r.name.slice(0, 18), 102, y);
      g.textAlign = 'right';
      g.fillText(fmt(r.capital), 440, y);
      g.fillStyle = '#c9b6e0'; g.fillText(fmt(r.wagered), 575, y);
      g.fillStyle = r.net > 0 ? '#5dff9a' : r.net < 0 ? '#ff6b7f' : '#fff'; g.fillText(fmt(r.net), 725, y); g.fillText(fmtPct(r.roi), 845, y);
      g.fillStyle = r.status === 'fortune' ? '#ffd34d' : r.status === 'sec' ? '#ff6b7f' : '#c9b6e0'; g.font = '800 20px Nunito, sans-serif';
      g.fillText(STATUS_LABEL[r.status] || '', 996, y);
    });
    if (!rows.length) { g.textAlign = 'center'; g.fillStyle = '#8f7aa8'; g.font = '800 26px Nunito, sans-serif'; g.fillText('Personne pour l\'instant', Wd / 2, 240); }
    boardTex.needsUpdate = true;
  }

  // ---------- caméra et marche
  const P = { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw, pitch: 0 };
  function collide() {
    for (let pass = 0; pass < 2; pass++) for (const c of colliders) {
      const nx = Math.max(c.x0, Math.min(c.x1, P.x)), nz = Math.max(c.z0, Math.min(c.z1, P.z));
      const dx = P.x - nx, dz = P.z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (R - d) / d; P.x += dx * k; P.z += dz * k; }
      else { // centre dans la boîte : sortir par le côté le plus proche
        const opts = [[c.x0 - R - P.x, 0], [c.x1 + R - P.x, 0], [0, c.z0 - R - P.z], [0, c.z1 + R - P.z]];
        opts.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
        P.x += opts[0][0]; P.z += opts[0][1];
      }
    }
  }
  const fwd = () => ({ x: -Math.sin(P.yaw), z: -Math.cos(P.yaw) });
  const easeOut = (t) => 1 - Math.pow(1 - t, 4);

  function step(dt, move, look) {
    if (look) { P.yaw -= look.dx; P.pitch = Math.max(-1.3, Math.min(1.3, P.pitch - look.dy)); }
    if (move && (move.f || move.s)) {
      const f = fwd(), len = Math.hypot(move.f, move.s) || 1, sp = (move.run ? RUN : WALK) * dt / Math.max(1, len);
      P.x += (f.x * move.f - f.z * move.s) * sp;
      P.z += (f.z * move.f + f.x * move.s) * sp;
      collide();
    }
    stepRoulette(dt);
    rwheel.rotation.z = -RLS.wheelA;
    // la grande roue : elle ralentit jusqu'à la case tirée, un téton claque à chaque case
    if (W.dur) {
      W.t = Math.min(1, W.t + dt / W.dur);
      W.angle = W.from + (W.to - W.from) * easeOut(W.t);
      const slice = Math.floor(W.angle / STEP);
      if (slice !== W.lastSlice) { W.lastSlice = slice; onTick && onTick(); }
      W.blink += dt;
      if (W.t >= 1) { W.dur = 0; const d = W.done; W.done = null; d && d(); }
    } else W.blink += dt * 0.25;
    spinner.rotation.z = W.angle;
    const ph = Math.floor(W.blink * 6) % 2;
    if (ph !== W.ph) { W.ph = ph; bulbs.forEach((b, i) => { b.material = (i + ph) % 2 ? bulbOn : bulbOff; }); }
    stepScreens(performance.now());
    stepTables(performance.now());
    // assis à une borne : la caméra glisse jusque devant l'écran (et revient quand on se lève)
    if (seat.id || seat.k > 0) {
      seat.k = Math.max(0, Math.min(1, seat.k + (seat.id ? dt : -dt) / 0.45));
      if (!seat.id && seat.k === 0) seat.to = null;
    }
    if (seat.to && seat.k > 0) {
      const k = seat.k * seat.k * (3 - 2 * seat.k), T = seat.to, mix = (a, b) => a + (b - a) * k;
      camera.position.set(mix(P.x, T.x), mix(EYE, T.y), mix(P.z, T.z));
      camera.rotation.set(mix(P.pitch, T.pitch), mix(P.yaw, T.yaw), 0);
    } else {
      camera.position.set(P.x, EYE, P.z);
      camera.rotation.set(P.pitch, P.yaw, 0);
    }
    if (bloomOn) composer.render(); else renderer.render(scene, camera);
  }
  // s'asseoir face à l'écran d'une borne : à 70 cm, les yeux un peu sous l'écran
  const seat = { id: null, k: 0, to: null };
  function sit(id) {
    const m = screens.get(id); if (!m) return;
    P.x = m.x; P.z = m.z + 1.35; P.yaw = 0; P.pitch = -0.1;
    seat.id = id; seat.to = m.seatPose || { x: m.x, y: 1.55, z: m.z + 1.12, yaw: 0, pitch: Math.atan2(1.62 - 1.55, 0.95) };
  }
  function stand() { seat.id = null; }
  // s'asseoir ailleurs qu'à une borne (gradins de la roulette) : P reste debout dans l'allée, la caméra monte à sa place
  function sitAt(pose, standAt) {
    if (standAt) { P.x = standAt.x; P.z = standAt.z; P.yaw = standAt.yaw || 0; P.pitch = 0; }
    seat.id = 'pose'; seat.to = pose;
  }

  // le lieu de jeu le plus proche dans le regard
  function nearest() {
    const f = fwd();
    let best = null, bd = Infinity;
    for (const s of spots) {
      const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz);
      if (d > s.reach || (d > 0.01 && (dx * f.x + dz * f.z) / d < 0.35)) continue;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function teleport(s) {
    P.x = s.stand.x; P.z = s.stand.z; P.yaw = s.stand.yaw;
    P.pitch = s.kind === 'board' ? 0.32 : s.kind === 'wheel' ? 0.22 : s.kind === 'slots' ? -0.1 : 0;
    collide();
  }

  function resize() {
    const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  function dispose() {
    alive = false;
    removeEventListener('resize', resize);
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) { if (m.map) m.map.dispose(); if (m.emissiveMap) m.emissiveMap.dispose(); m.dispose(); }
    });
    envRT.dispose(); composer.dispose();
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  }

  return {
    spots, step, nearest, teleport, setBoard, dispose, canvas: renderer.domElement, pos: P,
    setMineBet: (id, bet) => { const m = screens.get(id); if (m && m.mine) { m.mine.setBet(bet); m.lastPaint = 0; } },
    spinMachine, machineKind: (id) => (screens.get(id) && screens.get(id).mine ? 'mine' : 'fruits'), setOccupant, sit, sitAt, stand, tableEvents, machineIds: () => [...screens.keys()], seatIds: () => [...screens.keys(), ...seatSpots.keys()],
    setBloom: (on) => { bloomOn = !!on; }, setRoulette, rouletteSpin, get rouletteBusy() { return !!RLS.spin; },
    spinWheelTo, get wheelBusy() { return !!W.dur; },
  };
}
