# Architecture

Promptgen has two stages. **Discovery** decides which buyer questions to track, and **audit** measures how answer engines respond to them.

## Discovery

The pipeline is in [`src/pipeline/run.ts`](../src/pipeline/run.ts).

1. **Collect.** Connectors yield versioned `SourceArtifact` records. A failing source becomes a warning rather than ending the run.
2. **Extract.** Artifacts become `EvidenceRecord` claims: capability, demand, constraint, comparison, language, or change.
3. **Filter.** Ineligible evidence is removed before ranking (see [Policy and privacy](#policy-and-privacy)).
4. **Find opportunities.** Evidence is grouped into buyer situations.
5. **Generate.** A model writes candidate questions. Evidence-based templates add coverage for anything it missed.
6. **Retrieve again.** Evidence is fetched for each candidate's specific claims.
7. **Repair and validate.** Deterministic rules check sourcing, buying intent, privacy, and wording. Candidates must not name the company.
8. **Review.** A model, from the other provider when possible, checks each claim against its evidence.
9. **Select.** Near-duplicates are removed and up to ten varied prompts are chosen.

Domains that are not in `config/companies.json` take a faster public-only path, which skips model topic planning and candidate-specific retrieval.

### Run results

| Status | Meaning |
|---|---|
| `complete` | Exactly ten validated prompts |
| `insufficient_evidence` | Fewer than ten, with the shortfall explained |
| `failed` | Infrastructure, configuration, or provider failure |

Web and worker jobs retry an insufficient run once with wider recall, and publish only complete results. The CLI `run` command publishes whatever it produced.

### Prompt origins

- `observed-question`: buyers asked it
- `adapted-from-evidence`: reworded from buyer evidence
- `inferred-opportunity`: inferred from public product information
- `customer-authored`: added by a user

Pinned benchmark prompts take the first of the ten slots, and discovered prompts fill the rest.

## Audit

The audit is in [`src/aeo/`](../src/aeo):

- `engines.ts` defines the `AnswerEngine` interface and its OpenAI and Anthropic implementations.
- `analyze.ts` turns an answer into measurements with no model involved.
- `audit.ts` runs the prompts, aggregates the results, and writes reports.

See [Visibility audits](visibility-audits.md).

## Retrieval

Local runs use SQLite lexical search. With Postgres, retrieval combines full-text search, trigram matching, and 768-dimension pgvector embeddings, then merges local results using reciprocal-rank fusion. If embeddings are unavailable, retrieval falls back to lexical search and records that in the trace.

Near-duplicate evidence is collapsed. Contradictions that cannot be resolved stay visible in the trace.

## Policy and privacy

Evidence is ineligible when it is:

- outside the caller's access scopes
- outside its validity dates
- deprecated or superseded
- a planned or investigated capability presented as current
- marked `never-expose`

What reaches a model or embedding provider depends on the evidence's `safeUse`:

| `safeUse` | What is sent |
|---|---|
| `public` | The claim, with accidental secrets and identifiers redacted |
| `derive-only` | De-identified topic labels, no source text |
| `aggregate-only` | A summary of the signal, no source text |
| `never-expose` | Nothing |

Each transformation is logged with its rule and hashes, without the private text. Audits send only the final prompt text.

## Storage

| | Local | Hosted (`DATABASE_URL` set) |
|---|---|---|
| Primary store | SQLite | Postgres with pgvector |
| Jobs | In-process worker | Any number of workers sharing a Postgres queue |
| Source bodies | SQLite; plus AES-256-GCM files when a key is set | AES-256-GCM in Postgres when a key is set |

In hosted mode, workers still use SQLite as disposable scratch space. Jobs are claimed with `FOR UPDATE SKIP LOCKED` and protected by renewable leases.

## Code map

| Path | Responsibility |
|---|---|
| `src/aeo/` | Visibility audits |
| `src/connectors/` | Data collection |
| `src/context/` | Eligibility, intent, conflict resolution |
| `src/evidence/` | Claim extraction |
| `src/model/` | Model providers |
| `src/opportunities/` | Buyer situations |
| `src/pipeline/` | Discovery orchestration |
| `src/privacy/` | External-use transformations |
| `src/prompts/` | Repair, validation, selection |
| `src/quality/` | Release gate and canaries |
| `src/retrieval/` | Search and embeddings |
| `src/store/` | SQLite, Postgres, encrypted objects |
| `src/server.ts` | HTTP API, web UI, workers |

## Extending it

**Add an answer engine:** implement `AnswerEngine` in `src/aeo/engines.ts` and register it in `ENGINE_NAMES` and `createEngines`. Send the question unmodified.

**Add a connector:** implement `Connector` from `src/types.ts` and register it in `src/connectors/index.ts`. Set visibility and access metadata correctly, because policy depends on them. A new source type also goes in `SOURCE_TYPES` and the per-source tables in `src/context/policy.ts`.
