# Changelog

## 2.0.0

### Breaking changes

- Claude Code is now the default AI provider. To keep using IBM Bob or WatsonX, set `ai.defaultProvider` to `bob` or `watsonx` in `config.json`, or pass `--provider bob` or `--provider watsonx` when running `analyze`.

### Added

- Choose Claude Code, Codex CLI, IBM Bob, or the Anthropic, OpenAI, OpenRouter, and WatsonX APIs for PR analysis and changelog generation.
- Use `--provider` and `--model` to override the configured defaults for a single run. The setup wizard also lets you choose a default provider.
