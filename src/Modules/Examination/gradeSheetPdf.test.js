import axios from "axios";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  downloadGradeSheetPdf,
  gradeSheetFilename,
  saveBlob,
} from "./gradeSheetPdf";

vi.mock("axios", () => ({ default: { post: vi.fn() } }));

const SHEET = {
  role: "Assistant Professor",
  academicYear: "2026-27",
  semesterType: "Odd Semester",
  programmeType: "UG",
  courseId: "335",
  courseInstructorId: 1186,
  filename: "IT2002_Data_Structure_in_Python_Section_C_Grades_2026-27.pdf",
};

describe("gradeSheetFilename", () => {
  it("names the file by course code, name, section and year", () => {
    expect(
      gradeSheetFilename("IT2002 - Data Structure in Python", "C", "2026-27"),
    ).toBe("IT2002_Data_Structure_in_Python_Section_C_Grades_2026-27.pdf");
  });

  it("leaves the section out for a course without sections", () => {
    expect(
      gradeSheetFilename("OE2C02 - Discrete Structures", "", "2026-27"),
    ).toBe("OE2C02_Discrete_Structures_Grades_2026-27.pdf");
  });
});

describe("downloadGradeSheetPdf", () => {
  beforeAll(() => {
    URL.createObjectURL = vi.fn(() => "blob:pdf");
    URL.revokeObjectURL = vi.fn();
  });
  beforeEach(() => vi.clearAllMocks());

  it("asks for the PDF of the graded section and saves it", async () => {
    axios.post.mockResolvedValueOnce({ data: new Blob(["%PDF"]) });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    await downloadGradeSheetPdf(SHEET);

    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining("/examination/api/generate_pdf/"),
      {
        Role: "Assistant Professor",
        academic_year: "2026-27",
        semester_type: "Odd Semester",
        programme_type: "UG",
        course_id: "335",
        course_instructor: 1186,
      },
      expect.objectContaining({ responseType: "blob" }),
    );
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it("reports the server's error from a blob response", async () => {
    axios.post.mockRejectedValueOnce({
      response: {
        data: new Blob([JSON.stringify({ error: "Access denied." })], {
          type: "application/json",
        }),
      },
    });

    await expect(downloadGradeSheetPdf(SHEET)).rejects.toThrow(
      "Access denied.",
    );
  });
});

describe("saveBlob", () => {
  it("keeps the file name and does not release the URL straight away", () => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => "blob:pdf");
    URL.revokeObjectURL = vi.fn();
    let savedAs = null;
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function save() {
        savedAs = this.download;
      });

    saveBlob(new Blob(["%PDF"]), "IT2002_Grades_2026-27.pdf");

    expect(savedAs).toBe("IT2002_Grades_2026-27.pdf");
    // Revoking at once makes Chrome save the file under a random id.
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:pdf");
    click.mockRestore();
    vi.useRealTimers();
  });
});
