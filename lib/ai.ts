/**
 * Minimal, provider-agnostic LLM client (OpenAI-compatible chat completions).
 * Server-only: never import this from a screen.
 *
 * Configure with:
 *   AI_API_KEY=...
 *   AI_BASE_URL=https://api.openai.com/v1   (or any compatible gateway)
 *   AI_MODEL=gpt-4o-mini
 *
 * Without AI_API_KEY every helper returns null and callers fall back to
 * deterministic behaviour, so the app works with or without AI configured.
 */

const AI_API_KEY = process.env.AI_API_KEY;
const AI_BASE_URL = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const AI_MODEL = process.env.AI_MODEL || "gpt-4o-mini";
const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 15000;

export const isAiEnabled = Boolean(AI_API_KEY);

export type AiContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string | AiContentPart[];
}

interface CompleteOptions {
  messages: AiMessage[];
  temperature?: number;
  maxTokens?: number;
}

export async function completeText({
  messages,
  temperature = 0.3,
  maxTokens = 400,
}: CompleteOptions): Promise<string | null> {
  if (!AI_API_KEY) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.error("AI request failed:", response.status, await response.text());
      return null;
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    return typeof content === "string" ? content.trim() : null;
  } catch (err) {
    console.error("AI request error:", (err as Error).message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Asks for JSON and parses the first JSON object in the reply. */
export async function completeJson<T>(options: CompleteOptions): Promise<T | null> {
  const text = await completeText({
    ...options,
    messages: [
      ...options.messages,
      { role: "user", content: "Respond with valid JSON only, no prose or markdown." },
    ],
  });
  if (!text) return null;

  try {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) return null;
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
