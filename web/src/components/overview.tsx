import type { Catalog } from "../catalog";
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
  </div>;
}
