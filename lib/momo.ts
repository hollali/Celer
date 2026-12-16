export type MoMoProvider = "mtn" | "vodafone" | "airteltigo";

export const MOMO_PROVIDERS: MoMoProvider[] = ["mtn", "vodafone", "airteltigo"];

export const MOMO_PROVIDER_LABELS: Record<MoMoProvider, string> = {
  mtn: "MTN MoMo",
  vodafone: "Vodafone Cash",
  airteltigo: "AirtelTigo Money",
};

// Ghanaian mobile prefixes (leading 0 form).
export const PROVIDER_PREFIXES: Record<MoMoProvider, string[]> = {
  mtn: ["024", "054", "055", "059", "025"],
  vodafone: ["020", "050"],
  airteltigo: ["026", "027", "056", "057"],
};

function toLocalDigits(input: string): string {
  const digits = (input || "").replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("233")) local = local.slice(3);
  if (!local.startsWith("0")) local = `0${local}`;
  return local;
}

/**
 * Normalizes a Ghanaian phone number to E.164 (+233XXXXXXXXX).
 * Accepts "024 123 4567", "241234567", "+233 24 123 4567", "233241234567".
 * Returns null when the number is not a valid 10-digit local number.
 */
export function normalizeGhanaPhone(input: string): string | null {
  const digits = (input || "").replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("233")) local = local.slice(3);
  if (local.startsWith("0")) local = local.slice(1);
  if (local.length !== 9) return null;
  return `+233${local}`;
}

/** Detects the Mobile Money provider from a Ghanaian phone number prefix. */
export function detectProvider(input: string): MoMoProvider | null {
  const local = toLocalDigits(input);
  if (local.length < 3) return null;
  const prefix = local.slice(0, 3);
  for (const provider of MOMO_PROVIDERS) {
    if (PROVIDER_PREFIXES[provider].includes(prefix)) return provider;
  }
  return null;
}

/** Formats a number for display, e.g. "024 123 4567". */
export function formatGhanaPhone(input: string): string {
  const local = toLocalDigits(input).slice(0, 10);
  const parts = [local.slice(0, 3), local.slice(3, 6), local.slice(6, 10)].filter(Boolean);
  return parts.join(" ");
}
