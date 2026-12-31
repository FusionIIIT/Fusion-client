import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import CourseRegistrationsReport from "./CourseRegistrationsReport";
import { databaseCourseRegistrationsRoute } from "../../../routes/academicRoutes";
import { theme } from "../../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));
vi.mock("@mantine/notifications", () => ({ showNotification: vi.fn() }));

const FILTERS = {
  sessions: ["2026-27", "2025-26"],
  semester_types: ["Even Semester", "Odd Semester"],
  batches: [2026, 2025],
  programme_categories: ["UG", "PG", "PHD"],
  discipline_batches: [
    {
      id: 11,
      year: 2026,
      label: "B.Tech CSE",
      full_label: "B.Tech - Computer Science and Engineering CSE 2026",
      category: "UG",
    },
    {
      id: 12,
      year: 2026,
      label: "M.Tech AI & ML CSE",
      full_label: "M.Tech AI & ML - Computer Science and Engineering CSE 2026",
      category: "PG",
    },
    {
      id: 13,
      year: 2025,
      label: "M.Tech AI & ML CSE",
      full_label: "M.Tech AI & ML - Computer Science and Engineering CSE 2025",
      category: "PG",
    },
  ],
};

function choose(label, option) {
  fireEvent.click(screen.getByRole("textbox", { name: label }));
  fireEvent.click(screen.getByRole("option", { name: option }));
}

const programmeBatches = () => {
  fireEvent.click(
    screen.getByRole("textbox", { name: "Programme Batch (optional)" }),
  );
  return screen.queryAllByRole("option").map((option) => option.textContent);
};

const fetchButton = () => screen.getByRole("button", { name: "Fetch" });

describe("CourseRegistrationsReport", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => "token"),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    // jsdom has no scrollIntoView, which the Select dropdown calls.
    Element.prototype.scrollIntoView = vi.fn();
    axios.get.mockReset();
    axios.get.mockResolvedValue({
      data: { count: 0, students: 0, credits: 0, rows: [] },
    });
    render(
      <MantineProvider theme={theme}>
        <CourseRegistrationsReport filters={FILTERS} />
      </MantineProvider>,
    );
  });

  it("fetches a whole term with only session and semester type", () => {
    expect(fetchButton()).toBeDisabled();
    choose("Session", "2026-27");
    choose("Semester Type", "Odd Semester");
    expect(fetchButton()).toBeEnabled();

    fireEvent.click(fetchButton());

    expect(axios.get).toHaveBeenCalledWith(
      databaseCourseRegistrationsRoute,
      expect.objectContaining({
        params: { session: "2026-27", semester_type: "Odd Semester" },
      }),
    );
  });

  it("shows the semester of each registration", async () => {
    axios.get.mockResolvedValue({
      data: {
        count: 1,
        students: 1,
        credits: 2,
        rows: [
          {
            roll_no: "22BCS001",
            student_name: "ASHA RAO",
            branch: "CSE",
            batch: 2022,
            programme: "B.Tech",
            semester: 8,
            course_slot: "SW11",
            course_code: "SW90h",
            course_name: "Ethical Hacking",
            course_credit: 2,
            registration_type: "Regular",
          },
        ],
      },
    });
    choose("Session", "2026-27");
    choose("Semester Type", "Even Semester");
    fireEvent.click(fetchButton());

    const cells = (await screen.findByText("22BCS001"))
      .closest("tr")
      .querySelectorAll("td");
    const headers = [...document.querySelectorAll("th")].map((th) =>
      th.textContent.trim(),
    );
    expect(cells[headers.indexOf("Semester")]).toHaveTextContent("8");
  });

  it("sends the optional batch, programme and programme batch", () => {
    choose("Session", "2026-27");
    choose("Semester Type", "Even Semester");
    choose("Batch (optional)", "2026");
    choose("Programme (optional)", "PG");
    choose(
      "Programme Batch (optional)",
      "M.Tech AI & ML - Computer Science and Engineering CSE 2026",
    );

    fireEvent.click(fetchButton());

    expect(axios.get).toHaveBeenCalledWith(
      databaseCourseRegistrationsRoute,
      expect.objectContaining({
        params: {
          session: "2026-27",
          semester_type: "Even Semester",
          batch: "2026",
          programme_type: "PG",
          batch_id: "12",
        },
      }),
    );
  });

  it("lists every programme batch, narrowed by the batch and programme chosen", () => {
    expect(programmeBatches()).toHaveLength(3);
    fireEvent.keyDown(document.activeElement, { key: "Escape" });

    choose("Programme (optional)", "PG");
    expect(programmeBatches()).toEqual([
      "M.Tech AI & ML - Computer Science and Engineering CSE 2026",
      "M.Tech AI & ML - Computer Science and Engineering CSE 2025",
    ]);
    fireEvent.keyDown(document.activeElement, { key: "Escape" });

    choose("Batch (optional)", "2025");
    expect(programmeBatches()).toEqual([
      "M.Tech AI & ML - Computer Science and Engineering CSE 2025",
    ]);
  });
});
