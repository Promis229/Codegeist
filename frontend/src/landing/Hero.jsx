import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import { useMagnet } from '../lib/effects.js';
import { clamp, dragger, fitCanvas, isDark, pointer, reduced, scroll, useScene } from './runtime.js';

/* ------------------------------------------------------------------ Rideau d'ouverture : les lettres montent, le cercle se referme */
export function Intro() {
  const [phase, setPhase] = useState(() => { try { return sessionStorage.getItem('kairos.intro') ? 'gone' : 'in'; } catch { return 'gone'; } });
  useEffect(() => {
    if (phase === 'gone') return undefined;
    if (reduced()) { setPhase('gone'); return undefined; }
    try { sessionStorage.setItem('kairos.intro', '1'); } catch { /* ignore */ }
    const a = setTimeout(() => setPhase('out'), 1500);
    const b = setTimeout(() => setPhase('gone'), 2700);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [phase]);
  if (phase === 'gone') return null;
  return (
    <div className={`intro ${phase === 'out' ? 'out' : ''}`} aria-hidden="true">
      <i /><i /><i />
      <div>{[...'Kairos'].map((c, i) => <span key={i} style={{ '--i': i }}>{c}</span>)}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ Flux : un cadran fait de lumière ; le faisceau balaie, le curseur repousse */
const RINGS = [0.3, 0.44, 0.58, 0.74];
const DARK_COL = ['rgb(91,157,255)', 'rgb(79,208,255)', 'rgb(170,196,255)', 'rgb(60,120,255)'];
const LIGHT_COL = ['rgb(31,86,224)', 'rgb(10,111,194)', 'rgb(70,100,200)', 'rgb(20,60,170)'];

function useFlux(canvasRef) {
  const P = useMemo(() => {
    const n = innerWidth < 860 ? 420 : 1250;
    return Array.from({ length: n }, () => {
      const k = Math.floor(Math.random() * RINGS.length);
      return { k, a: Math.random() * Math.PI * 2, w: (0.00005 + Math.random() * 0.00016) * (k % 2 ? -1 : 1), ph: Math.random() * 6.28, amp: 0.02 + Math.random() * 0.05, dx: 0, dy: 0, vx: 0, vy: 0, px: null, py: null };
    });
  }, []);
  const wave = useRef(null);
  useEffect(() => {
    const el = canvasRef.current?.parentElement;
    if (!el) return undefined;
    const down = (e) => { const b = canvasRef.current.getBoundingClientRect(); wave.current = { x: e.clientX - b.left, y: e.clientY - b.top }; };
    el.addEventListener('pointerdown', down);
    return () => el.removeEventListener('pointerdown', down);
  }, [canvasRef]);
  useScene(canvasRef, (t, dt) => {
    const canvas = canvasRef.current;
    const [ctx, w, h] = fitCanvas(canvas);
    const dark = isDark();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0,0,0,${dark ? 0.22 : 0.3})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    const col = dark ? DARK_COL : LIGHT_COL;
    const S = Math.min(w * (w > 900 ? 0.36 : 0.46), h * 0.6);
    const ox = w * (w > 900 ? 0.68 : 0.5), oy = h * (w > 900 ? 0.48 : 0.62);
    const tilt = 0.46 + pointer.ny * 0.07, rot = pointer.nx * 0.22 + Math.sin(t * 0.0002) * 0.06;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const sweep = t * 0.00032;
    const box = canvas.getBoundingClientRect();
    const mx = pointer.x - box.left, my = pointer.y - box.top;
    const wv = wave.current;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.a += p.w * dt * (1 + Math.abs(scroll.v) * 0.05);
      const r = RINGS[p.k] * S * (1 + p.amp * Math.sin(p.a * 3 + t * 0.0005 + p.ph));
      const ex = Math.cos(p.a) * r, ey = Math.sin(p.a) * r * tilt;
      let x = ox + ex * cr - ey * sr, y = oy + ex * sr + ey * cr;
      let d = Math.atan2(Math.sin(p.a - sweep), Math.cos(p.a - sweep));
      const glow = Math.exp(-((d / 0.32) ** 2));
      const ddx = x + p.dx - mx, ddy = y + p.dy - my, d2 = ddx * ddx + ddy * ddy;
      if (d2 < 15000 && d2 > 1) { const f = ((1 - d2 / 15000) * 2.4) / Math.sqrt(d2); p.vx += ddx * f; p.vy += ddy * f; }
      if (wv) { const wx = x - wv.x, wy = y - wv.y, dd = Math.hypot(wx, wy) || 1, f = 30 / (1 + dd / 120); p.vx += (wx / dd) * f; p.vy += (wy / dd) * f; }
      p.vx = (p.vx - p.dx * 0.02) * 0.9; p.vy = (p.vy - p.dy * 0.02) * 0.9;
      p.dx += p.vx; p.dy += p.vy;
      x += p.dx; y += p.dy;
      if (p.px !== null && Math.abs(x - p.px) < 80) {
        ctx.strokeStyle = col[p.k];
        ctx.globalAlpha = clamp((dark ? 0.1 : 0.32) + glow * (dark ? 0.85 : 0.68));
        ctx.lineWidth = (dark ? 0.9 : 1.3) + glow * 2.2;
        ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(x + 0.5, y + 0.5); ctx.stroke();
      }
      p.px = x; p.py = y;
    }
    wave.current = null;
    ctx.globalAlpha = 1;
  });
}

/* ------------------------------------------------------------------ Titre cinétique : la graisse de chaque lettre suit le curseur */
function Kinetic({ text, serif = false, offset = 0 }) {
  const root = useRef(null);
  const rects = useRef([]);
  const measure = () => {
    rects.current = [...(root.current?.querySelectorAll('.ch-l') ?? [])].map((el) => { const r = el.getBoundingClientRect(); return [el, r.left + r.width / 2, r.top + r.height / 2 + scrollY]; });
  };
  useEffect(() => {
    measure();
    const id = setInterval(measure, 600);
    addEventListener('resize', measure);
    return () => { clearInterval(id); removeEventListener('resize', measure); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  useScene(root, (t) => {
    if (reduced()) return;
    rects.current.forEach(([el, cx, cy], i) => {
      if (serif) { el.style.transform = `translateY(${(Math.sin(t * 0.0022 + i * 0.6) * 6).toFixed(2)}px)`; return; }
      const near = clamp(1 - Math.hypot(pointer.x - cx, pointer.y - (cy - scrollY)) / 320);
      const idle = (Math.sin(t * 0.0016 - (i + offset) * 0.55) + 1) / 2;
      el.style.fontWeight = Math.min(900, Math.round(230 + idle * 260 + near * 420));
    });
  });
  const words = text.split(' ');
  return (
    <span ref={root} className={serif ? 'serif-line' : ''} aria-label={text}>
      {words.map((w, wi) => (
        <Fragment key={wi}>
          <span className="word-nb" aria-hidden="true">{[...w].map((c, ci) => <span key={ci} className="ch-l">{c}</span>)}</span>
          {wi < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ Éclats : des cartes de verre que l'on attrape et que l'on lance */
const SHARDS = [
  ['alert', 1, [0.6, 0.17]], ['book', 2, [0.83, 0.22]], ['spark', 3, [0.74, 0.47]],
  ['pulse', 4, [0.86, 0.62]], ['eye', 5, [0.9, 0.4]], ['link', 6, [0.36, 0.16]],
];
function Shards({ hero }) {
  const { t } = useT();
  const host = useRef(null);
  const items = useRef([]);
  useEffect(() => {
    const els = [...host.current.querySelectorAll('.shard')];
    items.current = els.map((el, i) => {
      const it = { el, ox: 0, oy: 0, vx: 0, vy: 0, held: false, d: 0.4 + (i % 3) * 0.38 };
      it.off = dragger(el, { start: () => { it.held = true; }, move: (dx, dy) => { it.ox += dx; it.oy += dy; }, end: (vx, vy) => { it.held = false; it.vx = vx; it.vy = vy; } });
      return it;
    });
    return () => items.current.forEach((it) => it.off());
  }, []);
  useScene(hero, (tm) => {
    const w = host.current.clientWidth, h = host.current.clientHeight;
    const narrow = w < 760;
    items.current.forEach((it, i) => {
      if (!it.held) { it.vx = (it.vx - it.ox * 0.006) * 0.95; it.vy = (it.vy - it.oy * 0.006) * 0.95; it.ox += it.vx; it.oy += it.vy; }
      const [fx, fy] = SHARDS[i][2];
      const bx = narrow ? 0 : fx * w, by = narrow ? 0 : fy * h;
      const x = bx + it.ox - pointer.nx * 60 * it.d;
      const y = by + it.oy - pointer.ny * 40 * it.d + Math.sin(tm * 0.001 + i * 2) * 12 - (narrow ? 0 : scrollY * it.d * 0.4);
      it.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${(Math.sin(tm * 0.0007 + i) * 4 + it.vx * 0.5).toFixed(2)}deg) scale(${(0.8 + it.d * 0.2).toFixed(3)})`;
      it.el.style.filter = !narrow && it.d < 0.5 ? 'blur(1.4px)' : '';
    });
  });
  return (
    <div ref={host} className="shards">
      {SHARDS.map(([ic, n]) => (
        <div key={n} className="shard glass-xl" style={{ '--tone': n % 2 ? 'var(--accent)' : 'var(--accent-2)' }}>
          <span className="shard-ic"><Icon name={ic} size={18} /></span>
          <span><b>{t(`lp.k.sh${n}.a`)}</b><small>{t(`lp.k.sh${n}.b`)}</small></span>
        </div>
      ))}
    </div>
  );
}

export function Hero({ demo }) {
  const { t } = useT();
  const canvas = useRef(null), hero = useRef(null), cta = useRef(null);
  useFlux(canvas);
  useMagnet(cta);
  const first = t('lp.hero.t1');
  return (
    <section id="hero" ref={hero} className="hero">
      <canvas ref={canvas} id="flux" aria-hidden="true" />
      <Shards hero={hero} />
      <p className="hero-eyebrow rise"><i className="pulse-dot" />{t('lp.hero.eyebrow')}</p>
      <h1 className="giant">
        <span className="ln"><Kinetic text={first} /></span>
        <span className="ln serif"><Kinetic text={t('lp.hero.t2')} serif offset={first.length} /></span>
      </h1>
      <div className="hero-foot">
        <div>
          <p className="rise hero-sub" style={{ '--i': 6 }}>{t('lp.hero.sub')}</p>
          <p className="rise hero-note" style={{ '--i': 8 }}>{t('lp.hero.note')}</p>
        </div>
        <div className="rise hero-cta" style={{ '--i': 7 }}>
          <Link ref={cta} to="/register" className="btn btn-primary hero-btn">{t('lp.hero.cta1')} <Icon name="arrow" size={16} /></Link>
          {demo && <Link to="/demo" className="btn hero-btn hero-btn-alt">{t('lp.hero.demo')}</Link>}
          <p className="hero-hint"><Icon name="clip" size={14} />{t('lp.k.drag')}</p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Bandeau incliné : la vitesse de défilement l'accélère et le penche */
export function Stream() {
  const { t } = useT();
  const root = useRef(null);
  const rows = useRef([]);
  const pos = useRef([0, -400]);
  const names = ['Jira Service Management', 'Confluence', 'Rovo', 'Forge', 'Teamwork Graph', 'Loom', 'Statuspage', 'Trello'];
  useScene(root, (tm, dt) => {
    rows.current.forEach((el, i) => {
      if (!el) return;
      pos.current[i] += (i ? 1 : -1) * dt * (0.045 + Math.min(2.2, Math.abs(scroll.v) * 0.035));
      const part = el.scrollWidth / 4;
      if (pos.current[i] < -part * 2) pos.current[i] += part;
      if (pos.current[i] > 0) pos.current[i] -= part;
      el.style.transform = `translate3d(${pos.current[i].toFixed(1)}px,0,0) skewX(${clamp(scroll.v * 0.3, -14, 14).toFixed(2)}deg)`;
    });
  });
  const a = [1, 2, 3, 4, 5].map((n) => <span key={n} className="s-item">{t(`lp.strip.${n}`)}<i /></span>);
  const b = names.map((n) => <span key={n} className="s-item s-alt">{n}<i /></span>);
  return (
    <section ref={root} className="stream" aria-hidden="true">
      <div ref={(el) => (rows.current[0] = el)}>{[0, 1, 2, 3].map((k) => <span key={k} className="s-set">{a}</span>)}</div>
      <div ref={(el) => (rows.current[1] = el)} className="s2">{[0, 1, 2, 3].map((k) => <span key={k} className="s-set">{b}</span>)}</div>
    </section>
  );
}
