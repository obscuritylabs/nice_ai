import { useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { outcomeLabels, type Catalog } from "../catalog";
import { coverageTimeline, statementLabels, statementTypes, timelineOutcomes } from "../outcome-timeline";

const number = new Intl.NumberFormat();
const shortMonth = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
const fullMonth = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const outcomeClass = { measured: "measured", "not met": "not-met", mixed: "mixed", met: "met" };

function Gridlines({ ticks, unit = "" }: { ticks: number[]; unit?: string }) {
  return ticks.map((tick, index) => <div key={tick} className="timeline-gridline"
    style={{ top: `${100 * index / (ticks.length - 1)}%` }}>
    <span>{number.format(tick)}{unit}</span>
  </div>);
}

export function OutcomeTimeline({ catalog }: { catalog: Catalog }) {
  const { months, snapshotDates, missingDates } = useMemo(() => coverageTimeline(catalog), [catalog]);
  const [selectedMonth, setSelectedMonth] = useState<number>();
  const last = months.length - 1;
  const index = Math.min(selectedMonth ?? last, last);
  const selected = months[index];
  const totals = catalog.coverageByKind;
  const total = statementTypes.reduce((sum, kind) => sum + totals[kind].total, 0);

  if (!selected) return <section className="snapshot-coverage" aria-labelledby="timeline-title">
    <h2 id="timeline-title">NICE evaluation outcomes over time</h2>
    <p className="muted">No findings have a usable publication month or a dated model snapshot.</p>
  </section>;

  const x = (month: number) => 100 * (month + .5) / months.length;
  const maxMet = Math.max(2, 2 * Math.ceil(months[last].met / 2));
  const y = (met: number) => 100 * (1 - met / maxMet);
  const metPath = months.map(({ met }, month) => month
    ? `H${x(month)} V${y(met)}`
    : `M0 ${y(met)}`).join(" ") + " H100";
  const label = index === 0 ? `Through ${fullMonth.format(selected.date)}` : fullMonth.format(selected.date);

  function selectAtPointer(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const month = Math.floor((event.clientX - left) * months.length / width);
    setSelectedMonth(Math.max(0, Math.min(last, month)));
  }

  return <section className="snapshot-coverage outcome-timeline" aria-labelledby="timeline-title">
    <h2 id="timeline-title">NICE evaluation outcomes over time</h2>
    <div className="timeline-frame">
      <div className="timeline-plots" style={{ "--timeline-month": `${x(index)}%` } as CSSProperties}
        onPointerDown={selectAtPointer}
        onPointerMove={event => { if (event.pointerType === "mouse") selectAtPointer(event); }}>
        <div className="timeline-heading">
          <h3>Statements with a Met result</h3>
          <span className="muted">{number.format(selected.met)} of {number.format(total)}</span>
        </div>
        <div className="timeline-plot timeline-met-plot" aria-hidden="true">
          <Gridlines ticks={[maxMet, maxMet / 2, 0]} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={metPath} /></svg>
          <i className="timeline-guide" />
          <i className="timeline-marker" style={{ top: `${y(selected.met)}%` }} />
        </div>
        <div className="timeline-heading">
          <h3>Strongest outcome by statement type</h3>
          <span className="muted">Share of all statements</span>
        </div>
        <ul className="timeline-legend">
          {timelineOutcomes.map(outcome => <li key={outcome}>
            <i className={`timeline-swatch ${outcomeClass[outcome]}`} aria-hidden="true" />
            {outcomeLabels[outcome]}
          </li>)}
        </ul>
        {statementTypes.map(kind => <div key={kind}>
          <h3>{statementLabels[kind]}</h3>
          <div className="timeline-plot" aria-hidden="true">
            <Gridlines ticks={[100, 50, 0]} unit="%" />
            <div className="timeline-stacks">
              {months.map(({ date, counts }) => <div className="timeline-stack" key={date.getTime()}>
                {timelineOutcomes.map(outcome => counts[kind][outcome] > 0 &&
                  <i key={outcome} className={outcomeClass[outcome]}
                    style={{ height: `${100 * counts[kind][outcome] / totals[kind].total}%` }} />)}
              </div>)}
            </div>
            <i className="timeline-guide" />
          </div>
        </div>)}
        <input className="timeline-slider" type="range" min={0} max={last} value={index}
          aria-label="Select publication month" aria-valuetext={label}
          onChange={event => setSelectedMonth(event.currentTarget.valueAsNumber)} />
      </div>
      <div className="timeline-axis" aria-hidden="true">
        {months.map(({ date }, month) => {
          const first = month === 0;
          const year = date.getUTCFullYear();
          const end = month === last;
          const major = first || end || date.getUTCMonth() === 0;
          return <span className={`timeline-tick${major ? " major" : ""}`} key={date.getTime()}
            style={{ left: `${x(month)}%` }}>
            {major && <span className={[
              "timeline-tick-label",
              first ? "first" : end ? "last" : "year",
              !first && !end && year === 2023 ? "mobile-year" : "",
            ].join(" ")}>{first ? `≤ ${shortMonth.format(date)}` : end ? shortMonth.format(date) : year}</span>}
          </span>;
        })}
      </div>
    </div>
    <div className="timeline-readout">
      <h3>{label} · {number.format(selected.newlyMet)} newly Met</h3>
      <table aria-label="Strongest outcomes and monthly changes">
        <thead>
          <tr>
            <th scope="col">Type</th>
            {timelineOutcomes.map(outcome => <th scope="col" key={outcome}>{outcomeLabels[outcome]}</th>)}
            <th scope="col" aria-label="Moved to a stronger outcome">Moved</th>
          </tr>
        </thead>
        <tbody>
          {statementTypes.map(kind => <tr key={kind}>
            <th scope="row">{statementLabels[kind]}</th>
            {timelineOutcomes.map(outcome => <td key={outcome} className={outcome === "met" ? "timeline-met-count" : undefined}>
              {number.format(selected.counts[kind][outcome])}
            </td>)}
            <td>{index === 0 ? "—" : number.format(selected.changes[kind])}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <p className="timeline-note muted">Met means a mapped evaluation met its criteria under the reported conditions.
      The last column counts previously covered statements that moved to a stronger outcome that month.</p>
    {(snapshotDates > 0 || missingDates > 0) && <p className="timeline-note muted">
      {snapshotDates > 0 && `${number.format(snapshotDates)} ${snapshotDates === 1 ? "finding uses" : "findings use"} a dated model snapshot. `}
      {missingDates > 0 && `${number.format(missingDates)} ${missingDates === 1 ? "finding without a usable month is" : "findings without a usable month are"} omitted from the timeline.`}
    </p>}
  </section>;
}
