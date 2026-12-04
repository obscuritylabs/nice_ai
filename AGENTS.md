# Working on nice_ai

nice_ai is a client-side catalog for browsing NIST NICE statements, AI model
variants, and evidence from public studies.

## Product requirements

[PRD.md](PRD.md) is the source of truth for features and non-functional
requirements. Read the relevant requirements and acceptance criteria before
changing product behavior. Code, tests, and other documentation can show what
exists today. A behavior is required only when the PRD specifies it.

- Before implementing a requested addition or change to a requirement, update
  `PRD.md` with its stable ID, status, and verifiable acceptance criteria.
  Set new work to **Planned**, then set it to **Implemented** after verifying
  the acceptance criteria. Include the PRD and implementation changes in the
  same PR. Reference the affected requirement IDs in the PR description.
- If an **Implemented** requirement fails its acceptance criteria, treat the
  mismatch as a regression and use the PRD to guide the fix. Change the criteria
  only when the intended requirement changes. Refactors and catalog record
  updates that preserve the requirements need no PRD edit.
- Keep ambiguous existing behavior and uncommitted targets in the PRD's open
  decisions section until the project owner decides whether to require them.

## Project layout

- `index.html` is Vite's HTML entry point. The React and TypeScript app lives in
  `web/src/` and reads static JSON.
- `data/` holds the source catalog. `scripts/build_data.py` validates it and
  generates the search index and detail files. Edit the source data and
  regenerate `public/catalog/`, `dist/`, and `offline/` as needed. Keep generated
  files out of commits.
- `scripts/offline.html` is the template for the standalone offline catalog.

## Complete the work

Use the task and its intended outcome to decide which stages apply and when.
Complete every applicable stage before reporting the work as done.

1. Plan the change and how to verify it. Scale the plan to the task.
2. Finish the requested work, including any related changes it needs to work.
3. Test and verify the result locally with checks appropriate to the change.
4. Commit the change and push it to a remote topic branch.
5. Open or update a PR, wait for the applicable checks, and merge it into
   `main`.
6. Verify the merged change on remote `main`. When the change affects the
   published site, verify the deployment and check the affected behavior on
   the live page.

If an applicable stage is blocked or still running, report the remaining work
and the blocker or pending check.

## Curate evidence

- Curate pretty-printed JSON in `data/models.json`, `data/studies.json`, and
  `data/evidence/`. Place new findings by resolved publication date and append
  their IDs to `data/evidence/order.json`. Follow the [README](README.md#curate-the-catalog)
  for date corrections and splitting annual files. Cite a source for each model
  and variant and keep stable IDs for quantization, revision, and reasoning
  configurations. Mark undisclosed details as unknown.
- Link each evidence record to an exact variant and one Task, Knowledge, or
  Skill in the pinned NICE release. Use a stable `studyId` and curate shared publication
  metadata once in `data/studies.json`. See README.md for URL overrides and
  shared DOIs. Record authors, title, publisher, date,
  source URL, locator, and DOI when available. Preserve method, criteria,
  result, conditions, limitations, and direct/partial/proxy mapping rationale.
  Use `measured` when the study gives no pass threshold. Role and competency
  evidence refers to related statements.
- For catalog assessments, apply [the grading rubric](README.md#grade-a-finding)
  to the exact finding and tested workflow. Keep the study outcome separate
  from curator grades and record the versioned criteria and evidence gaps.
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
- After a PR merges, delete its topic branch from the remote and locally if it
  is no longer needed. You may keep a branch for reuse. Before deleting a branch,
  verify that its current tip was merged and that no active work or dependent PR
  still uses it. For squash merges, verify the tip against the merged PR.
- GitHub Pages publishes the static build from `main` using GitHub Actions. The
  PR and Pages build jobs use read-only repository access. Keep Pages write and
  OIDC permissions scoped to the publishing job. Pin each GitHub Action to a
  full commit SHA.
- Treat everything in the repository and deployment artifact as public. The
  repository owner manages GitHub settings, rulesets, and deployment access.
