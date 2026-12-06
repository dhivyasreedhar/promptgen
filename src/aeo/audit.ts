import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AppConfig } from "../config.js";
import { composeTrackingSet } from "../prompts/tracking-set.js";
import { EvidenceDatabase } from "../store/database.js";
import { PostgresMetadataStore } from "../store/postgres-metadata.js";
import type { CompanyConfig, TrackingPrompt } from "../types.js";
import { hash, isoNow } from "../util.js";
import { analyzeAnswer, summarize, type AnswerAnalysis, type VisibilitySummary } from "./analyze.js";
import { createEngines, ENGINE_NAMES, type AnswerEngine, type EngineName } from "./engines.js";

export interface AuditOptions { engines?: EngineName[]; competitors?: string[]; limit?: number }

export interface AuditObservation {
  promptId: string;
  prompt: string;
  engine: string;
  answer?: string;
  citedUrls: string[];
  analysis?: AnswerAnalysis;
  error?: string;
}

export interface AuditReport {
  schemaVersion: 1;
  companyId: string;
  companyName: string;
  domain: string;
  startedAt: string;
  completedAt: string;
  engines: string[];
  competitors: string[];
  summary: VisibilitySummary;
  byEngine: Record<string, VisibilitySummary>;
  /** Prompts that at least one engine answered without mentioning the company. */
  gaps: Array<{ promptId: string; prompt: string; missingFrom: string[]; competitorsMentioned: string[]; citedDomains: string[] }>;
  /** Domains answer engines relied on most: where coverage is worth earning. */
  topCitedDomains: Array<{ domain: string; answers: number }>;
  observations: AuditObservation[];
  warnings: string[];
}

export function parseAuditFlags(flags: string[]): AuditOptions {
  const options: AuditOptions = {};
  for (const flag of flags) {
    const [key, ...rest] = flag.split("=");
    const value = rest.join("=");
    const list = value.split(",").map(item => item.trim()).filter(Boolean);
    if (key === "--engines" && list.length) {
      const unknown = list.find(item => !ENGINE_NAMES.includes(item as EngineName));
      if (unknown) throw new Error(`Unknown engine: ${unknown}. Available: ${ENGINE_NAMES.join(", ")}`);
      options.engines = list as EngineName[];
    } else if (key === "--competitors" && list.length) options.competitors = list;
    else if (key === "--limit" && /^[1-9]\d*$/.test(value)) options.limit = Number(value);
    else throw new Error(`Invalid audit option: ${flag}`);
  }
  return options;
}

export async function auditCompany(config: AppConfig, company: CompanyConfig, options: AuditOptions = {}): Promise<AuditReport> {
  const engines = createEngines(config, options.engines);
  const competitors = [...new Set(options.competitors ?? company.competitors ?? [])];
  const hosted = config.postgresUrl ? new PostgresMetadataStore(config.postgresUrl, config.tenantId, config.tenantName) : undefined;
  try {
    const prompts = (await trackingPrompts(config, company, hosted)).slice(0, options.limit);
    if (prompts.length === 0) throw new Error(`No published prompts for ${company.name}. Run "run ${company.domain}" first.`);
    const report = await runAudit(company, prompts, engines, competitors);
    if (hosted) for (const item of report.observations) {
      if (!item.analysis || !item.answer) continue;
      try {
        await hosted.recordAgentObservation({ companyKey: company.id, promptKey: item.promptId, agent: item.engine, evaluatedAt: report.startedAt,
          companyMentioned: item.analysis.mentioned, citedUrls: item.citedUrls, competitors: item.analysis.competitorsMentioned, answerHash: hash(item.answer) });
      } catch (error) { report.warnings.push(`Observation for prompt ${item.promptId} was not stored: ${message(error)}`); }
    }
    return report;
  } finally { await hosted?.close(); }
}

export async function runAudit(company: CompanyConfig, prompts: Array<Pick<TrackingPrompt, "id" | "text">>, engines: AnswerEngine[], competitors: string[]): Promise<AuditReport> {
  const startedAt = isoNow();
  // Engines run in parallel; each works through its prompts in order to stay within rate limits.
  const observations = (await Promise.all(engines.map(async engine => {
    const results: AuditObservation[] = [];
    for (const prompt of prompts) {
      const base = { promptId: prompt.id, prompt: prompt.text, engine: engine.name };
      try {
        const answer = await engine.answer(prompt.text);
        results.push({ ...base, answer: answer.text, citedUrls: answer.citedUrls,
          analysis: analyzeAnswer(answer.text, answer.citedUrls, { name: company.name, domain: company.domain, competitors }) });
      } catch (error) { results.push({ ...base, citedUrls: [], error: message(error) }); }
    }
    return results;
  }))).flat();
  const hasCompetitors = competitors.length > 0;
  const domainCounts = new Map<string, number>();
  for (const item of observations) for (const domain of item.analysis?.citedDomains ?? []) domainCounts.set(domain, (domainCounts.get(domain) ?? 0) + 1);
  return {
    schemaVersion: 1, companyId: company.id, companyName: company.name, domain: company.domain, startedAt, completedAt: isoNow(),
    engines: engines.map(engine => engine.name), competitors,
    summary: summarize(observations.map(item => item.analysis), hasCompetitors),
    byEngine: Object.fromEntries(engines.map(engine => [engine.name,
      summarize(observations.filter(item => item.engine === engine.name).map(item => item.analysis), hasCompetitors)])),
    gaps: prompts.flatMap(prompt => {
      const missed = observations.filter(item => item.promptId === prompt.id && item.analysis && !item.analysis.mentioned);
      return missed.length === 0 ? [] : [{ promptId: prompt.id, prompt: prompt.text, missingFrom: missed.map(item => item.engine),
        competitorsMentioned: [...new Set(missed.flatMap(item => item.analysis?.competitorsMentioned ?? []))],
        citedDomains: [...new Set(missed.flatMap(item => item.analysis?.citedDomains ?? []))] }];
    }),
    topCitedDomains: [...domainCounts].map(([domain, answers]) => ({ domain, answers })).sort((a, b) => b.answers - a.answers || a.domain.localeCompare(b.domain)).slice(0, 15),
    observations,
    warnings: observations.filter(item => item.error).map(item => `${item.engine} failed on prompt ${item.promptId}: ${item.error}`),
  };
}

export async function saveAudit(config: Pick<AppConfig, "runsDir">, report: AuditReport): Promise<{ jsonPath: string; markdownPath: string }> {
  const directory = auditDirectory(config, report.companyId);
  await mkdir(directory, { recursive: true });
  const stem = path.join(directory, report.startedAt.replaceAll(/[:.]/g, "-"));
  const body = `${JSON.stringify(report, null, 2)}\n`;
  await writeFile(`${stem}.json`, body);
  await writeFile(`${stem}.md`, renderMarkdown(report));
  // A wholly failed audit must not replace the last usable one.
  if (report.summary.answered > 0) {
    const latest = path.join(directory, "latest.json");
    await writeFile(`${latest}.tmp`, body);
    await rename(`${latest}.tmp`, latest);
  }
  return { jsonPath: `${stem}.json`, markdownPath: `${stem}.md` };
}

export async function readLatestAudit(config: Pick<AppConfig, "runsDir">, companyId: string): Promise<AuditReport | undefined> {
  try { return JSON.parse(await readFile(path.join(auditDirectory(config, companyId), "latest.json"), "utf8")) as AuditReport; }
  catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}

export function renderMarkdown(report: AuditReport): string {
  const row = (label: string, item: VisibilitySummary) => `| ${label} | ${item.answered} | ${item.failed} | ${percent(item.mentionRate)} | ${percent(item.citationRate)} | ${item.averagePosition?.toFixed(1) ?? "n/a"} | ${percent(item.shareOfVoice)} |`;
  return [
    `# AI visibility: ${report.companyName}`, "", `${report.domain}, measured ${report.startedAt}`, "",
    "| Engine | Answers | Failed | Mentioned | Cited | Avg. position | Share of voice |", "|---|---:|---:|---:|---:|---:|---:|",
    ...Object.entries(report.byEngine).map(([name, item]) => row(name, item)), row("**All**", report.summary), "",
    "## Prompts where the company was missing", "",
    ...(report.gaps.length ? report.gaps.map(gap => `- **${gap.prompt}**\n  - Missing from: ${gap.missingFrom.join(", ")}\n  - Competitors named: ${gap.competitorsMentioned.join(", ") || "none listed"}\n  - Sources cited: ${gap.citedDomains.join(", ") || "none"}`) : ["None in the answers collected."]), "",
    "## Most-cited domains", "",
    ...(report.topCitedDomains.length ? report.topCitedDomains.map(item => `- ${item.domain}: ${item.answers}`) : ["No citations."]), "",
    ...(report.warnings.length ? ["## Warnings", "", ...report.warnings.map(item => `- ${item}`), ""] : []),
  ].join("\n");
}

async function trackingPrompts(config: AppConfig, company: CompanyConfig, hosted?: PostgresMetadataStore): Promise<TrackingPrompt[]> {
  if (!hosted) {
    using db = new EvidenceDatabase(config.dbPath);
    return db.latestResults().find(result => result.companyId === company.id)?.discoveryPrompts ?? [];
  }
  const [result, benchmarks, states] = await Promise.all([hosted.latestPublishedResult(company.id), hosted.benchmarkPrompts(company.id), hosted.promptStates(company.id)]);
  const stateById = new Map(states.map(state => [state.stableKey, state]));
  const active = (result?.discoveryPrompts ?? []).filter(prompt => stateById.get(prompt.id)?.active !== false)
    .map(prompt => ({ ...prompt, text: stateById.get(prompt.id)?.text ?? prompt.text }));
  const set = composeTrackingSet(active, benchmarks);
  return [...set.benchmarks, ...set.discovery];
}

function auditDirectory(config: Pick<AppConfig, "runsDir">, companyId: string): string { return path.join(config.runsDir, companyId, "audits"); }
function percent(value: number | null): string { return value === null ? "n/a" : `${Math.round(value * 100)}%`; }
function message(error: unknown): string { return error instanceof Error ? error.message : String(error); }
