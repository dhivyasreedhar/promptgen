import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam } from "@anthropic-ai/sdk/resources/messages/messages.js";
import OpenAI from "openai";
import type { AppConfig } from "../config.js";

export const ENGINE_NAMES = ["openai", "anthropic"] as const;
export type EngineName = (typeof ENGINE_NAMES)[number];

export interface EngineAnswer { text: string; citedUrls: string[] }

/** An AI product that answers a buyer's question. Implement this to add another engine. */
export interface AnswerEngine {
  readonly name: string;
  answer(question: string, signal?: AbortSignal): Promise<EngineAnswer>;
}

export function createEngines(config: AppConfig, requested?: EngineName[]): AnswerEngine[] {
  const keys = { openai: config.openaiApiKey, anthropic: config.anthropicApiKey };
  const names = requested ?? ENGINE_NAMES.filter(name => keys[name]);
  const engines = [...new Set(names)].map(name => {
    const apiKey = keys[name];
    if (!apiKey) throw new Error(`${name.toUpperCase()}_API_KEY is required for the ${name} engine`);
    return name === "openai" ? new OpenAIEngine(apiKey, config.openaiModel, config.modelTimeoutMs)
      : new AnthropicEngine(apiKey, config.anthropicModel, config.modelTimeoutMs);
  });
  if (engines.length === 0) throw new Error("Set OPENAI_API_KEY or ANTHROPIC_API_KEY to audit AI visibility");
  return engines;
}

// Both engines receive the question verbatim, with no system prompt and no
// mention of the tracked company: any hint would bias the measurement.

class OpenAIEngine implements AnswerEngine {
  readonly name: string;
  private readonly client: OpenAI;
  constructor(apiKey: string, private readonly model: string, timeout: number) {
    this.client = new OpenAI({ apiKey, timeout, maxRetries: 2 }); this.name = `openai:${model}`;
  }

  async answer(question: string, signal?: AbortSignal): Promise<EngineAnswer> {
    const response = await this.client.responses.create({ model: this.model, input: question, tools: [{ type: "web_search" }] }, { signal });
    if (response.status !== "completed" || !response.output_text) throw new Error(`OpenAI returned no complete answer (${response.status ?? "unknown"})`);
    const citedUrls = response.output.flatMap(item => item.type === "message" ? item.content : [])
      .flatMap(part => part.type === "output_text" ? part.annotations : [])
      .flatMap(annotation => annotation.type === "url_citation" ? [annotation.url] : []);
    return { text: response.output_text, citedUrls: [...new Set(citedUrls)] };
  }
}

class AnthropicEngine implements AnswerEngine {
  readonly name: string;
  private readonly client: Anthropic;
  constructor(apiKey: string, private readonly model: string, timeout: number) {
    this.client = new Anthropic({ apiKey, timeout, maxRetries: 2 }); this.name = `anthropic:${model}`;
  }

  async answer(question: string, signal?: AbortSignal): Promise<EngineAnswer> {
    const messages: MessageParam[] = [{ role: "user", content: question }];
    const citedUrls = new Set<string>();
    let text = "";
    // Long server-side searches return pause_turn and continue when echoed back.
    for (let turn = 0; turn < 4; turn += 1) {
      const response = await this.client.messages.create({ model: this.model, max_tokens: 4_000, messages,
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }] }, { signal });
      for (const block of response.content) {
        if (block.type !== "text") continue;
        text += block.text;
        for (const citation of block.citations ?? []) if (citation.type === "web_search_result_location") citedUrls.add(citation.url);
      }
      if (response.stop_reason === "pause_turn") { messages.push({ role: "assistant", content: response.content }); continue; }
      if (response.stop_reason !== "end_turn" || !text) throw new Error(`Anthropic returned no complete answer (${response.stop_reason})`);
      return { text, citedUrls: [...citedUrls] };
    }
    throw new Error("Anthropic did not finish answering");
  }
}
