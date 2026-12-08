import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Disclaimer, Overview } from '../api/types';
import { shortNameOf } from '../config';
import { Await, Disclaimers, External } from '../components/Bits';
import { PageHead, SectionHeader, type BreadcrumbItem } from '../components/Chrome';
import { count, date, plural } from '../lib/format';
import { FRIENDLY_PROGRAM } from '../lib/labels';
import { SOURCE_CODE_URL } from '../lib/links';
import { usePortal, type Async } from '../lib/portal-context';
import type { ScopeResult } from '../lib/scope';
import { departmentShort, loadGaa, type GaaResult } from '../lib/gaa';
import { useTitle } from '../lib/use-title';

/** Plain-English rules for everyday readers. */
const READING_RULES = [
  'Amounts shown are proposed or approved budget limits — not actual money already spent or paid to contractors.',
  'All amounts are in Philippine pesos as published. A dash (—) means that document has no matching line, not zero pesos.',
  'The NEP (President’s proposal) and House Bill 10858 are two versions of the same 2027 budget. Always compare them side by side — never add them together.',
  '“In the House bill only” and “In the NEP only” are leads to verify, not automatic proof of insertions or deletions. Some projects were simply renamed or re-grouped.',
  '“Unconfirmed match” flags a project paired by similar wording rather than an exact word-for-word title match.',
  'A DPWH district office covering more than one legislative district (Tier B) is always shown whole — its budget is never divided between districts. Central or Regional Office projects do not appear on district cards.',
];

/** Everyday glossary shown alongside the API's official term definitions. */
const EVERYDAY_GLOSSARY: { term: string; meaning: string }[] = [
  {
    term: 'NEP (National Expenditure Program)',
    meaning:
      'The national budget proposed each year by the President and the Department of Budget and Management (DBM) and submitted to Congress.',
  },
  {
    term: 'House Bill 10858',
    meaning:
      'The House of Representatives’ version of the FY 2027 national budget. Comparing it against the NEP shows what lawmakers added, reduced, or kept the same.',
  },
  {
    term: 'GAA (General Appropriations Act)',
    meaning:
      'The final national budget approved by Congress and signed into law by the President (shown on our 2020–2026 Approved Budgets page).',
  },
  {
    term: 'Appropriation vs. Spending',
    meaning:
      'An appropriation is legal permission to spend up to a set amount — not proof that a road or building has already been funded, bid out, or built.',
  },
];

export default function About() {
  const { scope, overview, config } = usePortal();
  useTitle(`How This Data Works · ${shortNameOf(config)}`);

  if (scope.status !== 'ready' || overview.status !== 'ready') {
    return (
      <main className="page main">
        <Await state={scope} what="portal search records">
          {(s) => (
            <Await state={overview} what="budget reference notes">
              {(ov) => <AboutView scope={s} overview={ov.data} />}
            </Await>
          )}
        </Await>
      </main>
    );
  }

  return (
    <main className="main-flush">
      <AboutView scope={scope.value} overview={overview.value.data} />
    </main>
  );
}

function AboutView({ scope, overview }: { scope: ScopeResult; overview: Overview }) {
  const { config, districts } = usePortal();
  const name = shortNameOf(config);
  const mainSiteUrl = config.operator.url?.replace(/\/+$/, '');

  const label = (k: string) =>
    (FRIENDLY_PROGRAM as Record<string, string>)[k] ??
    overview.datasets.find((d) => d.key === k)?.short ??
    k.toUpperCase();

  const disclaimers = new Map<string, Disclaimer>();
  for (const d of scope.disclaimers) disclaimers.set(d.id, d);
  if (districts.status === 'ready') {
    for (const env of districts.value) {
      for (const d of env.disclaimers) disclaimers.set(d.id, d);
    }
  }
  const meta = scope.meta;

  const crumbs: BreadcrumbItem[] = [
    ...(mainSiteUrl ? [{ label: config.operator.name, href: mainSiteUrl }] : []),
    { label: '2027 Proposed', to: '/' },
    { label: 'How This Data Works' },
  ];

  return (
    <>
      <PageHead
        crumbs={crumbs}
        eyebrow={
          <>
            Open Methodology &amp; Glossary<span className="sep">·</span>
            {name}
          </>
        }
        title={`Where ${name}’s national budget figures come from`}
        actions={
          <>
            <Link to="/" className="hero-btn-primary">
              ← Back to 2027 Projects
            </Link>
            <Link to="/gaa" className="hero-btn-ghost">
              View 2020–2026 Approved Budgets
            </Link>
          </>
        }
      >
        <p>
          Every number on this portal comes straight from official Philippine budget documents via
          the BetterGov.ph Budget API. Below you can read plain-English definitions, download the
          official PDFs, and inspect every search and excluded location — nothing is hidden
          silently.
        </p>
      </PageHead>

      <div className="page content-body">
        {/* Reader-first plain-English guide & glossary */}
        <section className="section" aria-labelledby="r-h">
          <SectionHeader
            id="r-h"
            eyebrow="Start Here · Everyday Guide"
            title="How to read the numbers & budget terms"
          />
          <div className="bento-2">
            <div className="bento-card-stone">
              <span className="label">Six Rules for Accurate Reading</span>
              <h3 className="bento-title">What these numbers do — and don’t — mean</h3>
              <ul className="plain-list">
                {READING_RULES.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="bento-card">
              <span className="label">Plain-English Glossary</span>
              <h3 className="bento-title">Budget words explained simply</h3>
              <dl className="terms">
                {EVERYDAY_GLOSSARY.map((t) => (
                  <div key={t.term}>
                    <dt>{t.term}</dt>
                    <dd>{t.meaning}</dd>
                  </div>
                ))}
                {Object.entries(overview.terms).map(([k, t]) => (
                  <div key={k}>
                    <dt>{t.term}</dt>
                    <dd>{t.meaning}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* Official primary PDF documents */}
        <section className="section" aria-labelledby="d-h">
          <SectionHeader
            id="d-h"
            eyebrow="Primary Government Sources"
            title="Official budget documents (PDFs)"
          />
          <div className="bento-card">
            <ul className="docs">
              {overview.documents.map((d) => (
                <li key={d.key}>
                  <External href={d.pdf_url}>{d.title}</External>
                  {d.source_url && (
                    <span className="muted small">
                      {' '}·{' '}
                      <a href={d.source_url} target="_blank" rel="noopener">
                        official government source page ↗
                      </a>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 2027 transparency audit */}
        <section className="section" aria-labelledby="q-h">
          <SectionHeader
            id="q-h"
            eyebrow="Open Audit · FY 2027 Searches"
            title={`How this portal finds ${plural(scope.projects.length, '2027 project')}`}
          />
          <div className="table-card">
            <div className="table queries" role="table" aria-label="2027 budget queries">
              <div className="tr th" role="row">
                <span role="columnheader">Projects that…</span>
                <span role="columnheader">Program</span>
                <span role="columnheader" className="r">
                  Found
                </span>
                <span role="columnheader" className="r">
                  Kept
                </span>
                <span role="columnheader" className="r">
                  Verify
                </span>
              </div>
              {scope.queries.map((q, i) => (
                <div className="tr" role="row" key={i}>
                  <span role="cell">
                    {q.kind === 'office' ? (
                      <>
                        are listed under <strong>{q.label}</strong>
                      </>
                    ) : (
                      <>
                        have a title naming <strong>&ldquo;{String(q.params.q)}&rdquo;</strong>
                      </>
                    )}
                    {q.region && (
                      <span className="muted small">
                        {' '}· filtered to Region {q.region} (or no region listed)
                      </span>
                    )}
                    {q.partial.length > 0 && (
                      <span className="muted small">
                        {' '}· {count(q.partial.length)} skipped where the name is only part of a
                        longer word
                      </span>
                    )}
                  </span>
                  <span role="cell" data-label="Program">{label(q.dataset)}</span>
                  <span role="cell" className="r num" data-label="Found">
                    {count(q.total)}
                  </span>
                  <span role="cell" className="r num" data-label="Kept">
                    {count(q.kept)}
                  </span>
                  <span role="cell" className="r" data-label="Verify">
                    <External href={q.api}>API</External>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <p className="fine">
            A project matched by more than one search is shown once. Searching by place name finds
            titles that spell out the city; projects that don’t name the city are only found under
            their district office.
          </p>

          <details className="disclosure-box" open={scope.excluded.length <= 3}>
            <summary>
              2027 lines filtered out by hand ({count(scope.excluded.length)}): unrelated locations
              sharing the same name
            </summary>
            <div className="disclosure-body">
              {scope.excluded.length === 0 ? (
                <p style={{ margin: 0 }}>None. Every matching 2027 line is displayed.</p>
              ) : (
                <ul className="plain-list">
                  {scope.excluded.map(({ exclusion, project }) => (
                    <li key={exclusion.key}>
                      {project ? (
                        <External href={project.url}>{project.title}</External>
                      ) : (
                        <code>{exclusion.key}</code>
                      )}
                      <span className="muted"> — {exclusion.reason}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>
        </section>

        {/* 2020–2026 transparency audit */}
        <GaaQuestions />

        {/* Official notices */}
        <section className="section" aria-labelledby="n-h">
          <SectionHeader
            id="n-h"
            eyebrow="Data Provenance & Disclaimers"
            title="Official notices"
          />
          <Disclaimers items={[...disclaimers.values()]} />
          <p className="fine">
            Dataset snapshot:{' '}
            <a href={`${meta.source_repo}/tree/${meta.source_commit}`} target="_blank" rel="noopener">
              commit {meta.source_commit.slice(0, 7)}
            </a>
            , built {date(meta.built_at)}. Nationwide budget portal:{' '}
            <External href={overview.url}>budget.bettergov.ph</External>.
          </p>
        </section>

        {/* Bottom open-source & back-to-BetterBogo card */}
        <section className="section" aria-labelledby="b-h">
          <div className="bento-card-dark">
            <span className="eyebrow" style={{ marginBottom: 0 }}>
              Open Civic Infrastructure
            </span>
            <h2 id="b-h" className="bento-title" style={{ fontSize: '21px' }}>
              Open-source &amp; free for any Philippine LGU
            </h2>
            <p className="bento-body" style={{ maxWidth: '76ch' }}>
              This portal is built on BetterGov.ph’s open-source budget transparency template with
              zero backend and zero tracking. Any city, municipality, or province can configure its
              own copy using the same public Budget API.
            </p>
            <div className="hero-actions" style={{ marginTop: '8px' }}>
              <Link to="/" className="hero-btn-primary">
                ← Back to 2027 Projects
              </Link>
              <a href={SOURCE_CODE_URL} target="_blank" rel="noopener" className="hero-btn-ghost">
                View Open-Source Code ↗
              </a>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

/** The 2020–2026 searches, published transparently like the 2027 ones. */
function GaaQuestions() {
  const { client, config } = usePortal();
  const places = config.scope.places ?? [];
  const [state, setState] = useState<Async<GaaResult>>({ status: 'loading' });

  useEffect(() => {
    if (!places.length) return;
    let live = true;
    loadGaa(client, config).then(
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
  }, [client, config, places.length]);

  return (
    <section className="section" aria-labelledby="g-h">
      <SectionHeader
        id="g-h"
        eyebrow="Open Audit · FY 2020–2026 Searches"
        title="How this portal searches approved 2020–2026 budgets"
      />
      {!places.length ? (
        <p className="muted">
          None: this portal tracks DPWH offices only, and approved budgets list projects by name
          rather than by office.
        </p>
      ) : state.status === 'loading' ? (
        <p className="state" role="status">
          <span className="spinner" aria-hidden="true" /> Loading 2020–2026 search audit…
        </p>
      ) : state.status === 'error' ? (
        <p className="state state-error">Could not load search audit: {state.error.message}</p>
      ) : (
        <>
          <div className="table-card">
            <div className="table queries" role="table" aria-label="Searches of approved budgets">
              <div className="tr th" role="row">
                <span role="columnheader">Programs whose title contains…</span>
                <span role="columnheader">National agency</span>
                <span role="columnheader" className="r">
                  Found
                </span>
                <span role="columnheader" className="r">
                  Loaded
                </span>
                <span role="columnheader" className="r">
                  Verify
                </span>
              </div>
              {state.value.queries.map((q) => (
                <div className="tr" role="row" key={q.place + q.department_id}>
                  <span role="cell">
                    <strong>&ldquo;{q.q}&rdquo;</strong>
                    {q.partial.length > 0 && (
                      <span className="muted small">
                        {' '}· {count(q.partial.length)} skipped where the name is only part of a
                        longer word
                      </span>
                    )}
                  </span>
                  <span role="cell" data-label="National agency">{departmentShort(q.department)}</span>
                  <span role="cell" className="r num" data-label="Found">
                    {count(q.matched)}
                  </span>
                  <span role="cell" className="r num" data-label="Loaded">
                    {count(q.fetched)}
                  </span>
                  <span role="cell" className="r" data-label="Verify">
                    <External href={q.api}>API</External>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <p className="fine">
            All {count(state.value.searched)} national departments in the 2020–2026 GAA were
            searched; departments with zero matches are omitted above.
          </p>

          {state.value.excluded.length > 0 && (
            <details className="disclosure-box">
              <summary>
                2020–2026 lines filtered out by hand ({count(state.value.excluded.length)}):
                unrelated barangays &amp; bridges sharing the name
              </summary>
              <div className="disclosure-body">
                <p className="small muted" style={{ marginTop: 0 }}>
                  Because other Philippine towns also have barangays or bridges sharing the name
                  “{places.map((p) => p.label).join(', ')}”, these verified unrelated items are
                  filtered out so {shortNameOf(config)}’s totals stay accurate:
                </p>
                <ul className="plain-list">
                  {state.value.excluded.map(({ exclusion, row }) => (
                    <li key={exclusion.key}>
                      <strong>{row ? row.name : <code>{exclusion.key}</code>}</strong>
                      <span className="muted"> — {exclusion.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}
