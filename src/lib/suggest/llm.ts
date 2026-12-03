import Anthropic from "@anthropic-ai/sdk";
import { getModel } from "../extract";
import { buildPrompt, llmToolSchema, parseLlmSuggestions } from "./prompt";
import type { LlmRanker } from "./types";

export function llmAvailable() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/** Real Claude-backed ranker. One attempt, short timeout: suggestions must never slow capture. */
export const claudeRanker: LlmRanker = async ({ receipt, accounts, examples, userRole, habits }) => {
  const client = new Anthropic({ timeout: 20_000, maxRetries: 0 });
  const res = await client.messages.create({
    model: getModel(),
    max_tokens: 800,
    tools: [llmToolSchema],
    tool_choice: { type: "auto" },
    messages: [{ role: "user", content: buildPrompt(receipt, accounts, examples, userRole, habits) }],
  });
  const block = res.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") return [];
  return parseLlmSuggestions(block.input, accounts);
};
