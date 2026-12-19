import { useEffect, useRef } from 'react';

/* Moteur partagé de la landing : UNE boucle requestAnimationFrame pour toutes les scènes, chacune ne tourne que
   lorsqu'elle est visible. Curseur et vitesse de défilement sont lus par toutes les scènes sans écouteur supplémentaire. */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isDark = () => document.documentElement.dataset.theme !== 'light';

export const pointer = { x: -9999, y: -9999, nx: 0, ny: 0 };
export const scroll = { v: 0 };

const TICKS = new Set();
let started = false, last = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(64, t - last); last = t;
  if (document.hidden) return;
  for (const fn of TICKS) fn(t, dt);
}
function ensureLoop() {
  if (started) return;
  started = true;
  requestAnimationFrame((t) => { last = t; loop(t); });
}
export function addTick(fn) { ensureLoop(); TICKS.add(fn); return () => TICKS.delete(fn); }

/** Écoute globale du curseur (une seule fois, pour toute la page). */
export function usePointer() {
  useEffect(() => {
    const move = (e) => {
      pointer.x = e.clientX; pointer.y = e.clientY;
      pointer.nx = (e.clientX / innerWidth - 0.5) * 2; pointer.ny = (e.clientY / innerHeight - 0.5) * 2;
    };
    addEventListener('pointermove', move, { passive: true });
    return () => removeEventListener('pointermove', move);
  }, []);
}

/** Enregistre `fn(t, dt)` dans la boucle, appelée seulement quand `ref` est visible (marge de 80 px). */
export function useScene(ref, fn) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let visible = false;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '80px' });
    io.observe(el);
    const off = addTick((t, dt) => { if (visible) f.current(t, dt); });
    return () => { io.disconnect(); off(); };
  }, [ref]);
}

/** Canvas net sans coût inutile : ratio plafonné, remis à l'échelle quand la taille change. Renvoie [ctx, largeur, hauteur]. */
export function fitCanvas(canvas) {
  const ratio = Math.min(innerWidth < 860 ? 1.25 : 1.5, devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return [ctx, w, h];
}

/** Glisser avec capture du pointeur : start(e), move(dx, dy, e, distanceTotale), end(vx, vy, distanceTotale, e). */
export function dragger(el, { start, move, end }) {
  const down = (e) => {
    if (e.button) return;
    let px = e.clientX, py = e.clientY, vx = 0, vy = 0, far = 0;
    el.setPointerCapture?.(e.pointerId);
    start?.(e);
    const onMove = (m) => {
      vx = m.clientX - px; vy = m.clientY - py; px = m.clientX; py = m.clientY;
      far += Math.abs(vx) + Math.abs(vy);
      move?.(vx, vy, m, far);
    };
    const onUp = (u) => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      end?.(vx, vy, far, u);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  };
  el.addEventListener('pointerdown', down);
  return () => el.removeEventListener('pointerdown', down);
}

/** Révèle un élément quand il entre dans l'écran (classe `go`). */
export function useInView(ref, { threshold = 0.2, once = false } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { el.classList.add('go'); return undefined; }
    const io = new IntersectionObserver(([e]) => {
      el.classList.toggle('go', e.isIntersecting);
      if (e.isIntersecting && once) io.disconnect();
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold, once]);
}
