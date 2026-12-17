/**
 * FILE: client/src/components/ui/CelebrationEffects.jsx
 * PURPOSE (plain English): Triggers subtle celebration sparkles when a lead converts to a won deal and an optional soft notification sound chime (turned off by default).
 * TECHNICAL NOTES: Zero external dependencies; uses lightweight DOM/WebAudio APIs and strictly honors `prefers-reduced-motion` and user sound toggle (`localStorage.leadpulse_sound`).
 */

const SOUND_KEY = 'leadpulse_sound';

/**
 * Checks whether subtle UI notification sounds are enabled (defaults to false).
 * What: Reads `localStorage.leadpulse_sound`.
 * Why: Sound effects must remain opt-in and off by default.
 * Returns: Boolean.
 */
export function isSoundEnabled() {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(SOUND_KEY) === 'true';
}

/**
 * Persists user preference for subtle notification sound effects.
 * What: Writes `'true'` or `'false'` to `localStorage.leadpulse_sound`.
 * Why: Allows toggling chimes cleanly from the TopBar.
 * Returns: Boolean new value.
 */
export function setSoundEnabled(enabled) {
  if (typeof window === 'undefined') return false;
  window.localStorage.setItem(SOUND_KEY, String(Boolean(enabled)));
  return Boolean(enabled);
}

/**
 * Plays a gentle two-tone chime using WebAudio API when sound is enabled.
 * What: Synthesizes a short sine bell tone (~180ms) with low volume.
 * Why: Gives optional auditory feedback on live lead arrivals without bundling audio MP3 assets.
 * Returns: void.
 */
export function playSubtleChime() {
  if (!isSoundEnabled() || typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // Ignore autoplay browser blocks
  }
}

/**
 * Launches a brief non-blocking confetti particle burst when a lead converts.
 * What: Renders ~24 tiny animated confetti chips on a fixed canvas overlay and removes it after 1.1s.
 * Why: Celebrates deal conversions smoothly while skipping entirely under `prefers-reduced-motion`.
 * Returns: void.
 */
export function triggerConfetti() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (document.documentElement.getAttribute('data-theme') === 'high-contrast') return;

  const canvas = document.createElement('canvas');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    pointerEvents: 'none',
    zIndex: '9999',
  });
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const palette = ['#3B3F9E', '#8FD18A', '#B9BDF7', '#8CC4F8', '#F7C98B'];
  const particles = Array.from({ length: 28 }).map((_, i) => ({
    x: canvas.width * 0.5 + (Math.random() - 0.5) * 180,
    y: canvas.height * 0.35,
    vx: (Math.random() - 0.5) * 8,
    vy: -Math.random() * 7 - 2,
    size: 5 + (i % 4),
    color: palette[i % palette.length],
    rot: Math.random() * Math.PI,
  }));

  let frame = 0;
  function step() {
    frame += 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.32;
      p.rot += 0.14;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - frame / 60);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      ctx.restore();
    }
    if (frame < 58) {
      requestAnimationFrame(step);
    } else {
      canvas.remove();
    }
  }
  requestAnimationFrame(step);
}
