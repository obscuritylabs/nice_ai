# Working on nice_ai

nice_ai is a client-side catalog for browsing NIST NICE statements, AI model
variants, and evidence from public studies. Keep both browse paths usable:
statement to evidence and exact model variant to evidence.

## Project layout

- `index.html` is Vite's HTML entry point. The React and TypeScript app lives in
  `web/src/` and reads static JSON. Keep asset paths compatible with the GitHub
  Pages repository subpath and preserve existing hash-based deep links.
- `data/` holds the source catalog. `scripts/build_data.py` validates it and
  generates the search index and detail files. Edit the source data and
  regenerate `public/catalog/`, `dist/`, and `offline/` as needed. Keep generated
  files out of commits.
- `scripts/offline.html` is the template for the standalone offline catalog.

## Complete a requested change

For requests to add, remove, or change something, take the work through every
applicable stage before reporting it as complete.

1. Plan the change and how to verify it. Scale the plan to the task.
2. Finish the requested work, including any related changes it needs to work.
3. Test and verify the result locally with checks appropriate to the change.
4. Commit the change and push it to a remote topic branch.
5. Open or update a PR, wait for the applicable checks, and merge it into
   `main`.
6. Verify the merged change on remote `main`. When the change affects the
   published site, verify the deployment and check the affected behavior on
   the live page.

Skip stages that are irrelevant to the request. For example, verify an
`AGENTS.md` edit on remote `main` and skip the live page check. If an applicable
stage is blocked or still running, report the remaining work and the blocker or
pending check. For questions that only ask for advice, an opinion, or an
explanation, keep the work read-only and answer in chat.

## Curate evidence

- Curate pretty-printed JSON in `data/models.json` and `data/evidence.json`. Cite
  a source for each model and variant and keep stable IDs for quantization,
  revision, and reasoning configurations. Mark undisclosed details as unknown.
- Link each evidence record to an exact variant and one Task, Knowledge, or
  Skill in the pinned NICE release. Record authors, title, publisher, date,
  source URL, locator, and DOI when available. Preserve method, criteria,
  result, conditions, limitations, and direct/partial/proxy mapping rationale.
  Use `measured` when the study gives no pass threshold. Role and competency
  evidence refers to related statements.
- Preserve `data/nice.json` byte-for-byte. The official NIST export has SHA-256
  `3ad1d9d7e0d6b32895cb569f86c3bc05af2937a68e96eab4d1c9b3d9fa6e575e`.
  For a NICE update, update the version pins and regenerate
  `data/alignments.json` with
  `python3 scripts/import_alignments.py /path/to/workbook.xlsx`. Keep work roles,
  source cells, and unresolved entries.
  [Official NICE JSON](https://csrc.nist.gov/csrc/media/Projects/cprt/documents/nice/v2-2-0_nf_components.json)
  · [Official NICE workbook](https://www.nist.gov/document/nice-framework-components-v220)

## Develop and verify

- Use Node.js 24, npm, and Python 3. Run `npm ci` to install locked dependencies
  and `npm run dev` to serve the app. After source data changes, run
  `npm run data` and reload the dev app.
- Run `npm run check` for TypeScript and catalog validation. Run
  `npm run build` to produce the GitHub Pages artifact in `dist/`. When changing
  routing, loading, or rendering, check both browse paths and open a direct
  finding link in the built app under a repository-style subpath.
- For offline checks, run `npm run build:offline` and open
  `offline/index.html?test` in a browser. The embedded checks exercise both
  browse paths across the catalog.

## Review and release

- Start from `main` on a topic branch. Coordinate file ownership when app and
  catalog work overlap. Stage only changes for the current task and keep
  unrelated edits in the working tree.
- Make atomic commits. Each commit should contain one coherent change that can
  be reviewed and reverted on its own. Use
  [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) with
  `type(scope): summary` for app and data changes.
  - `app` covers the UI, app behavior, and build or deployment changes, such as
    `fix(app): preserve filters in finding links`.
  - `data` covers the source catalog, including model and evidence records,
    NICE releases, and alignments, such as
    `feat(data): add model evidence for incident response tasks`.
- Keep independently versionable app and data changes in separate commits and
  PRs. If a change spans both, sequence compatible changes so each PR builds
  and can be reverted independently. Record any dependency between the PRs.
- Send changes to protected `main` through pull requests. Describe the change
  and the checks run. Wait for the **Build and validate** check to pass and
  squash-merge when the task calls for merging, so the PR can be reverted as
  one commit. Preserve the Conventional Commit type and scope in the squash
  message so app and data version histories can be tracked separately. Routine
  PRs require zero human approvals.
- GitHub Pages publishes the static build from `main` using GitHub Actions. The
  PR and Pages build jobs use read-only repository access. Keep Pages write and
  OIDC permissions scoped to the publishing job. Pin each GitHub Action to a
  full commit SHA.
- Treat everything in the repository and deployment artifact as public. The
  repository owner manages GitHub settings, rulesets, and deployment access.
