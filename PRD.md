# nice_ai product requirements

This document is the source of truth for nice_ai's features and non-functional
requirements. Coding agents use it to implement the project owner's requests,
identify unfinished work, and check for regressions. A behavior becomes a
requirement when it is written here.

## Product purpose and scope

nice_ai is a public catalog of AI model evaluations mapped to the NIST NICE
Framework. A reader can start with a cybersecurity Task, Knowledge, or Skill
statement or an exact model variant and reach the same cited finding. A finding
helps the reader understand what was observed, under which conditions, and how
closely the evaluation addresses the statement.

The baseline includes hosted browsing, a standalone offline catalog, static
JSON for scripts and LLMs, and the catalog integrity rules that support those
surfaces. The hosted site is the primary experience and defines the behavior
the standalone catalog follows. The product helps users discover, interpret,
and cite published evidence.

## How to use this PRD

- Give each requirement a stable ID. Preserve the ID when refining the same
  requirement and use a new ID for a distinct requirement.
- Record requested requirements and acceptance criteria here before implementing
  them. Ship the PRD and implementation changes in the same PR.
- **Planned** means the requirement is specified and awaits implementation or
  acceptance verification. **Implemented** means the requirement is in the
  product baseline. If it later fails its criteria, track and fix the regression
  against the same ID. Keep the expected behavior in the PRD.
- Write observable acceptance criteria. Keep engineering choices in the code
  and development workflow in [AGENTS.md](AGENTS.md). Use **Open decisions**
  for behaviors or targets that have yet to be agreed.

## Functional requirements

### FR-001 — Catalog overview

**Status:** Implemented

- The hosted landing page shows counts of findings, distinct studies cited by
  those findings, and distinct evaluated variants. It links to Evidence, NICE
  framework, and Models.
- The overview's statement-type breakdown reports the number of Tasks,
  Knowledge statements, and Skills with a finding and their respective totals
  in the pinned NICE release. A statement contributes once, regardless of how
  many findings it has.

### FR-002 — Monthly evaluation outcomes

**Status:** Implemented

- The hosted and offline overviews show two charts with a shared evidence-month
  control. One chart overlays three cumulative NICE statement counts for
  Full fit, Full fit and Satisfactory on the same evaluation, and any
  Proficiency grade. The other shows one stacked bar for each of Fit,
  Performance, and Proficiency at the selected month. Each bar uses all
  statements as its denominator and identifies those without a dated rating.
- Count a statement once per dimension up to the selected month, regardless of
  how many findings or configurations it has. The strongest available ratings
  follow these orders, from first to last:
  Full, Partial, Proxy for Fit. Satisfactory, Unsatisfactory, Inconclusive,
  Scored, Insufficient for Performance. Advanced, Proficient, Developing, Unrated for
  Proficiency. The chart legend and expandable statement-type table show exact
  counts, including ratings with no visible segment.
- Given at least one usable observation, the hosted and offline overviews show
  36 consecutive calendar months ending in the current UTC month when opened.
  The first bucket includes all usable observations through its month, and the
  latest month with a usable observation is selected initially. If every
  observation predates the window, the first visible month is selected.
- Date milestones to the qualifying evidence. Use a study's publication month
  when available and a dated model snapshot as a fallback. Disclose fallback
  use and omissions for unavailable dates or the evidence cutoff. Exclude future
  observations and show an empty state if no usable assessments exist.
- Label any draft assessments included and explain the combined Fit and
  Performance milestone. Studies' reported outcomes remain available in
  finding details.

### FR-003 — Browse the NICE Framework

**Status:** Implemented

- Search NICE entries by ID or framework text. Filter by component type and
  presence of linked evidence. Browse categories, work roles, competency areas,
  tasks, knowledge, and skills. Keep OPM codes and sort metadata out of hosted
  browsing.
- Show the component's identifier, type, statement text where applicable, and
  the source and version of NICE. Link to its published framework relationships.
  Show workbook task-to-knowledge or skill alignments by work role, with the
  workbook source and cell.
- A statement's evidence list contains findings linked to that statement.
  Categories, work roles, and competency areas show deduplicated findings on
  related statements. Categories include findings reached through their work
  roles. Identify grouped findings as evidence on related statements.
- Show total, Direct, Partial, and Proxy finding counts for browse entries and
  details. Report how many Task, Knowledge, and Skill statements have zero
  findings and how many have only Proxy findings. Zero findings means the
  catalog has no evidence for that entry.

### FR-004 — Browse model families and exact variants

**Status:** Implemented

- Search model and variant names or IDs, publishers, and variant quantization
  or revision. In hosted and offline Models, default to one row per family.
  A family appears when its own metadata or an individual variant matches.
  The family row shows its variant count and links to the family details, which
  list all its variants. Select Exact variants to search and open individual
  configurations directly. Variant labels include the family name once when
  the variant name already begins with it. Keep every existing family, variant,
  and finding link addressable.
- The hosted Has evidence filter applies to the row's family or exact variant.
  When only a variant matches the search in the family view, at least one
  matching variant must have evidence for its family to appear with this filter.
- A family shows its publisher, source, model card when available, links to
  variants, and findings for those variants. A variant shows its parent family,
  publisher, format, quantization, revision, and source. Use the family source
  when the variant has no dedicated source and disclose unknown configuration
  values.
- A variant's findings are scoped to its exact ID. Its details link to the NICE
  statements those findings address. Show total, Direct, Partial, and Proxy
  counts for families and variants.

### FR-005 — Search and filter evaluation evidence

**Status:** Implemented

- Browse all findings in Evidence or within a selected NICE entry, model family,
  or variant. Search finding identifiers and titles, NICE text or IDs, model and
  variant metadata, and study metadata. Combine free-text search with filters
  for statement type and minimum catalog Fit, Performance, and Proficiency on
  the hosted site. One assessment of the finding must meet or exceed every
  selected minimum. In ascending order, Fit uses Proxy, Partial, and Full.
  Performance uses Insufficient, Scored, Inconclusive, Unsatisfactory, and
  Satisfactory. Proficiency uses Unrated, Developing, Proficient, and Advanced.
  “Any rating” leaves the dimension unfiltered. An active minimum requires a
  catalog assessment. Existing hosted links with source-alignment or
  study-outcome filters continue to apply them and allow readers to clear them.
- Show the matching finding count and the number of distinct studies represented
  by the matches. Each result identifies the finding, study, NICE statement,
  exact variant, and its catalog assessment ratings. Identify draft
  assessments and findings without a catalog assessment. The standalone
  offline Evidence view shows the same ratings and applies the same three
  minimum-rating filters.
- Paginate the hosted finding list and support sorting by finding, NICE ID, and
  model variant in the full table. Clearly indicate when no findings match.

### FR-006 — Inspect and cite a finding

**Status:** Implemented

- Show the same finding when reached from its NICE statement, exact variant,
  or standalone link. Link back to both the statement and exact variant.
- Show the observed result, success criteria, evaluation method and conditions,
  limitations, and NICE mapping rationale. Report mapping strength (Direct,
  Partial, or Proxy) independently of the outcome (Met, Not met, Mixed, or
  Measured). Use Measured when the study reports a result without a pass
  threshold.
- Show authors, title, publisher, publication date, source URL, locator within
  the source, and DOI when available.
- In hosted and offline finding details, show each catalog assessment with its
  draft or reviewed status, rubric version, and an assessment summary for
  each of the three ratings. Show the source alignment and study-reported
  outcome separately.

### FR-007 — Preserve browsing context and shared links

**Status:** Implemented

- NICE and Models browse lists paginate matching entries. Search and filter
  changes on those lists start at the first page. An invalid page value opens
  the first page, and a numeric page beyond the results opens the last page.
- A shared hash link opens the specified NICE entry, model family, variant, or
  standalone finding in a fresh tab. Existing hosted hash links without the
  leading slash continue to work. A legacy NICE metadata link resolves to a
  browsable related component when a redirect target is available.
- A valid nested finding opens within its parent even if the active filters
  hide it. Closing it returns to the parent with the filters intact. Closing a
  NICE or Models detail, using Browse all, or navigating back to the browse list
  restores its search, filters, and page.
- When a known nested finding falls outside its parent's unfiltered evidence
  scope or has no valid parent, show a notice and link to the standalone
  finding. For an unknown item, show an unavailable-item notice.

### FR-008 — Browse a standalone offline catalog

**Status:** Implemented

- A single generated HTML file opens directly from disk. The reader can search
  the NICE, Models, and Evidence views, filter the NICE list by type and evidence
  presence, inspect details, and navigate from either a statement or exact
  variant to the same finding and back.
- The offline artifact uses the same validated catalog snapshot as the hosted
  build when generated from the same sources. With the network disabled, the
  finding's details and citation remain readable. Opening an original source
  depends on access to that source.

### FR-009 — Look up and cite evidence programmatically

**Status:** Implemented

- From the hosted site's `llms.txt`, a client can discover the static
  `catalog/v1/manifest.json`. It identifies the schema version, pinned NICE
  release and source, catalog revision, three indexes, and exact-ID lookup
  templates for statements, variants, and findings.
- Statement and variant lookups return their metadata and finding summaries.
  The indexes support local filtering and link to the lookup documents. A
  recognized statement or variant with zero findings returns an empty array.
- Starting from either a statement or variant, a client can resolve its
  finding link to the same full JSON record, including the citation, locator,
  conditions, limitations, and browser link. Links resolve relative to the
  document that contains them.

### FR-010 — Preserve hosted browse presentation

**Status:** Implemented

- Show up to 20 results per page in the hosted NICE and Models lists and in the
  findings table. Show the current and total page counts with Previous and Next
  controls below the results. Disable each control at its corresponding boundary.
- Use the pinned NICE export's entry order for the NICE list. In Models, show
  families in catalog order and exact variants in family and variant catalog
  order. Apply filters without changing these relative orders.
- Default to the source catalog's finding order in Evidence and in a statement
  or variant scope. Family results follow variant order, then finding order
  within each variant. Grouped NICE results follow related entries by
  identifier, following related roles for categories and keeping the first
  occurrence of each finding. Clearing the table sort restores this order.
- With the detail panel closed, use the full results width for the table. The
  columns are Finding, NICE, Model variant, and Catalog assessment, in that
  order. The study title appears below the finding title. With the panel open,
  put the NICE ID and variant below the study title and use two columns,
  Finding and Catalog assessment.
- Above 850 CSS pixels, keep results on the left and the sticky, independently
  scrollable detail panel on the right, with a 1.45-to-1 column ratio. At
  850 CSS pixels and below, stack the detail panel above the results and let
  it scroll with the page. The panel header shows the selected item's title
  and the Close details control.

### FR-011 — Match hosted browsing in the offline catalog

**Status:** Planned

- Use the hosted site as the reference when the two views differ. The offline
  catalog matches the hosted overview and timeline, NICE and model browsing,
  evidence search, filters and sorting, pagination, detail layouts, and
  navigation described in FR-001–FR-007 and FR-010. Both views omit OPM codes
  and sort metadata from NICE browsing.
- With the same catalog snapshot and input, the hosted and offline views show
  the same matching records in the same order, with the same counts, details,
  and layout behavior. Exercise those flows in the generated file with the
  network disabled. Deployment paths and access to external citations follow
  the environment in which each view runs.

### FR-012 — Identify the hosted app and catalog releases

**Status:** Implemented

- The hosted catalog footer shows an App version and a Data version with a
  separate, labeled UTC timestamp for each.
- Each version identifies the most recent first-parent commit affecting its
  source files. Use the commit's UTC date and time as the version number and a
  short commit identifier to distinguish releases within the same second.
- A data-only change advances the data release alone. An app-only change
  advances the app release alone. Rebuilding the same commit and changing only
  documentation preserve both versions and their timestamps.

### FR-013 — Grade catalog findings

**Status:** Implemented

- Catalog curators assign Fit, Performance, and Proficiency to the exact
  variant and tested workflow. Findings retain the study-reported outcome and
  evaluation conditions alongside the catalog assessment.
- A Performance verdict cites the catalog criteria for the measured scope and
  explains the result against them. Use Inconclusive when a decision rule applies
  and the available results leave the verdict unresolved. Apply FR-014 when
  no applicable decision rule exists.
- Proficiency grades cite a calibrated workplace reference or a validated
  acceptance suite with a defined standard for the tested scope. Advanced
  requires corroboration under broader or more demanding conditions. Use
  Unrated when evidence cannot support a grade.
- The initial regrading covers every finding in the source catalog, including
  findings that previously had no assessment. Unreviewed results are draft,
  and each assessment identifies its rubric version and cited finding.

### FR-014 — Grade observed performance on the reported scale

**Status:** Implemented

- Regrade every finding under one current versioned rubric. Preserve supported
  pass and fail verdicts and calibrated proficiency grades. Where a pass
  criterion or comparable reference is unavailable, record a quantitative
  performance grade on the reported metric and scale when the finding supports
  one. A Scored assessment includes the metric, reported value, and a verbatim
  excerpt from the measured result. It conveys the observed result for the
  recorded workflow and mapping scope.
- Validate every Scored assessment against its finding. Retain Insufficient for
  findings without an interpretable result or applicable criterion. Use the
  source evidence and decision rules to select grades independently of the
  coverage target. A fixed catalog snapshot passes the coverage check when no
  more than 10% of its findings are both Insufficient and Unrated. Report the
  count by rating so readers can distinguish scores from pass and fail verdicts.
- Show Scored in hosted and offline finding details, evidence filters, and
  overview distributions. Place it above Insufficient and below Inconclusive
  in the existing minimum-filter and overview order. Scored contributes no
  milestone credit for Satisfactory performance.

## Non-functional requirements

### NFR-001 — Catalog integrity and provenance

**Status:** Implemented

- Validate catalog inputs before publishing. Reject duplicate IDs, invalid
  references and classifications, and missing required evidence or citation
  fields. Each finding references one exact variant and one Task, Knowledge, or
  Skill in the pinned NICE release.
- Preserve the official pinned NIST JSON byte-for-byte and validate it against
  its pinned checksum. Alignments use the same NICE release and preserve source
  workbook provenance, role scope, cell references, and unresolved rows.
- Maintain stable IDs for findings, studies, model families, and exact variants.
  Keep distinct evaluated revisions, quantizations, and reasoning configurations
  identifiable when disclosed. Preserve unknowns and source provenance.
- Store shared study metadata once for new findings with a stable study ID.
  Resolve each citation with its finding-level locator and source override when
  needed. Preserve support for existing inline citations. Distinguish editions
  when distinct publications or revisions share a DOI.

### NFR-002 — Static hosting and portable deployment

**Status:** Implemented

- The public hosted catalog opens without an account and serves browsing and
  search from static files. Core browse flows work without requests to a
  third-party service.
- The published build runs under the GitHub Pages repository subpath. Assets,
  direct hash links, and static JSON links resolve there. The offline artifact
  opens without a server.

### NFR-003 — Responsive and keyboard-accessible browsing

**Status:** Implemented

- Navigation, browse controls, and finding details are usable with a keyboard.
  Controls have accessible names and visible focus. The hosted detail heading
  receives focus when opened. Results and error states are announced.
- The hosted overview fits a 320 CSS pixel viewport without document-level
  horizontal scrolling. Browse and detail views remain usable on narrow
  screens, with scrolling contained to the evidence table when needed.
- The timeline supports keyboard month selection and provides a labeled
  numerical readout for the selected month.

### NFR-004 — Loading and recovery

**Status:** Implemented

- The hosted app displays loading feedback for the catalog and separately
  loaded details. A failed initial load or detail request displays an error
  with a working retry control.
- List browsing and filtering work from the loaded index. Fetch full finding
  content and model-card data when requested, without requiring the reader to
  download every detail before browsing.

### NFR-005 — Browser support

**Status:** Planned

- Latest stable Google Chrome is the required browser. Verify the affected
  product flows in that release and record the version and results.
- Latest stable Safari is a secondary test target when available. Record the
  version and results when tested. Safari availability is optional for release.

### NFR-006 — Federal web accessibility

**Status:** Planned

- The hosted catalog and its standalone offline web interface meet the
  applicable Revised Section 508 requirements for web content, including the
  WCAG 2.0 Level A and AA success criteria and conformance requirements.
  [U.S. Access Board Revised 508 Standards](https://www.access-board.gov/508/)
- Verify conformance for all user-facing views and states, including overview
  and timeline, both browse paths, details, and loading, empty, and error states.
  Record results against the applicable criteria, using automated and manual
  checks including keyboard and assistive technology testing.
  [U.S. Access Board ICT Testing Baseline for Web](https://ictbaseline.access-board.gov/web-baselines/)

### NFR-007 — CI/CD completion time

**Status:** Planned

- The **Build and validate** check uses the PR merge result to select its
  validation steps. Documentation-only changes to `AGENTS.md`, `PRD.md`, or
  `README.md` skip build and catalog work. PRs limited to regular catalog JSON
  files under `data/` validate and generate both catalog formats without Node
  dependencies, TypeScript checks, or browser tests. Mixed changes and
  uncertain diffs use full validation.
- Pages pushes to `main` publish the app from the pushed revision and its
  validated catalog, including for catalog-only updates.
- PR validation averages under 60 seconds of elapsed time from opening a PR
  targeting `main` to completion of its initial **Build and validate** check.
- GitHub Pages delivery averages under 60 seconds of elapsed time from creation
  of the workflow run triggered by a push to `main` through completion of the
  workflow, including the publishing job.
- Calculate the arithmetic mean separately for each workflow using GitHub
  timestamps for its 30 most recent eligible runs. Include runner wait time and
  both successful and failed first attempts. Exclude canceled runs, manual
  dispatches, reruns, and PR runs triggered by later commits.

## Verification

| Requirements | Existing checks and verification still needed |
| --- | --- |
| FR-001, FR-002, NFR-003 | Browser tests cover overview counts, narrow layout, the 36-month UTC window and rollover, hosted and offline timeline parity, cumulative outcomes, date fallbacks, and keyboard month selection. |
| FR-012 | Browser tests check both version numbers and UTC timestamps. Verify independent updates using app-only, data-only, and docs-only commits. |
| FR-003–FR-007, NFR-002 | Browser tests exercise both hosted browse paths, direct links under the repository subpath, filtered pagination and return navigation, and nested-link scope and recovery. |
| FR-008, NFR-002 | The offline browser test disables networking and exercises both browse paths for every finding through the embedded checks. |
| FR-009, NFR-002 | The static lookup browser test follows the manifest, both lookup paths, and a browser link to the same citation. |
| NFR-001 | Catalog validation checks the source checksum, workbook version and resolved links, IDs, references, and required evidence and citation fields. |
| FR-014 | Verify reproducible regrading and the catalog coverage target with `python3 scripts/regrade_catalog.py --check`. Catalog validation checks the measurement against its cited finding. |
| NFR-004 and uncovered criteria above | Verify the affected criteria directly when changing those flows, including failed requests, recovery, and controls beyond existing browser coverage. |
| FR-010 | Existing browser tests check 20-entry NICE and Models pagination. Verify default ordering, full and compact table layouts, and both panel arrangements against the criteria. |
| FR-011 | Compare hosted and offline flows and presentation against the same catalog snapshot. |
| NFR-005 | Record latest stable Chrome results and Safari results when available. |
| NFR-006 | Evaluate the catalog against the federal web testing baseline, including manual and assistive technology checks. |
| NFR-007 | Calculate both elapsed-time averages from GitHub PR and Actions timestamps and verify that each is under 60 seconds. |

See [AGENTS.md](AGENTS.md) and [README.md](README.md) for verification commands.

## Quality practices

Use performance budgets and availability targets as best practices for the
hosted site. Performance measurements, such as page weight and load or
interaction time, and availability monitoring can inform future targets.

## Open decisions

- Numeric performance budgets and availability thresholds for the hosted site
  remain open.
