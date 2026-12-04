import { useEffect, useRef } from "react";
import type { Catalog } from "../catalog";
import { renderOutcomeTimeline } from "../outcome-timeline";
import "../outcome-timeline.css";

export function OutcomeTimeline({ catalog }: { catalog: Catalog }) {
  const container = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!container.current) return;
    renderOutcomeTimeline(container.current, catalog.assessments, catalog.coverageByKind);
  }, [catalog]);

  return <section ref={container} />;
}
