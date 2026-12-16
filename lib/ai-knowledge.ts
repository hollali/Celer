/**
 * Celer support knowledge base and deterministic matching.
 * Used both as retrieval context for the LLM and as an offline fallback.
 */

export interface KnowledgeEntry {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
}

export const SUPPORT_KB: KnowledgeEntry[] = [
  {
    id: "cancel-ride",
    question: "How do I cancel a ride?",
    answer:
      "Open the Rides tab (or the active ride banner) and tap Cancel on the active ride. You can cancel while the ride is requested, accepted or after the driver arrives. Once the trip is in progress, cancellation is handled by the driver.",
    keywords: ["cancel", "cancellation", "stop ride", "abort"],
  },
  {
    id: "payment",
    question: "When and how do I pay?",
    answer:
      "Payment happens after the trip is completed. Open the ride in the Rides tab and choose Paystack (card), Mobile Money or Cash. The fare is shown before you pay, and promo discounts are applied at checkout.",
    keywords: ["pay", "payment", "fare", "card", "cash", "charged", "price"],
  },
  {
    id: "momo",
    question: "How does Mobile Money work?",
    answer:
      "At payment choose Mobile Money, enter your number (for example 024 123 4567), and pick MTN, Vodafone or AirtelTigo. We detect the provider from the number. You'll get a prompt on your phone to approve the payment.",
    keywords: ["momo", "mobile money", "mtn", "vodafone", "airteltigo", "prompt"],
  },
  {
    id: "promo",
    question: "How do I use a promo code?",
    answer:
      "Open Promotions from your Profile, copy or apply a code, then enter it on the payment screen before paying. Only one promo can be applied per ride, and some codes have a minimum fare.",
    keywords: ["promo", "promotion", "discount", "coupon", "code", "offer"],
  },
  {
    id: "no-driver",
    question: "No driver accepted my ride",
    answer:
      "Requests are offered to nearby online drivers for up to 30 minutes. If nobody accepts, cancel the request and try again, or move to a busier area. You can also check the map to see available drivers around you.",
    keywords: ["no driver", "driver", "waiting", "searching", "not accepted", "stuck"],
  },
  {
    id: "driver-late",
    question: "My driver is late or not moving",
    answer:
      "Open the active ride to see live status and the driver's distance. You can call or message the driver from the tracking screen. If they don't arrive, cancel and request another ride.",
    keywords: ["late", "waiting", "not moving", "where is driver", "arriving"],
  },
  {
    id: "lost-item",
    question: "I left an item in the car",
    answer:
      "Open Ride History, find the trip and note the driver and ride ID, then contact support from Help with those details. We'll reach out to the driver for you.",
    keywords: ["lost", "left", "forgot", "item", "phone in car", "bag"],
  },
  {
    id: "refund",
    question: "I need a refund or was charged twice",
    answer:
      "Send us a support ticket from Help with the ride ID and a short description. Duplicate charges are verified against the payment reference and refunded to the original method.",
    keywords: ["refund", "charged twice", "double charge", "wrong amount", "money back"],
  },
  {
    id: "safety",
    question: "I feel unsafe during a ride",
    answer:
      "If you are in immediate danger call 191 (Ghana Police). Otherwise use Safety in your Profile: Emergency SOS, share trip with trusted contacts, or message the Safety Team from Chat. Every ride shows the driver's details and plate.",
    keywords: ["unsafe", "safety", "emergency", "sos", "danger", "harassment", "police"],
  },
  {
    id: "rating",
    question: "How do ratings work?",
    answer:
      "After a completed ride, tap Rate from the Rides or Ride History screen. Star ratings update the driver's average, and your comment helps us act on problems. Ratings can only be submitted once per ride.",
    keywords: ["rating", "rate", "review", "stars", "feedback", "driver rating"],
  },
  {
    id: "become-driver",
    question: "How do I become a driver?",
    answer:
      "From your Profile choose Become a Driver and complete the application: personal details, vehicle information and documents (licence, insurance, vehicle photo). Applications are reviewed before you can go online.",
    keywords: ["drive", "driver application", "earn", "become driver", "apply to drive"],
  },
  {
    id: "account-data",
    question: "Delete my account or download my data",
    answer:
      "Open Profile → Legal & Privacy. There you can export your data as JSON or delete your Celer data (this also signs you out). Analytics and marketing consent switches are on the same screen.",
    keywords: ["delete", "account", "data", "export", "privacy", "download"],
  },
];

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "you",
  "your",
  "with",
  "how",
  "does",
  "did",
  "can",
  "could",
  "would",
  "should",
  "what",
  "when",
  "where",
  "why",
  "who",
  "this",
  "that",
  "there",
  "here",
  "have",
  "has",
  "had",
  "was",
  "were",
  "are",
  "is",
  "am",
  "be",
  "been",
  "being",
  "not",
  "but",
  "from",
  "into",
  "onto",
  "about",
  "please",
  "need",
  "want",
  "get",
  "got",
  "my",
  "me",
  "i",
  "a",
  "an",
  "to",
  "of",
  "in",
  "on",
  "it",
  "do",
]);

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(text: string): string[] {
  return normalizeText(text)
    .split(" ")
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

/** Keyword overlap between a query and one knowledge entry. */
export function scoreEntry(query: string, entry: KnowledgeEntry): number {
  const normalizedQuery = normalizeText(query);
  const words = new Set(normalizedQuery.split(" ").filter(Boolean));
  const tokens = new Set(tokenize(query));
  let score = 0;

  for (const keyword of entry.keywords) {
    const normalizedKeyword = normalizeText(keyword);
    if (!normalizedKeyword) continue;

    if (normalizedKeyword.includes(" ")) {
      // Phrases must appear together.
      if (normalizedQuery.includes(normalizedKeyword)) score += 3;
    } else if (words.has(normalizedKeyword)) {
      // Whole-word matches only: "pay" must not match "payment".
      score += 2;
    } else if (normalizedKeyword.length >= 5 && normalizedQuery.includes(normalizedKeyword)) {
      // Longer stems may match inside a word ("refund" in "refunds").
      score += 1;
    }
  }

  for (const token of tokenize(entry.question)) {
    if (tokens.has(token)) score += 0.5;
  }

  return score;
}

export function findBestFaq(
  query: string,
  kb: KnowledgeEntry[] = SUPPORT_KB,
): { entry: KnowledgeEntry; score: number } | null {
  let best: { entry: KnowledgeEntry; score: number } | null = null;
  for (const entry of kb) {
    const score = scoreEntry(query, entry);
    if (!best || score > best.score) best = { entry, score };
  }
  return best && best.score > 0 ? best : null;
}

/** Deterministic reply used when no LLM is configured (or it fails). */
export function buildFallbackSupportReply(query: string): string {
  const match = findBestFaq(query);
  if (match) {
    return `${match.entry.answer}\n\nIf that doesn't solve it, reply here with your ride ID and a human agent will jump in.`;
  }
  return "Thanks for reaching out. I couldn't find a specific answer to that yet, so I've flagged it for our support team and a human agent will follow up here. For anything urgent or unsafe, call 191 or use Safety in your Profile.";
}

/** Heuristic ticket priority, also used as a fallback for AI classification. */
export function suggestPriority(subject: string, message: string): "low" | "medium" | "high" | "urgent" {
  const text = normalizeText(`${subject} ${message}`);

  const urgent = ["emergency", "accident", "police", "threat", "harassment", "unsafe", "sos", "assault", "fraud"];
  const high = ["refund", "charged", "payment", "driver", "cancel", "lost", "stuck", "double"];
  const low = ["suggestion", "feedback", "question", "feature", "idea"];

  if (urgent.some((word) => text.includes(word))) return "urgent";
  if (high.some((word) => text.includes(word))) return "high";
  if (low.some((word) => text.includes(word))) return "low";
  return "medium";
}
