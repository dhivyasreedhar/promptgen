import { isIP } from "node:net";
import type { AppConfig } from "./config.js";
import type { CompanyConfig } from "./types.js";

/** Resolve a configured company by ID or domain; any other public domain becomes a public-only company. */
export function resolveCompany(config: Pick<AppConfig, "companies">, idOrDomain: string): CompanyConfig {
  const byId = config.companies.find(item => item.id === idOrDomain);
  if (byId) return byId;
  const domain = normalizeDomain(idOrDomain).replace(/^www\./, "");
  return config.companies.find(item => item.domain === domain) ?? publicCompany(domain);
}

export function normalizeDomain(value: unknown): string {
  if (typeof value !== "string" || value.length > 253) throw new Error("Enter a valid company domain");
  let hostname: string;
  try { hostname = new URL(value.includes("://") ? value : `https://${value}`).hostname.toLowerCase().replace(/\.$/, ""); }
  catch { throw new Error("Enter a valid company domain"); }
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(hostname) || hostname.includes("..") || isIP(hostname) || hostname === "localhost") throw new Error("Enter a public company domain");
  return hostname;
}

export function publicCompany(domain: string): CompanyConfig {
  const bare = domain.replace(/^www\./, "");
  const label = bare.split(".")[0] ?? bare;
  return {
    id: `domain-${bare.replaceAll(/[^a-z0-9]+/g, "-")}`,
    name: label.charAt(0).toUpperCase() + label.slice(1), domain: bare,
    category: "company or product", githubOrganizations: [], enabledSources: ["web"],
  };
}
