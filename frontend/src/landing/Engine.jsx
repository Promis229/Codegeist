import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import { Title } from './parts.jsx';
import { clamp, dragger, fitCanvas, isDark, useScene } from './runtime.js';

/* ------------------------------------------------------------------ Le moteur, à nu : on coupe des sources, la confiance chute, Kairos s'abstient.
   C'est le vrai principe du produit (réponse sourcée ou abstention sous 40 %), rendu manipulable. */
const SOURCES = [
  { id: 'jira', ic: 'ticket', w: 0.3, pos: [0.13, 0.15], pn: [0.27, 0.11] },
  { id: 'kb', ic: 'book', w: 0.4, pos: [0.13, 0.4], pn: [0.73, 0.11] },
  { id: 'sig', ic: 'pulse', w: 0.12, pos: [0.13, 0.65], pn: [0.27, 0.3] },
  { id: 'fresh', ic: 'clock', w: 0.18, pos: [0.13, 0.88], pn: [0.73, 0.3] },
];
const OUT = { pos: [0.8, 0.5], pn: [0.5, 0.74] };
const THRESHOLD = 40;

export default function Engine() {
  const { t } = useT();
  const stage = useRef(null), canvas = useRef(null), outEl = useRef(null);
  const st = useRef({ on: SOURCES.map(() => true), nodes: [], edges: [], packets: [], pulse: 0, narrow: false });
  const [on, setOn] = useState(SOURCES.map(() => true));

  const toggle = (i) => {
    st.current.on[i] = !st.current.on[i];
    st.current.edges[i].v += 12;
    setOn([...st.current.on]);
  };
  const conf = Math.round(SOURCES.reduce((s, x, i) => s + (on[i] ? x.w : 0), 0) * 82);
  const active = on.filter(Boolean).length;
  const abstain = conf < THRESHOLD;

  useEffect(() => {
    const els = [...stage.current.querySelectorAll('.knode:not(.out)')];
    st.current.nodes = els.map((el, i) => ({ el, x: SOURCES[i].pos[0], y: SOURCES[i].pos[1], i }));
    st.current.edges = SOURCES.map(() => ({ sag: 0, v: 0, mid: [0, 0], pts: [0, 0, 0, 0, 0, 0] }));
    const offs = st.current.nodes.map((n) => dragger(n.el, {
      move: (dx, dy, e, far) => {
        if (far < 8) return;
        n.moved = true;
        n.x = clamp(n.x + dx / stage.current.clientWidth, 0.07, 0.93); n.y = clamp(n.y + dy / stage.current.clientHeight, 0.06, 0.94);
        st.current.edges[n.i].v += clamp((dx + dy) * 0.35, -6, 6);
      },
      end: (vx, vy, far) => { if (far < 8 && !n.moved) toggle(n.i); n.moved = false; },
    }));
    const onDown = (e) => {
      if (e.target.closest('.knode')) return;
      const b = stage.current.getBoundingClientRect();
      const x = e.clientX - b.left, y = e.clientY - b.top;
      const hit = st.current.edges.findIndex((ed) => Math.hypot(ed.mid[0] - x, ed.mid[1] - y) < 46);
      if (hit >= 0) toggle(hit);
    };
    stage.current.addEventListener('pointerdown', onDown);
    const s = stage.current;
    return () => { offs.forEach((o) => o()); s.removeEventListener('pointerdown', onDown); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useScene(stage, (tm, dt) => {
    const s = st.current;
    const [ctx, w, h] = fitCanvas(canvas.current);
    ctx.clearRect(0, 0, w, h);
    const narrow = w < 760;
    if (narrow !== s.narrow) { s.narrow = narrow; s.nodes.forEach((n) => { n.x = (narrow ? SOURCES[n.i].pn : SOURCES[n.i].pos)[0]; n.y = (narrow ? SOURCES[n.i].pn : SOURCES[n.i].pos)[1]; }); }
    const dark = isDark();
    const [ox, oy] = (narrow ? OUT.pn : OUT.pos).map((v, k) => v * (k ? h : w));
    outEl.current.style.transform = `translate(${ox}px,${oy}px) translate(-50%,-50%)`;
    s.nodes.forEach((n) => { n.el.style.transform = `translate(${n.x * w}px,${n.y * h}px) translate(-50%,-50%)`; });
    s.pulse = Math.max(0, s.pulse - dt / 700);
    outEl.current.style.setProperty('--pulse', s.pulse.toFixed(3));
    s.nodes.forEach((n) => {
      const ed = s.edges[n.i];
      const live = s.on[n.i];
      ed.v = (ed.v - ed.sag * 0.09) * 0.92; ed.sag += ed.v;
      const ax = n.x * w, ay = n.y * h;
      const cx = (ax + ox) / 2, cy = (ay + oy) / 2 + 36 + ed.sag * 3 + Math.sin(tm * 0.0016 + n.i) * 6;
      ed.pts = [ax, ay, cx, cy, ox, oy];
      ed.mid = [(ax + 2 * cx + ox) / 4, (ay + 2 * cy + oy) / 4];
      const g = ctx.createLinearGradient(ax, ay, ox, oy);
      g.addColorStop(0, dark ? '#5b9dff' : '#1f56e0'); g.addColorStop(1, dark ? '#4fd0ff' : '#0a6fc2');
      ctx.strokeStyle = live ? g : '#ff6b81';
      ctx.lineWidth = 2; ctx.globalAlpha = live ? 0.6 : 0.8;
      ctx.setLineDash(live ? [] : [3, 12]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx, cy, ox, oy); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      ctx.fillStyle = live ? (dark ? '#eef3ff' : '#0a1430') : '#ff6b81';
      ctx.beginPath(); ctx.arc(ed.mid[0], ed.mid[1], 3.5, 0, 7); ctx.fill();
      if (!live) { ctx.strokeStyle = '#ff6b81'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ed.mid[0] - 6, ed.mid[1] - 6); ctx.lineTo(ed.mid[0] + 6, ed.mid[1] + 6); ctx.moveTo(ed.mid[0] + 6, ed.mid[1] - 6); ctx.lineTo(ed.mid[0] - 6, ed.mid[1] + 6); ctx.stroke(); }
      if (live) { // un paquet de lumière toutes les ~1,4 s par fil actif
        n.acc = (n.acc ?? n.i * 300) + dt;
        if (n.acc > 1400) { n.acc = 0; s.packets.push({ i: n.i, u: 0 }); }
      }
    });
    const at = (ed, u) => { const [ax, ay, cx, cy, bx, by] = ed.pts, m = 1 - u; return [m * m * ax + 2 * m * u * cx + u * u * bx, m * m * ay + 2 * m * u * cy + u * u * by]; };
    s.packets = s.packets.filter((p) => {
      p.u += dt * 0.00085;
      if (p.u >= 1) { if (s.on[p.i]) s.pulse = 1; return false; }
      if (!s.on[p.i]) return false;
      const [x, y] = at(s.edges[p.i], p.u);
      ctx.fillStyle = dark ? '#8dd0ff' : '#1f56e0'; ctx.shadowColor = dark ? '#4fd0ff' : '#1f56e0'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      return true;
    });
  });

  const ring = 2 * Math.PI * 34;
  return (
    <section id="engine" className="engine">
      <Title k={t('lp.k.eng.k')} a={t('lp.k.eng.t1')} b={t('lp.k.eng.t2')} />
      <p className="hint">{t('lp.k.eng.hint')}</p>
      <div ref={stage} className="stage">
        <canvas ref={canvas} aria-hidden="true" />
        {SOURCES.map((s, i) => (
          <div key={s.id} className={`knode glass-xl ${on[i] ? '' : 'off'}`} role="switch" aria-checked={on[i]} tabIndex={0}
            aria-label={t(`lp.k.eng.${s.id}`)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(i); } }}>
            <span className="kn-ic"><Icon name={s.ic} size={18} /></span>
            <span><b>{t(`lp.k.eng.${s.id}`)}</b><small>{t(`lp.k.eng.${s.id}.s`)}</small></span>
          </div>
        ))}
        <div ref={outEl} className={`knode out glass-xl ${abstain ? 'bad' : ''}`}>
          <svg viewBox="0 0 80 80" width="92" height="92" aria-hidden="true">
            <circle cx="40" cy="40" r="34" fill="none" stroke="var(--line)" strokeWidth="6" />
            <circle cx="40" cy="40" r="34" fill="none" stroke={abstain ? 'var(--bad)' : 'var(--good)'} strokeWidth="6" strokeLinecap="round"
              strokeDasharray={ring} strokeDashoffset={ring * (1 - conf / 100)} transform="rotate(-90 40 40)" style={{ transition: 'stroke-dashoffset .8s var(--ease-silk), stroke .4s' }} />
          </svg>
          <span className="out-num num">{conf}<small>%</small></span>
          <b>{t('lp.k.eng.out')}</b>
        </div>
      </div>
      <div className="console glass-xl" aria-live="polite">
        <div className="verdict">
          <span className={`dot ${abstain ? 'bad' : ''}`} />
          <p>{abstain ? t('lp.k.eng.abstain') : t('lp.k.eng.ok', { n: active })}</p>
        </div>
        <dl>
          <div><dt>{t('lp.k.eng.conf')}</dt><dd className="num">{conf} %</dd></div>
          <div><dt>{t('lp.k.eng.thr')}</dt><dd className="num">{THRESHOLD} %</dd></div>
        </dl>
        <button type="button" className="btn" onClick={() => { st.current.on = SOURCES.map(() => true); st.current.edges.forEach((e) => { e.v += 8; }); setOn(SOURCES.map(() => true)); }}>{t('lp.k.eng.reset')}</button>
      </div>
    </section>
  );
}
