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
| `data/evidence.json` | Cited findings, conditions, outcomes, and mapping rationale |

Edit the source files under `data/`. Run `npm run data` to refresh a running
development app after data edits, then reload. The build generates a catalog
index for local search and separate files for finding details and model cards.

## Deploy

In the GitHub repository's Pages settings, select **GitHub Actions** as the
source. The Pages workflow builds and deploys pushes to `main` and can also
be run manually. Project-site subpaths and hash-based detail links work with
the same build artifact.
