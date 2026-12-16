import { completeJson, isAiEnabled } from "./ai";

/**
 * Driver document verification.
 * When an AI vision model is configured it reads the uploaded documents and
 * compares them with what the driver entered. Otherwise the application is
 * marked for manual review, which is the safe default.
 */

export type DocumentCheckStatus = "verified" | "needs_review" | "manual_review";

export interface DocumentCheck {
  field: "name" | "license_number" | "vehicle_plate";
  expected: string;
  found: string;
  status: "pass" | "fail" | "unknown";
}

export interface DocumentVerification {
  status: DocumentCheckStatus;
  checks: DocumentCheck[];
  summary: string;
}

export interface ExpectedDriverDetails {
  firstName: string;
  lastName: string;
  licenseNumber: string;
  vehiclePlate: string;
}

interface ExtractedDocumentFields {
  name?: string;
  license_number?: string;
  vehicle_plate?: string;
  expiry_date?: string;
  readable?: boolean;
}

/** Uppercase alphanumerics only, so "GR-1234-20" and "gr 1234 20" compare equal. */
export function normalizeDocumentValue(value?: string | null): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Best-effort field extraction from OCR/vision text (used in tests and as a fallback). */
export function extractFieldsFromText(text: string): ExtractedDocumentFields {
  const license =
    text.match(/(?:licen[cs]e|dl)\s*(?:number|no\.?|#)?\s*[:\-]?\s*([A-Z]{1,3}[-\s]?\d{5,12})/i)?.[1] ??
    undefined;

  const plate =
    text.match(/(?:plate|registration)\s*(?:number|no\.?|#)?\s*[:\-]?\s*([A-Z0-9]{2,4}[-\s]?\d{2,4}[-\s]?\d{0,2})/i)?.[1] ??
    text.match(/\b([A-Z]{2}[-\s]?\d{3,4}[-\s]?\d{0,2})\b/)?.[1] ??
    undefined;

  const expiry = text.match(
    /(?:expir\w*|valid until)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/i,
  )?.[1];

  return {
    license_number: license?.trim(),
    vehicle_plate: plate?.trim(),
    expiry_date: expiry,
  };
}

function nameMatches(expected: string, found: string): boolean {
  const expectedTokens = expected.toLowerCase().split(/\s+/).filter(Boolean);
  const foundLower = found.toLowerCase();
  return expectedTokens.length > 0 && expectedTokens.every((token) => foundLower.includes(token));
}

export function compareDocumentFields(
  expected: ExpectedDriverDetails,
  extracted: ExtractedDocumentFields,
): DocumentCheck[] {
  const checks: DocumentCheck[] = [];

  const expectedName = `${expected.firstName} ${expected.lastName}`.trim();
  checks.push({
    field: "name",
    expected: expectedName,
    found: extracted.name || "",
    status: !extracted.name ? "unknown" : nameMatches(expectedName, extracted.name) ? "pass" : "fail",
  });

  checks.push({
    field: "license_number",
    expected: expected.licenseNumber,
    found: extracted.license_number || "",
    status: !extracted.license_number
      ? "unknown"
      : normalizeDocumentValue(extracted.license_number) ===
          normalizeDocumentValue(expected.licenseNumber)
        ? "pass"
        : "fail",
  });

  checks.push({
    field: "vehicle_plate",
    expected: expected.vehiclePlate,
    found: extracted.vehicle_plate || "",
    status: !extracted.vehicle_plate
      ? "unknown"
      : normalizeDocumentValue(extracted.vehicle_plate) ===
          normalizeDocumentValue(expected.vehiclePlate)
        ? "pass"
        : "fail",
  });

  return checks;
}

export async function verifyDriverDocuments({
  documents,
  expected,
}: {
  documents: Record<string, string>;
  expected: ExpectedDriverDetails;
}): Promise<DocumentVerification> {
  if (!isAiEnabled) {
    return {
      status: "manual_review",
      checks: [],
      summary:
        "Automatic document checks are not configured. A human reviewer will verify your documents.",
    };
  }

  const imageUrls = Object.values(documents).filter(
    (url) => typeof url === "string" && /^https?:\/\//.test(url),
  );
  if (imageUrls.length === 0) {
    return {
      status: "manual_review",
      checks: [],
      summary: "No document images were provided for automatic checks.",
    };
  }

  const extracted = await completeJson<ExtractedDocumentFields>({
    messages: [
      {
        role: "system",
        content:
          "You read driver onboarding documents (driver licence, insurance, vehicle registration). Extract the driver's full name, licence number, vehicle plate and expiry date. Reply with JSON keys: name, license_number, vehicle_plate, expiry_date, readable.",
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Expected driver: ${expected.firstName} ${expected.lastName}; licence ${expected.licenseNumber}; plate ${expected.vehiclePlate}. Read these documents:`,
          },
          ...imageUrls.slice(0, 3).map((url) => ({
            type: "image_url" as const,
            image_url: { url },
          })),
        ],
      },
    ],
    maxTokens: 300,
  });

  if (!extracted) {
    return {
      status: "manual_review",
      checks: [],
      summary: "Documents could not be read automatically. A human reviewer will check them.",
    };
  }

  const checks = compareDocumentFields(expected, extracted);
  const failures = checks.filter((check) => check.status === "fail");

  return {
    status: failures.length > 0 ? "needs_review" : "verified",
    checks,
    summary:
      failures.length > 0
        ? `${failures.length} field(s) did not match. A reviewer will take a look.`
        : "All checked fields matched the submitted documents.",
  };
}
