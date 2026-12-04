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
| `data/evidence.json` | Cited findings, conditions, outcomes, and mapping rationale |

The loader also accepts a sharded `data/evidence/` directory when
`data/evidence.json` is absent. Store findings in JSON arrays named `YYYY.json`
for annual buckets or `YYYY-MM.json` for monthly buckets. If a year uses monthly
buckets, put its year-only findings in `YYYY-unknown-month.json`. Use
the resolved citation's publication date in `YYYY`, `YYYY-MM`, or `YYYY-MM-DD`
format. Use `undated.json` when the date has none of these forms. List every
finding ID exactly once in `order.json`, in the original append order.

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
