import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import type { Envelope, ProjectDetail, Version } from '../api/types';
import { DATASET_KEYS, shortNameOf, type DatasetKey } from '../config';
import { Await, Disclaimers, External, ReasonTags, StatusChip } from '../components/Bits';
import { PageHead, type BreadcrumbItem } from '../components/Chrome';
import { phpDelta, phpFull } from '../lib/format';
import { FRIENDLY_PROGRAM } from '../lib/labels';
import { usePortal, type Async } from '../lib/portal-context';
import { projectKey } from '../lib/scope';
import { reportHref } from '../lib/report';
import { useTitle } from '../lib/use-title';

const VERSIONS: Version[] = ['nep', 'hgab2', 'hgab3', 'api'];
const FALLBACK_VERSION_LABELS: Record<Version, string> = {
  nep: 'President’s Proposal (NEP)',
  hgab2: 'House Bill — 2nd Reading',
  hgab3: 'House Bill — 3rd Reading (HB 10858)',
  api: 'DPWH Transparency Website Listing',
};

export default function Project() {
  const { dataset = '', id = '' } = useParams();
  const { client } = usePortal();
  const valid = (DATASET_KEYS as readonly string[]).includes(dataset);
  const [state, setState] = useState<{
    key: string;
    value: Async<Envelope<ProjectDetail>>;
  } | null>(null);
  const key = `${dataset}/${id}`;

  useEffect(() => {
    if (!valid) return;
    let live = true;
    client.project(dataset as DatasetKey, id).then(
      (value) => live && setState({ key, value: { status: 'ready', value } }),
      (error) =>
        live &&
        setState({
          key,
          value: {
            status: 'error',
            error: error instanceof Error ? error : new Error(String(error)),
          },
        }),
    );
    return () => {
      live = false;
    };
  }, [client, dataset, id, key, valid]);

  if (!valid) {
    return (
      <main className="page main">
        <p className="state">
          There is no budget program called “{dataset}”.{' '}
          <Link to="/">← Back to 2027 projects</Link>
        </p>
      </main>
    );
  }

  const current: Async<Envelope<ProjectDetail>> =
    state?.key === key ? state.value : { status: 'loading' };

  if (current.status === 'ready') {
    return (
      <main className="main-flush">
        <ProjectView env={current.value} />
      </main>
    );
  }

  return (
    <main className="page main">
      <p style={{ margin: '0 0 18px' }}>
        <Link to="/">← Back to 2027 projects</Link>
      </p>
      <Await state={current} what="project details">
        {() => null}
      </Await>
    </main>
  );
}

function ProjectView({ env }: { env: Envelope<ProjectDetail> }) {
  const { config, overview, scope, client } = usePortal();
  const location = useLocation();
  const p = env.data;
  const mainSiteUrl = config.operator.url?.replace(/\/+$/, '');
  useTitle(`${p.title} · ${shortNameOf(config)}`);

  const ov = overview.status === 'ready' ? overview.value.data : null;
  const program = ov?.datasets.find((d) => d.key === p.dataset);
  const versionLabel = (v: Version) =>
    ov?.record_versions.find((r) => r.key === v)?.label ?? FALLBACK_VERSION_LABELS[v];
  const inScope =
    scope.status === 'ready'
      ? scope.value.projects.find((x) => x.key === projectKey(p.dataset, p.id))
      : undefined;
  const versions = VERSIONS.filter((v) => v !== 'api' || p.dataset === 'dpwh');
  const report = reportHref(config, p, window.location.origin + location.pathname);

  const crumbs: BreadcrumbItem[] = [
    ...(mainSiteUrl ? [{ label: config.operator.name, href: mainSiteUrl }] : []),
    { label: '2027 Proposed Projects', to: '/' },
    { label: 'Project Details' },
  ];

  const details: [string, string | null][] = [
    ['Agency program', FRIENDLY_PROGRAM[p.dataset] ?? program?.label ?? p.dataset.toUpperCase()],
    ['Budget category', p.program],
    ['Sub-program', p.pap],
    ['DPWH office', p.office],
    ['Region', p.region ? `Region ${p.region}` : null],
    ['How the two versions were matched', p.labels.match?.label ?? null],
    ['Changes between House readings', p.labels.reading?.label ?? null],
    ['DPWH transparency website', p.labels.dpwh_site?.label ?? null],
    ['Project length', p.length_m != null ? `${Math.round(p.length_m).toLocaleString('en-US')} m` : null],
  ];

  return (
    <article className="project">
      <PageHead
        crumbs={crumbs}
        titleClassName="project-h"
        eyebrow={
          <>
            {FRIENDLY_PROGRAM[p.dataset] ?? program?.short ?? p.dataset.toUpperCase()}
            <span className="sep">·</span>FY 2027
            {p.office && (
              <>
                <span className="sep">·</span>
                {p.office}
              </>
            )}
          </>
        }
        title={p.title}
        actions={
          <Link to="/" className="hero-btn-ghost">
            ← All 2027 Projects
          </Link>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
          <div>
            <StatusChip group={p.bridge_group} label={p.status_label} held={p.held} pill />
          </div>
          {p.labels.status.help && <p>{p.labels.status.help}</p>}
        </div>
      </PageHead>

      <div className="page content-body">
        <div className="project-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <section className="bento-card" aria-labelledby="amounts-h">
              <span className="eyebrow" style={{ marginBottom: 0 }}>
                Official Budget Documents · Click Any Page Link to Verify
              </span>
              <h2 id="amounts-h" className="bento-title" style={{ fontSize: '21px' }}>
                Proposed amount in each budget version
              </h2>

              <table className="amounts">
                <tbody>
                  {versions.map((v) => {
                    const amount = p[`${v}_php` as const];
                    const pdf = p.pdf_url[v];
                    const page = v === 'api' ? null : p[`${v}_page` as const];
                    return (
                      <tr key={v}>
                        <th scope="row">{versionLabel(v)}</th>
                        <td className="num r" title={phpFull(amount)}>
                          {amount == null ? (
                            <span className="muted" style={{ fontWeight: 500, fontSize: '14px' }}>
                              Not listed
                            </span>
                          ) : (
                            phpFull(amount)
                          )}
                        </td>
                        <td className="r">
                          {pdf ? (
                            <a href={pdf} target="_blank" rel="noopener" className="pdf-pill">
                              {page ? `Open Page ${page} ↗` : 'Open PDF ↗'}
                            </a>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="amounts-total">
                    <th scope="row">Difference (House bill vs. NEP)</th>
                    <td className="num r">{phpDelta(p.delta_php)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>

              <p className="fine" style={{ marginTop: '6px' }}>
                The NEP (President’s proposal) and the House bill are two versions of the same 2027
                budget — compare them side by side, never add them together. Click any page button
                to inspect the official government PDF directly.
              </p>
            </section>

            {p.labels.flags.length > 0 && (
              <section className="bento-card-stone" aria-labelledby="flags-h">
                <span className="label">Review Notes</span>
                <h3 id="flags-h" className="bento-title">
                  Things to note about this line
                </h3>
                <ul className="flags">
                  {p.labels.flags.map((f) => (
                    <li key={f.code}>
                      <strong>{f.label}</strong>
                      {f.help ? <span className="muted"> — {f.help}</span> : null}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="project-side">
            <div className="bento-card">
              <span className="label">Project Summary</span>
              <dl className="details">
                {details
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="label">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                {p.lat != null && p.lon != null && (
                  <div>
                    <dt className="label">Map coordinates (from budget document)</dt>
                    <dd>
                      <External
                        href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=15/${p.lat}/${p.lon}`}
                      >
                        {p.lat.toFixed(5)}, {p.lon.toFixed(5)} on OpenStreetMap
                      </External>
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="label">Why this project appears here</dt>
                  <dd>
                    {inScope ? (
                      <ReasonTags reasons={inScope.reasons} />
                    ) : (
                      <span className="muted small">
                        This line is outside this portal’s default scope and is shown because you
                        opened its direct link.
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="bento-card-stone">
              <span className="label">Community Check</span>
              <h3 className="bento-title">Seen this project on the ground?</h3>
              {report ? (
                <a className="button button-primary" href={report}>
                  Submit a citizen report ↗
                </a>
              ) : (
                <p className="bento-body">
                  Citizen reporting is being centralized on{' '}
                  <strong>budget.bettergov.ph</strong> for every LGU portal and will open soon.
                </p>
              )}
            </div>

            <div className="bento-card">
              <span className="label">Verify Original Sources</span>
              <div className="links-stack">
                <External href={p.url}>View this project on budget.bettergov.ph</External>
                <External href={client.href(p.api_url)}>View raw API record (JSON)</External>
              </div>
            </div>
          </aside>
        </div>

        <Disclaimers items={env.disclaimers} />
      </div>
    </article>
  );
}
