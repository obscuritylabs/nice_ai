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

## Deploy

In the GitHub repository's Pages settings, select **GitHub Actions** as the
source. The Pages workflow builds and deploys pushes to `main` and can also
be run manually. Project-site subpaths and hash-based detail links work with
the same build artifact.
