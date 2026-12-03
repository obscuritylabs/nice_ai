import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import type { Catalog } from "../catalog";

const number = new Intl.NumberFormat();
const statementRows = [
  ["task", "Tasks"],
  ["knowledge", "Knowledge"],
  ["skill", "Skills"],
] as const;
const destinations = [
  ["/nice", "Browse NICE statements"],
  ["/models?type=variant", "Find a model variant"],
  ["/evidence", "Read findings"],
] as const;

export function Overview({ catalog }: { catalog: Catalog }) {
  return <div className="snapshot">
    <h1>Catalog overview</h1>
    <p className="muted">Published AI evaluations mapped to cybersecurity work.</p>
    <dl className="stats">
      <div><dt>Findings</dt><dd>{number.format(catalog.records.size)}</dd></div>
      <div><dt>Studies</dt><dd>{number.format(catalog.studies.length)}</dd></div>
      <div><dt>Evaluated variants</dt><dd>{number.format(catalog.byVariant.size)}</dd></div>
    </dl>
    <div className="snapshot-columns">
      <section className="snapshot-coverage">
        <h2>Statement coverage</h2>
        <p className="muted">With evidence / all statements</p>
        {statementRows.map(([kind, label]) => {
          const { covered, total } = catalog.coverageByKind[kind];
          return <div key={kind} className="snapshot-row">
            <div><span>{label}</span><span>{number.format(covered)} / {number.format(total)}</span></div>
            <meter aria-label={label} min={0} max={total || 1} value={covered}
              aria-valuetext={`${covered} of ${total} with evidence`} />
          </div>;
        })}
      </section>
      <section className="snapshot-explore">
        <h2>Explore the catalog</h2>
        {destinations.map(([to, label]) =>
          <Link key={to} to={to}>{label}<ArrowRight size={17} aria-hidden="true" /></Link>
        )}
      </section>
    </div>
  </div>;
}
