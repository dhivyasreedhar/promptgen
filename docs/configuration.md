# Configuration

Settings come from environment variables or `.env`; start from [`.env.example`](../.env.example). They are validated at startup in [`src/config.ts`](../src/config.ts).

## Companies

You can analyze any public domain without configuring it. Add a company to `config/companies.json` to set its name, category, GitHub organizations, or competitors:

```json
{
  "id": "acme",
  "name": "Acme",
  "domain": "acme.com",
  "category": "widget management platform",
  "githubOrganizations": ["acme"],
  "enabledSources": ["web", "github"],
  "competitors": ["Globex", "Initech"]
}
```

The web UI treats every configured company as a demo and runs it with sample sources. With only `web` and `github` enabled, as above, no sample data is used, but the run skips the public-only fast path and has the stricter evidence rules. If that yields too few prompts, leave the company out of the file and pass `--competitors` instead.

## Models

| Variable | Default | Purpose |
|---|---|---|
| `PROMPTGEN_MODEL_PROVIDER` | `auto` | `auto`, `anthropic`, `openai`, or `local` |
| `ANTHROPIC_API_KEY` | | Anthropic access |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-6` | Generation and audits |
| `OPENAI_API_KEY` | | OpenAI access |
| `OPENAI_MODEL` | `gpt-5-mini` | Generation and audits |
| `OPENAI_JUDGE_MODEL` | `gpt-4.1-mini` | Prompt review and evaluation |
| `PROMPTGEN_MODEL_TIMEOUT_MS` | `300000` | Model request timeout |

`auto` prefers Anthropic, uses OpenAI as failover, and falls back to the rule-based local provider when neither key is set.

## Embeddings

Embeddings are used only with Postgres.

| Variable | Default | Purpose |
|---|---|---|
| `PROMPTGEN_EMBEDDING_PROVIDER` | `openai` | `openai`, `ollama`, or `disabled` |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` | OpenAI model |
| `PROMPTGEN_EMBEDDING_MODEL` | `nomic-embed-text` | Ollama model |
| `PROMPTGEN_OLLAMA_URL` | `http://127.0.0.1:11434` | Ollama server |
| `PROMPTGEN_EMBEDDING_DIMENSIONS` | `768` | Vector size; must match the database schema |
| `PROMPTGEN_EMBEDDING_TIMEOUT_MS` | `5000` | Request timeout |
| `PROMPTGEN_EMBEDDING_RUN_LIMIT` | `500` | New embeddings per run |

## Collection

| Variable | Default | Purpose |
|---|---|---|
| `PROMPTGEN_PUBLIC_WEB` | `true` | Collect from websites and GitHub |
| `PROMPTGEN_MAX_PUBLIC_PAGES` | `20` | Pages per site |
| `PROMPTGEN_REQUEST_TIMEOUT_MS` | `15000` | Fetch timeout |
| `GITHUB_TOKEN` | | Raises GitHub rate limits |
| `PROMPTGEN_FIXTURES_DIR` | `./fixtures/private` | Sample data location |
| `PROMPTGEN_FIXTURE_SCALE` | `5` | Sample data volume |

## Server and jobs

| Variable | Default | Purpose |
|---|---|---|
| `PROMPTGEN_HOST` | `127.0.0.1` | Listen address |
| `PROMPTGEN_PORT` | `4317` | Port; falls back to `PORT` |
| `PROMPTGEN_ACCESS_PASSWORD` | | Shared Basic Auth password, 12+ characters; any username |
| `PROMPTGEN_ALLOW_PUBLIC_ACCESS` | `false` | Allow public serving without a password |
| `PROMPTGEN_INLINE_WORKER` | `true` | Process jobs inside the web server |
| `PROMPTGEN_SCHEDULER_ENABLED` | `false` | Daily discovery runs |
| `PROMPTGEN_DAILY_AT` / `PROMPTGEN_TIMEZONE` | `02:00` / `UTC` | When daily runs start |

The server will not listen beyond your machine unless you set a password or explicitly allow public access.

## Storage

| Variable | Default | Purpose |
|---|---|---|
| `PROMPTGEN_DB_PATH` | `./data/promptgen.db` | SQLite file |
| `PROMPTGEN_RUNS_DIR` | `./runs` | Run and audit output |
| `PROMPTGEN_OBJECTS_DIR` | `./data/objects` | Encrypted source bodies |
| `PROMPTGEN_OBJECT_ENCRYPTION_KEY` | | Turns on encryption; create with `openssl rand -base64 32` |
| `DATABASE_URL` | | Turns on Postgres |
| `PGHOST`, `PGUSER`, `PGPASSWORD` | | Override parts of `DATABASE_URL` |
| `PGPORT`, `PGDATABASE` | `5432`, `postgres` | **Always** override the port and database in `DATABASE_URL` |
| `PROMPTGEN_TENANT_ID` / `PROMPTGEN_TENANT_NAME` | Development values | Tenant identity |
