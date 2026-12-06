# Contributing

Thanks for helping. For a large change, please open an issue first so we can agree on the approach.

## Set up

```bash
npm ci
cp .env.example .env
PROMPTGEN_FIXTURE_SCALE=1 npm run fixtures:generate
```

Node.js 24 or later is required. Tests need no API keys.

## Before you open a pull request

```bash
npm run check
npm test
npm run eval:release-gate
npm run build
```

- Add a test for any behavior you change.
- Update the docs when you change a command, setting, or endpoint.
- If you change retrieval or prompts, say how you checked quality. See [Evaluation](docs/evaluation.md).
- Never edit an applied migration; add a new one.
- Never commit API keys or real customer data. Sample data must be synthetic.

## Principles

- Do not weaken a validation rule to fill ten prompts.
- Private evidence must pass through `src/privacy/` before reaching any provider.
- Do not hint at the tracked company when asking an answer engine.
- Do not present machine scores as human judgments.

[Architecture](docs/architecture.md#extending-it) explains how to add an engine or connector.

Please be respectful and assume good intent. By contributing, you agree to license your work under the [MIT License](LICENSE).
