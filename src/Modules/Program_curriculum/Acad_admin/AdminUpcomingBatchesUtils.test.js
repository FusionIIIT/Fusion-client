import { describe, expect, it } from "vitest";

import {
  categoryLabel,
  mapCategoryValue,
  getBatchForBranch,
  getStudentFieldValue,
} from "./AdminUpcomingBatchesUtils";
import {
  STUDENT_FIELDS_CONFIG,
  STUDENT_TABLE_COLUMNS,
} from "./AdminUpcomingBatchesConstants";

const categoryColumn = STUDENT_TABLE_COLUMNS.find((c) => c.key === "category");

describe("category vocabulary", () => {
  it("offers exactly the codes the database stores", () => {
    expect(STUDENT_FIELDS_CONFIG.category.options.map((o) => o.value)).toEqual([
      "GEN",
      "OBC",
      "SC",
      "ST",
      "EWS",
    ]);
  });

  it("shows a reader the words, not the code", () => {
    expect(categoryLabel("GEN")).toBe("General");
    expect(categoryLabel("EWS")).toBe("Economically Weaker Section");
    expect(categoryLabel("SC")).toBe("Scheduled Caste");
  });

  it("passes through anything it does not recognise rather than blanking it", () => {
    expect(categoryLabel("OBC-NCL")).toBe("OBC-NCL");
    expect(categoryLabel("")).toBe("");
  });

  it("gives the edit form a value its category list offers", () => {
    const codes = STUDENT_FIELDS_CONFIG.category.options.map((o) => o.value);
    ["GEN", "OBC", "SC", "ST", "EWS"].forEach((stored) =>
      expect(mapCategoryValue(stored)).toBe(stored),
    );
    expect(mapCategoryValue("General")).toBe("GEN");
    expect(mapCategoryValue("OBC-NCL")).toBe("OBC");
    expect(mapCategoryValue("GEN-EWS")).toBe("EWS");
    expect(mapCategoryValue("Scheduled Tribe")).toBe("ST");
    expect(mapCategoryValue("OPEN")).toBe("GEN");
    ["GEN", "OBC", "EWS", "General", "OPEN"].forEach((stored) =>
      expect(codes).toContain(mapCategoryValue(stored)),
    );
  });
});

describe("getStudentFieldValue", () => {
  it("renders the category cell as the label", () => {
    expect(getStudentFieldValue({ category: "GEN" }, categoryColumn)).toBe(
      "General",
    );
    expect(getStudentFieldValue({ category: "EWS" }, categoryColumn)).toBe(
      "Economically Weaker Section",
    );
  });

  it("still shows a dash when the student has no category", () => {
    expect(getStudentFieldValue({}, categoryColumn)).toBe("-");
  });
});

describe("getBatchForBranch", () => {
  const batches = [
    {
      id: 1,
      name: "PhD (Odd)",
      discipline: "QS",
      disciplineName: "Quantum Systems",
    },
    {
      id: 2,
      name: "PhD (Even)",
      discipline: "QS",
      disciplineName: "Quantum Systems",
    },
  ];

  it("matches database-provided discipline names without a lookup table", () => {
    expect(getBatchForBranch("Quantum Systems", batches, "odd")?.id).toBe(1);
  });

  it("also accepts the database-provided acronym", () => {
    expect(getBatchForBranch("QS", batches, "even")?.id).toBe(2);
  });

  it("does not allocate a student to another intake", () => {
    expect(getBatchForBranch("Quantum Systems", batches, "summer")).toBeNull();
  });
});

describe("upload preview cells", () => {
  // shaped as process_excel_upload returns a row for the UG template -- the
  // spreadsheet's own headings, not camelCase -- with invented values
  const ROW = {
    jee_app_no: "100000000001",
    "Institute Roll Number": "00TST001",
    Name: "Test Student",
    Discipline: "Computer Science and Engineering",
    Category: "SC",
    "Institute Email ID": "00TST001@example.test",
    "Father's Name": "Test Father",
    "Mother's Name": "Test Mother",
    "Full Address": "1 Example Road, Example City, 000000",
  };

  const columnFor = (key) =>
    STUDENT_TABLE_COLUMNS.find((column) => column.key === key);

  it.each([
    ["rollNumber", "00TST001"],
    ["name", "Test Student"],
    ["fname", "Test Father"],
    ["mname", "Test Mother"],
    ["jeeAppNo", "100000000001"],
    ["instituteEmail", "00TST001@example.test"],
    ["category", "Scheduled Caste"],
  ])("reads %s from the spreadsheet heading", (key, expected) => {
    expect(getStudentFieldValue(ROW, columnFor(key))).toBe(expected);
  });

  it("reads the address and the discipline", () => {
    expect(getStudentFieldValue(ROW, columnFor("address"))).toContain(
      "Example City",
    );
    expect(getStudentFieldValue(ROW, columnFor("branch"))).toContain(
      "Computer Science",
    );
  });
});

describe("passport number", () => {
  it("is shown in the table and saved by the edit form", () => {
    const column = STUDENT_TABLE_COLUMNS.find(
      (c) => c.key === "passportNumber",
    );
    expect(column.label).toBe("Passport No.");
    expect(getStudentFieldValue({ passport_number: "P1234567" }, column)).toBe(
      "P1234567",
    );
    expect(STUDENT_FIELDS_CONFIG.passportNumber.backendField).toBe(
      "passport_number",
    );
  });
});
