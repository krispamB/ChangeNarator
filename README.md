# ChangeNarator

[![npm version](https://img.shields.io/npm/v/changenarrator.svg)](https://www.npmjs.com/package/changenarrator)

ChangeNarator reads a GitHub pull request, analyzes the code changes with an AI provider you choose, writes changelogs for three audiences (developers, product managers, and end users), and publishes the result to a Notion page.

## What it does

- Fetches PR metadata, commit messages, and file patches from the GitHub API
- Checks out the PR head commit in a local clone of the repository
- Runs structured change analysis and audience-specific changelog generation with one AI provider (two invocations per run)
- Publishes a formatted Notion page under your configured parent page (skips creation if a page for the same repo and PR number already exists)
- Prints a detailed summary in the terminal, including PR stats, analysis JSON, and the three changelog texts
- Restores the Git branch you were on before checkout when the run finishes or fails

## Install

Requires [Node.js](https://nodejs.org/) **20 or newer**.

```bash
npm install -g changenarrator
```

Or run without a global install:

```bash
npx changenarrator --help
```

You also need:

- A GitHub personal access token (repo read access for the PR)
- A Notion integration token and a parent page ID the integration can edit
- A configured AI provider (see below)

## Quick start

### 1. Configure

```bash
changenarrator init
```

The interactive wizard collects:

- GitHub token, Notion token, Notion parent page ID
- Local repos directory (default `~/repos`)
- Which AI providers to enable
- Default provider and optional saved model names per provider

It writes **`config.json`** next to the installed package (for a global install, that is inside the npm global `changenarrator` directory, not your home directory). The wizard does **not** write API keys for Anthropic, OpenAI, OpenRouter, or WatsonX to disk—set those in the environment instead.

If `config.json` is missing, the CLI can fall back to environment variables for GitHub, Notion, and paths (see [Environment variables](#environment-variables)).

### 2. Analyze a PR

```bash
changenarrator facebook react 12345 ~/repos/react
```

`analyze` is optional—the first positional argument can be the repo owner:

```bash
changenarrator analyze facebook react 12345 ~/repos/react
```

Override provider or model for one run:

```bash
changenarrator analyze --provider anthropic --model claude-sonnet-5-5 \
  facebook react 12345 ~/repos/react
```

Flags:

| Flag | Description |
| --- | --- |
| `--provider <id>` | One of: `bob`, `claude-code`, `codex`, `anthropic`, `openai`, `openrouter`, `watsonx` |
| `--model <model>` | Model ID for that provider (optional; otherwise the provider default or value from `config.json`) |

Positional arguments (exactly four):

`<owner> <repo> <pr_number> <local_repo_path>`

Other commands: `init`, `help` / `--help`, `version` / `--version`.

## AI providers

**Default:** **`claude-code`** (Claude Code CLI). It is used whenever you don't pass `--provider` and `config.json` has no `ai.defaultProvider`, and the init wizard preselects it. For API-based runs without a local Claude login, **`anthropic`** with `ANTHROPIC_API_KEY` is the straightforward option.

One provider handles both analysis and changelog generation. CLI providers run non-interactively inside the checked-out repository; API providers receive PR metadata, commit messages, and bounded file patches only (not arbitrary repo files).

| Provider ID | Type | What you need | Default model | Context mode |
| --- | --- | --- | --- | --- |
| `claude-code` | CLI | `claude` on `PATH`, authenticated (`claude auth login`) | `claude-sonnet-5-5` | repository |
| `anthropic` | API | `ANTHROPIC_API_KEY` | `claude-sonnet-5-5` | pr-patches |
| `codex` | CLI | `codex` on `PATH`, authenticated (`codex login`) | `gpt-5.6-sol` | repository |
| `openai` | API | `OPENAI_API_KEY` | `gpt-5.6-sol` | pr-patches |
| `openrouter` | API | `OPENROUTER_API_KEY` | `openai/gpt-5.4-mini` | pr-patches |
| `bob` | CLI | `bob` on `PATH`, existing Bob login | (none) | repository |
| `watsonx` | API | `WATSONX_API_KEY`, plus project ID and region URL (`WATSONX_PROJECT_ID`, `WATSONX_URL`, or `ai.providers.watsonx` in config) | `ibm/granite-4-h-small` | pr-patches |

For API providers, patches are capped at **40,000** characters per file and **200,000** characters total per prompt. CLI and HTTP calls use a **120 second** timeout unless noted (provider auth checks use 15 seconds).

OpenRouter requests require models that support JSON schema parameters; upstream fallback is disabled for predictable behavior.

### IBM Bob and watsonx

Bob and watsonx are still supported as regular providers. Select them with `--provider bob` / `--provider watsonx`, or set one as `ai.defaultProvider`. Neither is used unless you choose it.

## Example `config.json`

Based on `config.example.json`, with `claude-code` as default and an Anthropic entry for API runs:

```json
{
  "github": {
    "token": "ghp_your_github_token_here"
  },
  "notion": {
    "token": "ntn_your_notion_token_here",
    "parentPageId": "your_notion_page_id_here"
  },
  "localReposDir": "~/repos",
  "ai": {
    "defaultProvider": "claude-code",
    "providers": {
      "claude-code": {},
      "anthropic": {
        "model": "claude-sonnet-5-5"
      },
      "codex": {
        "model": "gpt-5.6-sol"
      },
      "openai": {
        "model": "gpt-5.6-sol"
      },
      "watsonx": {
        "model": "ibm/granite-4-h-small",
        "projectId": "your_watsonx_project_id_here",
        "url": "https://us-south.ml.cloud.ibm.com"
      }
    }
  }
}
```

Keep `config.json` out of version control (it is listed in `.gitignore` in this repository).

## Output

### Terminal

After a successful run, the CLI prints:

1. **PR context** — repository, title, short SHAs, file and commit counts  
2. **Change analysis** — JSON matching the provider-neutral schema (provider name in the header)  
3. **Generated changelog** — three sections: developers, product managers, end users  
4. **Notion page** — page ID and URL (`https://notion.so/...`)

### Notion page

Each new page is titled `[repo] PR #N — title` and includes:

- Cover callout with change types, date, repo, PR number  
- Stats callout (files analyzed or skipped, affected modules, breaking changes)  
- Optional breaking-change callout  
- **Affected Modules** (bullet list)  
- Collapsible sections: **For Developers**, **For Product & Stakeholders**, **For Users**  
- **Technical Summary** paragraph  

If a page for the same repo and PR already exists under the parent page, publishing is skipped and the existing page ID is reused.

## Environment variables

| Variable | Used for |
| --- | --- |
| `GITHUB_TOKEN` | GitHub API when not in `config.json` |
| `NOTION_TOKEN` | Notion API when not in `config.json` |
| `NOTION_PARENT_PAGE_ID` | Parent page when not in `config.json` |
| `LOCAL_REPOS_DIR` | Default `~/repos` when using env-only config |
| `ANTHROPIC_API_KEY` | `anthropic` provider |
| `OPENAI_API_KEY` | `openai` provider |
| `OPENROUTER_API_KEY` | `openrouter` provider |
| `WATSONX_API_KEY` | `watsonx` provider (preferred over legacy `watsonx.apiKey` in config) |
| `WATSONX_PROJECT_ID` | WatsonX project (or set in `ai.providers.watsonx.projectId`) |
| `WATSONX_URL` | WatsonX region URL (default `https://us-south.ml.cloud.ibm.com`) |

`dotenv` is loaded at startup, so a `.env` file in the current working directory can supply these values.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Configuration not found | Run `changenarrator init`, or set `GITHUB_TOKEN`, `NOTION_TOKEN`, and `NOTION_PARENT_PAGE_ID` |
| Wrong provider used | With nothing configured, `claude-code` is used. Set `ai.defaultProvider` via `init`, or pass `--provider` |
| CLI provider errors | Install the binary (`claude`, `codex`, or `bob`) and complete its login flow |
| Missing API key | Export the env var for that provider before running |
| Git checkout fails | Ensure `local_repo_path` is a valid git repo with `origin` fetchable; uncommitted local changes can cause `git checkout` to fail |
| Wrong branch after a crash | On success and failure the tool attempts to check out the branch captured at the start; if restore fails, fix the repo manually |
| Detached HEAD before run | If you were already detached, there is no branch name to restore |
| Notion duplicate | An existing page for the same PR is detected via Notion search and not recreated |
| Provider switched on failure | ChangeNarator does not fall back to another provider automatically |

## Development

From a clone of [ChangeNarator](https://github.com/krispamB/ChangeNarator):

```bash
bun install
bun run typecheck
bun test
bun run build:cli
```

## License

[Apache-2.0](LICENSE)

## Links

- **Repository & contributing:** [github.com/krispamB/ChangeNarator](https://github.com/krispamB/ChangeNarator)
- **Issues:** [github.com/krispamB/ChangeNarator/issues](https://github.com/krispamB/ChangeNarator/issues)