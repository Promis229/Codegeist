import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import { Title } from './parts.jsx';
import { dragger, reduced, useInView, useScene } from './runtime.js';

/* ------------------------------------------------------------------ Phrase à tambours : on fait rouler les mots, le comportement change */
function Drum({ options, index, onChange, tone, label }) {
  const ref = useRef(null);
  const acc = useRef(0);
  const dir = useRef(1);
  useEffect(() => dragger(ref.current, {
    start: () => { acc.current = 0; },
    move: (dx, dy) => {
      acc.current += dy;
      while (Math.abs(acc.current) > 34) { const s = acc.current > 0 ? -1 : 1; acc.current -= (acc.current > 0 ? 1 : -1) * 34; dir.current = s; onChange((i) => (i + s + options.length) % options.length); }
    },
    end: (vx, vy, far) => { if (far < 6) { dir.current = 1; onChange((i) => (i + 1) % options.length); } },
  }), [options.length, onChange]);
  return (
    <button ref={ref} type="button" className={`drum ${tone}`} aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const s = e.key === 'ArrowUp' ? -1 : 1; dir.current = s; onChange((i) => (i + s + options.length) % options.length); }
      }}>
      <span key={index} className="drum-txt" style={{ '--dir': dir.current }}>{options[index]}</span>
    </button>
  );
}

export function Say() {
  const { t } = useT();
  const [a, setA] = useState(0), [w, setW] = useState(0);
  const A = [1, 2, 3, 4].map((n) => t(`lp.k.say.a${n}`));
  const W = [1, 2, 3].map((n) => t(`lp.k.say.w${n}`));
  const icons = ['clock', 'alert', 'users', 'book'];
  const root = useRef(null);
  useInView(root, { threshold: 0.3 });
  return (
    <section id="say" ref={root} className="say">
      <p className="kicker">{t('lp.k.say.k')}</p>
      <p className="sentence">
        {t('lp.k.say.pre')} <Drum options={A} index={a} onChange={setA} tone="d0" label={t('lp.k.say.aria1')} />{t('lp.k.say.mid')}{' '}
        <Drum options={W} index={w} onChange={setW} tone="d1" label={t('lp.k.say.aria2')} />.
      </p>
      <p className="say-hint"><Icon name="arrow" size={14} className="-rotate-90" /> {t('lp.k.say.hint')}</p>
      <div key={`${a}-${w}`} className="say-result glass-xl" aria-live="polite">
        <span className="say-ic"><Icon name={icons[a]} size={22} /></span>
        <p>{t(`lp.k.say.r${a + 1}`, { w: W[w] })}</p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Faites tourner la journée : un cadran à faire glisser, des moments qui s'allument */
const EVENTS = [[8.5, 1], [10.5, 2], [12.5, 3], [14.25, 4], [16.5, 5], [18, 6]];
const fmt = (h) => { const x = ((h % 24) + 24) % 24; return `${String(Math.floor(x)).padStart(2, '0')}:${String(Math.floor((x % 1) * 60)).padStart(2, '0')}`; };

export function Clock() {
  const { t } = useT();
  const root = useRef(null), wheel = useRef(null), inner = useRef(null), read = useRef(null);
  const s = useRef({ h: 8, vel: 0, drag: false, idle: 0, prev: 0, active: -1 });
  const [active, setActive] = useState(-1);
  useEffect(() => dragger(wheel.current, {
    start: (e) => {
      const r = wheel.current.getBoundingClientRect();
      s.current.c = [r.left + r.width / 2, r.top + r.height / 2];
      s.current.prev = Math.atan2(e.clientY - s.current.c[1], e.clientX - s.current.c[0]);
      s.current.drag = true; s.current.vel = 0;
    },
    move: (dx, dy, e) => {
      const a = Math.atan2(e.clientY - s.current.c[1], e.clientX - s.current.c[0]);
      let d = a - s.current.prev; d = Math.atan2(Math.sin(d), Math.cos(d));
      s.current.prev = a;
      const dh = -(d * 180 / Math.PI) / 15;
      s.current.h += dh; s.current.vel = dh;
    },
    end: () => { s.current.drag = false; s.current.idle = 0; },
  }), []);
  useScene(root, (tm, dt) => {
    const c = s.current;
    if (!c.drag) {
      c.idle += dt;
      if (Math.abs(c.vel) > 0.0005) { c.h += c.vel; c.vel *= 0.93; } else if (c.idle > 2500 && !reduced()) c.h += dt * 0.00035;
    }
    inner.current.style.transform = `rotate(${(-c.h * 15).toFixed(2)}deg)`;
    read.current.textContent = fmt(c.h);
    const day = (Math.cos(((c.h - 13) / 24) * Math.PI * 2) + 1) / 2;
    root.current.style.setProperty('--day', day.toFixed(3));
    const hh = ((c.h % 24) + 24) % 24;
    let best = -1, bd = 0.9;
    EVENTS.forEach(([eh], i) => { const d = Math.abs(hh - eh); if (d < bd) { bd = d; best = i; } });
    if (best !== c.active) { c.active = best; setActive(best); }
  });
  const R = 480;
  return (
    <section id="time" ref={root} className="time">
      <div className="sky" aria-hidden="true" />
      <Title k={t('lp.k.clk.k')} a={t('lp.k.clk.t1')} b={t('lp.k.clk.t2')} />
      <div className="clock-read">
        <b ref={read} className="num">08:30</b>
        <span key={active} className="fade" aria-live="polite">
          <i className={`dot ${active < 0 ? 'idle' : ''}`} />{active < 0 ? t('lp.k.clk.none') : t(`lp.k.clk.e${EVENTS[active][1]}`)}
        </span>
        <p className="say-hint"><Icon name="clip" size={14} /> {t('lp.k.clk.hint')}</p>
      </div>
      <div ref={wheel} className="wheel" aria-hidden="true">
        <i className="needle" />
        <div ref={inner} className="wheel-in">
          <svg viewBox="-500 -500 1000 1000">
            <circle className="rim" r={R + 14} />
            {Array.from({ length: 96 }, (_, i) => {
              const a = (i / 96) * Math.PI * 2 - Math.PI / 2, big = i % 4 === 0;
              const r1 = big ? R - 34 : R - 18;
              return <line key={i} x1={Math.cos(a) * r1} y1={Math.sin(a) * r1} x2={Math.cos(a) * R} y2={Math.sin(a) * R} opacity={big ? 1 : 0.45} />;
            })}
            {Array.from({ length: 12 }, (_, i) => {
              const h = i * 2, a = (h / 24) * 360;
              return <text key={h} transform={`rotate(${a}) translate(0 ${-(R - 66)})`}>{String(h).padStart(2, '0')}</text>;
            })}
            {EVENTS.map(([h], i) => {
              const a = (h / 24) * 360;
              return <g key={h} className={`pin ${active === i ? 'on' : ''}`} transform={`rotate(${a}) translate(0 ${-(R - 130)})`}><circle r="9" /></g>;
            })}
          </svg>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Le champ des possibles : un plan infini que l'on fait glisser */
const FIELD = [
  ['Jira Service Management', 'atl'], ['Confluence', 'atl'], ['Rovo', 'atl'], ['Forge', 'atl'], ['Teamwork Graph', 'atl'], ['Loom', 'src'],
  ['Statuspage', 'src'], ['Trello', 'src'], ['Webhooks HMAC', 'sec'], ['AES-256-GCM', 'sec'], ['Hash chain', 'sec'], ['RLS', 'sec'],
  ['CUSUM', 'ai'], ['MinHash', 'ai'], ['BM25', 'ai'], ['Naive Bayes', 'ai'], ['SSRF guard', 'sec'], ['TOTP 2FA', 'sec'],
];
const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

export function Field() {
  const { t } = useT();
  const root = useRef(null), plane = useRef(null);
  const els = useRef([]);
  const s = useRef({ ox: 0, oy: 0, vx: 0, vy: 0, drag: false, sel: 0 });
  const [kind, setKind] = useState('all');
  const [sel, setSel] = useState(0);
  const kindRef = useRef('all'); kindRef.current = kind;
  const selRef = useRef(0); selRef.current = sel;
  useEffect(() => dragger(plane.current, {
    start: () => { s.current.drag = true; s.current.vx = 0; s.current.vy = 0; },
    move: (dx, dy) => { s.current.ox += dx; s.current.oy += dy; s.current.vx = dx; s.current.vy = dy; },
    end: (vx, vy, far, e) => {
      s.current.drag = false;
      if (far < 7) { const hit = e.target.closest?.('[data-i]'); if (hit) setSel(+hit.dataset.i); }
    },
  }), []);
  useScene(plane, (tm, dt) => {
    const c = s.current;
    if (!c.drag) { c.ox += c.vx; c.oy += c.vy; c.vx *= 0.94; c.vy *= 0.94; if (Math.abs(c.vx) < 0.05 && !reduced()) c.ox -= dt * 0.012; }
    const w = plane.current.clientWidth, h = plane.current.clientHeight;
    const WW = Math.max(w * 1.12, 1060), WH = Math.max(h * 1.08, 620);
    FIELD.forEach(([, k], i) => {
      const col = i % 6, row = Math.floor(i / 6);
      const bx = (col + 0.5 + (rnd(i, 1) - 0.5) * 0.5) * (WW / 6), by = (row + 0.5 + (rnd(i, 2) - 0.5) * 0.5) * (WH / 3);
      const d = 0.78 + rnd(i, 3) * 0.4;
      const x = ((((bx + c.ox * d) % WW) + WW) % WW) - (WW - w) / 2 - 96;
      const y = ((((by + c.oy * d) % WH) + WH) % WH) - (WH - h) / 2 - 34;
      const on = kindRef.current === 'all' || kindRef.current === k;
      const el = els.current[i];
      el.style.transform = `translate3d(${x.toFixed(1)}px,${(y + Math.sin(tm * 0.001 + i) * 6).toFixed(1)}px,0) scale(${on ? (0.85 + d * 0.2).toFixed(3) : 0.8})`;
      el.style.opacity = on ? 1 : 0.14;
    });
  });
  const kinds = ['all', 'atl', 'src', 'sec', 'ai'];
  const cur = FIELD[sel];
  return (
    <section id="field" ref={root} className="field3">
      <Title k={t('lp.k.fld.k')} a={t('lp.k.fld.t1')} b={t('lp.k.fld.t2')} />
      <div className="kinds" role="group" aria-label={t('lp.k.fld.k')}>
        {kinds.map((k) => <button key={k} type="button" className="chip-t" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(`lp.k.fld.kind.${k}`)}</button>)}
      </div>
      <div ref={plane} className="plane">
        {FIELD.map(([name, k], i) => (
          <div key={name} ref={(el) => (els.current[i] = el)} data-i={i} className={`hexb ${k} ${sel === i ? 'sel' : ''}`}>
            <span className="hx-dot" />
            <span><b>{name}</b><small>{t(`lp.k.fld.kind.${k}`)}</small></span>
          </div>
        ))}
        <p className="plane-hint"><Icon name="clip" size={14} /> {t('lp.k.fld.hint')}</p>
      </div>
      <div className="lens glass-xl" aria-live="polite">
        <span className="lens-ic"><Icon name={{ atl: 'plug', src: 'link', sec: 'shield', ai: 'spark' }[cur[1]]} size={20} /></span>
        <div><b>{cur[0]}</b><small>{t(`lp.k.fld.kind.${cur[1]}`)}</small><p>{t(`lp.k.fld.d.${cur[1]}`)}</p></div>
      </div>
    </section>
  );
}
