import type { Catalog, Evidence } from "./catalog";

export const statementTypes = ["task", "knowledge", "skill"] as const;
export const statementLabels = { task: "Tasks", knowledge: "Knowledge", skill: "Skills" };
export const timelineOutcomes = ["measured", "not met", "mixed", "met"] as const;

type StatementType = typeof statementTypes[number];
type Outcome = Evidence["outcome"];
type OutcomeCounts = Record<Outcome, number>;
type Observation = { kind: StatementType; outcome: Outcome };
const outcomeRank: Record<Outcome, number> = { measured: 0, "not met": 1, mixed: 2, met: 3 };
const baseline = 2020 * 12;

function dateMonth(value: string | null | undefined) {
  const match = value?.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/);
  if (!match) return undefined;
  const [, year, month, day] = match;
  if (day && new Date(`${value}T00:00:00Z`).getUTCDate() !== Number(day)) return undefined;
  return Number(year) * 12 + Number(month) - 1;
}

export function coverageTimeline(catalog: Catalog, asOf = new Date()) {
  const cutoff = asOf.toISOString().slice(0, 10);
  const events = new Map<number, Map<string, Observation>>();
  let lastMonth = baseline;
  let snapshotDates = 0;
  let missingDates = 0;

  for (const finding of catalog.records.values()) {
    const kind = catalog.nodes.get(finding.niceId)?.kind;
    if (kind !== "task" && kind !== "knowledge" && kind !== "skill") continue;
    const studyDate = catalog.studies[finding.study].date;
    const publicationMonth = dateMonth(studyDate);
    const snapshotDate = catalog.variants.get(finding.variantId)?.revision?.match(/(?:^|-)(\d{4}-\d{2}-\d{2})$/)?.[1];
    const date = publicationMonth === undefined ? snapshotDate : studyDate;
    const month = publicationMonth ?? dateMonth(snapshotDate);
    if (date === undefined || month === undefined) {
      missingDates++;
      continue;
    }
    if (date > cutoff) continue;
    if (publicationMonth === undefined) snapshotDates++;

    const bucket = Math.max(baseline, month);
    lastMonth = Math.max(lastMonth, bucket);
    const findings = events.get(bucket) ?? new Map<string, Observation>();
    const existing = findings.get(finding.niceId);
    if (!existing || outcomeRank[finding.outcome] > outcomeRank[existing.outcome]) {
      findings.set(finding.niceId, { kind, outcome: finding.outcome });
    }
    events.set(bucket, findings);
  }

  const best = new Map<string, Outcome>();
  const emptyCounts = (): OutcomeCounts => ({ measured: 0, "not met": 0, mixed: 0, met: 0 });
  const cumulative = { task: emptyCounts(), knowledge: emptyCounts(), skill: emptyCounts() };
  const months = [];
  for (let month = baseline; month <= lastMonth && events.size > 0; month++) {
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

  return { months, snapshotDates, missingDates };
}
