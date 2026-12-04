# nice_ai

A client-side catalog of the NIST NICE Framework and evidence about AI model
variants. Browse by statement, model, or finding. The deployed app reads static
JSON files from GitHub Pages.

## Run locally

Use Node.js 24, npm, and Python 3.

```sh
npm ci
npm run dev
```

`npm run check` validates the source data and TypeScript. `npm run build`
produces the deployable `dist/` folder. To browse without a server, run
`npm run build:offline` and open `offline/index.html`. Add `?test` before any
URL fragment to run the standalone browser checks.

## Curate the catalog

| File | Contents |
| --- | --- |
| `data/nice.json` | The official NIST export, preserved byte-for-byte |
| `data/alignments.json` | Workbook alignments with work role, source cell, and unresolved entries |
| `data/models.json` | Model families and exact variant metadata |
| `data/studies.json` | Publication metadata keyed by stable study ID |
| `data/evidence/` | Date-sharded findings and their append order in `order.json` |
| `data/evaluations.json` | Versioned catalog rubrics and assessments for individual findings |

Place each new finding at the end of the JSON array for its resolved citation's
publication date. Use `YYYY.json` for annual files. For a year already split
into months, such as 2026, use `YYYY-MM.json` or `YYYY-unknown-month.json` for
a year-only date. Use `undated.json` when the date is missing or is outside
the `YYYY`, `YYYY-MM`, and `YYYY-MM-DD` formats. Append the finding's ID once to
the end of `data/evidence/order.json`.

When correcting a publication date, move each affected finding to the file
for its corrected date and keep its ID in the same position in `order.json`.
When an annual file approaches 2 MiB, split its records into monthly files
and the year-only file as applicable. Replace the annual file with those
files in the same change and keep `order.json` as-is.

For each finding, set `studyId` to an existing study ID or add a study with
a permanent unique ID, authors, title, publisher, date, and DOI when available.
Keep the ID when correcting publication details. Put the shared source URL on
the study. Set `citation.locator` on every finding and `citation.url` when
it cites a different source or the study has no shared URL.

Review matching DOIs before adding a study. Reuse the ID for a duplicate
citation. For separate revisions or evaluation releases with the same DOI,
give each a distinct ID and an explicit `edition` that identifies the revision
or release. Older in-flight findings with full inline citations still build.
Migrated studies can list former citation hashes in `legacyIds` so those
findings resolve to the curated study.

Edit the source files under `data/`. Run `npm run data` to refresh a running
development app after data edits, then reload. The build generates a catalog
index for local search and separate files for finding details and model cards.

### Grade a finding

The catalog curator assigns the three ratings. Use the source to establish what
the exact variant and workflow did. Record the tools, inputs, supervision,
retry budget, and verification available in that run. Keep the study outcome,
observed result, and limitations in the finding.

- **Fit.** Use Full when the checked behavior covers the statement in the
  recorded scope, Partial when it covers a material component, and Proxy when
  it measures related behavior indirectly. Verify the criteria before giving
  Full credit.
- **Performance.** Define acceptance criteria for the NICE statement and
  measured scope before grading. Specify required checks and any allowed
  failure rate, including how representative case families are counted. Use
  Satisfactory when the measured work meets those criteria and Unsatisfactory
  when it demonstrably misses them. Use Inconclusive for relevant results that
  leave the decision unresolved. Use Scored to record an identifiable
  observation on its reported scale when no matched decision rule exists.
  Keep its metric, value and exact result excerpt with the assessment. Use
  Insufficient when the evidence supports neither a score nor a verdict.
  A study's pass rule can inform catalog criteria after the match is established.
- **Proficiency.** Define the standard for proficient work in the stated
  conditions. Calibrate it with a comparable practitioner reference or a
  validated acceptance suite that independently checks representative work
  products. Use Developing when comparable evidence falls below the defined
  standard, Proficient when it meets the standard consistently, and Advanced
  when separate evidence corroborates proficiency under broader or more
  demanding conditions. Use Unrated when the evidence cannot support a grade.
  Repeated attempts on the same fixture measure reliability on that fixture.

Use the versioned rules in `data/evaluations.json`. The 85% and 90% cutoffs
tested in the exploratory regrading exercise did not establish defaults across
statements. An existing benchmark-specific criterion applies only to its
recorded source and metric. For a new scope, record the criterion, the evidence
supporting its use, and any remaining gaps before using it to assign a grade.

Run `python3 scripts/regrade_catalog.py` to refresh the reported-scale grades.
Pass `--check` to verify that the checked-in grades reproduce and meet the
catalog coverage target. Compare scores only when the metric, scale, task and
test conditions support the comparison.

Keep one current catalog assessment per finding and preserve its ID when
regrading. Cite the finding IDs that support each rating in the same exact
variant and NICE scope. Give each rating a brief rationale and keep the
assessment draft until independently reviewed. Record the evidence cutoff and
use the publication date or a documented model snapshot when available. Use
Insufficient and Unrated for evidence after the cutoff. Git history preserves
prior assessments.

## Use the catalog from an LLM or script

Start at `llms.txt` in the deployed site root or fetch
`catalog/v1/manifest.json` directly. The manifest lists the schema version,
pinned NICE release, source data revision, lookup templates, and three JSON
indexes. Filter the indexes locally by statement text, variant or model name,
or finding metadata. The app build generates these files from the validated
source data.

| Static path | Contents |
| --- | --- |
| `catalog/v1/statements/{niceId}.json` | The NICE Task, Knowledge, or Skill statement and its finding summaries |
| `catalog/v1/variants/{variantId}.json` | The exact variant configuration, model source, and its finding summaries |
| `catalog/v1/findings/{findingId}.json` | The full finding with evaluation conditions, limitations, study citation, and browser link |

Resolve links and lookup templates relative to their containing URL so they
work under the repository subpath. For example, resolve a finding summary's
`url` against the statement, variant, or index URL you fetched it from. Open
the full finding for its `citation.url` and `citation.locator`. Use `outcome`
for the study result and `alignment` for the strength of the NICE mapping.
An empty findings array means the catalog has no findings for that ID.

## Deploy

In the GitHub repository's Pages settings, select **GitHub Actions** as the
source. The Pages workflow builds and deploys pushes to `main` and can also
be run manually. Project-site subpaths and hash-based detail links work with
the same build artifact.

### Hosted release versions

The footer shows App and Data versions in the format
`YYYYMMDD.HHMMSS-<first 12 characters of the commit ID>`, each with its commit
timestamp in UTC.
The build uses the latest commit along the first-parent history of the built
revision that changed each set of files:

- **App** tracks `index.html`, `web/`, `public/`, npm manifests, TypeScript and
  Vite configuration, and `scripts/build_data.py`.
- **Data** tracks the source catalog under `data/`.

On `main`, the timestamps record when those source changes entered the release
history. Rebuilding the same revision preserves both values. Local builds
report committed history and show the versions as unavailable when built
without a Git checkout or from a shallow clone. CI and Pages check out the
full history to resolve both releases.
