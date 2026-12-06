# Visibility audits

An audit asks AI answer engines your tracked prompts and measures whether your company appears in the answers.

## Run one

Discover prompts first, then audit:

```bash
npx tsx src/cli.ts run yourcompany.com
npx tsx src/cli.ts audit yourcompany.com --competitors="Rival One,Rival Two"
```

| Option | Default | Meaning |
|---|---|---|
| `--engines=openai,anthropic` | Every engine with an API key | Engines to ask |
| `--competitors=A,B` | The company's `competitors` in `config/companies.json` | Brands to compare against |
| `--limit=N` | All tracked prompts | Ask only the first N prompts |

Each prompt is one web-search-enabled API call per engine, plus any retries or continued turns. The models are `OPENAI_MODEL` and `ANTHROPIC_MODEL`.

The command exits with code 1 if no engine answered.

## Metrics

| Metric | Definition |
|---|---|
| Mention rate | Share of answers whose text names your company |
| Citation rate | Share of answers citing a page on your domain or its subdomains |
| Average position | Your average order of first mention among you and the listed competitors; 1 is first |
| Share of voice | Your mentions divided by all mentions of you and the listed competitors |
| Gap | A prompt that at least one engine answered without naming you |

Average position and share of voice need competitors and show `n/a` without them. Average position counts only answers that mention you. Failed calls are left out of every rate and listed as warnings.

## Act on the results

For each gap, look at the competitors named and the sources cited:

- **Your domain is not cited:** publish a page that answers that question directly.
- **Third-party sites dominate:** those reviews, directories, and comparisons are where coverage is worth earning.
- **You are cited but not named:** your page informs the answer without positioning you as an option. Make the product's role explicit.

## Output

Files go in `runs/<company-id>/audits/`:

- `<timestamp>.md`: a readable report
- `<timestamp>.json`: every answer, citation, and measurement
- `latest.json`: the most recent audit with at least one answer, which the web UI reads

With Postgres configured, measurements are also saved as observations. Later discovery runs then give priority to prompts whose mention rate is below 50%. Reports themselves are local files, so the UI shows an audit only when it can read the same `runs/` directory.

## Limits

- **Answers vary.** The same question can get a different answer each time. Treat one audit as a sample and compare several.
- **APIs are not apps.** Consumer apps add personalization, location, and their own instructions.
- **Names are matched literally.** Matching ignores case and requires whole words. A company named after a common word will be over-counted, and misspellings are missed.
- **A mention is not an endorsement.** Sentiment is not measured.
- **Unlisted competitors are invisible.** Only the brands you list are counted.
