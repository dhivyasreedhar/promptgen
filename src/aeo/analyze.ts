export interface AnswerAnalysis {
  mentioned: boolean;
  /** The answer cites a page on the company's domain or a subdomain of it. */
  cited: boolean;
  /** 1-based order of first mention among the company and listed competitors. */
  position: number | null;
  competitorsMentioned: string[];
  citedDomains: string[];
}

/** Deterministic, so the same answer always yields the same measurement. */
export function analyzeAnswer(text: string, citedUrls: string[], brand: { name: string; domain: string; competitors: string[] }): AnswerAnalysis {
  // A link alone is a citation, not a recommendation.
  const prose = text.replace(/https?:\/\/[^\s)\]]+/gi, " ");
  const brandIndex = firstMention(prose, brand.name);
  const competitors = brand.competitors.map(name => ({ name, index: firstMention(prose, name) })).filter(item => item.index >= 0);
  const citedDomains = [...new Set(citedUrls.flatMap(hostname))];
  return {
    mentioned: brandIndex >= 0,
    cited: citedDomains.some(host => host === brand.domain || host.endsWith(`.${brand.domain}`)),
    position: brandIndex < 0 ? null : 1 + competitors.filter(item => item.index < brandIndex).length,
    competitorsMentioned: competitors.map(item => item.name),
    citedDomains,
  };
}

export interface VisibilitySummary {
  answered: number;
  failed: number;
  mentionRate: number | null;
  citationRate: number | null;
  averagePosition: number | null;
  /** Company mentions over all company and competitor mentions; null when no competitors are listed. */
  shareOfVoice: number | null;
}

/** Failed calls are excluded from every rate: an outage is not lost visibility. */
export function summarize(items: Array<AnswerAnalysis | undefined>, hasCompetitors: boolean): VisibilitySummary {
  const answered = items.filter((item): item is AnswerAnalysis => Boolean(item));
  const mentions = answered.filter(item => item.mentioned);
  const competitorMentions = answered.reduce((total, item) => total + item.competitorsMentioned.length, 0);
  return {
    answered: answered.length,
    failed: items.length - answered.length,
    mentionRate: ratio(mentions.length, answered.length),
    citationRate: ratio(answered.filter(item => item.cited).length, answered.length),
    averagePosition: hasCompetitors ? ratio(mentions.reduce((total, item) => total + (item.position ?? 0), 0), mentions.length) : null,
    shareOfVoice: hasCompetitors ? ratio(mentions.length, mentions.length + competitorMentions) : null,
  };
}

function ratio(part: number, whole: number): number | null { return whole === 0 ? null : part / whole; }

function firstMention(text: string, name: string): number {
  const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return text.search(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu"));
}

function hostname(url: string): string[] {
  try { return [new URL(url).hostname.toLowerCase().replace(/^www\./, "")]; } catch { return []; }
}
