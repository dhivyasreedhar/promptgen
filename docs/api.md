# API and CLI

## CLI

Run commands with `npx tsx src/cli.ts <command>`, or `node dist/src/cli.js <command>` after `npm run build`.

| Command | Purpose |
|---|---|
| `run <company\|domain> [--fixtures]` | Discover prompts |
| `audit <company\|domain> [options]` | [Measure AI visibility](visibility-audits.md) |
| `run-all [--fixtures]` | Discover prompts for every configured company |
| `serve [--fixtures]` | Start the web UI and API |
| `worker` | Process jobs from Postgres |
| `scheduler [--fixtures]` | Run discovery daily |
| `canary [--fixtures]`, `canary-reassess` | Check live quality |
| `eval`, `eval-*` | [Evaluation](evaluation.md) |
| `postgres-migrate`, `postgres-health` | Manage the database |
| `postgres-search <company> <query>` | Try hosted retrieval |
| `postgres-embed <company> [limit]` | Create missing embeddings |

`--fixtures` adds synthetic private data for the sample companies.

## HTTP API

Requests and responses are JSON. Cross-origin POST requests are rejected, and request bodies are limited to 4 KB.

| Method and path | Purpose |
|---|---|
| `POST /api/run-domain` | Start discovery for a domain |
| `POST /api/run/:company` | Start discovery for a configured company |
| `GET /api/jobs/:id` | Job status and result |
| `POST /api/jobs/:id/cancel` | Cancel a job |
| `GET /api/runs` | Latest published results |
| `GET /api/runs/:id/trace` | Run trace summary |
| `GET /api/companies/:id/audit` | Latest local audit without answer text; `audit` is `null` if there is none |
| `POST /api/companies/:id/prompts` | Add a prompt (Postgres) |
| `POST /api/prompts/:company/:prompt/feedback` | Approve, reject, or edit a prompt (Postgres) |
| `POST /api/prompts/:company/:prompt/observations` | Record an outside measurement (Postgres) |

Endpoints marked Postgres return 503 without it. Audits can only be started from the CLI, so site visitors cannot spend your API credits on them.

### Example

```bash
curl -X POST http://127.0.0.1:4317/api/run-domain \
  -H 'content-type: application/json' \
  -d '{"domain": "yourcompany.com"}'
```

This returns a `jobId` to poll. If there is a complete result less than 20 hours old, that is returned instead; send `"force": true` to run again.

Domains you have not configured get an ID of the form `domain-yourcompany-com`.
