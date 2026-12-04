import type { AssessmentObservation, Dimension } from "./outcome-timeline";

export const kinds = {
  category: "Category",
  work_role: "Work role",
  competency_area: "Competency area",
  task: "Task",
  knowledge: "Knowledge",
  skill: "Skill",
};

type MetadataKind = "opm_code" | "sort";

export function isMetadataKind(kind: string): kind is MetadataKind {
  return kind === "opm_code" || kind === "sort";
}

export const alignmentLabels = { direct: "Direct", partial: "Partial", proxy: "Proxy" };
export const outcomeLabels = { measured: "Measured", met: "Met", "not met": "Not met", mixed: "Mixed" };
export const statementKinds = new Set(["task", "knowledge", "skill"]);
export const groupKinds = new Set(["category", "work_role", "competency_area"]);

export type Node = {
  kind: keyof typeof kinds;
  title?: string;
  text?: string;
  related: string[];
};

export type Model = { name: string; publisher: string; source: string; variants: string[]; hasCard: boolean };
export type Variant = {
  modelId: string;
  name: string;
  format: string;
  quantization?: string | null;
  revision?: string | null;
  source?: string;
};
export type Study = { title: string; publisher: string; authors: string[]; date: string };
export type Citation = Study & { url: string; locator: string; doi?: string };
export type Alignment = { roleId: string; taskId: string; statementId: string; cell: string };
export type Evidence = {
  id: string;
  title: string;
  niceId: string;
  variantId: string;
  alignment: keyof typeof alignmentLabels;
  outcome: keyof typeof outcomeLabels;
  study: number;
  chunk: number;
};
function mappingCounts(records: Evidence[]) {
  const counts = { total: records.length, direct: 0, partial: 0, proxy: 0 };
  for (const record of records) counts[record.alignment]++;
  return counts;
}

export function mappingLabel(counts: ReturnType<typeof mappingCounts>) {
  return `${counts.total.toLocaleString()} ${counts.total === 1 ? "finding" : "findings"} · ` +
    `${counts.direct.toLocaleString()} direct · ${counts.partial.toLocaleString()} partial · ${counts.proxy.toLocaleString()} proxy`;
}

export type FindingAssessment = {
  id: string;
  draft: boolean;
  rubricVersion: string;
  ratings: Record<Dimension, {
    value: string;
    judgeSummary: string;
    findingIds: string[];
    measurement?: { rule: string; metric: string; value: string; excerpt: string };
  }>;
};
export type AssessmentSummary = AssessmentObservation & { assessmentId: string; findingId: string };

export type Finding = Pick<Evidence, "id" | "title" | "niceId" | "variantId" | "alignment" | "outcome"> & {
  niceVersion: string;
  citation: Citation;
  method: string;
  criteria: string;
  result: string;
  constraints: Record<string, string>;
  limitations: string;
  mappingRationale: string;
  assessments?: FindingAssessment[];
};
export type ModelCard = { url: string; summary: string };

type CatalogIndex = {
  version: string;
  niceSource: string;
  workbookSource: string;
  nodes: Record<string, Omit<Node, "kind"> & { kind: Node["kind"] | MetadataKind }>;
  models: Record<string, Model>;
  variants: Record<string, Variant>;
  studies: (Study & { id: string })[];
  alignments: Alignment[];
  evidence: Evidence[];
  assessments?: AssessmentSummary[];
  chunks: string[];
};

function groupBy<T>(items: Iterable<T>, key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const group = groups.get(id) ?? [];
    group.push(item);
    groups.set(id, group);
  }
  return groups;
}

export function nodeLabel(id: string, node: Node) {
  return node.title || node.text || id;
}

export function variantLabel(variant: Variant, model: Model) {
  const suffix = variant.name.slice(model.name.length);
  const startsWithFamily = variant.name.toLowerCase().startsWith(model.name.toLowerCase()) &&
    (!suffix || /^[\s·(]/.test(suffix));
  return startsWithFamily ? variant.name : `${model.name} · ${variant.name}`;
}

export function matches(searchable: string, query: string) {
  return query.toLowerCase().trim().split(/\s+/).every(term => searchable.includes(term));
}

async function fetchAsset<T>(filename: string): Promise<T> {
  const url = new URL(`catalog/${filename}`, new URL(import.meta.env.BASE_URL, window.location.href));
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Catalog file unavailable (${response.status}).`);
  return response.json();
}

export async function loadCatalog() {
  const raw = await fetchAsset<CatalogIndex>("index.json");
  const nodes = new Map<string, Node>();
  const legacyNiceLinks = new Map<string, string>();
  for (const [id, node] of Object.entries(raw.nodes)) {
    if (isMetadataKind(node.kind)) {
      const targetId = node.related.find(relatedId => {
        const target = raw.nodes[relatedId];
        return target && !isMetadataKind(target.kind);
      });
      if (targetId) legacyNiceLinks.set(id, targetId);
      continue;
    }
    nodes.set(id, {
      ...node,
      kind: node.kind,
      related: node.related.filter(relatedId => !isMetadataKind(raw.nodes[relatedId]?.kind)),
    });
  }
  const models = new Map(Object.entries(raw.models));
  const variants = new Map(Object.entries(raw.variants));
  const records = new Map(raw.evidence.map(record => [record.id, record]));
  const assessments = raw.assessments ?? [];
  const assessmentsByFinding = groupBy(assessments, assessment => assessment.findingId);
  const byStatement = groupBy(raw.evidence, record => record.niceId);
  const byVariant = groupBy(raw.evidence, record => record.variantId);
  const byTaskAlignment = groupBy(raw.alignments, record => record.taskId);
  const byStatementAlignment = groupBy(raw.alignments, record => record.statementId);

  function relatedEvidence(id: string): Evidence[] {
    const node = nodes.get(id);
    if (!node) return [];
    if (!groupKinds.has(node.kind)) return byStatement.get(id) ?? [];
    const related = node.related.flatMap(relatedId =>
      node.kind === "category" && nodes.get(relatedId)?.kind === "work_role"
        ? relatedEvidence(relatedId)
        : byStatement.get(relatedId) ?? [],
    );
    return [...new Set(related)];
  }

  const nodeCounts = new Map([...nodes.keys()].map(id => [id, mappingCounts(relatedEvidence(id))]));
  const variantCounts = new Map([...variants.keys()].map(id => [id, mappingCounts(byVariant.get(id) ?? [])]));
  const modelCounts = new Map([...models].map(([id, model]) =>
    [id, mappingCounts(model.variants.flatMap(key => byVariant.get(key) ?? []))],
  ));
  const coverageByKind = {
    task: { covered: 0, total: 0 },
    knowledge: { covered: 0, total: 0 },
    skill: { covered: 0, total: 0 },
  };
  let uncovered = 0;
  let proxyOnly = 0;
  for (const [id, node] of nodes) {
    if (node.kind !== "task" && node.kind !== "knowledge" && node.kind !== "skill") continue;
    const coverage = coverageByKind[node.kind];
    coverage.total++;
    const counts = nodeCounts.get(id)!;
    if (!counts.total) uncovered++;
    else {
      coverage.covered++;
      if (counts.proxy === counts.total) proxyOnly++;
    }
  }
  const evidenceTerms = new Map(raw.evidence.map(record => {
    const variant = variants.get(record.variantId)!;
    const model = models.get(variant.modelId)!;
    const node = nodes.get(record.niceId)!;
    const study = raw.studies[record.study];
    return [record.id, [record.id, record.title, record.niceId, node.title, node.text, record.variantId, variant.name,
      variant.revision, variant.quantization, model.name, model.publisher, study.title, study.publisher,
      study.date, ...study.authors].join(" ").toLowerCase()];
  }));

  const findingChunks = new Map<number, Promise<Record<string, Finding>>>();
  let cards: Promise<Record<string, ModelCard>> | undefined;

  async function loadFinding(record: Evidence) {
    if (!findingChunks.has(record.chunk)) {
      findingChunks.set(record.chunk, fetchAsset<Record<string, Finding>>(raw.chunks[record.chunk]).catch(error => {
        findingChunks.delete(record.chunk);
        throw error;
      }));
    }
    const findings = await findingChunks.get(record.chunk)!;
    if (!Object.hasOwn(findings, record.id)) throw new Error("This finding is missing from the published data.");
    return findings[record.id];
  }

  async function loadCard(id: string) {
    cards ??= fetchAsset<Record<string, ModelCard>>("model-cards.json").catch(error => {
      cards = undefined;
      throw error;
    });
    return (await cards)[id];
  }

  return {
    version: raw.version, niceSource: raw.niceSource, workbookSource: raw.workbookSource, studies: raw.studies,
    assessments, assessmentsByFinding,
    nodes, legacyNiceLinks, models, variants, records, byStatement, byVariant, byTaskAlignment, byStatementAlignment,
    relatedEvidence, coverageByKind, uncovered, proxyOnly, nodeCounts, modelCounts, variantCounts, evidenceTerms, loadFinding, loadCard,
  };
}

export type Catalog = Awaited<ReturnType<typeof loadCatalog>>;
