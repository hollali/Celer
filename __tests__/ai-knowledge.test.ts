import {
  buildFallbackSupportReply,
  findBestFaq,
  normalizeText,
  suggestPriority,
  tokenize,
} from "@/lib/ai-knowledge";

describe("normalizeText / tokenize", () => {
  it("lowercases and strips punctuation", () => {
    expect(normalizeText("Where is my DRIVER?!")).toBe("where is my driver");
  });

  it("drops stopwords and short tokens", () => {
    expect(tokenize("How do I cancel my ride?")).toEqual(["cancel", "ride"]);
  });
});

describe("findBestFaq", () => {
  it("matches a cancellation question", () => {
    const result = findBestFaq("I want to cancel my ride");
    expect(result?.entry.id).toBe("cancel-ride");
  });

  it("matches a Mobile Money question", () => {
    const result = findBestFaq("my MTN momo payment failed");
    expect(result?.entry.id).toBe("momo");
  });

  it("matches a lost item question", () => {
    const result = findBestFaq("I left my bag in the car");
    expect(result?.entry.id).toBe("lost-item");
  });

  it("returns null when nothing matches", () => {
    expect(findBestFaq("zzzz qqqq")).toBeNull();
  });
});

describe("buildFallbackSupportReply", () => {
  it("uses the matching answer", () => {
    const reply = buildFallbackSupportReply("how do refunds work");
    expect(reply).toContain("support ticket");
  });

  it("falls back to a human handoff", () => {
    const reply = buildFallbackSupportReply("zzzz qqqq");
    expect(reply).toContain("human agent");
  });
});

describe("suggestPriority", () => {
  it("marks safety issues urgent", () => {
    expect(suggestPriority("Help", "I feel unsafe, the driver threatened me")).toBe("urgent");
  });

  it("marks payment issues high", () => {
    expect(suggestPriority("Refund", "I was charged twice for ride 12")).toBe("high");
  });

  it("marks feedback low", () => {
    expect(suggestPriority("Suggestion", "Please add a feature idea")).toBe("low");
  });

  it("defaults to medium", () => {
    expect(suggestPriority("Hello", "Just saying hi")).toBe("medium");
  });
});
