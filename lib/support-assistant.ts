import { completeText, isAiEnabled } from "./ai";
import { buildFallbackSupportReply, SUPPORT_KB } from "./ai-knowledge";

export interface ChatTurn {
  sender_type: string;
  text: string;
}

/**
 * Generates a support reply. Falls back to deterministic FAQ matching when
 * no LLM is configured or the call fails, so support never goes silent.
 */
export async function generateSupportReply(
  userMessage: string,
  history: ChatTurn[] = [],
): Promise<string> {
  const fallback = buildFallbackSupportReply(userMessage);
  if (!isAiEnabled) return fallback;

  const knowledge = SUPPORT_KB.map((entry) => `Q: ${entry.question}\nA: ${entry.answer}`).join(
    "\n\n",
  );

  const reply = await completeText({
    messages: [
      {
        role: "system",
        content: `You are Celer's in-app support assistant for a ride-hailing app in Ghana. Be concise (max 120 words), friendly and practical. Use this knowledge:\n${knowledge}\nRules: if unsure, say a human agent will follow up; never invent fares, refunds or timelines; for emergencies tell them to call 191.`,
      },
      ...history.slice(-6).map((turn) => ({
        role: (turn.sender_type === "user" ? "user" : "assistant") as "user" | "assistant",
        content: turn.text,
      })),
      { role: "user", content: userMessage },
    ],
    maxTokens: 250,
  });

  return reply || fallback;
}
