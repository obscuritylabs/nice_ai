import { BookOpen, ChartNoAxesColumn, Cpu, FileSearch, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router";
import {
  alignmentLabels, isMetadataKind, kinds, loadCatalog, mappingLabel, matches, nodeLabel, outcomeLabels, statementKinds, variantLabel, type Catalog,
} from "./catalog";
import { Button } from "./components/button";
import { EvidenceGrid } from "./components/evidence-grid";
import { evidenceRoute, FindingDetails, ModelDetails, modelRoute, NiceDetails, niceRoute } from "./components/details";
import { pageSize, Pagination } from "./components/pagination";
import { Overview } from "./components/overview";
import { assessmentDimensions, assessmentLabels, assessmentRatings, matchesAssessment } from "./outcome-timeline";
import "./style.css";

const tabs = [
  { view: "", name: "Overview", icon: ChartNoAxesColumn },
  { view: "evidence", name: "Evidence", icon: FileSearch },
  { view: "nice", name: "NICE framework", icon: BookOpen },
  { view: "models", name: "Models", icon: Cpu },
] as const;
const number = new Intl.NumberFormat();
const browseParams = [
  ["page", "browsePage"],
  ["q", "browseQ"],
  ["type", "browseType"],
  ["covered", "browseCovered"],
] as const;

function browseSearch(params: URLSearchParams, fromDetail: boolean, toDetail = !fromDetail) {
  const search = new URLSearchParams();
  for (const [listKey, detailKey] of browseParams) {
    const value = params.get(fromDetail ? detailKey : listKey);
    if (value) search.set(toDetail ? detailKey : listKey, value);
  }
  return search.size ? `?${search}` : "";
}

function Filters({ children }: { children: ReactNode }) {
  return <div className="filters">{children}</div>;
}

function Select({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return <div className="filter">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}>
      {Object.entries(options).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
  </div>;
}

function Panel({ title, closeTo, children }: { title: string; closeTo: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: !window.matchMedia("(max-width: 850px)").matches }); }, [title]);
  return <aside className="panel" aria-labelledby="panel-title">
    <div className="panel-title">
      <h2 ref={heading} id="panel-title" tabIndex={-1}>{title}</h2>
      <Button asChild variant="ghost" className="shrink-0 px-2"><Link to={closeTo} aria-label="Close details"><X size={19} /></Link></Button>
    </div>
    <div className="panel-body">{children}</div>
  </aside>;
}

function Workspace({ catalog }: { catalog: Catalog }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [, segment, rawId] = location.pathname.split("/");
  const view = segment === "nice" || segment === "models" ? segment : "evidence";
  let id = "";
  try { id = decodeURIComponent(rawId ?? ""); } catch { id = rawId ?? ""; }
  const linkedComponent = view === "nice" ? catalog.legacyNiceLinks.get(id) : undefined;
  if (linkedComponent) id = linkedComponent;

  const query = params.get("q") ?? "";
  const type = params.get("type") ?? "";
  const kind = view === "nice" && isMetadataKind(type) ? "" : type;
  const alignment = params.get("alignment") ?? "";
  const outcome = params.get("outcome") ?? "";
  const fit = params.get("fit") ?? "";
  const performance = params.get("performance") ?? "";
  const proficiency = params.get("proficiency") ?? "";
  const covered = params.get("covered") === "1";
  const nestedFinding = params.get("finding") ?? "";
  const findingId = view === "evidence" ? id : nestedFinding;
  const requestedFinding = catalog.records.get(findingId);
  const node = view === "nice" ? catalog.nodes.get(id) : undefined;
  const model = view === "models" ? catalog.models.get(id) : undefined;
  const variant = view === "models" ? catalog.variants.get(id) : undefined;
  const invalid = !!(findingId && !requestedFinding || id && view !== "evidence" && !node && !model && !variant);
  const showingEvidence = view === "evidence" || !!(node || model || variant);
  function changeFilter(key: string, value: string, replace = false) {
    const next = new URLSearchParams(params);
    if (!showingEvidence && key !== "page") next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace });
  }

  function findingHref(recordId: string) {
    const next = new URLSearchParams(params);
    if (view !== "evidence") next.set("finding", recordId);
    const path = view === "evidence" ? evidenceRoute(recordId) : location.pathname;
    return `${path}${next.size ? `?${next}` : ""}`;
  }

  const scope = useMemo(() => {
    if (!showingEvidence) return [];
    if (node) return catalog.relatedEvidence(id);
    if (variant) return catalog.byVariant.get(id) ?? [];
    if (model) return model.variants.flatMap(key => catalog.byVariant.get(key) ?? []);
    return [...catalog.records.values()];
  }, [catalog, showingEvidence, id, node, model, variant]);

  const mismatched = requestedFinding && view !== "evidence" && !scope.includes(requestedFinding);
  const finding = mismatched ? undefined : requestedFinding;

  const browseTo = `/${view}${browseSearch(params, true)}`;
  const closedParams = new URLSearchParams(params);
  closedParams.delete("finding");
  const closePath = finding && view !== "evidence" ? location.pathname : `/${view}`;
  const closeTo = view === "evidence" || finding
    ? `${closePath}${closedParams.size ? `?${closedParams}` : ""}`
    : browseTo;
  const detailSearch = showingEvidence ? "" : browseSearch(params, false);
  useEffect(() => {
    if (linkedComponent) navigate(`${niceRoute(linkedComponent)}${location.search}`, { replace: true });
    else if (!["nice", "models", "evidence"].includes(segment)) navigate("/evidence", { replace: true });
  }, [linkedComponent, location.search, segment, navigate]);

  const { records, studyCount } = useMemo(() => {
    const records = scope.filter(record =>
      (!kind || kind === catalog.nodes.get(record.niceId)?.kind) &&
      (!alignment || alignment === record.alignment) &&
      (!outcome || outcome === record.outcome) &&
      matchesAssessment(catalog.assessmentsByFinding.get(record.id), { fit, performance, proficiency }) &&
      matches(catalog.evidenceTerms.get(record.id)!, query),
    );
    return { records, studyCount: new Set(records.map(record => record.study)).size };
  }, [catalog, scope, kind, alignment, outcome, fit, performance, proficiency, query]);

  const entities = useMemo(() => {
    if (showingEvidence) return [];
    if (view === "nice") return [...catalog.nodes].filter(([key, entry]) =>
      (!kind || entry.kind === kind) && (!covered || catalog.nodeCounts.get(key)!.total) &&
      matches([key, entry.title, entry.text].join(" ").toLowerCase(), query),
    ).map(([key, entry]) => ({
      id: key, title: nodeLabel(key, entry), subtitle: kinds[entry.kind], counts: catalog.nodeCounts.get(key)!,
    }));
    if (view !== "models") return [];
    return [...catalog.models].flatMap(([key, family]) => {
      const terms = [key, family.name, family.publisher].join(" ").toLowerCase();
      const matchingVariant = (id: string) => {
        const counts = catalog.variantCounts.get(id)!;
        if (covered && !counts.total) return false;
        const entry = catalog.variants.get(id)!;
        return matches([terms, id, entry.name, entry.format, entry.quantization, entry.revision].join(" ").toLowerCase(), query);
      };
      if (kind === "variant") return family.variants.filter(matchingVariant).map(id => {
        const entry = catalog.variants.get(id)!;
        return {
          id, title: variantLabel(entry, family), subtitle: `${family.publisher} · ${entry.format}`,
          counts: catalog.variantCounts.get(id)!,
        };
      });
      const counts = catalog.modelCounts.get(key)!;
      if ((covered && !counts.total) || (!matches(terms, query) && !family.variants.some(matchingVariant))) return [];
      return [{
        id: key, title: family.name, counts,
        subtitle: `${family.publisher} · ${number.format(family.variants.length)} ${family.variants.length === 1 ? "variant" : "variants"}`,
      }];
    });
  }, [catalog, showingEvidence, covered, kind, query, view]);

  const pageCount = Math.max(1, Math.ceil(entities.length / pageSize));
  const rawPage = params.get("page");
  const page = rawPage && /^\d+$/.test(rawPage) ? Math.max(1, Math.min(Number(rawPage), pageCount)) : 1;
  const canonicalPage = page === 1 ? null : String(page);
  useEffect(() => {
    if (showingEvidence || rawPage === canonicalPage) return;
    const next = new URLSearchParams(params);
    if (canonicalPage) next.set("page", canonicalPage);
    else next.delete("page");
    setParams(next, { replace: true });
  }, [showingEvidence, rawPage, canonicalPage, params, setParams]);

  const panelTitle = finding?.title ?? (node && nodeLabel(id, node)) ?? model?.name ??
    (variant && variantLabel(variant, catalog.models.get(variant.modelId)!));
  const title = view === "nice" ? "NICE framework" : view === "models" ? "Models" : "Evaluation evidence";
  const scopeTitle = node ? nodeLabel(id, node) : model?.name ??
    (variant && variantLabel(variant, catalog.models.get(variant.modelId)!));
  const modelScope = view === "models" && !!scopeTitle;

  return <>
      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p>{view === "evidence" ? "Browse public model evaluations mapped to NICE tasks, knowledge, and skills." :
            view === "nice" ? "Explore framework components, work roles, and their linked findings." :
              "Find a model family or the exact variant evaluated in a study."}</p>
        </div>
        <dl className="stats">
          <div><dt>Findings</dt><dd>{number.format(catalog.records.size)}</dd></div>
          <div><dt>Statements with evidence</dt><dd>{number.format(catalog.byStatement.size)}</dd></div>
          <div><dt>Evaluated variants</dt><dd>{number.format(catalog.byVariant.size)}</dd></div>
        </dl>
      </div>
      {view === "nice" && <p className="coverage-note">Across all NICE tasks, knowledge, and skills, <strong>{number.format(catalog.uncovered)}</strong> have no findings and <strong>{number.format(catalog.proxyOnly)}</strong> have only proxy mappings. Mapping strength describes how closely an evaluation addresses the statement.</p>}
      {mismatched && <p className="notice" role="status">This finding is outside the scope of this catalog link.{" "}
        <Link to={evidenceRoute(requestedFinding.id)}>Open the standalone finding</Link>.
      </p>}
      {invalid && <p className="notice" role="status">This catalog item could not be found.</p>}
      <div className={panelTitle ? "workspace has-panel" : "workspace"}>
        <section className="results" aria-labelledby="results-heading">
          <div className="results-heading">
            <div>
              <h2 id="results-heading">{scopeTitle || (showingEvidence ? "Findings" : view === "nice" ? "Framework components" : "Model catalog")}</h2>
              <p className="muted" aria-live="polite">
                {showingEvidence
                  ? `${number.format(records.length)} ${records.length === 1 ? "finding" : "findings"} from ${number.format(studyCount)} ${studyCount === 1 ? "study" : "studies"}`
                  : `${number.format(entities.length)} ${entities.length === 1 ? "result" : "results"}`}
                {node && ["category", "work_role", "competency_area"].includes(node.kind) && " on related statements"}
              </p>
            </div>
            {!!scopeTitle && <Button asChild variant="outline"><Link to={browseTo}>Browse all</Link></Button>}
          </div>
          <Filters>
            <label className="filter search-filter">
              <span>Search</span>
              <span className="search-box">
                <Search size={17} aria-hidden="true" />
                <input type="search" value={query} onChange={event => changeFilter("q", event.target.value, true)}
                  placeholder={showingEvidence ? "Finding, model, statement, study…" : view === "nice" ? "ID or framework text…" : "Model, variant, publisher…"} />
              </span>
            </label>
            {showingEvidence ? <>
              <Select label="Statement type" value={kind} options={{ "": "All statements", task: "Task", knowledge: "Knowledge", skill: "Skill" }}
                onChange={value => changeFilter("type", value)} />
              {assessmentDimensions.map(dimension => <Select key={dimension}
                label={`Minimum ${assessmentLabels[dimension].toLowerCase()}`} value={params.get(dimension) ?? ""}
                options={{ "": "Any rating", ...Object.fromEntries(assessmentRatings[dimension].map(rating => [rating, rating])) }}
                onChange={value => changeFilter(dimension, value)} />)}
              {alignment && <Select label="Source alignment" value={alignment} options={{ "": "All alignments", ...alignmentLabels }}
                onChange={value => changeFilter("alignment", value)} />}
              {outcome && <Select label="Study outcome" value={outcome} options={{ "": "All outcomes", ...outcomeLabels }}
                onChange={value => changeFilter("outcome", value)} />}
            </> : <>
              <Select label={view === "nice" ? "Component type" : "Entry type"} value={view === "nice" ? kind : kind === "variant" ? "variant" : ""}
                options={view === "nice" ? { "": "All components", ...kinds } : { "": "Model families", variant: "Exact variants" }}
                onChange={value => changeFilter("type", value)} />
              <label className="checkbox"><input type="checkbox" checked={covered}
                onChange={event => changeFilter("covered", event.target.checked ? "1" : "")} /> Has evidence</label>
            </>}
          </Filters>
          {showingEvidence ? <EvidenceGrid key={`${view}-${scopeTitle ? id : ""}`} catalog={catalog} records={records}
            selected={findingId} href={findingHref} compact={!!panelTitle} /> :
            entities.length ? <><ul className="entity-list">{entities.slice((page - 1) * pageSize, page * pageSize).map(entry => <li key={entry.id}>
              <Link to={`${view === "nice" ? niceRoute(entry.id) : modelRoute(entry.id)}${detailSearch}`}>
                <span className="entity-copy">
                  <strong>{entry.title}</strong>
                  <span className="record-secondary">{view === "nice" && `${entry.id} · `}{entry.subtitle}</span>
                </span>
                <span className="entity-count">{mappingLabel(entry.counts)}</span>
              </Link>
            </li>)}</ul>
              <Pagination page={page} pageCount={pageCount}
                onPrevious={() => changeFilter("page", page === 2 ? "" : String(page - 1))}
                onNext={() => changeFilter("page", String(page + 1))} />
            </> : <p className="empty-state">No catalog entries match these filters.</p>}
        </section>
        {panelTitle && <Panel title={panelTitle} closeTo={closeTo}>
          {finding ? <FindingDetails catalog={catalog} record={finding} />
            : node ? <NiceDetails catalog={catalog} id={id} />
            : modelScope ? <ModelDetails catalog={catalog} id={id} browseContext={browseSearch(params, true, true)} />
            : null}
        </Panel>}
      </div>
  </>;
}

function ReleaseVersion({ name, release }: { name: string; release: typeof __RELEASES__.app }) {
  return <div>
    {name} version {release?.version ?? "unavailable"}
    {release && <> · Released <time dateTime={release.timestamp}>
      {release.timestamp.slice(0, 19).replace("T", " ")} UTC
    </time></>}
  </div>;
}

function CatalogPage({ catalog }: { catalog: Catalog }) {
  const { pathname } = useLocation();
  return <>
    <header className="site-header">
      <div className="container header-row">
        <Link className="wordmark" to="/">nice<span>_ai</span></Link>
        <a className="github-link" href="https://github.com/obscuritylabs/nice_ai" aria-label="nice_ai on GitHub">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943" />
          </svg>
        </a>
      </div>
    </header>
    <main className="container">
      <nav aria-label="Catalog" className="tabs">
        {tabs.map(({ view: tab, name, icon: Icon }) =>
          <NavLink to={`/${tab}`} end={!tab} key={tab} className={({ isActive }) => isActive ? "active" : undefined}><Icon size={17} />{name}</NavLink>,
        )}
      </nav>
      {pathname === "/" ? <Overview catalog={catalog} /> : <Workspace catalog={catalog} />}
      <footer>
        {number.format([...catalog.nodes.values()].filter(entry => statementKinds.has(entry.kind)).length)} task, knowledge, and skill statements in NICE {catalog.version}.
        Assessments apply the catalog rubric to the findings cited.
        <div className="mt-2">
          <ReleaseVersion name="App" release={__RELEASES__.app} />
          <ReleaseVersion name="Data" release={__RELEASES__.data} />
        </div>
      </footer>
    </main>
  </>;
}

function App() {
  const [catalog, setCatalog] = useState<Catalog>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loadCatalog().then(
      value => { if (active) setCatalog(value); },
      failure => { if (active) setError(failure instanceof Error ? failure.message : String(failure)); },
    );
    return () => { active = false; };
  }, [attempt]);

  if (catalog) return <CatalogPage catalog={catalog} />;
  return <main className="container startup">
    <h1>nice_ai</h1>
    {error ? <div role="alert"><p>{error}</p><Button onClick={() => { setError(""); setAttempt(value => value + 1); }}>Try again</Button></div>
      : <p role="status">Loading the evidence catalog…</p>}
  </main>;
}

if (/^#(?:nice|models|evidence)(?:\/|$)/.test(window.location.hash)) {
  window.history.replaceState(null, "", `#/${window.location.hash.slice(1)}`);
}
createRoot(document.getElementById("root")!).render(<HashRouter useTransitions={false}><App /></HashRouter>);
