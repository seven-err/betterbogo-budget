import { useMemo, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { KIND_LABELS, shortNameOf } from '../config';
import { usePortal } from '../lib/portal-context';
import { date } from '../lib/format';
import { NATIONAL_URL, SOURCE_CODE_URL } from '../lib/links';

const NAV = [
  { to: '/', hash: '', label: '2027 Proposed' },
  { to: '/', hash: '#offices', label: 'DPWH & District' },
  { to: '/gaa', hash: '', label: '2020–2026 Approved' },
  { to: '/about', hash: '', label: 'How It Works' },
];

export interface BreadcrumbItem {
  label: string;
  to?: string;
  href?: string;
}

export function Masthead() {
  const { config } = usePortal();
  const { pathname, hash } = useLocation();
  const today = useMemo(
    () =>
      new Date().toLocaleDateString('en-PH', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    [],
  );

  const mainSiteUrl = config.operator.url?.replace(/\/+$/, '');

  return (
    <>
      {config.buildYourOwnStrip !== false && (
        <a className="build-strip" href={SOURCE_CODE_URL} target="_blank" rel="noopener">
          <span className="build-strip-title">Create your own transparency portal</span>
          <span className="build-strip-url">
            {SOURCE_CODE_URL.replace(/^https:\/\//, '')} <span aria-hidden="true">→</span>
          </span>
        </a>
      )}

      <div className="utility-bar">
        <div className="page utility-inner">
          <div className="utility-left">
            {mainSiteUrl && (
              <>
                <a className="utility-back" href={mainSiteUrl}>
                  <span aria-hidden="true">←</span> Back to {config.operator.name}
                </a>
                <span className="utility-sep" aria-hidden="true">·</span>
                <a
                  className="utility-link"
                  href={`${mainSiteUrl}/government/transparency-documents`}
                >
                  Local Transparency Hub
                </a>
              </>
            )}
          </div>
          <div className="utility-right">
            <span className="utility-date">{today}</span>
            <span className="utility-sep" aria-hidden="true">·</span>
            <a className="utility-link" href={NATIONAL_URL} target="_blank" rel="noopener">
              National Budget Overview <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </div>

      <header className="navbar">
        <div className="page navbar-inner">
          <Link to="/" className="brand-link">
            {config.logo && (
              <img src={config.logo} alt={`${shortNameOf(config)} official seal`} className="brand-logo" />
            )}
            <span className="brand-text">
              <span className="brand-kicker">
                {KIND_LABELS[config.kind]} · National Budget 2020–2027
              </span>
              <span className="brand-name">{config.name}</span>
            </span>
          </Link>

          <nav className="nav-pills" aria-label="Primary sections">
            {NAV.map((n) => {
              const active =
                pathname === n.to && (n.hash ? hash === n.hash : hash !== '#offices');
              return (
                <Link
                  key={n.label}
                  to={{ pathname: n.to, hash: n.hash }}
                  className={active ? 'active' : undefined}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => !n.hash && pathname === n.to && window.scrollTo(0, 0)}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
    </>
  );
}

export function Footer() {
  const { config, scope, client } = usePortal();
  const meta = scope.status === 'ready' ? scope.value.meta : null;
  const mainSiteUrl = config.operator.url?.replace(/\/+$/, '');

  return (
    <footer className="footer">
      <div className="page footer-inner">
        <div className="footer-top">
          <div className="footer-brand">
            {config.logo && <img src={config.logo} alt="" />}
            <div>
              <span className="footer-brand-name">{config.name}</span>
              <span className="footer-brand-sub">
                Part of {config.operator.name} · Powered by BetterGov.ph Open Budget Data
              </span>
            </div>
          </div>
          {mainSiteUrl && (
            <a href={mainSiteUrl} className="hero-btn-ghost">
              ← Return to {config.operator.name}
            </a>
          )}
        </div>

        <p className="footer-source">
          Official Sources: FY 2027 National Expenditure Program (NEP), House Bill 10858 &amp; FY 2020–2026 General Appropriations Act (GAA)
          {meta && <> · Updated {date(meta.built_at)}</>}
        </p>
        {meta && <p className="footer-notice">{meta.notice}</p>}

        <ul className="footer-links">
          <li>
            <span className="label">Main Civic Portal</span>
            <span>
              {shortNameOf(config)} ·{' '}
              {mainSiteUrl ? (
                <a href={mainSiteUrl}>{config.operator.name}</a>
              ) : (
                config.operator.name
              )}
              {config.operator.email && (
                <>
                  {' '}· <a href={`mailto:${config.operator.email}`}>{config.operator.email}</a>
                </>
              )}
            </span>
          </li>
          <li>
            <span className="label">City Hall Local Records</span>
            {mainSiteUrl ? (
              <a href={`${mainSiteUrl}/government/transparency-documents`}>
                Transparency &amp; DILG Tracker
              </a>
            ) : (
              <Link to="/about">How this data works</Link>
            )}
          </li>
          <li>
            <span className="label">Nationwide Budget</span>
            <a href={NATIONAL_URL} target="_blank" rel="noopener">
              budget.bettergov.ph ↗
            </a>
          </li>
          <li>
            <span className="label">For Developers &amp; Researchers</span>
            <span>
              <a href={`${client.base}/docs`} target="_blank" rel="noopener">
                Budget API ↗
              </a>
              {' · '}
              <a href={SOURCE_CODE_URL} target="_blank" rel="noopener">
                Open-source template ↗
              </a>
            </span>
          </li>
        </ul>
      </div>
    </footer>
  );
}

export function PageHead({
  eyebrow,
  title,
  crumbs,
  actions,
  aside,
  titleClassName,
  children,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  crumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  aside?: ReactNode;
  titleClassName?: string;
  children?: ReactNode;
}) {
  return (
    <section className="hero-band">
      <div className="page">
        <div className={aside ? 'hero-grid' : 'hero-grid-single'}>
          <div>
            {crumbs && crumbs.length > 0 && (
              <nav className="hero-crumbs" aria-label="Breadcrumb">
                {crumbs.map((c, idx) => {
                  const isLast = idx === crumbs.length - 1;
                  return (
                    <span key={c.label + idx}>
                      {idx > 0 && (
                        <span className="crumb-sep" aria-hidden="true">
                          {' / '}
                        </span>
                      )}
                      {isLast ? (
                        <span className="crumb-current" aria-current="page">
                          {c.label}
                        </span>
                      ) : c.to ? (
                        <Link to={c.to}>{c.label}</Link>
                      ) : c.href ? (
                        <a href={c.href}>{c.label}</a>
                      ) : (
                        <span>{c.label}</span>
                      )}
                    </span>
                  );
                })}
              </nav>
            )}
            <p className="eyebrow">{eyebrow}</p>
            <h1 className={titleClassName}>{title}</h1>
            {children && <div className="hero-lede">{children}</div>}
            {actions && <div className="hero-actions">{actions}</div>}
          </div>
          {aside && <div>{aside}</div>}
        </div>
      </div>
    </section>
  );
}

export function SectionHeader({
  id,
  eyebrow,
  title,
  action,
}: {
  id?: string;
  eyebrow: ReactNode;
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="section-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 id={id} className="section-h">
          {title}
        </h2>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
