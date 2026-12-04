// @ts-check

export const statementTypes = /** @type {const} */ (["task", "knowledge", "skill"]);
export const statementLabels = { task: "Tasks", knowledge: "Knowledge", skill: "Skills" };
const outcomes = /** @type {const} */ (["measured", "not met", "mixed", "met"]);
const outcomeLabels = { measured: "Measured", "not met": "Not met", mixed: "Mixed", met: "Met" };
const outcomeClass = { measured: "measured", "not met": "not-met", mixed: "mixed", met: "met" };
const outcomeRank = { measured: 0, "not met": 1, mixed: 2, met: 3 };
const windowMonths = 36;

const number = new Intl.NumberFormat();
const shortMonth = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
const fullMonth = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });

/** @typedef {typeof statementTypes[number]} StatementType */
/** @typedef {typeof outcomes[number]} Outcome */
/** @typedef {{ id: string, kind: StatementType, outcome: Outcome, publicationDate?: string | null, revision?: string | null }} Observation */

/** @param {string | null | undefined} value */
function dateMonth(value) {
  const match = value?.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/);
  if (!match) return undefined;
  const [, year, month, day] = match;
  if (day && new Date(`${value}T00:00:00Z`).getUTCDate() !== Number(day)) return undefined;
  return Number(year) * 12 + Number(month) - 1;
}

/** @param {Iterable<Observation>} observations */
function coverageTimeline(observations, asOf = new Date()) {
  const cutoff = asOf.toISOString().slice(0, 10);
  const endMonth = asOf.getUTCFullYear() * 12 + asOf.getUTCMonth();
  const firstMonth = endMonth - windowMonths + 1;
  /** @type {Map<number, Map<string, Observation>>} */
  const events = new Map();
  let latestObservation = firstMonth;
  let snapshotDates = 0;
  let missingDates = 0;

  for (const observation of observations) {
    const { id, outcome, publicationDate, revision } = observation;
    const publicationMonth = dateMonth(publicationDate);
    const snapshotDate = revision?.match(/(?:^|-)(\d{4}-\d{2}-\d{2})$/)?.[1];
    const date = publicationMonth === undefined ? snapshotDate : publicationDate;
    const month = publicationMonth ?? dateMonth(snapshotDate);
    if (!date || month === undefined) {
      missingDates++;
      continue;
    }
    if (date > cutoff) continue;
    if (publicationMonth === undefined) snapshotDates++;

    const bucket = Math.max(firstMonth, month);
    latestObservation = Math.max(latestObservation, bucket);
    /** @type {Map<string, Observation>} */
    const findings = events.get(bucket) ?? new Map();
    const existing = findings.get(id);
    if (!existing || outcomeRank[outcome] > outcomeRank[existing.outcome]) {
      findings.set(id, observation);
    }
    events.set(bucket, findings);
  }

  /** @type {Map<string, Outcome>} */
  const best = new Map();
  const emptyCounts = () => ({ measured: 0, "not met": 0, mixed: 0, met: 0 });
  const cumulative = { task: emptyCounts(), knowledge: emptyCounts(), skill: emptyCounts() };
  const months = [];
  for (let month = firstMonth; month <= endMonth && events.size > 0; month++) {
    const changes = { task: 0, knowledge: 0, skill: 0 };
    let newlyMet = 0;
    for (const [id, { kind, outcome }] of events.get(month) ?? []) {
      const previous = best.get(id);
      if (previous !== undefined) {
        if (outcomeRank[previous] >= outcomeRank[outcome]) continue;
        cumulative[kind][previous]--;
        changes[kind]++;
      }
      cumulative[kind][outcome]++;
      if (outcome === "met") newlyMet++;
      best.set(id, outcome);
    }
    months.push({
      date: new Date(Date.UTC(Math.floor(month / 12), month % 12)),
      counts: { task: { ...cumulative.task }, knowledge: { ...cumulative.knowledge }, skill: { ...cumulative.skill } },
      changes,
      newlyMet,
      met: cumulative.task.met + cumulative.knowledge.met + cumulative.skill.met,
    });
  }

  return { months, initialIndex: latestObservation - firstMonth, snapshotDates, missingDates };
}

/** @param {number[]} ticks */
function gridlines(ticks, unit = "") {
  return ticks.map((tick, index) => `<div class="timeline-gridline" style="top: ${100 * index / (ticks.length - 1)}%">
    <span>${number.format(tick)}${unit}</span>
  </div>`).join("");
}

/**
 * @param {HTMLElement} container
 * @param {Iterable<Observation>} observations
 * @param {Record<StatementType, number>} totals
 */
export function renderOutcomeTimeline(container, observations, totals) {
  const { months, initialIndex, snapshotDates, missingDates } = coverageTimeline(observations);
  const title = '<h2 id="timeline-title">NICE evaluation outcomes over time</h2>';
  container.setAttribute("aria-labelledby", "timeline-title");
  container.className = months.length ? "outcome-timeline" : "timeline-empty";
  if (!months.length) {
    container.innerHTML = `${title}<p class="muted">No findings have a usable publication month or a dated model snapshot.</p>`;
    return;
  }

  const last = months.length - 1;
  const total = statementTypes.reduce((sum, kind) => sum + totals[kind], 0);
  /** @param {number} index */
  const x = index => 100 * (index + .5) / months.length;
  const maxMet = Math.max(2, 2 * Math.ceil(months[last].met / 2));
  /** @param {number} met */
  const y = met => 100 * (1 - met / maxMet);
  const metPath = months.map(({ met }, index) => index
    ? `H${x(index)} V${y(met)}`
    : `M0 ${y(met)}`).join(" ") + " H100";
  const middle = months[Math.floor(last / 2)].date;
  const mobileYear = middle.getUTCFullYear() + Number(middle.getUTCMonth() >= 6);
  const ticks = months.map(({ date }, index) => {
    const year = date.getUTCFullYear();
    const first = index === 0;
    const end = index === last;
    const major = first || end || date.getUTCMonth() === 0;
    const label = first ? `≤ ${shortMonth.format(date)}` : end ? shortMonth.format(date) : year;
    const labelClass = first ? "first" : end ? "last" : year === mobileYear ? "year mobile-year" : "year";
    return `<span class="timeline-tick${major ? " major" : ""}" style="left: ${x(index)}%">
      ${major ? `<span class="timeline-tick-label ${labelClass}">${label}</span>` : ""}
    </span>`;
  }).join("");
  const legend = outcomes.map(outcome => `<li><i class="timeline-swatch ${outcomeClass[outcome]}" aria-hidden="true"></i>
    ${outcomeLabels[outcome]}</li>`).join("");
  const stacks = statementTypes.map(kind => `<div>
    <h3>${statementLabels[kind]}</h3>
    <div class="timeline-plot" aria-hidden="true">
      ${gridlines([100, 50, 0], "%")}
      <div class="timeline-stacks">${months.map(({ counts }) => `<div class="timeline-stack">
        ${outcomes.filter(outcome => counts[kind][outcome] > 0).map(outcome =>
          `<i class="${outcomeClass[outcome]}" style="height: ${100 * counts[kind][outcome] / totals[kind]}%"></i>`).join("")}
      </div>`).join("")}</div>
      <i class="timeline-guide"></i>
    </div>
  </div>`).join("");

  container.innerHTML = `${title}
    <div class="timeline-frame">
      <div class="timeline-plots">
        <div class="timeline-heading">
          <h3>Statements with a Met result</h3>
          <span class="muted"></span>
        </div>
        <div class="timeline-plot timeline-met-plot" aria-hidden="true">
          ${gridlines([maxMet, maxMet / 2, 0])}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${metPath}"/></svg>
          <i class="timeline-guide"></i>
          <i class="timeline-marker"></i>
        </div>
        <div class="timeline-heading">
          <h3>Strongest outcome by statement type</h3>
          <span class="muted">Share of all statements</span>
        </div>
        <ul class="timeline-legend">${legend}</ul>
        ${stacks}
        <input class="timeline-slider" type="range" min="0" max="${last}" aria-label="Select publication month">
      </div>
      <div class="timeline-axis" aria-hidden="true">${ticks}</div>
    </div>
    <div class="timeline-readout">
      <h3></h3>
      <table aria-label="Strongest outcomes and monthly changes">
        <thead><tr>
          <th scope="col">Type</th>
          ${outcomes.map(outcome => `<th scope="col">${outcomeLabels[outcome]}</th>`).join("")}
          <th scope="col" aria-label="Moved to a stronger outcome">Moved</th>
        </tr></thead>
        <tbody></tbody>
      </table>
    </div>
    <p class="timeline-note muted">Met means a mapped evaluation met its criteria under the reported conditions.
      The last column counts previously covered statements that moved to a stronger outcome that month.</p>
    ${snapshotDates || missingDates ? `<p class="timeline-note muted">
      ${snapshotDates ? `${number.format(snapshotDates)} ${snapshotDates === 1 ? "finding uses" : "findings use"} a dated model snapshot. ` : ""}
      ${missingDates ? `${number.format(missingDates)} ${missingDates === 1
        ? "finding without a usable month is" : "findings without a usable month are"} omitted from the timeline.` : ""}
    </p>` : ""}`;

  const plots = /** @type {HTMLElement} */ (container.querySelector(".timeline-plots"));
  const metCount = /** @type {HTMLElement} */ (plots.querySelector(".timeline-heading .muted"));
  const marker = /** @type {HTMLElement} */ (plots.querySelector(".timeline-marker"));
  const slider = /** @type {HTMLInputElement} */ (plots.querySelector(".timeline-slider"));
  const readout = /** @type {HTMLElement} */ (container.querySelector(".timeline-readout h3"));
  const rows = /** @type {HTMLTableSectionElement} */ (container.querySelector(".timeline-readout tbody"));

  /** @param {number} index */
  function selectMonth(index) {
    const { date, met, counts, changes, newlyMet } = months[index];
    const label = `${index === 0 ? "Through " : ""}${fullMonth.format(date)}`;
    slider.valueAsNumber = index;
    slider.setAttribute("aria-valuetext", label);
    plots.style.setProperty("--timeline-month", `${x(index)}%`);
    marker.style.top = `${y(met)}%`;
    metCount.textContent = `${number.format(met)} of ${number.format(total)}`;
    readout.textContent = `${label} · ${number.format(newlyMet)} newly Met`;
    rows.innerHTML = statementTypes.map(kind => `<tr><th scope="row">${statementLabels[kind]}</th>
      ${outcomes.map(outcome => `<td${outcome === "met" ? ' class="timeline-met-count"' : ""}>${number.format(counts[kind][outcome])}</td>`).join("")}
      <td>${index === 0 ? "—" : number.format(changes[kind])}</td></tr>`).join("");
  }

  /** @param {PointerEvent} event */
  function selectAtPointer(event) {
    const { left, width } = plots.getBoundingClientRect();
    const index = Math.floor((event.clientX - left) * months.length / width);
    selectMonth(Math.max(0, Math.min(last, index)));
  }

  slider.addEventListener("input", () => selectMonth(slider.valueAsNumber));
  plots.addEventListener("pointerdown", selectAtPointer);
  plots.addEventListener("pointermove", event => { if (event.pointerType === "mouse") selectAtPointer(event); });
  selectMonth(initialIndex);
}
