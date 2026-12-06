import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeAnswer, summarize } from "../src/aeo/analyze.js";
import { parseAuditFlags, readLatestAudit, renderMarkdown, runAudit, saveAudit } from "../src/aeo/audit.js";
import type { AnswerEngine } from "../src/aeo/engines.js";
import { resolveCompany } from "../src/company.js";
import type { CompanyConfig } from "../src/types.js";

const company: CompanyConfig = { id: "acme", name: "Acme", domain: "acme.com", category: "widgets", githubOrganizations: [], enabledSources: ["web"] };
const brand = { name: "Acme", domain: "acme.com", competitors: ["Globex", "Initech"] };
const prompts = [{ id: "p1", text: "Which widget platforms scale?" }, { id: "p2", text: "Which widget tools are cheap?" }];

describe("answer analysis", () => {
  it("orders the company against competitors by first mention", () => {
    expect(analyzeAnswer("Try Globex, then **ACME**.", ["https://docs.acme.com/a"], brand)).toEqual({
      mentioned: true, cited: true, position: 2, competitorsMentioned: ["Globex"], citedDomains: ["docs.acme.com"] });
  });
  it("does not match names inside other words, lookalike domains, or bare links", () => {
    const result = analyzeAnswer("Acmeify is fine. See [this](https://acme.com/x).", ["https://notacme.com", "not a url"], brand);
    expect(result).toMatchObject({ mentioned: false, cited: false, position: null });
  });
  it("excludes failures from rates and reports unknowns as null", () => {
    const hit = analyzeAnswer("Acme and Globex", [], brand);
    expect(summarize([hit, undefined], true)).toMatchObject({ answered: 1, failed: 1, mentionRate: 1, shareOfVoice: 0.5 });
    expect(summarize([undefined], false)).toMatchObject({ answered: 0, mentionRate: null, shareOfVoice: null });
  });
});

describe("visibility audit", () => {
  const good: AnswerEngine = { name: "good", answer: async question => ({ text: question.includes("cheap") ? "Use Globex" : "Use Acme", citedUrls: ["https://reviews.example/x"] }) };
  const down: AnswerEngine = { name: "down", answer: async () => { throw new Error("offline"); } };

  it("sends prompts verbatim and reports gaps without counting an outage as one", async () => {
    const asked: string[] = [];
    const spy: AnswerEngine = { name: "good", answer: question => { asked.push(question); return good.answer(question); } };
    const report = await runAudit(company, prompts, [spy, down], ["Globex"]);
    expect(asked).toEqual(prompts.map(item => item.text));
    expect(report.summary).toMatchObject({ answered: 2, failed: 2, mentionRate: 0.5 });
    expect(report.gaps).toEqual([{ promptId: "p2", prompt: prompts[1]!.text, missingFrom: ["good"], competitorsMentioned: ["Globex"], citedDomains: ["reviews.example"] }]);
    expect(renderMarkdown(report)).toContain("| down | 0 | 2 | n/a |");
  });

  it("keeps the last usable audit when a later one fails entirely", async () => {
    const runsDir = await mkdtemp(path.join(tmpdir(), "promptgen-audit-"));
    try {
      expect(await readLatestAudit({ runsDir }, "acme")).toBeUndefined();
      await saveAudit({ runsDir }, await runAudit(company, prompts, [good], []));
      await saveAudit({ runsDir }, await runAudit(company, prompts, [down], []));
      expect((await readLatestAudit({ runsDir }, "acme"))?.summary.answered).toBe(2);
    } finally { await rm(runsDir, { recursive: true, force: true }); }
  });

  it("rejects unknown options instead of ignoring them", () => {
    expect(parseAuditFlags(["--engines=openai", "--competitors=Big Co, Globex", "--limit=3"])).toEqual({ engines: ["openai"], competitors: ["Big Co", "Globex"], limit: 3 });
    expect(() => parseAuditFlags(["--engines=nope"])).toThrow("Unknown engine");
    expect(() => parseAuditFlags(["--limit=0"])).toThrow("Invalid audit option");
  });

  it("resolves configured companies and arbitrary public domains", () => {
    expect(resolveCompany({ companies: [company] }, "acme")).toBe(company);
    expect(resolveCompany({ companies: [company] }, "https://www.acme.com/x")).toBe(company);
    expect(resolveCompany({ companies: [company] }, "other.dev")).toMatchObject({ id: "domain-other-dev", enabledSources: ["web"] });
    expect(() => resolveCompany({ companies: [] }, "localhost")).toThrow();
  });
});
