import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { get } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useTheme } from '../lib/hooks.js';
import { useInstall } from '../lib/pwa.js';
import { LangSwitch, useT } from '../i18n/index.jsx';
import { Logo } from './Logo.jsx';
import Icon from './Icon.jsx';
import { Avatar, Skeleton, cx } from './ui.jsx';
import GlobalSearch from './GlobalSearch.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';

import { NAV } from '../lib/nav.js';

export default function Layout() {
  const { t, lang } = useT();
  const { me, logout, switchOrg, can } = useAuth();
  const [theme, toggle] = useTheme();
  const { status: installStatus, install } = useInstall();
  const [open, setOpen] = useState(false);
  const search = useRef(null);
  const nav = useNavigate();
  const org = me.orgs.find((o) => o.id === me.activeOrgId);

  // Pastille de messages non lus : un compteur leger, interroge toutes les 15 s tant que l'onglet est visible.
  const [unread, setUnread] = useState(0);
  const loc = useLocation();
  useEffect(() => {
    let alive = true;
    const load = () => { if (document.visibilityState === 'visible') get('/chat/unread').then((r) => alive && setUnread(r.unread), () => {}); };
    load();
    const h = setInterval(load, 15000);
    document.addEventListener('visibilitychange', load);
    return () => { alive = false; clearInterval(h); document.removeEventListener('visibilitychange', load); };
  }, [loc.pathname]);

  useEffect(() => {
    const h = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.current?.focus(); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const visible = NAV.filter((n) => !n.min || can(n.min));
  const links = (
    <nav className="flex flex-col" aria-label={t('nav.main')}>
      {['work', 'brain', 'space'].map((g, gi) => {
        const items = visible.filter((n) => n.g === g);
        if (!items.length) return null;
        return (
          <div key={g} className="flex flex-col gap-0.5">
            <p className={cx('side-label', gi === 0 && '!mt-0')}>{t(`nav.g.${g}`)}</p>
            {items.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} viewTransition onClick={() => setOpen(false)}
                className={({ isActive }) => cx('side-link', isActive && 'is-active')}>
                <Icon name={n.icon} size={18} /> <span className="flex-1">{t(n.key)}</span>
                {n.badge && unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-onaccent" aria-label={t('ms.unread', { n: unread })}>{unread > 99 ? '99+' : unread}</span>}
              </NavLink>
            ))}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">

      {/* Barre mobile */}
      <header className="side sticky top-0 z-30 flex h-14 items-center justify-between border-x-0 border-t-0 px-4 lg:hidden">
        <Logo size={26} />
        <button className="btn btn-ghost h-9 w-9 !p-0" aria-label={t('nav.menu')} onClick={() => setOpen(!open)}><Icon name={open ? 'x' : 'menu'} /></button>
      </header>

      <aside className={cx('side fixed inset-x-0 top-14 z-20 max-h-[calc(100dvh-3.5rem)] origin-top overflow-y-auto overscroll-contain p-4 transition-[transform,opacity] duration-300 lg:sticky lg:top-0 lg:z-10 lg:flex lg:h-screen lg:max-h-none lg:translate-y-0 lg:flex-col lg:overflow-y-auto lg:p-4 lg:opacity-100',
        open ? 'translate-y-0 opacity-100' : '-translate-y-3 pointer-events-none opacity-0 lg:pointer-events-auto')}>
        <div className="mb-6 hidden px-2 pt-1 lg:block"><Logo size={28} /></div>

        {me.orgs.length > 1 ? (
          <select className="input mb-5 !h-10 text-[13px]" value={me.activeOrgId} onChange={(e) => switchOrg(e.target.value)} aria-label={t('nav.org')}>
            {me.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        ) : (
          <div className="mb-5 flex items-center gap-3 rounded-[10px] border border-line bg-surface px-3 py-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/15 text-[13px] font-bold text-accent">{String(org?.name ?? '?').slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0">
              <p className="eyebrow !text-[9.5px]">{t('nav.org')}</p>
              <p className="truncate text-[13.5px] font-semibold leading-tight">{org?.name}</p>
            </div>
          </div>
        )}

        {links}

        <div className="mt-6 space-y-3 border-t border-line pt-4 lg:mt-auto">
          <LangSwitch className="w-full justify-between [&>button]:flex-1" />
          {installStatus === 'available' && (
            <button className="btn btn-secondary w-full" type="button" onClick={install}>
              {t('pwa.install')}
            </button>
          )}
          <div className="flex items-center gap-3 px-1">
            <Avatar name={me.user.displayName} src={me.user.avatarUrl} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{me.user.displayName}</p>
              <p className="text-[12px] text-faint">{t(`role.${me.role}`)}</p>
            </div>
            <button className="btn btn-ghost h-8 w-8 !p-0" onClick={toggle} aria-label={t('common.theme')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} /></button>
            <button className="btn btn-ghost h-8 w-8 !p-0" onClick={async () => { await logout(); nav('/login'); }} aria-label={t('nav.logout')}><Icon name="out" size={16} /></button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 px-5 pb-16 pt-6 sm:px-8 lg:px-10 lg:pt-7">
        <div className="mx-auto max-w-[1240px]">
          <GlobalSearch ref={search} className="relative z-[12] mb-7 w-full max-w-[520px]" />
          {/* Une page qui plante n'emporte ni le menu ni la recherche : seul son contenu est remplacé, et il se rétablit au changement de page. */}
          <ErrorBoundary resetKey={loc.pathname}><Suspense key={lang} fallback={<Skeleton className="h-64" />}><div key={loc.pathname} className="page-in"><Outlet /></div></Suspense></ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
