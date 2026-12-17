import { describe, expect, it } from "vitest";
import { buildFullGradeSheetHTML } from "./gradeSheetTemplate";

const student = {
  roll_no: "23BCS001",
  name: "A STUDENT",
  programme: "BACHELOR OF TECHNOLOGY",
  discipline: "COMPUTER SCIENCE AND ENGINEERING",
};

const semester = (no) => ({
  semester_no: no,
  academic_year: "2023-2024",
  spi: 8,
  cpi: 8,
  total_credits: no * 20,
  courses: [{ code: `CS${no}001`, name: "A course", credits: 4, grade: "A" }],
});

const pagesOf = (count) => {
  const html = buildFullGradeSheetHTML(
    student,
    Array.from({ length: count }, (_, i) => semester(i + 1)),
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  return Array.from(doc.querySelectorAll(".gs-page"));
};

describe("buildFullGradeSheetHTML", () => {
  it("puts at most two semesters on a page", () => {
    const pages = pagesOf(5);
    expect(pages.map((p) => p.querySelectorAll(".sem-block").length)).toEqual([
      2, 2, 1,
    ]);
  });

  it("prints the grading legend at the bottom of every page", () => {
    const pages = pagesOf(5);
    pages.forEach((page) => {
      const legend = page.querySelector(".legend-block");
      expect(legend).not.toBeNull();
      expect(legend.textContent).toContain("Grading");
      expect(legend.textContent).toContain("Minimum Graduating CPI");
      expect(page.querySelector(".footer-block")).not.toBeNull();
    });
  });

  it("states programme completion on the last page only", () => {
    const pages = pagesOf(5);
    const says = pages.map((page) =>
      page.textContent.includes("successfully completed the programme"),
    );
    expect(says).toEqual([false, false, true]);
  });

  it("states programme completion when there is a single page", () => {
    const pages = pagesOf(1);
    expect(pages[0].textContent).toContain(
      "Student has not successfully completed the programme.",
    );
  });

  it("still makes one page when there are no semesters", () => {
    const pages = pagesOf(0);
    expect(pages).toHaveLength(1);
    expect(pages[0].querySelector(".legend-block")).not.toBeNull();
  });
});

describe("grade column", () => {
  it("wraps each grade so letters start at the same point", () => {
    const html = buildFullGradeSheetHTML(student, [semester(1)]);
    const doc = new DOMParser().parseFromString(html, "text/html");
    const grades = Array.from(doc.querySelectorAll("#course-table .grade"));
    expect(grades.map((g) => g.textContent)).toEqual(["A"]);
    expect(html).toMatch(/#course-table \.grade \{[^}]*text-align: left/);
  });
});
