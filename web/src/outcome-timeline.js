// @ts-check

export const statementTypes = /** @type {const} */ (["task", "knowledge", "skill"]);
export const statementLabels = { task: "Tasks", knowledge: "Knowledge", skill: "Skills" };
export const assessmentRatings = {
  fit: ["Proxy", "Partial", "Full"],
  performance: ["Insufficient", "Scored", "Inconclusive", "Unsatisfactory", "Satisfactory"],
  proficiency: ["Unrated", "Developing", "Proficient", "Advanced"],
};
export const assessmentDimensions = /** @type {const} */ (["fit", "performance", "proficiency"]);
export const assessmentLabels = { fit: "Fit", performance: "Performance", proficiency: "Proficiency" };
const milestones = {
  fit: "Full fit",
  performance: "Full fit + Satisfactory",
  proficiency: "Has a proficiency grade",
};
const colors = {
  fit: ["proxy", "partial", "full"],
  performance: ["insufficient", "scored", "inconclusive", "unsatisfactory", "satisfactory"],
  proficiency: ["unrated", "developing", "proficient", "advanced"],
};
const number = new Intl.NumberFormat();
const shortMonth = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
const fullMonth = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });

/** @typedef {typeof statementTypes[number]} StatementType */
/** @typedef {typeof assessmentDimensions[number]} Dimension */
/** @typedef {{ id: string, kind: StatementType, date: string | null, dateSource: "publication" | "snapshot" | "undated" | "after-cutoff", draft: boolean, fit: string, performance: string, proficiency: string }} AssessmentObservation */
/** @typedef {Record<StatementType, { covered: number, total: number }>} StatementCoverage */

/**
 * @param {ReadonlyArray<Pick<AssessmentObservation, Dimension>> | undefined} observations
 * @param {Partial<Record<Dimension,string>>} minimums
 */
export function matchesAssessment(observations, minimums) {
  const selected = assessmentDimensions.filter(dimension => minimums[dimension]);
  if (selected.length === 0) return true;
  return observations?.some(observation => selected.every(dimension => {
    const ratings = assessmentRatings[dimension];
    const minimum = ratings.indexOf(minimums[dimension] ?? "");
    return minimum >= 0 && ratings.indexOf(observation[dimension]) >= minimum;
  })) ?? false;
}

/** @param {Dimension} dimension */
function emptyCounts(dimension) {
  const length = assessmentRatings[dimension].length;
  return { task: Array(length).fill(0), knowledge: Array(length).fill(0), skill: Array(length).fill(0) };
}

/** @param {Iterable<AssessmentObservation>} observations */
function coverageTimeline(observations, asOf = new Date()) {
  const cutoff = asOf.toISOString().slice(0, 10);
  const end = asOf.getUTCFullYear() * 12 + asOf.getUTCMonth();
  const first = end - 35;
  let latest = first;
  let missingDates = 0;
  let afterCutoff = 0;
  let snapshotDates = 0;
  let hasDrafts = false;
  /** @type {Map<number, AssessmentObservation[]>} */
  const events = new Map();
  for (const observation of observations) {
    if (observation.dateSource === "after-cutoff" || (observation.date && observation.date > cutoff)) {
      afterCutoff++;
      continue;
    }
    if (!observation.date) {
      missingDates++;
      continue;
    }
    if (observation.dateSource === "snapshot") snapshotDates++;
    if (observation.draft) hasDrafts = true;
    const [year, month] = observation.date.split("-").map(Number);
    const bucket = Math.max(first, year * 12 + month - 1);
    latest = Math.max(latest, bucket);
    const entries = events.get(bucket) ?? [];
    entries.push(observation);
    events.set(bucket, entries);
  }

  const best = { fit: new Map(), performance: new Map(), proficiency: new Map() };
  const cumulative = {
    fit: emptyCounts("fit"), performance: emptyCounts("performance"), proficiency: emptyCounts("proficiency"),
  };
  const reached = { fit: new Set(), performance: new Set(), proficiency: new Set() };
  const months = [];
  for (let month = first; month <= end && events.size; month++) {
    for (const observation of events.get(month) ?? []) {
      const { id, kind, fit, performance, proficiency } = observation;
      if (fit === "Full") {
        reached.fit.add(id);
        if (performance === "Satisfactory") reached.performance.add(id);
      }
      if (proficiency !== "Unrated") reached.proficiency.add(id);
      for (const dimension of assessmentDimensions) {
        const rank = assessmentRatings[dimension].indexOf(observation[dimension]);
        const previous = best[dimension].get(id) ?? -1;
        if (rank <= previous) continue;
        if (previous >= 0) cumulative[dimension][kind][previous]--;
        cumulative[dimension][kind][rank]++;
        best[dimension].set(id, rank);
      }
    }
    months.push({
      date: new Date(Date.UTC(Math.floor(month / 12), month % 12, 1)),
      counts: structuredClone(cumulative),
      milestones: { fit: reached.fit.size, performance: reached.performance.size, proficiency: reached.proficiency.size },
    });
  }
  return { months, initialIndex: latest - first, missingDates, afterCutoff, snapshotDates, hasDrafts };
}

/** @param {StatementCoverage} coverage */
function breakdown(coverage) {
  return `<details class="timeline-breakdown">
    <summary>Breakdown by statement type</summary>
    <table aria-label="Statement coverage and ratings by type">
      <thead><tr><th scope="col">Rating</th>${statementTypes.map(kind => `<th scope="col">${statementLabels[kind]}</th>`).join("")}</tr></thead>
      <tbody><tr><th scope="row">With published evidence</th>${statementTypes.map(kind =>
        `<td>${number.format(coverage[kind].covered)} / ${number.format(coverage[kind].total)}</td>`).join("")}</tr></tbody>
    </table>
  </details>`;
}

/**
 * @param {HTMLElement} container
 * @param {Iterable<AssessmentObservation>} observations
 * @param {StatementCoverage} coverage
 */
export function renderOutcomeTimeline(container, observations, coverage) {
  const { months, initialIndex, missingDates, afterCutoff, snapshotDates, hasDrafts } = coverageTimeline(observations);
  const heading = '<h2 id="timeline-title">NICE evaluation outcomes over time</h2>';
  container.setAttribute("aria-labelledby", "timeline-title");
  container.className = "outcome-timeline";
  const omissions = [
    snapshotDates ? `${number.format(snapshotDates)} ${snapshotDates === 1 ? "assessment uses" : "assessments use"} a dated model snapshot.` : "",
    missingDates ? `${number.format(missingDates)} ${missingDates === 1 ? "assessment has" : "assessments have"} no usable evidence month.` : "",
    afterCutoff ? `${number.format(afterCutoff)} ${afterCutoff === 1 ? "assessment falls" : "assessments fall"} after an evidence cutoff or the current date.` : "",
  ].filter(Boolean).join(" ");
  if (!months.length) {
    container.innerHTML = `${heading}<p class="timeline-note">No assessments have a usable evidence month.</p>
      ${omissions ? `<p class="timeline-note">${omissions}</p>` : ""}${breakdown(coverage)}`;
    return;
  }

  const last = months.length - 1;
  const total = statementTypes.reduce((sum, kind) => sum + coverage[kind].total, 0);
  const max = Math.max(2, 2 * Math.ceil(Math.max(...Object.values(months[last].milestones)) / 2));
  /** @param {number} index */
  const x = index => 100 * (index + .5) / months.length;
  /** @param {number} value */
  const y = value => 100 * (1 - value / max);
  const paths = assessmentDimensions.map(dimension => {
    const path = months.map(({ milestones: counts }, i) =>
      i ? `H${x(i)} V${y(counts[dimension])}` : `M0 ${y(counts[dimension])}`
    ).join(" ");
    return `<path class="timeline-${dimension}" d="${path} H100"/>`;
  }).join("");
  const ticks = months.map(({ date }, index) => {
    const first = index === 0;
    const end = index === last;
    const major = first || end || (date.getUTCMonth() === 0 && index > 3 && index < last - 3);
    return `<i class="timeline-tick${first ? " first" : ""}${end ? " last" : ""}" style="left:${x(index)}%">${major
      ? `<span>${first ? "≤ " + shortMonth.format(date) : end ? shortMonth.format(date) : date.getUTCFullYear()}</span>` : ""}</i>`;
  }).join("");

  container.innerHTML = `<div class="timeline-heading">
      <div>${heading}<p class="timeline-note">${hasDrafts ? "Includes draft assessments · " : ""}Cumulative statements</p></div>
      <div class="timeline-month">
        <label for="timeline-month-slider">Evidence month</label>
        <output for="timeline-month-slider"></output>
        <input id="timeline-month-slider" type="range" min="0" max="${last}" step="1" aria-label="Select evidence month">
      </div>
    </div>
    <ul class="timeline-line-legend" aria-label="Cumulative milestones">${assessmentDimensions.map(dimension =>
      `<li><i class="timeline-${dimension}" aria-hidden="true"></i>${milestones[dimension]} <strong></strong></li>`).join("")}</ul>
    <div class="timeline-plot" role="img">
      <div aria-hidden="true">${[max, max / 2, 0].map(value =>
        `<div class="timeline-gridline" style="top:${y(value)}%"><span>${number.format(value)}</span></div>`).join("")}</div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
      <i class="timeline-guide" aria-hidden="true"></i>
      <div aria-hidden="true">${assessmentDimensions.map(dimension => `<i class="timeline-marker timeline-${dimension}"></i>`).join("")}</div>
    </div>
    <div class="timeline-axis" aria-hidden="true">${ticks}</div>
    <div class="timeline-readout">
      <div class="timeline-heading"><h3>Ratings at the selected month</h3><span>One rating per statement per row</span></div>
      <div class="timeline-scale" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></div>
      <div class="timeline-ratings"></div>
      <p class="timeline-note timeline-undated"><i aria-hidden="true"></i> <span></span></p>
    </div>
    ${breakdown(coverage)}
    <p class="timeline-note">Scored records report performance on the study’s scale. Satisfactory requires an applicable decision rule. Milestones can overlap.</p>
    <p class="timeline-note">Full fit + Satisfactory requires both ratings on the same evaluation.</p>
    ${omissions ? `<p class="timeline-note">${omissions}</p>` : ""}`;

  const plot = /** @type {HTMLElement} */ (container.querySelector(".timeline-plot"));
  const slider = /** @type {HTMLInputElement} */ (container.querySelector(".timeline-month input"));
  const output = /** @type {HTMLOutputElement} */ (container.querySelector(".timeline-month output"));
  const legendCounts = container.querySelectorAll(".timeline-line-legend strong");
  const markers = /** @type {NodeListOf<HTMLElement>} */ (plot.querySelectorAll(".timeline-marker"));
  const ratingRows = /** @type {HTMLElement} */ (container.querySelector(".timeline-ratings"));
  const undated = /** @type {HTMLElement} */ (container.querySelector(".timeline-undated span"));
  const table = /** @type {HTMLTableElement} */ (container.querySelector(".timeline-breakdown table"));
  const parts = table.createTBody();
  let selected = -1;

  /** @param {number} index */
  function selectMonth(index) {
    if (index === selected) return;
    selected = index;
    const month = months[index];
    const label = `${index === 0 ? "Through " : ""}${fullMonth.format(month.date)}`;
    slider.valueAsNumber = index;
    slider.setAttribute("aria-valuetext", label);
    output.value = label;
    plot.style.setProperty("--timeline-month", `${x(index)}%`);
    assessmentDimensions.forEach((dimension, position) => {
      const count = month.milestones[dimension];
      legendCounts[position].textContent = number.format(count);
      markers[position].style.top = `${y(count)}%`;
    });
    plot.setAttribute("aria-label", `Cumulative milestones for ${label}. ${assessmentDimensions
      .map(dimension => `${milestones[dimension]}: ${number.format(month.milestones[dimension])}`).join(". ")}.`);

    const evaluated = statementTypes.reduce((sum, kind) => sum + month.counts.fit[kind].reduce((a, b) => a + b, 0), 0);
    undated.textContent = `${number.format(total - evaluated)} of ${number.format(total)} statements had no dated rating by this month.`;
    ratingRows.innerHTML = assessmentDimensions.map(dimension => {
      const categories = assessmentRatings[dimension].map((rating, i) => ({
        rating,
        color: colors[dimension][i],
        count: statementTypes.reduce((sum, kind) => sum + month.counts[dimension][kind][i], 0),
      })).reverse();
      const summary = categories.map(({ rating, count }) => `${rating}: ${number.format(count)}`).join(". ");
      return `<div class="timeline-rating">
        <h4>${assessmentLabels[dimension]}</h4>
        <div class="timeline-bar" role="img" aria-label="${assessmentLabels[dimension]}. ${summary}. Without dated rating: ${number.format(total - evaluated)}.">
          ${categories.map(({ color, count }) => `<i class="${color}" style="width:${100 * count / (total || 1)}%" aria-hidden="true"></i>`).join("")}
        </div>
        <ul class="timeline-counts" aria-label="${assessmentLabels[dimension]} counts">${categories.map(({ rating, color, count }) =>
          `<li><i class="${color}" aria-hidden="true"></i>${rating} <strong>${number.format(count)}</strong></li>`).join("")}</ul>
      </div>`;
    }).join("");
    parts.innerHTML = assessmentDimensions.map(dimension => `<tr class="timeline-dimension"><th colspan="4">${assessmentLabels[dimension]}</th></tr>
      ${assessmentRatings[dimension].map((rating, i) => ({ rating, i })).reverse().map(({ rating, i }) => `<tr>
        <th scope="row">${rating}</th>${statementTypes.map(kind => `<td>${number.format(month.counts[dimension][kind][i])}</td>`).join("")}</tr>`).join("")}`).join("");
  }

  /** @param {PointerEvent} event */
  function selectAtPointer(event) {
    const { left, width } = plot.getBoundingClientRect();
    const index = Math.floor((event.clientX - left) * months.length / width);
    selectMonth(Math.max(0, Math.min(last, index)));
  }

  slider.addEventListener("input", () => selectMonth(slider.valueAsNumber));
  plot.addEventListener("pointerdown", selectAtPointer);
  plot.addEventListener("pointermove", event => { if (event.pointerType === "mouse") selectAtPointer(event); });
  selectMonth(initialIndex);
}
