# Deployment

> Read the [project status](../README.md#project-status) first. Promptgen is not ready to hold private customer data.

## Local Postgres

```bash
docker compose -f compose.postgres.yml up -d
```

Add to `.env`:

```bash
DATABASE_URL=postgresql://postgres:local-development-only@localhost:5432/postgres?sslmode=disable
```

Keep `sslmode=disable` here, because connections require TLS by default. Then:

```bash
npm run postgres:migrate
npm run postgres:health
```

Migrations need a role named `postgres` to exist and permission to create extensions and roles. They are checksummed. Never edit one that has been applied; add a new file to `infra/postgres/`.

## Processes

| Process | Command |
|---|---|
| Web | `node dist/src/cli.js serve --fixtures` |
| Worker | `node dist/src/cli.js worker` |
| Daily canary | `node dist/src/cli.js canary --fixtures` |

For separate workers, set `DATABASE_URL` everywhere and `PROMPTGEN_INLINE_WORKER=false` on the web process. Build the container with `docker build -t promptgen .`.

## Render

[`render.yaml`](../render.yaml) defines a web service, two workers, and a daily canary. All of these are paid plans.

1. Create a Postgres database with pgvector. On Supabase, use the IPv4-compatible session pooler URL.
2. Create a Render Blueprint from your fork.
3. Add `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, and `DATABASE_URL` to the `promptgen-shared` environment group.

**The Blueprint makes the site public without a password**, so any visitor can start jobs that spend your API credits. To protect it, set `PROMPTGEN_ACCESS_PASSWORD` and remove `PROMPTGEN_ALLOW_PUBLIC_ACCESS`.

Render disks are temporary here and not shared, so audit reports do not persist or appear in the hosted UI. The measurements are still saved to Postgres.

## Operations

| Endpoint | Use |
|---|---|
| `/healthz` | Is the process alive? |
| `/readyz` | Are its dependencies ready? |
| `/metrics` | Prometheus metrics |
| `/api/quality` | Latest canary report |

With a password set, `/healthz` and `/readyz` stay open and everything else needs it.

The canary regenerates prompts for the first four configured companies, has an independent model grade them, and publishes only those that pass. `npm run backup:verify` checks that the local SQLite database can be restored.
