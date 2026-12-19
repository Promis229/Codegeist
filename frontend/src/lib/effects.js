import { useEffect } from 'react';

/** Lumière qui suit le curseur sur tout élément `.spot` / `.glass-xl` : un seul écouteur, mise à jour de deux variables CSS. */
export function useSpotlight() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover)').matches) return undefined;
    let raf = 0, ev = null;
    const apply = () => {
      raf = 0;
      const el = ev.target instanceof Element ? ev.target.closest('.spot, .glass-xl') : null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${ev.clientX - r.left}px`);
      el.style.setProperty('--my', `${ev.clientY - r.top}px`);
    };
    const move = (e) => { ev = e; if (!raf) raf = requestAnimationFrame(apply); };
    addEventListener('pointermove', move, { passive: true });
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, []);
}

/** Progression de lecture (0..1) écrite dans --p sur l'élément donné. */
export function useReadProgress(ref) {
  useEffect(() => {
    let raf = 0;
    const calc = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - innerHeight;
      ref.current?.style.setProperty('--p', max > 0 ? Math.min(1, scrollY / max).toFixed(4) : '0');
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(calc); };
    addEventListener('scroll', on, { passive: true });
    calc();
    return () => { removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, [ref]);
}

/** Effet magnétique : l'élément se laisse attirer de quelques pixels par le curseur (desktop uniquement). */
export function useMagnet(ref, strength = 0.28) {
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover)').matches) return undefined;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      el.style.translate = `${((e.clientX - (r.left + r.width / 2)) * strength).toFixed(1)}px ${((e.clientY - (r.top + r.height / 2)) * strength).toFixed(1)}px`;
    };
    const leave = () => { el.style.translate = ''; };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [ref, strength]);
}

/** Compte de 0 à `to` quand l'élément devient visible. */
export function useCountUp(ref, to, ms = 1400) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof IntersectionObserver === 'undefined') { el.textContent = String(to); return undefined; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        el.textContent = String(Math.round(to * (1 - (1 - k) ** 4)));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [ref, to, ms]);
}
