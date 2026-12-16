import {
  detectProvider,
  formatGhanaPhone,
  normalizeGhanaPhone,
} from "@/lib/momo";

describe("normalizeGhanaPhone", () => {
  it("normalizes a local number with a leading zero", () => {
    expect(normalizeGhanaPhone("0241234567")).toBe("+233241234567");
  });

  it("normalizes a number without the leading zero", () => {
    expect(normalizeGhanaPhone("241234567")).toBe("+233241234567");
  });

  it("normalizes an international number", () => {
    expect(normalizeGhanaPhone("+233 24 123 4567")).toBe("+233241234567");
    expect(normalizeGhanaPhone("233241234567")).toBe("+233241234567");
  });

  it("ignores spaces and dashes", () => {
    expect(normalizeGhanaPhone("024 123-4567")).toBe("+233241234567");
  });

  it("rejects invalid lengths", () => {
    expect(normalizeGhanaPhone("")).toBeNull();
    expect(normalizeGhanaPhone("024123")).toBeNull();
    expect(normalizeGhanaPhone("02412345678")).toBeNull();
  });
});

describe("detectProvider", () => {
  it.each([
    ["0241234567", "mtn"],
    ["0541234567", "mtn"],
    ["0201234567", "vodafone"],
    ["0501234567", "vodafone"],
    ["0261234567", "airteltigo"],
    ["0571234567", "airteltigo"],
    ["+233241234567", "mtn"],
  ])("detects provider for %s as %s", (phone, provider) => {
    expect(detectProvider(phone)).toBe(provider);
  });

  it("returns null for unknown prefixes", () => {
    expect(detectProvider("0231234567")).toBeNull();
    expect(detectProvider("")).toBeNull();
  });
});

describe("formatGhanaPhone", () => {
  it("formats a number in groups", () => {
    expect(formatGhanaPhone("0241234567")).toBe("024 123 4567");
    expect(formatGhanaPhone("+233241234567")).toBe("024 123 4567");
  });
});
