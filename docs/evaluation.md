# Evaluation

Evaluation here covers prompt discovery. Audit measurements are deterministic and covered by unit tests.

| Layer | Question it answers | Command |
|---|---|---|
| Tests | Does the code behave as specified? | `npm test` |
| Safety cases | Does forbidden or outdated evidence stay out? | `npm run eval` |
| Release gate | Did machine-judged quality regress? | `npm run eval:release-gate` |
| Human gate | Do people agree the output is good? | `npm run eval:gate` |

CI runs the tests and the release gate. The human gate does not pass yet, because too few cases have been reviewed.

## Release gate

The gate compares saved judgments with `eval/machine-baseline.json` and needs no API key. The corpus is frozen: 150 retrieval cases and 200 prompts, so a change cannot look better by generating easier cases.

Because the judgments are saved, changing code does not change the result by itself. After a retrieval change, refresh them:

```bash
npm run eval:rerank   # re-rank the frozen cases
npm run eval:judge    # re-judge with OpenAI (paid)
```

The judge reads each case twice with the evidence order reversed, to expose position bias.

## Limits

- Machine scores are never reported as human judgments.
- Recall covers a fixed candidate pool, so evidence outside it is not counted.
- Most of the evidence is synthetic.

To help review cases, follow the [human evaluation protocol](../eval/PROTOCOL.md).
