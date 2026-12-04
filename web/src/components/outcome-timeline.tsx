import { useEffect, useRef } from "react";
import type { Catalog } from "../catalog";
import { renderOutcomeTimeline } from "../outcome-timeline";
import "../outcome-timeline.css";

function* observations(catalog: Catalog) {
  for (const finding of catalog.records.values()) {
    const kind = catalog.nodes.get(finding.niceId)?.kind;
    if (kind !== "task" && kind !== "knowledge" && kind !== "skill") continue;
    yield {
      id: finding.niceId,
      kind,
      outcome: finding.outcome,
      publicationDate: catalog.studies[finding.study].date,
      revision: catalog.variants.get(finding.variantId)?.revision,
    };
  }
}

export function OutcomeTimeline({ catalog }: { catalog: Catalog }) {
  const container = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!container.current) return;
    const { task, knowledge, skill } = catalog.coverageByKind;
    renderOutcomeTimeline(container.current, observations(catalog), {
      task: task.total, knowledge: knowledge.total, skill: skill.total,
    });
  }, [catalog]);

  return <section ref={container} />;
}
