import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import type { BridgeGroup, DatasetInfo, Disclaimer, GroupInfo } from '../api/types';
import { BRIDGE_GROUPS } from '../api/types';
import { shortNameOf, type DatasetKey } from '../config';
import { Await, Disclaimers, ReasonTags, StatusChip } from '../components/Bits';
import { PageHead, SectionHeader, type BreadcrumbItem } from '../components/Chrome';
import OfficesSection from '../components/OfficesSection';
import { projectsCsv, downloadText } from '../lib/csv';
import { count, php, phpDelta, plural } from '../lib/format';
import { FRIENDLY_GROUP_HELP, FRIENDLY_PROGRAM } from '../lib/labels';
import { usePortal } from '../lib/portal-context';
import { summarise, type ScopedProject, type ScopeResult, type Summary } from '../lib/scope';
import { useTitle } from '../lib/use-title';

const PAGE = 100;

type Sort = 'house' | 'nep' | 'change' | 'title';
const SORTS: Record<Sort, { label: string; cmp: (a: ScopedProject, b: ScopedProject) => number }> = {
  house: { label: 'House bill amount (highest)', cmp: (a, b) => (b.house_php ?? -1) - (a.house_php ?? -1) },
  nep: { label: 'President’s proposal (highest)', cmp: (a, b) => (b.nep_php ?? -1) - (a.nep_php ?? -1) },
  change: { label: 'Biggest peso change', cmp: (a, b) => Math.abs(b.delta_php ?? 0) - Math.abs(a.delta_php ?? 0) },
  title: { label: 'Project name (A–Z)', cmp: (a, b) => a.title.localeCompare(b.title) },
};

export default function Home() {
  const { scope, overview, config } = usePortal();
  useTitle(`2027 Proposed National Projects · ${shortNameOf(config)}`);
  const datasets = overview.status === 'ready' ? overview.value.data.datasets : [];

  if (scope.status === 'ready') {
    return (
      <main className="main-flush">
        <Projects scope={scope.value} datasets={datasets} />
      </main>
    );
  }

  return (
    <main className="page main">
      <Await state={scope} what="2027 national budget projects">
        {() => null}
      </Await>
    </main>
  );
}

/** Group wording from the API (label, sub, help), falling back to the row's own label. */
type GroupWords = Pick<GroupInfo, 'label' | 'sub' | 'help'>;

function groupInfo(datasets: DatasetInfo[], rows: ScopedProject[]): Record<BridgeGroup, GroupWords> {
  const fromApi = datasets[0]?.bridge.groups;
  const out = {} as Record<BridgeGroup, GroupWords>;
  for (const g of BRIDGE_GROUPS) {
    out[g] = fromApi?.[g] ?? {
      label: rows.find((r) => r.bridge_group === g)?.group_label ?? g,
      sub: '',
      help: '',
    };
  }
  return out;
}

function Projects({ scope, datasets }: { scope: ScopeResult; datasets: DatasetInfo[] }) {
  const { config, districts } = usePortal();
  const { hash } = useLocation();
  const mainSiteUrl = config.operator.url?.replace(/\/+$/, '');

  // #offices and #projects links land on their section once it has rendered.
  useEffect(() => {
    if (!hash) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
  }, [hash, districts.status]);

  // Disclaimers from every API response on this page: project lists and districts.
  const disclaimers = useMemo(() => {
    const byId = new Map<string, Disclaimer>(scope.disclaimers.map((d) => [d.id, d]));
    if (districts.status === 'ready') {
      for (const env of districts.value) {
        for (const d of env.disclaimers) if (!byId.has(d.id)) byId.set(d.id, d);
      }
    }
    return [...byId.values()];
  }, [scope.disclaimers, districts]);

  const name = shortNameOf(config);
  const all = scope.projects;
  const summary = useMemo(() => summarise(all), [all]);
  const groups = useMemo(() => groupInfo(datasets, all), [datasets, all]);
  const programName = (k: DatasetKey) =>
    FRIENDLY_PROGRAM[k] ?? datasets.find((d) => d.key === k)?.short ?? k.toUpperCase();
  const programShort = (k: DatasetKey) =>
    datasets.find((d) => d.key === k)?.short ?? k.toUpperCase();

  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const program = (params.get('program') ?? '') as DatasetKey | '';
  const status = (params.get('status') ?? '') as BridgeGroup | '';
  const why = params.get('why') ?? '';
  const office = params.get('office') ?? '';
  const sort = (params.get('sort') as Sort) in SORTS ? (params.get('sort') as Sort) : 'nep';
  const [shown, setShown] = useState(PAGE);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setShown(PAGE);
  };

  const offices = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of all) if (p.office) n.set(p.office, (n.get(p.office) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en', { numeric: true }));
  }, [all]);

  const reasons = useMemo(() => {
    const seen = new Map<string, string>();
    for (const p of all) {
      for (const r of p.reasons) {
        seen.set(
          `${r.kind}:${r.label}`,
          r.kind === 'office' ? `Office: ${shortOffice(r.label)}` : `Title names "${r.label}"`,
        );
      }
    }
    return [...seen.entries()];
  }, [all]);

  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = all.filter((p) => {
      if (program && p.dataset !== program) return false;
      if (status && p.bridge_group !== status) return false;
      if (why && !p.reasons.some((r) => `${r.kind}:${r.label}` === why)) return false;
      if (office && p.office !== office) return false;
      if (words.length) {
        const hay = [
          p.title,
          p.program,
          p.pap,
          p.office,
          p.region,
          FRIENDLY_PROGRAM[p.dataset],
        ]
          .join(' ')
          .toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
    return rows.sort((a, b) => SORTS[sort].cmp(a, b) || a.title.localeCompare(b.title));
  }, [all, q, program, status, why, office, sort]);

  const filteredSummary = useMemo(() => summarise(filtered), [filtered]);
  const narrowed = filtered.length !== all.length;

  const crumbs: BreadcrumbItem[] = [
    ...(mainSiteUrl ? [{ label: config.operator.name, href: mainSiteUrl }] : []),
    ...(mainSiteUrl
      ? [{ label: 'Transparency', href: `${mainSiteUrl}/government/transparency-documents` }]
      : []),
    { label: '2027 Proposed National Projects' },
  ];

  const programBreakdown = (Object.entries(summary.byDataset) as [DatasetKey, { rows: number }][])
    .sort((a, b) => b[1].rows - a[1].rows)
    .map(([k, c]) => `${programShort(k)} ${count(c.rows)}`)
    .join(' · ');

  return (
    <>
      <PageHead
        crumbs={crumbs}
        eyebrow={
          <>
            FY 2027 National Budget<span className="sep">·</span>NEP vs. House Bill 10858
            <span className="sep">·</span>
            {name}
          </>
        }
        title={`${plural(summary.rows, 'proposed national project')} for ${name} in 2027`}
        actions={
          <>
            <Link to="/gaa" className="hero-btn-primary">
              See 2020–2026 Approved Budgets →
            </Link>
            <Link to="/about" className="hero-btn-ghost">
              How to Read This Data
            </Link>
          </>
        }
        aside={
          <div className="hero-panel">
            <p className="hero-panel-title">2027 Budget Snapshot · Compared, Never Added</p>
            <div className="hero-stats-grid">
              <div className="hero-stat">
                <span className="hero-stat-label">Projects Found</span>
                <span className="hero-stat-value num">{count(summary.rows)}</span>
                <span className="hero-stat-sub">{programBreakdown || 'No lines listed'}</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-label">President’s Proposal (NEP)</span>
                <span className="hero-stat-value num">{php(summary.nep.php)}</span>
                <span className="hero-stat-sub">{plural(summary.nep.rows, 'project')} proposed</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-label">House Bill 10858</span>
                <span className="hero-stat-value num">{php(summary.house.php)}</span>
                <span className="hero-stat-sub">
                  {plural(summary.house.rows, 'project')} in House version
                </span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-label">House Bill Only</span>
                <span className="hero-stat-value num">{count(summary.groups.house_only.rows)}</span>
                <span className="hero-stat-sub">
                  {php(summary.groups.house_only.house_php)} · candidates to check
                </span>
              </div>
            </div>
            {mainSiteUrl && (
              <div className="hero-panel-foot">
                <span>Looking for City Hall’s local budget &amp; DILG disclosures?</span>
                <a href={`${mainSiteUrl}/government/transparency-documents`}>
                  Open Transparency Hub →
                </a>
              </div>
            )}
          </div>
        }
      >
        <Lede summary={summary} />
      </PageHead>

      <div className="page content-body">
        {/* Plain-English 30-second starter Bento */}
        <section className="section" aria-labelledby="guide-h">
          <SectionHeader
            id="guide-h"
            eyebrow="Start Here · Plain-English Guide"
            title="How to read this budget tracker"
          />
          <div className="bento-3">
            <article className="bento-card-stone">
              <span className="label">01 · Two Draft Versions</span>
              <h3 className="bento-title">NEP vs. House Bill 10858</h3>
              <p className="bento-body">
                The <strong>NEP</strong> is the 2027 budget proposed by the President.{' '}
                <strong>House Bill 10858</strong> is the House of Representatives’ version of that
                same budget. Compare the two amounts side by side — never add them together.
              </p>
            </article>

            <article className="bento-card">
              <span className="label">02 · Scope of This Page</span>
              <h3 className="bento-title">National projects, not City Hall’s local fund</h3>
              <p className="bento-body">
                These are national-government projects (roads, farm-to-market roads, bridges,
                health centers, irrigation) that name <strong>{name}</strong>. For City Hall’s
                local budget and procurement records, check the BetterBogo Transparency Hub.
              </p>
              {mainSiteUrl && (
                <a
                  className="bento-cta"
                  href={`${mainSiteUrl}/government/transparency-documents`}
                >
                  Visit Local Transparency Hub →
                </a>
              )}
            </article>

            <article className="bento-card-dark">
              <span className="label">03 · Enacted Past Budgets</span>
              <h3 className="bento-title">Want to see approved projects (2020–2026)?</h3>
              <p className="bento-body">
                The 2027 budget is still a bill being finalized in Congress. Browse the past seven
                years of signed national budgets (GAA) for {name} — searchable by barangay, road,
                or agency.
              </p>
              <Link to="/gaa" className="bento-cta">
                Browse 2020–2026 Approved Budgets →
              </Link>
            </article>
          </div>
        </section>

        {/* Status comparison Bento tiles */}
        <section className="section" aria-labelledby="groups-h">
          <SectionHeader
            id="groups-h"
            eyebrow="2027 Comparison · Click Any Card to Filter"
            title="How projects changed between the President’s proposal and the House bill"
            action={
              status ? (
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => setParam('status', '')}
                >
                  Show all statuses
                </button>
              ) : undefined
            }
          />
          <div className="groups" role="group" aria-label="Filter projects by budget status">
            {BRIDGE_GROUPS.map((g) => {
              const cell = summary.groups[g];
              const info = groups[g];
              const active = status === g;
              return (
                <button
                  key={g}
                  type="button"
                  className={`group-tile${active ? ' active' : ''}`}
                  disabled={!cell.rows}
                  aria-pressed={active}
                  title={info.help || FRIENDLY_GROUP_HELP[g]}
                  onClick={() => setParam('status', active ? '' : g)}
                >
                  <span className="group-top">
                    <span className="group-label">
                      <span className={`status-dot g-${g}`} aria-hidden="true" />
                      {info.label}
                    </span>
                    {info.sub && <span className="label">{info.sub}</span>}
                  </span>
                  <span className="group-help">{FRIENDLY_GROUP_HELP[g]}</span>
                  <span className="group-nums">
                    <span className="group-count num">{count(cell.rows)}</span>
                    <span className="group-php num">{groupAmount(g, cell)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2027 Project List */}
        <section className="section" id="projects" aria-labelledby="list-h">
          <SectionHeader
            id="list-h"
            eyebrow="2027 Project Directory · Click a Project to View Official PDF Pages"
            title={
              narrowed
                ? `Showing ${count(filtered.length)} of ${plural(all.length, 'project')}`
                : `All ${plural(all.length, 'project')} in the 2027 budget`
            }
            action={
              <button
                type="button"
                className="button button-quiet"
                onClick={() =>
                  downloadText(`${config.id}-fy2027-projects.csv`, projectsCsv(filtered))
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
                  placeholder="Type a barangay, road, school, or agency…"
                  onChange={(e) => setParam('q', e.target.value)}
                />
              </label>
              <label className="field">
                <span className="label">Agency program</span>
                <select value={program} onChange={(e) => setParam('program', e.target.value)}>
                  <option value="">All programs</option>
                  {(Object.keys(summary.byDataset) as DatasetKey[]).map((k) => (
                    <option key={k} value={k}>
                      {programName(k)} ({count(summary.byDataset[k]!.rows)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="label">Budget status</span>
                <select value={status} onChange={(e) => setParam('status', e.target.value)}>
                  <option value="">Any status</option>
                  {BRIDGE_GROUPS.filter((g) => summary.groups[g].rows).map((g) => (
                    <option key={g} value={g}>
                      {groups[g].label} ({count(summary.groups[g].rows)})
                    </option>
                  ))}
                </select>
              </label>
              {offices.length > 1 && (
                <label className="field">
                  <span className="label">DPWH office</span>
                  <select value={office} onChange={(e) => setParam('office', e.target.value)}>
                    <option value="">Any office</option>
                    {offices.map(([o, n]) => (
                      <option key={o} value={o}>
                        {shortOffice(o)} ({count(n)})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {reasons.length > 1 && (
                <label className="field">
                  <span className="label">Included because</span>
                  <select value={why} onChange={(e) => setParam('why', e.target.value)}>
                    <option value="">Any reason</option>
                    {reasons.map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field">
                <span className="label">Sort by</span>
                <select
                  value={sort}
                  onChange={(e) => setParam('sort', e.target.value === 'nep' ? '' : e.target.value)}
                >
                  {(Object.keys(SORTS) as Sort[]).map((k) => (
                    <option key={k} value={k}>
                      {SORTS[k].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {narrowed && (
              <p className="filter-sums">
                <span>
                  Filtered ({count(filtered.length)}):{' '}
                  <strong>NEP {php(filteredSummary.nep.php)}</strong> on{' '}
                  {count(filteredSummary.nep.rows)}
                </span>
                <span className="sep">·</span>
                <span>
                  <strong>House bill {php(filteredSummary.house.php)}</strong> on{' '}
                  {count(filteredSummary.house.rows)}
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

          <ProjectTable rows={filtered.slice(0, shown)} programName={programName} />

          {filtered.length === 0 && (
            <p className="state">
              No projects match those filters. Try searching with fewer words or clear your filters.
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

          <p className="fine">
            Amounts are shown in Philippine pesos exactly as published in the official budget
            documents. A dash (—) means that document has no matching line (not zero). Because the
            NEP and the House bill are two versions of one budget, compare them — never add them.
          </p>
        </section>

        {/* DPWH Office & Legislative District Section */}
        <OfficesSection />

        <Disclaimers items={disclaimers} compact />
      </div>
    </>
  );
}

/** "Bohol 1st District Engineering Office" → "Bohol 1st DEO", for tight spaces. */
function shortOffice(office: string): string {
  return office.replace(/ District Engineering Office$/, ' DEO');
}

function groupAmount(
  g: BridgeGroup,
  c: { nep_php: number; house_php: number; rows: number },
): string {
  if (!c.rows) return '—';
  switch (g) {
    case 'nep_only':
      return php(c.nep_php);
    case 'increased':
    case 'decreased':
    case 'scope_review':
      return phpDelta(c.house_php - c.nep_php);
    default:
      return php(c.house_php);
  }
}

function Lede({ summary }: { summary: Summary }) {
  const added = summary.groups.house_only.rows;
  const dropped = summary.groups.nep_only.rows;
  return (
    <p>
      The President’s proposal (NEP) lists {plural(summary.nep.rows, 'project')} totaling{' '}
      <strong>{php(summary.nep.php)}</strong>; the House bill (HB 10858) lists{' '}
      {count(summary.house.rows)} totaling <strong>{php(summary.house.php)}</strong>.{' '}
      {added || dropped ? (
        <>
          {plural(added, 'project is', 'projects are')} in the House bill only and {count(dropped)}{' '}
          in the NEP only — these are leads to check, not confirmed changes.
        </>
      ) : (
        <>Every listed project appears in both versions.</>
      )}
    </p>
  );
}

function ProjectTable({
  rows,
  programName,
}: {
  rows: ScopedProject[];
  programName: (k: DatasetKey) => string;
}) {
  if (!rows.length) return null;
  return (
    <div className="table-card">
      <div className="table" role="table" aria-label="2027 national budget projects">
        <div className="tr th" role="row">
          <span role="columnheader">Project</span>
          <span role="columnheader">Budget status</span>
          <span role="columnheader" className="r">
            President’s (NEP)
          </span>
          <span role="columnheader" className="r">
            House bill
          </span>
          <span role="columnheader" className="r">
            Difference
          </span>
        </div>
        {rows.map((p) => (
          <div className="tr" role="row" key={p.key}>
            <span role="cell" className="td-project">
              <Link
                to={`/projects/${p.dataset}/${encodeURIComponent(p.id)}`}
                className="project-title"
              >
                {p.title}
              </Link>
              <span className="project-meta">
                <span className="label">{programName(p.dataset)}</span>
                {p.office && <span>{shortOffice(p.office)}</span>}
                {p.region && <span>Region {p.region}</span>}
                <ReasonTags reasons={p.reasons} />
              </span>
            </span>
            <span role="cell" className="td-status">
              <StatusChip group={p.bridge_group} label={p.status_label} held={p.held} pill />
            </span>
            <span role="cell" className="r num" data-label="President’s (NEP)">
              {php(p.nep_php)}
            </span>
            <span role="cell" className="r num strong" data-label="House bill">
              {php(p.house_php)}
            </span>
            <span
              role="cell"
              className={`r num delta ${(p.delta_php ?? 0) > 0 ? 'up' : (p.delta_php ?? 0) < 0 ? 'down' : ''}`}
              data-label="Difference"
            >
              {phpDelta(p.delta_php)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
