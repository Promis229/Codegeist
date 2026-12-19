import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import { LangSwitch } from '../i18n/index.jsx';
import { Count, Title } from './parts.jsx';
import { clamp, dragger, pointer, reduced, useInView, useScene } from './runtime.js';

/* ------------------------------------------------------------------ Des chiffres qui se vérifient : quatre tubes qui se remplissent */
export function Tubes() {
  const { t } = useT();
  const root = useRef(null);
  useInView(root, { threshold: 0.35 });
  const items = [[48, 's1', 0.96], [3, 's2', 1], [0, 's3', 0.03], [201, 's4', 1]];
  return (
    <section id="numbers" ref={root} className="numbers">
      <Title k={t('lp.k.num.k')} a={t('lp.k.num.t1')} b={t('lp.k.num.t2')} />
      <div className="tubes">
        {items.map(([v, k, f], i) => (
          <div key={k} className="tube" style={{ '--f': f, '--i': i }}>
            <div className="glass-tube"><i className="liquid" /><i className="liquid l2" /></div>
            <b className="num"><Count to={v} /></b>
            <span>{t(`lp.x.${k}`)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Boutons rotatifs : on règle le jugement de Kairos en glissant verticalement */
function Knob({ id, min, max, init, unit, step = 1 }) {
  const { t } = useT();
  const ref = useRef(null);
  const [v, setV] = useState(init);
  const val = useRef(init);
  useEffect(() => dragger(ref.current, {
    move: (dx, dy) => { val.current = clamp(val.current - dy * ((max - min) / 170), min, max); setV(Math.round(val.current / step) * step); },
  }), [min, max, step]);
  const p = (v - min) / (max - min);
  return (
    <div className="knob" style={{ '--p': p }}>
      <div ref={ref} className="disc" role="slider" tabIndex={0} aria-label={t(`lp.k.sec.${id}`)} aria-valuemin={min} aria-valuemax={max} aria-valuenow={v}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? step : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -step : 0;
          if (d) { e.preventDefault(); val.current = clamp(val.current + d, min, max); setV(val.current); }
        }}><i /></div>
      <b className="num">{v}<small>{unit}</small></b>
      <span>{t(`lp.k.sec.${id}`)}</span>
      <em>{t(`lp.k.sec.${id}.h`)}</em>
    </div>
  );
}

/** Orbe à maintenir : publier un incident demande un geste volontaire (comme la double confirmation du produit). */
function HoldOrb() {
  const { t } = useT();
  const ref = useRef(null);
  const st = useRef({ p: 0, holding: false });
  const [done, setDone] = useState(false);
  const down = () => { if (!done) st.current.holding = true; };
  const up = () => { st.current.holding = false; };
  useScene(ref, (tm, dt) => {
    const c = st.current;
    if (done) return;
    c.p = c.holding ? Math.min(1, c.p + dt / (reduced() ? 400 : 1100)) : Math.max(0, c.p - dt / 450);
    ref.current.style.setProperty('--p', c.p.toFixed(3));
    if (c.p >= 1) { c.holding = false; setDone(true); }
  });
  return (
    <div className="hold">
      <button ref={ref} type="button" className={`orbhold ${done ? 'done' : ''}`} onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); down(); } }} onKeyUp={up}
        onClick={(e) => e.preventDefault()}>
        <i />
        <span>{done ? <Icon name="check" size={34} strokeWidth={2.4} /> : <Icon name="shield" size={30} />}</span>
        <b>{done ? t('lp.k.hold.done') : t('lp.k.hold.do')}</b>
      </button>
      <p>{t('lp.k.hold.sub')}</p>
      {done && <button type="button" className="btn btn-ghost" onClick={() => { st.current.p = 0; setDone(false); }}>{t('lp.k.hold.again')}</button>}
    </div>
  );
}

export function Access() {
  const { t } = useT();
  return (
    <section id="access" className="access">
      <Title k={t('lp.k.sec.k')} a={t('lp.k.sec.t1')} b={t('lp.k.sec.t2')} />
      <p className="sub">{t('lp.k.sec.sub')}</p>
      <div className="knobs">
        <Knob id="abst" min={10} max={90} init={40} unit="%" />
        <Knob id="sla" min={30} max={95} init={70} unit="%" />
        <Knob id="hist" min={14} max={180} init={90} unit={t("lp.k.sec.u")} />
      </div>
      <HoldOrb />
    </section>
  );
}

/* ------------------------------------------------------------------ Pied de page : un horizon de lumière, le nom en lettres géantes qui se redressent au survol */
export function Foot() {
  const { t } = useT();
  const root = useRef(null);
  const letters = useRef([]);
  useScene(root, (tm) => {
    if (reduced()) return;
    letters.current.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const near = clamp(1 - Math.hypot(pointer.x - r.left - r.width / 2, pointer.y - r.top - r.height / 2) / 260);
      el.style.transform = `translateY(${(-near * 26 + Math.sin(tm * 0.0012 + i * 0.7) * 4).toFixed(1)}px) scaleY(${(1 + near * 0.12).toFixed(3)})`;
    });
  });
  return (
    <footer ref={root} className="foot">
      <i className="horizon" aria-hidden="true" />
      <nav className="flinks" aria-label={t('lp.k.foot.nav')}>
        <Link to="/register">{t('lp.cta.btn')}</Link><i>·</i>
        <Link to="/login">{t('lp.cta.login')}</Link><i>·</i>
        <Link to="/privacy">{t('legal.nav.privacy')}</Link><i>·</i>
        <Link to="/terms">{t('legal.nav.terms')}</Link>
      </nav>
      <div className="word" aria-label="Kairos">
        {[...'Kairos'].map((c, i) => <span key={i} aria-hidden="true" ref={(el) => (letters.current[i] = el)}>{c}</span>)}
      </div>
      <div className="fnote"><i />{t('lp.foot')}<span className="fl"><LangSwitch /></span></div>
    </footer>
  );
}
