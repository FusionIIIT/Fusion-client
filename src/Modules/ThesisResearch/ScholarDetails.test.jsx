import { MantineProvider } from "@mantine/core";
import { configureStore } from "@reduxjs/toolkit";
import { fireEvent, render, screen, within } from "@testing-library/react";
import axios from "axios";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ScholarList from "./ScholarList";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const SCHOLAR = {
  roll_no: "25MCSA01",
  name: "Test Scholar",
  programme: "M.Tech",
  discipline: "CSE",
  admission_year: 2025,
  semester: 3,
  supervisor: "Asha Rao",
  co_supervisor: null,
  external_co_supervisor: null,
  my_role: "Supervisor",
  research_theme: "Theme",
  topic_status: "Approved",
  status: "Ongoing",
  defence_date: null,
  defence_year: null,
  locked: false,
};

const DETAILS = {
  scholar: SCHOLAR,
  topic: {
    category: "Regular",
    broad_area: "Machine learning",
    research_theme: "Graph learning",
    external_name: "R. Iyer",
    external_discipline: "",
    external_institution: "IIT Bombay",
    submitted_on: "2026-11-20",
    committee: ["Asha Rao", "Vijay Nair"],
  },
  registrations: [
    {
      semester: 3,
      academic_session: "2026-27",
      credits: 9,
      status: "Verified",
      grade: "SSX",
    },
  ],
  milestones: [
    {
      name: "Thesis defence",
      semester: null,
      date: "2027-05-20",
      status: "Scheduled",
    },
  ],
  results: [
    {
      label: "Semester 1",
      announced: true,
      academic_year: "2025-26",
      spi: 9,
      cpi: 8.75,
      su: 4,
      tu: 4,
      courses: [
        {
          coursecode: "CS5001",
          courseid: 1,
          coursename: "Deep Learning",
          credits: 4,
          grade: "A",
          points: 9,
        },
      ],
    },
    { label: "Semester 2", announced: false },
  ],
};

async function openDetails(extra) {
  axios.get.mockImplementation((url) =>
    Promise.resolve({
      data: url.endsWith("/scholars/25MCSA01/")
        ? { ...DETAILS, ...extra }
        : { scope: "own", scholars: [SCHOLAR] },
    }),
  );
  render(
    <Provider
      store={configureStore({
        reducer: () => ({ user: { role: "Professor" } }),
      })}
    >
      <MantineProvider theme={theme}>
        <ScholarList />
      </MantineProvider>
    </Provider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "View 25MCSA01" }));
  const dialog = await screen.findByRole("dialog");
  await within(dialog).findByText("Thesis topic");
  return within(dialog);
}

beforeEach(() => localStorage.setItem("authToken", "t"));

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe("a scholar opened from the list", () => {
  it("shows the topic, committee, registrations and milestones", async () => {
    const dialog = await openDetails();
    expect(dialog.getByText("Graph learning")).toBeInTheDocument();
    expect(dialog.getByText("R. Iyer, IIT Bombay")).toBeInTheDocument();
    expect(dialog.getByText("Asha Rao, Vijay Nair")).toBeInTheDocument();
    expect(
      dialog.getByRole("table", { name: "Thesis registrations" }),
    ).toHaveTextContent("32026-279VerifiedSSX");
    expect(dialog.getByRole("table", { name: "Milestones" })).toHaveTextContent(
      "Thesis defence—20/05/2027Scheduled",
    );
  });

  it("shows announced grades, and names a semester that is not announced", async () => {
    const dialog = await openDetails();
    fireEvent.click(dialog.getByRole("tab", { name: "Semester Grades" }));
    expect(
      dialog.getByRole("table", { name: "Semester 1 grades" }),
    ).toHaveTextContent("CS5001Deep Learning4A");
    expect(dialog.getByText("SPI 9.0")).toBeInTheDocument();
    expect(dialog.getByText("CPI 8.8")).toBeInTheDocument();
    expect(dialog.getByText("Semester 2")).toBeInTheDocument();
    expect(dialog.getByText("Result not announced")).toBeInTheDocument();
    expect(
      dialog.queryByRole("table", { name: "Semester 2 grades" }),
    ).not.toBeInTheDocument();
  });

  it("gives an HOD the thesis record without any grades", async () => {
    const dialog = await openDetails({
      results: null,
      registrations: [{ ...DETAILS.registrations[0], grade: null }],
    });
    expect(dialog.queryByRole("tab")).not.toBeInTheDocument();
    expect(
      dialog.queryByRole("columnheader", { name: "Grade" }),
    ).not.toBeInTheDocument();
  });

  it("says when the student has not registered a supervisor", async () => {
    const dialog = await openDetails({
      topic: null,
      registrations: [],
      milestones: [],
    });
    expect(
      dialog.getByText(/has not filled in Supervisor Registration/),
    ).toBeInTheDocument();
  });
});
