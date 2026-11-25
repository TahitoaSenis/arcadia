// Arcadia Casino : l'interface par-dessus la salle (solde, bonus du jour, invite, fenêtres).
import { fmt, fmtPct, stats, STATUS_LABEL, DAILY } from '../engine/economy.js';

const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GAME_NAME = { slots: 'Machine à sous', bonus: 'Bonus du jour', wheel: 'Grande roue', blackjack: 'Blackjack', poker: 'Hold\'em', roulette: 'Roulette', cases: 'Caisses' };

export function countdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':');
}

export class HUD {
  constructor() {
    this.cap = $('#cap'); this.next = $('#next'); this.wheel = $('#wheel'); this.prompt = $('#prompt'); this.toastEl = $('#toast'); this.panel = $('#panel');
    this.toastT = 0; this.shown = null;
  }

  wallet(capital, nextAt, now = Date.now(), wheelAt = 0) {
    this.cap.textContent = fmt(capital);
    this.next.textContent = `Prochain bonus de ${fmt(DAILY)} dans ${countdown(nextAt - now)}`;
    const ready = wheelAt <= now;
    this.wheel.classList.toggle('ready', ready);
    this.wheel.textContent = ready ? '🎡 Grande roue prête : va la tourner !' : `🎡 Grande roue dans ${countdown(wheelAt - now)}`;
  }

  hint(html) {
    if (html === this.shown) return;
    this.shown = html;
    this.prompt.hidden = !html;
    if (html) this.prompt.innerHTML = html;
  }

  toast(html, sec = 3) {
    this.toastEl.innerHTML = html; this.toastEl.hidden = false;
    clearTimeout(this.toastT); this.toastT = setTimeout(() => { this.toastEl.hidden = true; }, sec * 1000);
  }

  open(html, cls = '') {
    this.panel.className = 'panel ' + cls;
    this.panel.innerHTML = html;
    this.panel.hidden = false;
    return this.panel;
  }
  close() { this.panel.hidden = true; this.panel.innerHTML = ''; this.panel.className = 'panel'; }
  get isOpen() { return !this.panel.hidden; }
}

export function welcomeHtml(claimed, w, kb = false) {
  return `<div class="card center">
    <h1>Arcadia <em>Casino</em></h1>
    ${claimed ? `<p class="big">+ ${fmt(claimed)}</p><p>Ton bonus du jour est arrivé. Solde : <b>${fmt(w.capital)}</b></p>`
    : `<p>Solde : <b>${fmt(w.capital)}</b></p>`}
    <ul class="keys">
      <li>${kb ? '<kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd> marcher, <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> regarder (mode sans souris)' : '<kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd> marcher, souris pour regarder (clic dans la salle)'}</li>
      <li><kbd>E</kbd> ou clic devant une machine : jouer · <kbd>Échap</kbd> : se lever</li>
      <li>🎡 La grande roue, au milieu de la salle : gratuite toutes les 3 h, de 3 € à 20 €</li>
      <li><kbd>Tab</kbd> : aller directement à un jeu · <kbd>L</kbd> : classement · <kbd>C</kbd> : mes comptes</li>
    </ul>
    <p class="fake">Argent fictif : ${fmt(DAILY)} offerts chaque jour, rien à acheter, rien à gagner pour de vrai.</p>
    <p class="fake">Pas de souris ? ⚙️ Réglages → Commandes → <b>Sans souris</b>.</p>
    <button class="primary" data-act="close">Entrer</button>
  </div>`;
}

export function brokeHtml(nextAt, wheelAt = 0) {
  return `<div class="card center broke">
    <h1>À sec pour aujourd'hui !</h1>
    <p>Plus de quoi miser. Ton prochain bonus de <b>${fmt(DAILY)}</b> arrive dans</p>
    <p class="big" data-countdown="${nextAt}">${countdown(nextAt - Date.now())}</p>
    ${wheelAt ? `<p>La grande roue revient dans <b>${countdown(wheelAt - Date.now())}</b>.</p>` : '<p class="big" style="font-size:22px">🎡 La grande roue est prête : elle t&rsquo;offre de 3 à 20 € !</p>'}
    <p>En attendant, tu peux te promener dans la salle et regarder les autres jouer.</p>
    <button class="primary" data-act="close">Visiter en spectateur</button>
  </div>`;
}

export function teleportHtml(spots) {
  return `<div class="card">
    <h2>Aller à…</h2>
    <div class="tp">${spots.map((s) => `<button data-tp="${s.id}" ${s.ready ? '' : 'class="soon"'}>${esc(s.title)}${s.ready ? '' : '<small>bientôt</small>'}</button>`).join('')}</div>
    <button data-act="close">Fermer</button>
  </div>`;
}

export function statsHtml(w) {
  const s = stats(w);
  const tone = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
  const big = w.bigWins.map((b) => `<li><b>${fmt(b.amount)}</b> pour ${fmt(b.bet)} · ${esc(GAME_NAME[b.game] || b.game)} · ${new Date(b.t).toLocaleDateString('fr-FR')}</li>`).join('') || '<li class="dim">Pas encore de gros gain (10 × la mise).</li>';
  const hist = w.history.slice(0, 25).map((h) => `<tr><td>${new Date(h.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</td><td>${esc(GAME_NAME[h.game] || h.game)}</td><td class="${tone(h.amount)}">${h.amount > 0 ? '+' : ''}${fmt(h.amount)}</td><td>${fmt(h.cap)}</td></tr>`).join('');
  return `<div class="card wide">
    <h2>Mes comptes</h2>
    <div class="kpis">
      <div><span>Capital</span><b>${fmt(s.capital)}</b></div>
      <div><span>Total reçu</span><b>${fmt(s.totalClaimed)}</b></div>
      <div><span>Total misé</span><b>${fmt(s.totalWagered)}</b></div>
      <div><span>Gain net</span><b class="${tone(s.netProfit)}">${fmt(s.netProfit)}</b></div>
      <div><span>ROI</span><b class="${tone(s.roi)}">${fmtPct(s.roi)}</b></div>
    </div>
    <div class="cols">
      <div><h3>Plus gros gains</h3><ul class="bigwins">${big}</ul></div>
      <div><h3>Dernières opérations</h3><table class="hist"><tbody>${hist || '<tr><td class="dim">Rien encore.</td></tr>'}</tbody></table></div>
    </div>
    <button data-act="close">Fermer</button>
  </div>`;
}

export function boardHtml(rows, sort, myId) {
  return `<div class="card wide">
    <h2>Classement</h2>
    <div class="seg"><button data-sort="net" aria-pressed="${sort === 'net'}">Par gain net</button><button data-sort="capital" aria-pressed="${sort === 'capital'}">Par capital</button></div>
    <table class="board"><thead><tr><th>#</th><th>Joueur</th><th>Capital</th><th>Misé</th><th>Gain net</th><th>ROI</th><th>Statut</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr${r.id === myId ? ' class="me"' : ''}><td>${i + 1}</td><td><i style="background:${esc(r.color)}"></i>${esc(r.name)}</td><td>${fmt(r.capital)}</td><td>${fmt(r.wagered)}</td>
      <td class="${r.net > 0 ? 'pos' : r.net < 0 ? 'neg' : ''}">${fmt(r.net)}</td><td>${fmtPct(r.roi)}</td><td>${esc(STATUS_LABEL[r.status] || '')}</td></tr>`).join('')}
    </tbody></table>
    <p class="dim">Les joueurs du salon. Gain net = capital − total des bonus reçus.</p>
    <button data-act="close">Fermer</button>
  </div>`;
}
