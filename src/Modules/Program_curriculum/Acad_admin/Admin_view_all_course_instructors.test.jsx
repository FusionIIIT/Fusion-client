import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import CourseInstructors from "./Admin_view_all_course_instructors";
import { adminFetchCourseInstructorData } from "../api/api";
import { downloadExcel } from "../../../helper/exportTable";
import { theme } from "../../../ui/theme/theme";

vi.mock("../api/api", () => ({ adminFetchCourseInstructorData: vi.fn() }));
vi.mock("../../../helper/exportTable", () => ({ downloadExcel: vi.fn() }));

const offering = (id, code, name, year, semesterType, section = null) => ({
  id,
  course_code: code,
  course_name: name,
  course_version: "1.0",
  faculty_first_name: "DR. ASHA",
  faculty_last_name: "RAO",
  academic_year: year,
  semester_type: semesterType,
  section_label: section,
});

const OFFERINGS = [
  offering(1, "DS1008", "Software Skills", "2024-25", "Even Semester"),
  offering(2, "NS2001", "Biology", "2024-25", "Odd Semester", "A"),
  offering(3, "SM2008", "Control Systems", "2025-26", "Even Semester"),
];

const renderPage = async (role = "acadadmin") => {
  const store = configureStore({ reducer: { user: () => ({ role }) } });
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <MemoryRouter>
          <CourseInstructors />
        </MemoryRouter>
      </MantineProvider>
    </Provider>,
  );
  await screen.findByText("DS1008");
};

const choose = (label, option) => {
  fireEvent.click(screen.getByRole("textbox", { name: label }));
  fireEvent.click(screen.getByRole("option", { name: option }));
};

const shownCodes = () =>
  OFFERINGS.map((row) => row.course_code).filter((code) =>
    screen.queryByText(code),
  );

const exportButton = () => screen.getByRole("button", { name: "Export" });

describe("Course Instructors filters and export", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
    localStorage.setItem("authToken", "t");
    adminFetchCourseInstructorData.mockResolvedValue(OFFERINGS);
    downloadExcel.mockReset();
    downloadExcel.mockResolvedValue();
  });

  it("starts on All in both filters and lists every row", async () => {
    await renderPage();
    expect(screen.getByRole("textbox", { name: "Academic Year" })).toHaveValue(
      "All years",
    );
    expect(screen.getByRole("textbox", { name: "Semester Type" })).toHaveValue(
      "All semester types",
    );
    expect(shownCodes()).toEqual(["DS1008", "NS2001", "SM2008"]);
  });

  it("applies the year, the semester type and the search together", async () => {
    await renderPage();
    choose("Academic Year", "2024-25");
    expect(shownCodes()).toEqual(["DS1008", "NS2001"]);
    choose("Semester Type", "Even Semester");
    expect(shownCodes()).toEqual(["DS1008"]);
    choose("Academic Year", "All years");
    expect(shownCodes()).toEqual(["DS1008", "SM2008"]);
    fireEvent.change(screen.getByPlaceholderText(/Search by course name/), {
      target: { value: "control" },
    });
    expect(shownCodes()).toEqual(["SM2008"]);
  });

  it("exports only the rows shown, named after the filters", async () => {
    await renderPage();
    choose("Academic Year", "2024-25");
    choose("Semester Type", "Odd Semester");
    fireEvent.click(exportButton());
    await waitFor(() => expect(downloadExcel).toHaveBeenCalledTimes(1));

    const { columns, rows, filename } = downloadExcel.mock.calls[0][0];
    expect(filename).toBe("Course Instructors 2024-25 Odd Semester");
    expect(columns.map((column) => column.label)).toEqual([
      "Code",
      "Course Name",
      "Version",
      "Instructor",
      "Academic Year",
      "Semester Type",
      "Section",
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      course_code: "NS2001",
      faculty: "DR. ASHA RAO",
      section_label: "A",
    });
  });

  it("exports every row when both filters are on All", async () => {
    await renderPage();
    fireEvent.click(exportButton());
    await waitFor(() => expect(downloadExcel).toHaveBeenCalledTimes(1));
    expect(downloadExcel.mock.calls[0][0].rows).toHaveLength(3);
    expect(downloadExcel.mock.calls[0][0].filename).toBe("Course Instructors");
  });

  it("cannot export when no row matches", async () => {
    await renderPage();
    choose("Semester Type", "Summer Semester");
    expect(screen.getByText("No instructors found")).toBeInTheDocument();
    expect(exportButton()).toBeDisabled();
  });

  it("puts Export last, after Add Course Instructor", async () => {
    await renderPage();
    const add = screen.getByRole("link", { name: "Add Course Instructor" });
    expect(add.nextElementSibling).toBe(exportButton());
  });

  it("offers the filters and Export to a role that cannot edit", async () => {
    await renderPage("Dean Academic");
    expect(screen.queryByText("Add Course Instructor")).toBeNull();
    expect(exportButton()).toBeEnabled();
  });
});
