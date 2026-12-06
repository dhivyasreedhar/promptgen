# Promptgen

[![CI](https://github.com/dhivyasreedhar/promptgen/actions/workflows/ci.yml/badge.svg)](https://github.com/dhivyasreedhar/promptgen/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Open-source answer engine optimization (AEO) for companies.**

Buyers increasingly ask an AI assistant which product to use. Promptgen finds the questions your buyers are likely to ask, puts them to AI answer engines, and shows where you are recommended, where you are missing, and which sources the answers rely on.

## What it does

1. **Discovers prompts.** Give it a domain. It reads your public site, plus any connected sources, and produces ten buyer questions, each backed by cited evidence.
2. **Audits visibility.** It asks OpenAI and Anthropic models those questions with web search on, without mentioning your company.
3. **Finds gaps.** It reports your mention rate, citation rate, and share of voice against competitors, then lists the prompts you are missing from and the domains cited instead.

## Quick start

You need [Node.js 24](https://nodejs.org) or later. This first run needs no API keys:

```bash
git clone https://github.com/dhivyasreedhar/promptgen.git
cd promptgen
npm ci
cp .env.example .env
PROMPTGEN_FIXTURE_SCALE=1 npm run fixtures:generate

PROMPTGEN_PUBLIC_WEB=false PROMPTGEN_MODEL_PROVIDER=local npm run serve
```

Open <http://127.0.0.1:4317> and enter `greptile.com`, one of the sample companies. The `local` provider is rule-based: it shows how the pipeline works, not the quality a model gives you.

### Audit your own company

Add `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or both to `.env`, then:

```bash
# 1. Discover the prompts worth tracking
npx tsx src/cli.ts run yourcompany.com

# 2. Measure how AI answers treat you
npx tsx src/cli.ts audit yourcompany.com --competitors="Rival One,Rival Two"
```

An audit makes one paid, web-search-enabled call per prompt per engine, so ten prompts on two engines is 20 calls. Add `--limit=2` to try it cheaply. Reports are saved as Markdown and JSON under `runs/`, and the web UI shows the latest one.

See [Visibility audits](docs/visibility-audits.md) for what each metric means and how far to trust it.

## How it works

```mermaid
flowchart LR
    S[Public site, GitHub,<br/>connected sources] --> E[Extract evidence]
    E --> P[Apply access, freshness<br/>and privacy policy]
    P --> R[Hybrid retrieval]
    R --> G[Generate candidates]
    G --> V[Validate and review]
    V --> T[Ten tracked prompts]
    T --> A[Ask answer engines]
    A --> M[Visibility and gaps]
    M -. with Postgres, weak prompts<br/>get priority next run .-> V
```

The main design decisions:

- **Evidence before generation.** A prompt needs evidence that the company can credibly be the answer. With connected sources it also needs evidence of buyer demand. Public-only prompts are labeled as inferred.
- **Fewer prompts rather than invented ones.** If ten cannot be supported, the run returns `insufficient_evidence` and says what is missing.
- **Policy before ranking.** Expired, unauthorized, and unreleased claims are removed before relevance is scored, so they cannot win on similarity.
- **An independent reviewer.** When both API keys are set, one provider writes the prompts and the other reviews them.
- **Measurement without hints.** Answer engines get the question verbatim and nothing else, and mentions are detected by deterministic code rather than another model.

Read more in [Architecture](docs/architecture.md).

## Quality

CI compares frozen machine judgments with a saved baseline and fails on a material regression. The baseline covers 150 retrieval cases and 200 prompts:

| Metric | Baseline |
|---|---:|
| Unique-claim recall@12 | 65.1% |
| Precision@12 | 47.2% |
| Forbidden evidence retrieved | 0% |
| Pipeline-accepted prompts the judge also accepted | 77.8% |
| Pipeline-rejected prompts the judge also rejected | 66.4% |
| Recommendation likelihood | 4.13 / 5 |
| Evidence support | 3.92 / 5 |

These scores come from a model, not people. Human review has barely started: 1 of 200 prompts and none of the retrieval cases. See [Evaluation](docs/evaluation.md).

## Project status

Promptgen is early-stage software. It works today for public data and local audits. Before you connect private customer data, know that:

- Website and GitHub collection are real. The Slack, Intercom, CRM, and other private connectors run on **synthetic sample data** only.
- The only built-in login is a single shared password. Tenant isolation has not been security-tested.
- Audits cover the OpenAI and Anthropic APIs. Results can differ from the ChatGPT and Claude apps.
- The crawler does not read `robots.txt`. Use it on sites you own or have permission to crawl.

### Roadmap

- Perplexity and Gemini answer engines
- Scheduled audits with visibility trends
- A first real private connector
- Human review of the evaluation set

## Documentation

| Guide | Covers |
|---|---|
| [Visibility audits](docs/visibility-audits.md) | Running audits, metrics, limits |
| [Architecture](docs/architecture.md) | Pipeline, data model, privacy, code map |
| [Configuration](docs/configuration.md) | Companies, models, environment variables |
| [Deployment](docs/deployment.md) | Postgres, workers, Render, operations |
| [API and CLI](docs/api.md) | Endpoints and commands |
| [Evaluation](docs/evaluation.md) | Release gate, judges, human review |

## Contributing

Contributions are welcome, and the roadmap is a good place to start. See [CONTRIBUTING.md](CONTRIBUTING.md), and report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). The sample companies (Greptile, Rootly, Reducto, and Supermemory) are not affiliated with this project and do not endorse it. Their "private" data here is synthetic.
