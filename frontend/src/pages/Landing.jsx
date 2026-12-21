import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Lenis from 'lenis';
import { get } from '../lib/api.js';
import { useResource, useTheme } from '../lib/hooks.js';
import { useMagnet } from '../lib/effects.js';
import { LangSwitch, useT } from '../i18n/index.jsx';
import { Logo } from '../components/Logo.jsx';
import Icon from '../components/Icon.jsx';
import { Access, Foot, Tubes } from '../landing/Controls.jsx';
import Engine from '../landing/Engine.jsx';
import { Hero, Intro, Stream } from '../landing/Hero.jsx';
import { Reveal, Title } from '../landing/parts.jsx';
import { Clock, Field, Say } from '../landing/Scenes.jsx';
import { addTick, clamp, reduced, scroll, useInView, usePointer } from '../landing/runtime.js';
import '../landing/landing.css';

/* =====================================================================
   Landing de Kairos : une page-instrument. Chaque section a sa mécanique, et toutes disent la même chose :
   Kairos agit au bon moment, et s'abstient quand il ne sait pas. Défilement fluide (Lenis), une seule boucle
   d'animation, tout en transform / opacity, `prefers-reduced-motion` respecté, toucher à la place du survol sur mobile.
   ===================================================================== */

const SECTIONS = [['engine', 'lp.k.nav.engine'], ['say', 'lp.k.nav.say'], ['time', 'lp.k.nav.clk'], ['field', 'lp.k.nav.fld'], ['access', 'lp.k.nav.sec'], ['faq', 'lp.x.nav']];

/** Défilement fluide + vitesse de défilement partagée avec les scènes. */
function useSmoothScroll() {
  const lenis = useRef(null);
  useEffect(() => {
    if (reduced()) return undefined;
    const l = new Lenis({ lerp: 0.1, wheelMultiplier: 0.95 });
    lenis.current = l;
    const off = addTick((t) => { l.raf(t); scroll.v = l.velocity || 0; });
    return () => { off(); l.destroy(); lenis.current = null; scroll.v = 0; };
  }, []);
  return (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenis.current) lenis.current.scrollTo(el, { offset: -10, duration: 1.4 });
    else el.scrollIntoView({ behavior: 'smooth' });
  };
}

/** Dock : anneau de progression de lecture autour de la marque, encre qui suit la section visible. */
function Dock({ go, demo }) {
  const { t } = useT();
  const [theme, toggleTheme] = useTheme();
  const ring = useRef(null), ink = useRef(null), links = useRef([]);
  const cur = useRef(-2);
  useEffect(() => addTick(() => {
    const max = document.documentElement.scrollHeight - innerHeight;
    ring.current?.style.setProperty('--p', max > 0 ? clamp(scrollY / max).toFixed(4) : '0');
    let idx = -1;
    SECTIONS.forEach(([id], i) => { const r = document.getElementById(id)?.getBoundingClientRect(); if (r && r.top < innerHeight * 0.45 && r.bottom > innerHeight * 0.2) idx = i; });
    if (idx === cur.current) return;
    cur.current = idx;
    const el = links.current[idx], bar = ink.current;
    links.current.forEach((l, i) => l && (i === idx ? l.setAttribute('data-on', '') : l.removeAttribute('data-on')));
    if (!bar) return;
    if (el) { bar.style.opacity = 1; bar.style.width = `${el.offsetWidth}px`; bar.style.transform = `translateX(${el.offsetLeft}px)`; } else bar.style.opacity = 0;
  }), []);
  return (
    <nav className="dock glass-xl" aria-label={t('nav.main')}>
      <button type="button" className="brand" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Kairos">
        <span ref={ring} className="ringp"><span><Logo size={26} withName={false} /></span></span><b>Kairos</b>
      </button>
      <div className="dock-links">
        {SECTIONS.map(([id, key], i) => <button key={id} type="button" ref={(el) => (links.current[i] = el)} onClick={() => go(id)}>{t(key)}</button>)}
        <i ref={ink} className="dock-ink" />
      </div>
      <div className="dock-tools">
        <span className="hide-sm"><LangSwitch /></span>
        <button type="button" className="btn btn-ghost icon" onClick={toggleTheme} aria-label={t('common.theme')} title={t('common.theme')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} /></button>
        <Link to="/login" className="btn btn-ghost hide-sm">{t('lp.nav.login')}</Link>
        <Link to={demo ? '/demo' : '/register'} className="btn btn-primary">{t('lp.nav.start')}</Link>
      </div>
    </nav>
  );
}

// ------------------------------------------------------------------ Jira : une conversation
function Jira() {
  const { t } = useT();
  return (
    <section id="jira" className="split">
      <Reveal>
        <p className="eyebrow">{t('lp.j.eyebrow')}</p>
        <h2 className="h-xl">{t('lp.j.title')}</h2>
        <p className="lead">{t('lp.j.text')}</p>
        <ul className="ticks">
          {[1, 2, 3, 4, 5, 6].map((n) => <li key={n}><span><Icon name="check" size={13} strokeWidth={2.4} /></span>{t(`lp.j.a${n}`)}</li>)}
        </ul>
      </Reveal>
      <Reveal d={1} className="chat-wrap">
        <div className="chat glass-xl">
          <div className="chat-head"><span><Icon name="spark" size={18} /></span><div><p>Kairos Support Copilot</p><small>{t('lp.j.agent')}</small></div></div>
          <div className="chat-body">
            <p className="me">{t('lp.j.msg1')}</p>
            <div className="bot">
              <p>{t('lp.j.reply1')}</p>
              <ul>
                <li><Icon name="alert" size={14} className="text-warn" />{t('lp.j.reply2')}</li>
                <li><Icon name="book" size={14} className="text-accent" />{t('lp.j.reply3')}</li>
              </ul>
            </div>
          </div>
          <div className="chips">{[1, 2, 3].map((n) => <span key={n} className="chip">{t(`lp.j.s${n}`)}</span>)}</div>
        </div>
      </Reveal>
    </section>
  );
}

// ------------------------------------------------------------------ Captures réelles : visionneuse inclinable à onglets
function Shots() {
  const { t, lang } = useT();
  const shots = [['dashboard', 1], ['requests', 2], ['copilot', 3]];
  const [cur, setCur] = useState(0);
  const frame = useRef(null);
  const tilt = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = frame.current.getBoundingClientRect();
    frame.current.style.setProperty('--ry', `${(((e.clientX - r.left) / r.width - 0.5) * 7).toFixed(2)}deg`);
    frame.current.style.setProperty('--rx', `${(-((e.clientY - r.top) / r.height - 0.5) * 5).toFixed(2)}deg`);
  };
  const rest = () => { frame.current?.style.setProperty('--ry', '0deg'); frame.current?.style.setProperty('--rx', '0deg'); };
  return (
    <section id="shots" className="shots">
      <Title k={t('lp.x.shots.eyebrow')} a={t('lp.k.shots.t1')} b={t('lp.k.shots.t2')} />
      <div className="shots-grid">
        <div role="tablist" aria-label={t('lp.x.shots.title')} className="tabs">
          {shots.map(([file, n], i) => (
            <button key={file} type="button" role="tab" aria-selected={cur === i} onClick={() => setCur(i)}>
              <span className="num">0{i + 1}</span>
              <b>{t(`lp.x.shots.${n}.t`)}</b>
              <small>{t(`lp.x.shots.${n}.p`)}</small>
            </button>
          ))}
        </div>
        <Reveal d={1}>
          <div ref={frame} onPointerMove={tilt} onPointerLeave={rest} className="viewer glass-xl">
            <div className="bar" aria-hidden="true"><i /><i /><i /></div>
            <div className="screen">
              {shots.map(([file, n], i) => (
                <img key={file} src={`/shots/${file}-${['fr', 'en', 'es'].includes(lang) ? lang : 'en'}.jpg`} alt={t(`lp.x.shots.${n}.t`)} width="1366" height="577" loading="lazy" style={{ opacity: cur === i ? 1 : 0, transform: cur === i ? 'none' : 'scale(1.05)' }} aria-hidden={cur !== i} />
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Masquage des données personnelles (résultat réel de redactPII)
const TOKEN = /(<[A-Z0-9_]+>)/g;
function PiiDemo() {
  const { t } = useT();
  const [masked, setMasked] = useState(true);
  const text = t(masked ? 'lp.x.pii.out' : 'lp.x.pii.raw');
  return (
    <section className="split">
      <Reveal>
        <p className="eyebrow">{t('lp.x.pii.eyebrow')}</p>
        <h2 className="h-xl">{t('lp.x.pii.title')}</h2>
        <p className="lead">{t('lp.x.pii.text')}</p>
        <p className="note">{t('lp.x.pii.note')}</p>
      </Reveal>
      <Reveal d={1} className="pii glass-xl">
        <div role="group" aria-label={t('lp.x.pii.title')} className="seg">
          {[[false, 'lp.x.pii.showRaw'], [true, 'lp.x.pii.showMasked']].map(([v, k]) => (
            <button key={k} type="button" aria-pressed={masked === v} onClick={() => setMasked(v)}>{t(k)}</button>
          ))}
        </div>
        <p key={String(masked)} className="fade pii-text" aria-live="polite">
          {text.split(TOKEN).map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}
        </p>
        <div className="pii-foot"><span>{t('lp.x.pii.found')}</span>{['email', 'phone', 'card'].map((k) => <span key={k} className="chip">{t(`lp.x.pii.${k}`)}</span>)}</div>
      </Reveal>
    </section>
  );
}

// ------------------------------------------------------------------ Confiance
function Trust() {
  const { t } = useT();
  const items = [['shield', 'audit'], ['key', 'keys'], ['users', 'orgs'], ['link', 'ssrf']];
  return (
    <section id="trust" className="trust">
      <Title k={t('lp.t.eyebrow')} a={t('lp.k.trust.t1')} b={t('lp.k.trust.t2')} />
      <div className="trust-list">
        {items.map(([ic, k], i) => (
          <Reveal key={k} d={i} className="spot trust-row">
            <span className="tr-ic"><Icon name={ic} size={21} /></span>
            <div><h3>{t(`lp.t.${k}.t`)}</h3><p>{t(`lp.t.${k}.p`)}</p></div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Questions : les cartes arrivent de chaque côté
function Faq() {
  const { t } = useT();
  const root = useRef(null);
  useInView(root, { threshold: 0.15 });
  return (
    <section id="faq" ref={root} className="faq">
      <Title k={t('lp.x.faq.eyebrow')} a={t('lp.k.faq.t1')} b={t('lp.k.faq.t2')} />
      <div className="qa">
        {[1, 2, 3, 4, 5].map((n) => (
          <details key={n} className="glass-xl fx-in" style={{ '--n': n }}>
            <summary>{t(`lp.x.faq.q${n}`)}<i aria-hidden="true" /></summary>
            <p>{t(`lp.x.faq.a${n}`)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Cta() {
  const { t } = useT();
  const btn = useRef(null);
  useMagnet(btn);
  return (
    <section className="cta">
      <Reveal className="cta-card glass-xl">
        <h2>{t('lp.cta.title')}</h2>
        <p>{t('lp.cta.text')}</p>
        <div>
          <Link ref={btn} to="/register" className="btn btn-primary hero-btn">{t('lp.cta.btn')} <Icon name="arrow" size={16} /></Link>
          <Link to="/login" className="btn hero-btn">{t('lp.cta.login')}</Link>
        </div>
      </Reveal>
    </section>
  );
}

export default function Landing() {
  const providers = useResource(() => get('/auth/providers', { auth: false }).catch(() => null), []);
  usePointer();
  const go = useSmoothScroll();
  const demo = !!providers.data?.demo;
  return (
    <div id="site" className="lp">
      <Intro />
      <div className="lp-grid" aria-hidden="true" />
      <Dock go={go} demo={demo} />
      <main>
        <Hero demo={demo} />
        <Stream />
        <Engine />
        <Say />
        <Clock />
        <Field />
        <Tubes />
        <Jira />
        <Shots />
        <PiiDemo />
        <Trust />
        <Access />
        <Faq />
        <Cta />
      </main>
      <Foot />
    </div>
  );
}
