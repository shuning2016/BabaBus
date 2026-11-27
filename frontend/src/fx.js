/**
 * BabaBus presentation effects — pure UX, no app data or logic.
 *
 * One set of document-level delegated listeners drives every effect, so
 * components only opt in with a class name:
 *   .tilt      → 3D tilt toward the pointer + a glare highlight (mouse hover;
 *                on phones a sideways finger drag tilts — vertical drags still
 *                scroll because .tilt sets touch-action: pan-y)
 *   .magnetic  → button drifts a few px toward the pointer / finger
 *   .card      → a light ring sweeps round the border on hover / touch
 *   ripple targets (buttons, chips) → ink ripple from the touch point
 *   button.bell → shakes on tap
 * plus burst(el) for the favourite-heart particle explosion.
 *
 * Everything is a no-op under prefers-reduced-motion.
 */

const mq = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };
export const reducedMotion = () => mq.matches;

const RIPPLE_SEL = '.pill, .chip, .svc-chip, button.plain, .tabbar button, .alarmdays .day, .brandbtn, .showall, .bento-tile, .installbtn, .pop-cta, .mapclose, .mapnote-chip, .fa-pill';
const MAGNET_SEL = '.magnetic';
const TILT_MAX = 7;      // degrees
const MAGNET_MAX = 7;    // px

let installed = false;

export function installFx() {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  let tiltEl = null;
  let magnetEl = null;
  let raf = 0;
  let pending = null;

  const resetTilt = () => {
    if (!tiltEl) return;
    tiltEl.classList.remove('tilting');
    tiltEl.style.setProperty('--rx', '0deg');
    tiltEl.style.setProperty('--ry', '0deg');
    tiltEl.style.setProperty('--glare', '0');
    tiltEl = null;
  };
  const resetMagnet = () => {
    if (!magnetEl) return;
    magnetEl.style.setProperty('--mx', '0px');
    magnetEl.style.setProperty('--my', '0px');
    magnetEl = null;
  };

  const apply = () => {
    raf = 0;
    const e = pending;
    if (!e) return;
    const t = e.target instanceof Element ? e.target : null;

    // --- 3D tilt
    const card = t && t.closest('.tilt');
    if (card !== tiltEl) resetTilt();
    // never tilt a card the user is typing in
    if (card && !card.matches(':focus-within')) {
      const r = card.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      // tall (expanded) cards tilt less so the far edge doesn't swing and text stays crisp
      const damp = Math.min(1, 300 / r.height);
      const xDamp = damp * Math.min(1, 260 / r.height);
      tiltEl = card;
      card.classList.add('tilting');
      card.style.setProperty('--ry', `${((px - 0.5) * 2 * TILT_MAX * Math.max(0.5, damp)).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${((0.5 - py) * 2 * TILT_MAX * xDamp).toFixed(2)}deg`);
      card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
      card.style.setProperty('--glare', '1');
    }

    // --- magnetic buttons
    const mag = t && t.closest(MAGNET_SEL);
    if (mag !== magnetEl) resetMagnet();
    if (mag) {
      const r = mag.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const k = (v, half) => Math.max(-MAGNET_MAX, Math.min(MAGNET_MAX, (v / half) * MAGNET_MAX));
      magnetEl = mag;
      mag.style.setProperty('--mx', `${k(dx, r.width / 2 + 12).toFixed(1)}px`);
      mag.style.setProperty('--my', `${k(dy, r.height / 2 + 12).toFixed(1)}px`);
    }
  };

  document.addEventListener('pointermove', (e) => {
    if (reducedMotion()) return;
    pending = e;
    if (!raf) raf = requestAnimationFrame(apply);
  }, { passive: true });

  const release = (e) => {
    // touch/pen: spring back when the finger lifts; mouse keeps hover state
    if (e.pointerType !== 'mouse') { resetTilt(); resetMagnet(); }
  };
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', () => { resetTilt(); resetMagnet(); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { resetTilt(); resetMagnet(); });
  window.addEventListener('blur', () => { resetTilt(); resetMagnet(); });

  // --- border light sweep on cards (hover or touch), at most once per entry
  const sweep = (el) => {
    if (!el || el.classList.contains('sweep') || reducedMotion()) return;
    el.classList.add('sweep');
    const done = (ev) => {
      if (ev.animationName !== 'sweepRing') return;
      el.classList.remove('sweep');
      el.removeEventListener('animationend', done);
    };
    el.addEventListener('animationend', done);
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const card = e.target instanceof Element && e.target.closest('.card');
    if (card && !(e.relatedTarget instanceof Node && card.contains(e.relatedTarget))) sweep(card);
  }, { passive: true });

  // --- ripple + touch sweep + bell shake
  document.addEventListener('pointerdown', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t || reducedMotion()) return;
    if (e.pointerType !== 'mouse') sweep(t.closest('.card'));
    const btn = t.closest(RIPPLE_SEL);
    if (btn && !btn.disabled) {
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height) * 2.2;
      const ink = document.createElement('span');
      ink.className = 'ripple';
      ink.style.width = ink.style.height = `${size}px`;
      ink.style.left = `${e.clientX - r.left - size / 2}px`;
      ink.style.top = `${e.clientY - r.top - size / 2}px`;
      btn.appendChild(ink);
      setTimeout(() => ink.remove(), 650);
    }
    const bell = t.closest('button.bell, .bento-alarm');
    if (bell) {
      bell.classList.remove('shake');
      void bell.offsetWidth; // restart the keyframes
      bell.classList.add('shake');
      setTimeout(() => bell.classList.remove('shake'), 700);
    }
  }, { passive: true });
}

/** Particle explosion from an element's centre (favourite heart / watch chip). */
export function burst(el, { count = 14, spread = 46 } = {}) {
  if (!el || reducedMotion() || !el.animate) return;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const colors = ['#E14B2A', '#B23319', '#4FB3A9', '#F6D3C7', '#E14B2A'];
  const layer = document.createElement('div');
  layer.className = 'burst-layer';
  document.body.appendChild(layer);
  for (let i = 0; i < count; i += 1) {
    const p = document.createElement('i');
    const heart = i % 3 === 0;
    p.className = heart ? 'burst-p heart' : 'burst-p';
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.color = colors[i % colors.length];
    layer.appendChild(p);
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const d = spread * (0.6 + Math.random() * 0.6);
    const dx = Math.cos(a) * d;
    const dy = Math.sin(a) * d;
    const s = heart ? 1 : 0.6 + Math.random() * 0.6;
    p.animate([
      { transform: 'translate(-50%, -50%) scale(0)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% + ${dy * 0.7}px)) scale(${s})`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 10}px)) scale(0)`, opacity: 0 },
    ], { duration: 640 + Math.random() * 180, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
  }
  // the ring shockwave
  const ring = document.createElement('i');
  ring.className = 'burst-ring';
  ring.style.left = `${cx}px`;
  ring.style.top = `${cy}px`;
  layer.appendChild(ring);
  setTimeout(() => layer.remove(), 900);
}
