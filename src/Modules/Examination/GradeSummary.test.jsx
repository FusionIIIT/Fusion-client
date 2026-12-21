import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import GradeSummary, { gradeSummaryCsv, sectionName } from "./GradeSummary";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("react-redux", () => ({
  useSelector: (select) => select({ user: { role: "acadadmin" } }),
}));

const grades = (overrides) => ({
  grade_o: 0,
  grade_a_plus: 0,
  grade_a: 0,
  grade_b_plus: 0,
  grade_b: 0,
  grade_c_plus: 0,
  grade_c: 0,
  grade_d_plus: 0,
  grade_d: 0,
  grade_f: 0,
  grade_cd: 0,
  grade_s: 0,
  grade_x: 0,
  ...overrides,
});

const courses = [
  {
    sno: 1,
    course_code: "HS1001",
    course_name: "Effective Communications",
    course_instructor: "Asha Rao, Ravi Sen",
    total_students: 3,
    ...grades({ grade_a: 2, grade_b: 1 }),
    sections: [
      {
        section_label: "A",
        instructor: "Asha Rao",
        total_students: 2,
        ...grades({ grade_a: 2 }),
      },
      {
        section_label: "B",
        instructor: "Ravi Sen",
        total_students: 1,
        ...grades({ grade_b: 1 }),
      },
    ],
  },
  {
    sno: 2,
    course_code: "CS1001",
    course_name: 'Intro "Profession"',
    course_instructor: "",
    total_students: 1,
    ...grades({ grade_s: 1 }),
    sections: [],
  },
];

const GRADE_HEADERS = "O,A+,A,B+,B,C+,C,D+,D,F,CD,S,X,Total Students";

describe("gradeSummaryCsv", () => {
  it("is the plain course list when sections are off", () => {
    const csv = gradeSummaryCsv(courses).split("\n");
    expect(csv).toEqual([
      `S.No.,Course Code,Course Name,Course Instructor,${GRADE_HEADERS}`,
      '1,HS1001,"Effective Communications","Asha Rao, Ravi Sen",0,0,2,0,1,0,0,0,0,0,0,0,0,3',
      '2,CS1001,"Intro ""Profession""","N/A",0,0,0,0,0,0,0,0,0,0,0,1,0,1',
    ]);
  });

  it("adds a Section column and each section under its course when on", () => {
    const csv = gradeSummaryCsv(courses, true).split("\n");
    expect(csv).toEqual([
      `S.No.,Course Code,Course Name,Section,Course Instructor,${GRADE_HEADERS}`,
      '1,HS1001,"Effective Communications","All sections","Asha Rao, Ravi Sen",0,0,2,0,1,0,0,0,0,0,0,0,0,3',
      ',HS1001,"Effective Communications","Section A","Asha Rao",0,0,2,0,0,0,0,0,0,0,0,0,0,2',
      ',HS1001,"Effective Communications","Section B","Ravi Sen",0,0,0,0,1,0,0,0,0,0,0,0,0,1',
      '2,CS1001,"Intro ""Profession""","","N/A",0,0,0,0,0,0,0,0,0,0,0,1,0,1',
    ]);
  });
});

describe("sectionName", () => {
  it("names grades with no offering recorded", () => {
    expect(sectionName({ section_label: "E1" })).toBe("Section E1");
    expect(sectionName({ section_label: null })).toBe("No section recorded");
  });
});

async function choose(label, option) {
  fireEvent.click(screen.getByRole("textbox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

async function loadSummary(data) {
  axios.get.mockResolvedValueOnce({ data: { academic_years: ["2026-27"] } });
  axios.post.mockResolvedValueOnce({ data: { grade_summary: data } });
  await act(async () => {
    render(
      <MantineProvider theme={theme}>
        <GradeSummary />
      </MantineProvider>,
    );
  });
  await choose(/academic year/i, "2026-27");
  await choose(/semester type/i, "Odd Semester");
  fireEvent.click(screen.getByRole("button", { name: "View Grade Summary" }));
  await screen.findByText("HS1001");
}

describe("Grade Summary page", () => {
  beforeEach(() => {
    axios.get.mockReset();
    axios.post.mockReset();
    // jsdom has no scrollIntoView, which the Select dropdown calls.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("hides sections until the switch is turned on", async () => {
    await loadSummary(courses);
    const toggle = screen.getByRole("switch", { name: "Show sections" });
    expect(toggle).not.toBeChecked();
    expect(screen.queryByText("Section A")).toBeNull();

    fireEvent.click(toggle);
    expect(screen.getByText("Section A")).toBeTruthy();
    expect(screen.getByText("Section B")).toBeTruthy();

    fireEvent.click(toggle);
    expect(screen.queryByText("Section A")).toBeNull();
  });

  it("disables the switch when no course was graded section-wise", async () => {
    await loadSummary(courses.map((course) => ({ ...course, sections: [] })));
    expect(
      screen.getByRole("switch", { name: "Show sections" }),
    ).toBeDisabled();
  });
});
