import {
  compareDocumentFields,
  extractFieldsFromText,
  normalizeDocumentValue,
} from "@/lib/document-verification";

const expected = {
  firstName: "Kwame",
  lastName: "Mensah",
  licenseNumber: "DL-123456",
  vehiclePlate: "GR-1234-20",
};

describe("normalizeDocumentValue", () => {
  it("strips separators and case", () => {
    expect(normalizeDocumentValue("gr-1234 20")).toBe("GR123420");
    expect(normalizeDocumentValue(null)).toBe("");
  });
});

describe("extractFieldsFromText", () => {
  it("extracts a labelled licence number", () => {
    const result = extractFieldsFromText("Driver License No: DL-123456");
    expect(normalizeDocumentValue(result.license_number)).toBe("DL123456");
  });

  it("extracts a labelled plate", () => {
    const result = extractFieldsFromText("Registration Plate: GR-1234-20");
    expect(normalizeDocumentValue(result.vehicle_plate)).toBe("GR123420");
  });

  it("extracts an expiry date", () => {
    const result = extractFieldsFromText("Licence expires 2027-05-31");
    expect(result.expiry_date).toBe("2027-05-31");
  });
});

describe("compareDocumentFields", () => {
  it("passes when everything matches", () => {
    const checks = compareDocumentFields(expected, {
      name: "Kwame Mensah",
      license_number: "DL 123456",
      vehicle_plate: "GR 1234 20",
    });
    expect(checks.every((check) => check.status === "pass")).toBe(true);
  });

  it("fails mismatched values", () => {
    const checks = compareDocumentFields(expected, {
      name: "Ama Boateng",
      license_number: "DL-999999",
      vehicle_plate: "GT-0000-11",
    });
    expect(checks.filter((check) => check.status === "fail")).toHaveLength(3);
  });

  it("marks missing fields as unknown instead of failing", () => {
    const checks = compareDocumentFields(expected, {});
    expect(checks.every((check) => check.status === "unknown")).toBe(true);
  });

  it("matches names that contain the expected tokens", () => {
    const checks = compareDocumentFields(expected, { name: "Kwame K. Mensah" });
    expect(checks.find((check) => check.field === "name")?.status).toBe("pass");
  });
});
