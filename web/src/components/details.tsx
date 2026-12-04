import { ExternalLink } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  alignmentLabels, groupKinds, kinds, mappingLabel, nodeLabel, outcomeLabels, variantLabel,
  type Catalog, type Evidence, type Finding, type ModelCard,
} from "../catalog";
import { Button } from "./button";
import { assessmentDimensions, assessmentLabels } from "../outcome-timeline";

export const niceRoute = (id: string) => `/nice/${encodeURIComponent(id)}`;
export const modelRoute = (id: string) => `/models/${encodeURIComponent(id)}`;
export const evidenceRoute = (id: string) => `/evidence/${encodeURIComponent(id)}`;

export function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="source-link">
    {children}<ExternalLink size={14} aria-hidden="true" />
  </a>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="detail-section"><h3>{title}</h3>{children}</section>;
}

function Facts({ entries }: { entries: [string, string][] }) {
  return <dl className="facts">{entries.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>,
  )}</dl>;
}

type LoadState<T> = { value: T } | { error: string };

function Resource<T>({ load, children }: { load: () => Promise<T>; children: (value: T) => ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LoadState<T>>();
  useEffect(() => {
    let active = true;
    load().then(
      value => { if (active) setState({ value }); },
      error => { if (active) setState({ error: error instanceof Error ? error.message : String(error) }); },
    );
    return () => { active = false; };
  }, [load, attempt]);
  if (!state) return <p className="muted" role="status">Loading details…</p>;
  if ("error" in state) return <div role="alert">
    <p>{state.error}</p>
    <Button variant="outline" onClick={() => { setState(undefined); setAttempt(value => value + 1); }}>Try again</Button>
  </div>;
  return children(state.value);
}

export function FindingDetails({ catalog, record }: { catalog: Catalog; record: Evidence }) {
  const variant = catalog.variants.get(record.variantId)!;
  const model = catalog.models.get(variant.modelId)!;
  return <>
    <ul className="detail-links">
      <li><Link to={niceRoute(record.niceId)}>{record.niceId} · {nodeLabel(record.niceId, catalog.nodes.get(record.niceId)!)}</Link></li>
      <li><Link to={modelRoute(record.variantId)}>{variantLabel(variant, model)}</Link></li>
    </ul>
    <Resource<Finding> key={record.id} load={() => catalog.loadFinding(record)}>
      {finding => <>
        <Section title="Catalog assessment">
          {finding.assessments?.length ? finding.assessments.map(assessment => <div key={assessment.id} className="assessment-detail">
            <p className="muted">{assessment.draft ? "Draft" : "Reviewed"} · Rubric {assessment.rubricVersion}</p>
            <h4>Assessment summaries</h4>
            <dl>{assessmentDimensions.map(dimension => {
              const rating = assessment.ratings[dimension];
              return <div key={dimension}>
                <dt>{assessmentLabels[dimension]} · {rating.value}</dt>
                <dd>
                  <p>{rating.judgeSummary}</p>
                  {rating.measurement && rating.measurement.excerpt !== finding.result
                    ? <blockquote>{rating.measurement.excerpt}</blockquote> : null}
                  {rating.findingIds.filter(id => id !== record.id).map(id =>
                    <Link className="assessment-source" key={id} to={evidenceRoute(id)}>{catalog.records.get(id)?.title ?? id}</Link>)}
                </dd>
              </div>;
            })}</dl>
          </div>) : <p className="muted">No catalog assessment</p>}
        </Section>
        <Section title="Source classification"><Facts entries={[
          ["Alignment", alignmentLabels[finding.alignment]], ["Study outcome", outcomeLabels[finding.outcome]],
        ]} /></Section>
        <Section title="Observed result"><p>{finding.result}</p></Section>
        <Section title="Success criteria"><p>{finding.criteria}</p></Section>
        <Section title="Evaluation method"><p>{finding.method}</p></Section>
        <Section title="Test conditions"><Facts entries={Object.entries(finding.constraints)} /></Section>
        <Section title="Limitations"><p>{finding.limitations}</p></Section>
        <Section title="NICE mapping rationale"><p>{finding.mappingRationale}</p></Section>
        <Section title="Citation">
          <p>{finding.citation.authors.join(", ")}. {finding.citation.title}. {finding.citation.publisher}, {finding.citation.date}.</p>
          <p className="muted">{finding.citation.locator}</p>
          {finding.citation.doi && <p>DOI {finding.citation.doi}</p>}
          <SourceLink href={finding.citation.url}>Read the original study</SourceLink>
        </Section>
      </>}
    </Resource>
  </>;
}

export function NiceDetails({ catalog, id }: { catalog: Catalog; id: string }) {
  const node = catalog.nodes.get(id)!;
  const alignments = catalog.byTaskAlignment.get(id) ?? catalog.byStatementAlignment.get(id) ?? [];
  const roles = [...new Set(alignments.map(alignment => alignment.roleId))];
  const byKind = Object.entries(kinds).map(([kind, label]) =>
    [label, node.related.filter(other => catalog.nodes.get(other)?.kind === kind)] as const,
  );
  return <>
    <p className="muted"><span className="identifier">{id}</span> · {kinds[node.kind]}</p>
    {node.text && node.text !== nodeLabel(id, node) && <p>{node.text}</p>}
    <SourceLink href={catalog.niceSource}>NIST NICE {catalog.version}</SourceLink>
    <Section title={groupKinds.has(node.kind) ? "Evidence on related statements" : "Linked evidence"}>
      <p>{mappingLabel(catalog.nodeCounts.get(id)!)}</p>
    </Section>
    <Section title="NIST relationships">
      {byKind.every(([, ids]) => !ids.length) && <p className="muted">This release lists no relationships for this item.</p>}
      {byKind.filter(([, ids]) => ids.length).map(([label, ids]) => (
        <details key={label}>
          <summary>{label} ({ids.length})</summary>
          <ul className="detail-links">{ids.map(other =>
            <li key={other}><Link to={niceRoute(other)}>{other} · {nodeLabel(other, catalog.nodes.get(other)!)}</Link></li>,
          )}</ul>
        </details>
      ))}
    </Section>
    {!!roles.length && <Section title="Workbook alignments by work role">
      <SourceLink href={catalog.workbookSource}>NIST source workbook</SourceLink>
      {roles.map(role => <details key={role}>
        <summary>{nodeLabel(role, catalog.nodes.get(role)!)}</summary>
        <ul className="detail-links">{alignments.filter(entry => entry.roleId === role).map((entry, index) => {
          const other = entry.taskId === id ? entry.statementId : entry.taskId;
          return <li key={`${other}-${entry.cell}-${index}`}>
            <Link to={niceRoute(other)}>{other} · {nodeLabel(other, catalog.nodes.get(other)!)}</Link>
            <span className="record-secondary">Workbook cell {entry.cell}</span>
          </li>;
        })}</ul>
      </details>)}
    </Section>}
  </>;
}

export function ModelDetails({ catalog, id, browseContext }: { catalog: Catalog; id: string; browseContext: string }) {
  const model = catalog.models.get(id);
  if (model) return <>
    <p className="muted">{model.publisher}</p>
    <SourceLink href={model.source}>Model source</SourceLink>
    {model.hasCard && <Resource<ModelCard> key={id} load={() => catalog.loadCard(id)}>
      {card => <Section title="Model card"><p>{card.summary}</p><SourceLink href={card.url}>Read the model card</SourceLink></Section>}
    </Resource>}
    <Section title="Evidence mapping"><p>{mappingLabel(catalog.modelCounts.get(id)!)}</p></Section>
    <Section title="Variants">
      <ul className="detail-links">{model.variants.map(variantId => {
        const variant = catalog.variants.get(variantId)!;
        return <li key={variantId}>
          <Link to={`${modelRoute(variantId)}${browseContext}`}>{variant.name}</Link>
          <span className="record-secondary">{variant.format} · {mappingLabel(catalog.variantCounts.get(variantId)!)}</span>
        </li>;
      })}</ul>
    </Section>
  </>;

  const variant = catalog.variants.get(id)!;
  const parent = catalog.models.get(variant.modelId)!;
  const statementIds = new Set((catalog.byVariant.get(id) ?? []).map(record => record.niceId));
  return <>
    <p><Link to={`${modelRoute(variant.modelId)}${browseContext}`}>{parent.name}</Link> · {parent.publisher}</p>
    <Facts entries={[
      ["Format", variant.format],
      ["Quantization", variant.quantization ?? "Unknown"],
      ["Revision", variant.revision ?? "Unknown"],
    ]} />
    <SourceLink href={variant.source ?? parent.source}>{variant.source ? "Variant source" : "Model source"}</SourceLink>
    <Section title="Evidence mapping"><p>{mappingLabel(catalog.variantCounts.get(id)!)}</p></Section>
    <Section title="NICE statements with evidence">
      {statementIds.size ? <ul className="detail-links">{[...statementIds].map(statement =>
        <li key={statement}><Link to={niceRoute(statement)}>{statement} · {nodeLabel(statement, catalog.nodes.get(statement)!)}</Link></li>,
      )}</ul> : <p>No evidence in this catalog.</p>}
    </Section>
  </>;
}
