import { useEffect, useRef } from 'react';
import { useCountUp } from '../lib/effects.js';
import { useInView } from './runtime.js';

/** Apparition au défilement (classe data-in, animation `rise`). */
export function Reveal({ as: Tag = 'div', d = 0, className = '', children, ...p }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { el?.setAttribute('data-in', ''); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.setAttribute('data-in', ''); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} data-reveal style={{ '--d': d }} className={className} {...p}>{children}</Tag>;
}

/** Lettres qui se redressent une à une (flou -> net), puis ondulent doucement ; survol : la lettre saute. */
function Letters({ text, base = 0 }) {
  let i = base;
  return text.split(' ').map((w, wi, arr) => (
    <span key={wi} className="fx-w" aria-hidden="true">
      {[...w].map((c) => <span key={i} className="fx-c" style={{ '--i': i++ }}>{c}</span>)}
      {wi < arr.length - 1 ? '\u00A0' : ''}
    </span>
  ));
}

/** En-tête de chapitre : une ligne d'accroche en italique, un titre en deux lignes. */
export function Title({ k, a, b }) {
  const ref = useRef(null);
  useInView(ref, { threshold: 0.25 });
  return (
    <header ref={ref} className="ch">
      <em>{k}</em>
      <h2 aria-label={`${a} ${b}`}><Letters text={a} /><br /><Letters text={b} base={a.length} /></h2>
    </header>
  );
}

export function Count({ to }) {
  const ref = useRef(null);
  useCountUp(ref, to);
  return <span ref={ref}>0</span>;
}
