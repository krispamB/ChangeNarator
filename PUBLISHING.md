# Releasing ChangeNarrator

This document explains how `changenarrator` gets from `main` to npm: how it works today, and the automated pipeline we plan to adopt.

> **Status:** the automated pipeline below is a **plan**. None of the workflow files exist yet. Until they do, release by hand with the [manual process](#manual-release-current-process).

## Today

Nothing is automatic. The repo has no `.github/workflows`, so merging to `main` does not publish anything and does not run tests. Every release so far was run by hand from a laptop.

The manual process has already drifted:

| Where | Version |
| --- | --- |
| npm (`npm view changenarrator version`) | `1.0.11` |
| `package.json` on `main` | `1.0.10` |
| Newest tag on GitHub | `v1.0.9` |

The `v1.0.10` and `v1.0.11` tags exist only on one machine and were never pushed. Nothing checks that tests pass before a publish.

## Target pipeline

We will use the setup most npm packages use:

1. **CI on every PR**: typecheck, test and build. A red check blocks the merge.
2. **[release-please](https://github.com/googleapis/release-please)** decides the next version from the commit messages merged since the last release. It keeps one open "Release PR" with the version bump and a generated `CHANGELOG.md`.
3. **npm [Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (OIDC)** publishes from GitHub Actions. No `NPM_TOKEN` secret is stored anywhere, and every release gets a provenance badge on the npm page.

We are not publishing on every merge. A README fix or a refactor should not ship `1.0.12`. Merges pile up in the Release PR, and a release happens when someone merges that PR.

### How a release will work

```text
feature PR ──► CI (typecheck, test, build) ──► squash-merge to main
                                                      │
                                                      ▼
                               release-please updates the Release PR
                               "chore(main): release 1.2.0"
                               (version bump + CHANGELOG.md entry)
                                                      │
                                     you merge it when you want to ship
                                                      ▼
                     tag v1.2.0 ─► GitHub Release ─► npm publish --provenance
```

Day to day:

- Merge feature PRs as usual. Their titles must follow [Conventional Commits](#commit-message-rules).
- When you want to ship, review and merge the open release PR. Its title looks like `chore(main): release X.Y.Z`.
- Everything after that runs on its own: `package.json` bump, tag, changelog, GitHub Release and npm publish.

### Commit message rules

release-please reads commit messages on `main`. We squash-merge, so the **PR title** becomes the commit message and is the one that has to follow the format.

| PR title | Version bump | Example |
| --- | --- | --- |
| `fix: ...` | patch: 1.1.0 → 1.1.1 | `fix: handle empty PR body` |
| `feat: ...` | minor: 1.1.0 → 1.2.0 | `feat: add Linear publisher` |
| `feat!: ...` or a `BREAKING CHANGE:` footer | major: 1.1.0 → 2.0.0 | `feat!: make Claude Code the default provider` |
| `docs:`, `chore:`, `refactor:`, `test:`, `ci:` | none, nothing is released | `docs: describe release process` |

While the version is below `2.0.0` the rules above apply as written. To force a specific version, add `Release-As: 2.0.0` to the body of a commit on `main`.

## Files to add

These files make up the pipeline. They will be added in a follow-up PR.

### `.github/workflows/ci.yml`

Runs on pull requests and on pushes to `main`.

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [main]

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - run: bun run typecheck
      - run: bun test
      - run: bun run build:cli
```

### `.github/workflows/release.yml`

Runs on pushes to `main`. The first job keeps the Release PR up to date. The second job runs only when a Release PR was just merged, and publishes.

```yaml
name: Release
on:
  push:
    branches: [main]

permissions:
  contents: write       # tags, GitHub Releases, CHANGELOG commits
  pull-requests: write  # open and update the Release PR

jobs:
  release-please:
    runs-on: ubuntu-latest
    outputs:
      release_created: ${{ steps.release.outputs.release_created }}
    steps:
      - id: release
        uses: googleapis/release-please-action@v4
        with:
          config-file: release-please-config.json
          manifest-file: .release-please-manifest.json

  publish:
    needs: release-please
    if: needs.release-please.outputs.release_created == 'true'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write   # required for npm Trusted Publishing (OIDC)
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          registry-url: https://registry.npmjs.org
      - run: bun install --frozen-lockfile
      - run: bun run typecheck
      - run: bun test
      - run: npm publish --provenance --access public   # prepublishOnly runs build:cli
```

Trusted Publishing needs npm CLI 11.5.1 or newer and Node 22.14 or newer. The Node 24 runner covers both.

### `release-please-config.json`

```json
{
  "$schema": "https://raw.githubusercontent.com/googleapis/release-please/main/schemas/config.json",
  "packages": {
    ".": {
      "release-type": "node",
      "package-name": "changenarrator",
      "changelog-path": "CHANGELOG.md"
    }
  }
}
```

### `.release-please-manifest.json`

Seeded with the version currently on npm, so the first automated release goes up from there:

```json
{ ".": "1.0.11" }
```

## One-time setup

### Done in the follow-up PR (agent or maintainer)

- [ ] Add the four files above.
- [ ] Set `"version": "1.0.11"` in `package.json` so it matches npm.
- [ ] Push the missing tags so release-please can find the last release:
      `git push origin v1.0.10 v1.0.11`
- [ ] Change `"author"` in `package.json` from `"Bob"` to the maintainer.

### Done by the maintainer in a browser

Only the package owner can do these steps.

1. **npmjs.com**: open the `changenarrator` package, go to **Settings → Trusted Publisher → GitHub Actions**, and enter:
   - Organization or user: `krispamB`
   - Repository: `ChangeNarator`
   - Workflow filename: `release.yml`
   - Environment: leave empty
2. **GitHub repo settings**: go to **Settings → Actions → General → Workflow permissions** and turn on **Allow GitHub Actions to create and approve pull requests**. Without it, release-please can't open the Release PR.
3. **GitHub repo settings** (recommended): under **Settings → General → Pull Requests**, allow squash merging only and set the default commit message to **Pull request title**, so the Conventional Commit title is what lands on `main`.
4. **Branch protection** (recommended): require the `CI / check` status to pass before merging to `main`.
5. Once a Trusted Publishing release has worked, go to the package's **Settings → Publishing access** on npmjs.com and choose **Require two-factor authentication and disallow tokens**, so a leaked token can't publish.

## First automated release

The open PR that makes Claude Code the default provider changes the behavior for anyone relying on the old Bob + WatsonX fallback. It should ship as the first release through this pipeline:

- Squash-merge it with a breaking-change title, for example `feat!: make Claude Code the default AI provider`. release-please then proposes `2.0.0`.
- If that's too big a jump, use `feat: ...` for `1.1.0` and call out the breaking change in the Release PR's changelog before merging it.

## Manual release (current process)

Use this until the pipeline is live, or as a fallback if Actions is down.

```bash
git checkout main && git pull
bun install
bun run typecheck && bun test       # don't skip: nothing else runs them
npm version patch                   # or minor / major; commits and tags vX.Y.Z
git push --follow-tags              # pushes the commit AND the tag
npm publish                         # prepublishOnly runs build:cli
```

Check the result with `npm view changenarrator version` and `npx changenarrator --help`. The CLI command is `changenarrator`, with two r's.

## Troubleshooting

**The Release PR never appears.** Check that the Actions permission from setup step 2 is on, and that at least one `feat:` or `fix:` commit landed on `main` since the last tag. `docs:` and `chore:` commits don't trigger a release.

**release-please proposes the wrong version.** It counts from the newest tag it can find. Make sure `v1.0.11` is pushed and `.release-please-manifest.json` matches npm.

**`npm publish` fails with 404 or `ENEEDAUTH` in CI.** Trusted Publishing isn't set up, or the workflow filename on npmjs.com doesn't exactly match `release.yml`. Also check that the job has `id-token: write`.

**`npm publish` fails with "cannot publish over the previously published version".** The version in `package.json` already exists on npm. Fix the manifest and `package.json`, then let release-please cut the next version.

**A bad version got published.** Run `npm deprecate changenarrator@X.Y.Z "reason"`, then ship a fix release. Unpublishing is only allowed within 72 hours and breaks anyone who installed that version.
