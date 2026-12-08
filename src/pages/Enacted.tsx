/**
 * /gaa — approved national budgets (GAA), 2020–2026, for the portal's area:
 * - each DPWH office's whole budget by year, with the 2027 NEP and House bill
 *   shown beside it but separate (they are bills, not law yet);
 * - every program, activity, or project in any national department whose name
 *   mentions one of the portal's places, with its approved appropriation per year.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import type { DistrictCard, DistrictOffice, Envelope } from '../api/types';
import { GAA_YEARS } from '../api/types';
import { shortNameOf } from '../config';
import { Await, Disclaimers, External } from '../components/Bits';
import { PageHead, SectionHeader, type BreadcrumbItem } from '../components/Chrome';
import { downloadText } from '../lib/csv';
import { count, php, phpFull, plural } from '../lib/format';
import {
  departmentShort,
  gaaCsv,
  gaaYearTotals,
  hasYear,
  loadGaa,
  type GaaResult,
  type GaaRow,
} from '../lib/gaa';
import { usePortal, type Async } from '../lib/portal-context';
import { useTitle } from '../lib/use-title';

const PAGE = 100;
const FIRST = GAA_YEARS[0];
const LAST = GAA_YEARS[GAA_YEARS.length - 1];

export default function Enacted() {
  const { config, client, districts } = usePortal();
  const name = shortNameOf(config);
  const mainSiteUrl = config.operator.url?.replace(/\/+$/, '');
  useTitle(`Approved National Budgets ${FIRST}–${LAST} · ${name}`);
  const places = config.scope.places ?? [];

  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [state, setState] = useState<Async<GaaResult>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!places.length) return;
    let live = true;
    loadGaa(client, config, (done, total) => live && setProgress({ done, total })).then(
      (value) => live && setState({ status: 'ready', value }),
      (error) =>
        live &&
        setState({
          status: 'error',
          error: error instanceof Error ? error : new Error(String(error)),
        }),
    );
    return () => {
      live = false;
    };
  }, [client, config, places.length, attempt]);

  // #office-… links from the main page land on the office once it has rendered.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
    }
  }, [hash, districts.status]);

  const placeList = places.map((p) => p.label).join(', ');
  const crumbs: BreadcrumbItem[] = [
    ...(mainSiteUrl ? [{ label: config.operator.name, href: mainSiteUrl }] : []),
    { label: '2027 Proposed', to: '/' },
    { label: `Approved Budgets (${FIRST}–${LAST})` },
  ];

  const heroSummary = useMemo(() => {
    if (state.status !== 'ready') return null;
    const totals = gaaYearTotals(state.value.rows);
    const latest = totals[totals.length - 1];
    const peak = totals.reduce((best, cur) => (cur.amount > best.amount ? cur : best), totals[0]);
    const deptCount = new Set(state.value.rows.map((r) => r.department_id)).size;
    return {
      totalRows: state.value.rows.length,
      latest,
      peak,
      deptCount,
    };
  }, [state]);

  return (
    <main className="main-flush">
      <PageHead
        crumbs={crumbs}
        eyebrow={
          <>
            Approved National Budgets (GAA)<span className="sep">·</span>FY {FIRST}–{LAST}
            <span className="sep">·</span>
            {name}
          </>
        }
        title={
          state.status === 'ready'
            ? `${plural(state.value.rows.length, 'approved national project')} naming ${placeList} (${FIRST}–${LAST})`
            : `Approved national budgets for ${name} (${FIRST}–${LAST})`
        }
        actions={
          <>
            <Link to="/" className="hero-btn-primary">
              ← Back to 2027 Proposed Budget
            </Link>
            <Link to="/about" className="hero-btn-ghost">
              How This Data Works
            </Link>
          </>
        }
        aside={
          heroSummary ? (
            <div className="hero-panel">
              <p className="hero-panel-title">Seven-Year Snapshot · Signed National Laws (GAA)</p>
              <div className="hero-stats-grid">
                <div className="hero-stat">
                  <span className="hero-stat-label">Projects Found</span>
                  <span className="hero-stat-value num">{count(heroSummary.totalRows)}</span>
                  <span className="hero-stat-sub">Across {FIRST}–{LAST}</span>
                </div>
                <div className="hero-stat">
                  <span className="hero-stat-label">{heroSummary.latest.year} Approved</span>
                  <span className="hero-stat-value num">{php(heroSummary.latest.amount)}</span>
                  <span className="hero-stat-sub">
                    {plural(heroSummary.latest.programs, 'program')} funded
                  </span>
                </div>
                <div className="hero-stat">
                  <span className="hero-stat-label">Highest Year</span>
                  <span className="hero-stat-value num">{heroSummary.peak.year}</span>
                  <span className="hero-stat-sub">{php(heroSummary.peak.amount)} approved</span>
                </div>
                <div className="hero-stat">
                  <span className="hero-stat-label">National Agencies</span>
                  <span className="hero-stat-value num">{count(heroSummary.deptCount)}</span>
                  <span className="hero-stat-sub">Departments with matches</span>
                </div>
              </div>
              <div className="hero-panel-foot">
                <span>Years are shown side by side — not added together.</span>
                <a href="#programs">Jump to project list ↓</a>
              </div>
            </div>
          ) : undefined
        }
      >
        <p>
          The <strong>General Appropriations Act (GAA)</strong> is the final national budget passed
          by Congress and signed by the President each year. These figures show the money officially
          approved to be spent (appropriations), not actual payouts. The 2027 budget is still a
          proposed bill.
        </p>
      </PageHead>

      <div className="page content-body">
        {places.length === 0 ? (
          <p className="fine section-gap">
            This portal follows DPWH offices only. Approved national budgets list individual
            projects by name rather than by office, so only each office’s yearly total is shown
            below.
          </p>
        ) : state.status === 'loading' ? (
          <div className="state section-gap" role="status">
            <span className="spinner" aria-hidden="true" /> Searching every national department’s
            approved programs for {placeList}
            {progress && progress.total > 0 && (
              <>
                {' '}· {count(progress.done)} of {count(progress.total)} departments checked
              </>
            )}
            …
          </div>
        ) : state.status === 'error' ? (
          <div className="state state-error section-gap" role="alert">
            <p>
              <strong>Could not load the approved 2020–2026 budgets.</strong> {state.error.message}
            </p>
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                setState({ status: 'loading' });
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <Programs result={state.value} placeList={placeList} />
        )}

        <OfficeHistories />

        <section className="section" aria-labelledby="gaa-notes-h">
          <SectionHeader
            id="gaa-notes-h"
            eyebrow="Good to Know · Plain-English Notes"
            title="How to read these approved budgets"
          />
          <div className="bento-card-stone">
            <ul className="plain-list fine-list">
              <li>
                <strong>Approved budget, not spending:</strong> Amounts show the pesos approved in
                each year’s signed GAA (published in thousands in the official books).
              </li>
              {places.length > 0 && (
                <>
                  <li>
                    <strong>Matched by project name:</strong> A project appears here when its
                    official title names <strong>{placeList}</strong>. A national project inside{' '}
                    {name} whose title doesn’t spell out the city name won’t appear in this search.
                  </li>
                  <li>
                    <strong>One row per official project title:</strong> If a multi-year project was
                    renamed or re-scoped, it shows as a separate row. A dash (—) means no funding
                    was approved under that title in that year.
                  </li>
                </>
              )}
              <li>
                <strong>Whole DPWH office totals:</strong> A DPWH district office’s yearly bar shows
                its entire district budget (never divided among towns/cities).
              </li>
              <li>
                <strong>2027 is not law yet:</strong> The 2027 proposal (NEP) and House bill bars
                sit beside 2020–2026 for comparison only — never added to enacted years.
              </li>
            </ul>
          </div>
        </section>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// DPWH offices, year by year
// ---------------------------------------------------------------------------

function OfficeHistories() {
  const { districts, config } = usePortal();
  if (!config.scope.offices?.length && !config.scope.districts?.length) return null;
  return (
    <Await state={districts} what="DPWH office yearly history">
      {(list) => <OfficeHistoryList list={list} />}
    </Await>
  );
}

function OfficeHistoryList({ list }: { list: Envelope<DistrictCard>[] }) {
  const offices = useMemo(() => {
    const byId = new Map<string, DistrictOffice>();
    for (const env of list) {
      for (const o of env.data.offices) if (!byId.has(o.id)) byId.set(o.id, o);
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  }, [list]);

  const officeDisclaimer = list
    .flatMap((e) => e.disclaimers)
    .filter((d) => d.id === 'disclaimer-offices')
    .slice(0, 1);

  if (!offices.length) return null;

  return (
    <section className="section" aria-labelledby="office-years-h">
      <SectionHeader
        id="office-years-h"
        eyebrow="District Infrastructure Context · 2020–2027"
        title={
          offices.length === 1
            ? 'DPWH district office budget, year by year'
            : `${count(offices.length)} DPWH district offices’ budgets, year by year`
        }
      />
      <p className="legend">
        <span>
          <i className="sw sw-gaa" /> Approved Law (GAA), whole office
        </span>
        <span>
          <i className="sw sw-nep" /> 2027 Proposal (NEP), whole office
        </span>
        <span>
          <i className="sw sw-house" /> 2027 House bill, named projects only
        </span>
      </p>
      <div className="hgrid">
        {offices.map((o) => (
          <OfficeHistory key={o.id} office={o} />
        ))}
      </div>
      <Disclaimers items={officeDisclaimer} compact />
    </section>
  );
}

/** Three bars each: 2020–22, 2023–25, and 2026 with the two 2027 versions. */
const CONGRESSES = [
  { label: '18th Congress' },
  { label: '19th Congress' },
  { label: '20th Congress' },
];

function OfficeHistory({ office }: { office: DistrictOffice }) {
  const years = office.years ?? [];
  const slot = (fy: number, stage: string) => years.find((y) => y.fy === fy && y.stage === stage);
  const bars = [
    ...GAA_YEARS.map((fy) => ({ key: `${fy}`, label: String(fy), kind: 'gaa', v: slot(fy, 'gaa') })),
    { key: '2027-nep', label: '27 NEP', kind: 'nep', v: slot(2027, 'nep') },
    { key: '2027-house', label: '27 HB', kind: 'house', v: slot(2027, 'hgab3') },
  ];
  const max = Math.max(1, ...bars.map((b) => b.v?.php ?? 0));

  return (
    <article className="hcard" id={office.id}>
      <header>
        <h3>DPWH {office.name}</h3>
        <span className={`tag tier tier-${office.tier}`}>{office.tier_text}</span>
      </header>
      <div
        className="bars"
        role="img"
        aria-label={`Budget by year: ${bars.map((b) => `${b.label} ${b.v?.php != null ? phpFull(b.v.php) : 'not found'}`).join('; ')}`}
      >
        {bars.map((b) => (
          <div
            key={b.key}
            className={`bar-col k-${b.kind}`}
            title={
              b.v?.php != null
                ? `${b.v.stage_label} ${b.key.slice(0, 4)}: ${phpFull(b.v.php)} (${b.v.scope})`
                : 'The office was not listed that year'
            }
          >
            <span className="bar-v num">{b.v?.php != null ? php(b.v.php).replace('₱', '') : '—'}</span>
            <span className="bar-track">
              <span
                className="bar-fill"
                style={{ height: `${((b.v?.php ?? 0) / max) * 100}%` }}
              />
            </span>
            <span className="bar-x">{b.label}</span>
          </div>
        ))}
      </div>
      <div className="congresses" aria-hidden="true">
        {CONGRESSES.map((c) => (
          <span key={c.label}>{c.label}</span>
        ))}
      </div>
      {office.co_served_districts.length > 0 && (
        <p className="fine">
          Whole office, shared with {office.co_served_districts.map((d) => d.label).join('; ')};
          never split.
        </p>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// Programs and projects that name the place
// ---------------------------------------------------------------------------

function Programs({ result, placeList }: { result: GaaResult; placeList: string }) {
  const { config } = usePortal();
  const all = result.rows;
  const totals = useMemo(() => gaaYearTotals(all), [all]);
  const maxTotal = Math.max(1, ...totals.map((t) => t.amount));

  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const dept = params.get('dept') ?? '';
  const yearParam = Number(params.get('year'));
  const year = (GAA_YEARS as readonly number[]).includes(yearParam) ? yearParam : null;
  const [shown, setShown] = useState(PAGE);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setShown(PAGE);
  };

  const departments = useMemo(() => {
    const n = new Map<string, { label: string; rows: number }>();
    for (const r of all) {
      const d = n.get(r.department_id) ?? { label: departmentShort(r.department), rows: 0 };
      d.rows++;
      n.set(r.department_id, d);
    }
    return [...n.entries()].sort((a, b) => b[1].rows - a[1].rows);
  }, [all]);

  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const y = year ? String(year) : null;
    const rows = all.filter((r) => {
      if (dept && r.department_id !== dept) return false;
      if (y && !hasYear(r, y)) return false;
      if (words.length) {
        const hay = `${r.name} ${r.department}`.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
    return y
      ? [...rows].sort((a, b) => (b.years[y]?.amount ?? 0) - (a.years[y]?.amount ?? 0))
      : rows;
  }, [all, q, dept, year]);

  const narrowed = filtered.length !== all.length;

  return (
    <>
      <section className="section" aria-labelledby="gaa-years-h">
        <SectionHeader
          id="gaa-years-h"
          eyebrow="Yearly Totals · Click Any Year to Filter"
          title={`Approved funding by year for projects naming ${placeList}`}
          action={
            year ? (
              <button
                type="button"
                className="button button-quiet"
                onClick={() => setParam('year', '')}
              >
                Show all years
              </button>
            ) : undefined
          }
        />
        <div className="ystrip" role="group" aria-label="Pick a year to filter">
          {totals.map((t) => (
            <button
              key={t.year}
              type="button"
              className={`ycell${year === t.year ? ' active' : ''}`}
              aria-pressed={year === t.year}
              onClick={() => setParam('year', year === t.year ? '' : String(t.year))}
            >
              <span className="label">{t.year}</span>
              <span className="ybar">
                <span style={{ height: `${(t.amount / maxTotal) * 100}%` }} />
              </span>
              <span className="yv num">{php(t.amount)}</span>
              <span className="ysub">{plural(t.programs, 'program')} funded</span>
            </button>
          ))}
        </div>
        <p className="fine">
          Each card shows only that year’s approved programs naming {placeList}. Click a year to
          filter and sort the list below from largest to smallest.
        </p>
      </section>

      <section className="section" id="programs" aria-labelledby="gaa-list-h">
        <SectionHeader
          id="gaa-list-h"
          eyebrow="Approved National Projects · Search & Filter"
          title={
            narrowed
              ? `Showing ${count(filtered.length)} of ${plural(all.length, 'approved program')}`
              : `All ${plural(all.length, 'approved program and project', 'approved programs and projects')}`
          }
          action={
            <button
              type="button"
              className="button button-quiet"
              onClick={() =>
                downloadText(`${config.id}-gaa-${FIRST}-${LAST}.csv`, gaaCsv(filtered))
              }
            >
              Download spreadsheet (CSV){narrowed ? ` · ${count(filtered.length)}` : ''}
            </button>
          }
        />

        <div className="toolbar-card">
          <div className="toolbar">
            <label className="field field-grow">
              <span className="label">Search projects</span>
              <input
                type="search"
                value={q}
                placeholder="Type a barangay, road, bridge, school, or agency…"
                onChange={(e) => setParam('q', e.target.value)}
              />
            </label>
            <label className="field">
              <span className="label">National agency</span>
              <select value={dept} onChange={(e) => setParam('dept', e.target.value)}>
                <option value="">All agencies</option>
                {departments.map(([id, d]) => (
                  <option key={id} value={id}>
                    {d.label} ({count(d.rows)})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">Budget year</span>
              <select value={year ?? ''} onChange={(e) => setParam('year', e.target.value)}>
                <option value="">All years ({FIRST}–{LAST})</option>
                {totals.map((t) => (
                  <option key={t.year} value={t.year}>
                    {t.year} ({count(t.programs)} funded)
                  </option>
                ))}
              </select>
            </label>
          </div>

          {narrowed && (
            <p className="filter-sums">
              <span>
                {year ? (
                  <>
                    <strong>{year} total:</strong>{' '}
                    {php(filtered.reduce((a, r) => a + (r.years[String(year)]?.amount ?? 0), 0))}{' '}
                    across {plural(filtered.length, 'program')}
                  </>
                ) : (
                  <>{plural(filtered.length, 'program')} matching your filters</>
                )}
              </span>
              <span className="sep">·</span>
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setParams(new URLSearchParams(), { replace: true });
                  setShown(PAGE);
                }}
              >
                Clear all filters
              </button>
            </p>
          )}
        </div>

        {filtered.length > 0 && (
          <div className="table-card">
            <div className="table gtable" role="table" aria-label="Approved programs by year">
              <div className="tr th" role="row">
                <span role="columnheader">Program or project</span>
                {GAA_YEARS.map((y) => (
                  <span role="columnheader" key={y} className={`r${year === y ? ' ycol' : ''}`}>
                    {y}
                  </span>
                ))}
              </div>
              {filtered.slice(0, shown).map((r) => (
                <ProgramRow
                  key={r.key}
                  r={r}
                  year={year}
                  many={(config.scope.places?.length ?? 0) > 1}
                />
              ))}
            </div>
          </div>
        )}

        {filtered.length === 0 && (
          <p className="state">
            No approved programs match those filters. Try searching with fewer words or clear your
            filters.
          </p>
        )}

        {filtered.length > shown && (
          <div className="more">
            <span className="muted">
              Showing {count(shown)} of {count(filtered.length)}
            </span>
            <button
              type="button"
              className="button button-primary"
              onClick={() => setShown((n) => n + PAGE)}
            >
              Show {count(Math.min(PAGE, filtered.length - shown))} more
            </button>
            <button
              type="button"
              className="button button-quiet"
              onClick={() => setShown(filtered.length)}
            >
              Show all
            </button>
          </div>
        )}

        {result.queries.some((x) => x.truncated) && (
          <p className="fine">
            Some searches matched more programs than this page loads; see{' '}
            <Link to="/about">How This Data Works</Link>.
          </p>
        )}
      </section>
    </>
  );
}

function ProgramRow({ r, year, many }: { r: GaaRow; year: number | null; many: boolean }) {
  return (
    <div className="tr" role="row">
      <span role="cell" className="td-project">
        <span className="gname">{r.name}</span>
        <span className="project-meta">
          <span className="label">{departmentShort(r.department)}</span>
          <External href={`https://budget.bettergov.ph/d/${r.department_id}`}>
            Agency budget
          </External>
          {many &&
            r.reasons.map((p) => (
              <span key={p} className="tag tag-place">
                Names &ldquo;{p}&rdquo;
              </span>
            ))}
        </span>
      </span>
      {GAA_YEARS.map((y) => {
        const has = hasYear(r, y);
        const amount = r.years[String(y)]?.amount ?? 0;
        return (
          <span
            role="cell"
            key={y}
            data-label={String(y)}
            className={`r num gcell${has ? '' : ' none'}${year === y ? ' ycol' : ''}`}
            title={has ? phpFull(amount) : `No approved funding under this title in ${y}`}
          >
            {has ? php(amount) : '—'}
          </span>
        );
      })}
    </div>
  );
}
