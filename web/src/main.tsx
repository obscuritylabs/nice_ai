import { BookOpen, Cpu, FileSearch, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router";
import {
  alignmentLabels, kinds, loadCatalog, matches, nodeLabel, outcomeLabels, statementKinds, variantLabel, type Catalog,
} from "./catalog";
import { Button } from "./components/button";
import { EvidenceGrid } from "./components/evidence-grid";
import { evidenceRoute, FindingDetails, ModelDetails, modelRoute, NiceDetails, niceRoute, SourceLink } from "./components/details";
import "./style.css";

const tabs = [
  { view: "evidence", name: "Evidence", icon: FileSearch },
  { view: "nice", name: "NICE framework", icon: BookOpen },
  { view: "models", name: "Models", icon: Cpu },
] as const;
const number = new Intl.NumberFormat();
const browseFilterParams = [
  ["q", "browseQ"],
  ["type", "browseType"],
  ["covered", "browseCovered"],
] as const;

function browseSearch(params: URLSearchParams, fromDetail: boolean) {
  const search = new URLSearchParams();
  for (const [listKey, detailKey] of browseFilterParams) {
    const value = params.get(fromDetail ? detailKey : listKey);
    if (value) search.set(fromDetail ? listKey : detailKey, value);
  }
  return search.size ? `?${search}` : "";
}

function Filters({ children }: { children: ReactNode }) {
  return <div className="filters">{children}</div>;
}

function Select({ label, value, options, onChange, className = "filter" }: {
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (value: string) => void;
  className?: string;
}) {
  const id = useId();
  return <div className={className}>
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

  const query = params.get("q") ?? "";
  const kind = params.get("type") ?? "";
  const alignment = params.get("alignment") ?? "";
  const outcome = params.get("outcome") ?? "";
  const studyId = params.get("study") ?? "";
  const covered = params.get("covered") === "1";
  const nestedFinding = params.get("finding") ?? "";
  const findingId = view === "evidence" ? id : nestedFinding;
  const finding = catalog.records.get(findingId);
  const node = view === "nice" ? catalog.nodes.get(id) : undefined;
  const model = view === "models" ? catalog.models.get(id) : undefined;
  const variant = view === "models" ? catalog.variants.get(id) : undefined;
  const invalid = !!(findingId && !finding || id && view !== "evidence" && !node && !model && !variant);
  const showingEvidence = view === "evidence" || !!(node || model || variant);
  function changeFilter(key: string, value: string, replace = false) {
    const next = new URLSearchParams(params);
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

  const browseTo = `/${view}${browseSearch(params, true)}`;
  const closedParams = new URLSearchParams(params);
  closedParams.delete("finding");
  const closePath = finding && view !== "evidence" ? location.pathname : `/${view}`;
  const closeTo = view === "evidence" || finding
    ? `${closePath}${closedParams.size ? `?${closedParams}` : ""}`
    : browseTo;
  const detailSearch = showingEvidence ? "" : browseSearch(params, false);
  useEffect(() => {
    if (!["nice", "models", "evidence"].includes(segment)) navigate("/evidence", { replace: true });
  }, [segment, navigate]);

  const scope = useMemo(() => {
    if (!showingEvidence) return [];
    if (node) return catalog.relatedEvidence(id);
    if (variant) return catalog.byVariant.get(id) ?? [];
    if (model) return model.variants.flatMap(key => catalog.byVariant.get(key) ?? []);
    return [...catalog.records.values()];
  }, [catalog, showingEvidence, id, node, model, variant]);

  const studyOptions = useMemo(() => {
    const studies = [...new Set(scope.map(record => record.study))].map(index => catalog.studies[index]);
    const labelCounts = new Map<string, number>();
    const labels = studies.map(study => {
      const label = `${study.title} (${study.publisher}, ${study.date})`;
      labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
      return { study, label };
    });
    const entries = labels.map(({ study, label }) =>
      [study.id, labelCounts.get(label) === 1 ? label : `${label} · ${study.authors.join(", ")}`] as const,
    )
      .sort(([, left], [, right]) => left.localeCompare(right));
    return { "": "All studies", ...Object.fromEntries(entries) };
  }, [catalog, scope]);

  const { records, studyCount } = useMemo(() => {
    const records = scope.filter(record =>
      (!kind || kind === catalog.nodes.get(record.niceId)?.kind) &&
      (!alignment || alignment === record.alignment) &&
      (!outcome || outcome === record.outcome) &&
      (!studyId || studyId === catalog.studies[record.study].id) &&
      matches(catalog.evidenceTerms.get(record.id)!, query),
    );
    return { records, studyCount: new Set(records.map(record => record.study)).size };
  }, [catalog, scope, kind, alignment, outcome, studyId, query]);

  const entities = useMemo(() => {
    if (showingEvidence) return [];
    if (view === "nice") return [...catalog.nodes].filter(([key, entry]) =>
      (!kind || entry.kind === kind) && (!covered || catalog.nodeCounts.get(key)) &&
      matches([key, entry.title, entry.text].join(" ").toLowerCase(), query),
    ).map(([key, entry]) => ({
      id: key, title: nodeLabel(key, entry), subtitle: kinds[entry.kind], count: catalog.nodeCounts.get(key) ?? 0,
    }));
    if (view !== "models") return [];
    const families = [...catalog.models].map(([key, entry]) => ({
      id: key, title: entry.name, subtitle: `${entry.publisher} · ${entry.variants.length} variants`,
      count: catalog.modelCounts.get(key) ?? 0, terms: [key, entry.name, entry.publisher], kind: "model",
    }));
    const variants = [...catalog.variants].map(([key, entry]) => {
      const parent = catalog.models.get(entry.modelId)!;
      return {
        id: key, title: variantLabel(entry, parent), subtitle: `${parent.publisher} · ${entry.format}`,
        count: catalog.byVariant.get(key)?.length ?? 0,
        terms: [key, entry.name, parent.name, parent.publisher, entry.quantization, entry.revision], kind: "variant",
      };
    });
    return [...families, ...variants].filter(entry =>
      (!kind || entry.kind === kind) && (!covered || entry.count) && matches(entry.terms.join(" ").toLowerCase(), query),
    );
  }, [catalog, showingEvidence, covered, kind, query, view]);

  const panelTitle = finding?.title ?? (node && nodeLabel(id, node)) ?? model?.name ??
    (variant && variantLabel(variant, catalog.models.get(variant.modelId)!));
  const title = view === "nice" ? "NICE framework" : view === "models" ? "Models" : "Evaluation evidence";
  const scopeTitle = node ? nodeLabel(id, node) : model?.name ??
    (variant && variantLabel(variant, catalog.models.get(variant.modelId)!));
  const modelScope = view === "models" && !!scopeTitle;

  return <>
    <header className="site-header">
      <div className="container header-row">
        <Link className="wordmark" to="/evidence">nice<span>_ai</span></Link>
        <SourceLink href={catalog.niceSource}>NIST NICE {catalog.version}</SourceLink>
      </div>
    </header>
    <main className="container">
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
      <nav aria-label="Catalog" className="tabs">
        {tabs.map(({ view: tab, name, icon: Icon }) =>
          <NavLink to={`/${tab}`} end={false} key={tab} className={view === tab ? "active" : undefined}
            aria-current={view === tab ? "page" : undefined}><Icon size={17} />{name}</NavLink>,
        )}
      </nav>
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
              <Select label="Alignment" value={alignment} options={{ "": "All alignments", ...alignmentLabels }}
                onChange={value => changeFilter("alignment", value)} />
              <Select label="Outcome" value={outcome} options={{ "": "All outcomes", ...outcomeLabels }}
                onChange={value => changeFilter("outcome", value)} />
              <Select label="Study" value={studyId} className="filter study-filter"
                options={studyId && !Object.hasOwn(studyOptions, studyId)
                  ? { ...studyOptions, [studyId]: "Study unavailable in this view" }
                  : studyOptions}
                onChange={value => changeFilter("study", value)} />
            </> : <>
              <Select label={view === "nice" ? "Component type" : "Entry type"} value={kind}
                options={view === "nice" ? { "": "All components", ...kinds } : { "": "All entries", model: "Model families", variant: "Variants" }}
                onChange={value => changeFilter("type", value)} />
              <label className="checkbox"><input type="checkbox" checked={covered}
                onChange={event => changeFilter("covered", event.target.checked ? "1" : "")} /> Has evidence</label>
            </>}
          </Filters>
          {showingEvidence ? <EvidenceGrid key={`${view}-${scopeTitle ? id : ""}`} catalog={catalog} records={records}
            selected={findingId} href={findingHref} compact={!!panelTitle} /> :
            entities.length ? <ul className="entity-list">{entities.map(entry => <li key={entry.id}>
              <Link to={`${view === "nice" ? niceRoute(entry.id) : modelRoute(entry.id)}${detailSearch}`}>
                <span className="entity-copy">
                  <strong>{entry.title}</strong>
                  <span className="record-secondary">{view === "nice" && `${entry.id} · `}{entry.subtitle}</span>
                </span>
                <span className="entity-count">{number.format(entry.count)} {entry.count === 1 ? "finding" : "findings"}</span>
              </Link>
            </li>)}</ul> : <p className="empty-state">No catalog entries match these filters.</p>}
        </section>
        {panelTitle && <Panel title={panelTitle} closeTo={closeTo}>
          {finding ? <FindingDetails catalog={catalog} record={finding} />
            : node ? <NiceDetails catalog={catalog} id={id} />
            : modelScope ? <ModelDetails catalog={catalog} id={id} />
            : null}
        </Panel>}
      </div>
      <footer>
        {number.format([...catalog.nodes.values()].filter(entry => statementKinds.has(entry.kind)).length)} task, knowledge, and skill statements in NICE {catalog.version}.
        Evaluation outcomes describe the conditions reported in each finding.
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

  if (catalog) return <Workspace catalog={catalog} />;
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
