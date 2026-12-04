import type { Catalog } from "../catalog";
import { statementLabels, statementTypes } from "../outcome-timeline";
import { OutcomeTimeline } from "./outcome-timeline";

const number = new Intl.NumberFormat();

export function Overview({ catalog }: { catalog: Catalog }) {
  return <div className="snapshot">
    <h1>Catalog overview</h1>
    <p className="muted">Published AI evaluations mapped to cybersecurity work.</p>
    <dl className="stats">
      <div><dt>Findings</dt><dd>{number.format(catalog.records.size)}</dd></div>
      <div><dt>Studies</dt><dd>{number.format(catalog.studies.length)}</dd></div>
      <div><dt>Evaluated variants</dt><dd>{number.format(catalog.byVariant.size)}</dd></div>
    </dl>
    <OutcomeTimeline catalog={catalog} />
    <section className="snapshot-coverage">
      <h2>Statement coverage</h2>
      <p className="muted">With evidence / all statements</p>
      {statementTypes.map(kind => {
        const label = statementLabels[kind];
        const { covered, total } = catalog.coverageByKind[kind];
        return <div key={kind} className="snapshot-row">
          <div><span>{label}</span><span>{number.format(covered)} / {number.format(total)}</span></div>
          <meter aria-label={label} min={0} max={total || 1} value={covered}
            aria-valuetext={`${covered} of ${total} with evidence`} />
        </div>;
      })}
    </section>
  </div>;
}
