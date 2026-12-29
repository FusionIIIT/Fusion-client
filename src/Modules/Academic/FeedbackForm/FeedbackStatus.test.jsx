import { MantineProvider } from "@mantine/core";
import { configureStore } from "@reduxjs/toolkit";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";

import FeedbackStatus from "./FeedbackStatus";
import { downloadExcel } from "../../../helper/exportTable";
import { feedbackStatusRoute } from "../../../routes/academicRoutes";
import { theme } from "../../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));
vi.mock("../../../helper/exportTable", () => ({
  downloadExcel: vi.fn(),
  downloadCsv: vi.fn(),
}));

const student = (rollNo, level, discipline, batch, status, at = null) => ({
  roll_no: rollNo,
  name: `Student ${rollNo}`,
  level,
  programme: level === "UG" ? "B.Tech" : "M.Tech",
  discipline,
  batch,
  semester: 3,
  status,
  submitted_at: at,
});
const TERM = { session: "2025-26", semester_type: "Odd Semester" };
const STUDENTS = [
  student("25BCS001", "UG", "CSE", 2025, "submitted", "2026-12-24T15:30+05:30"),
  student("25BME002", "UG", "ME", 2025, "pending"),
  student("24BCS003", "UG", "CSE", 2024, "not_needed"),
  student("26MCS004", "PG", "CSE", 2026, "pending"),
];

const store = configureStore({
  reducer: { user: () => ({ role: "acadadmin" }) },
});
const renderPage = async () => {
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <FeedbackStatus />
      </MantineProvider>
    </Provider>,
  );
  await screen.findByText("25BCS001");
};

const select = (label) => screen.getByRole("textbox", { name: label });
const choose = (label, option) => {
  fireEvent.click(select(label));
  fireEvent.click(screen.getByRole("option", { name: option }));
};
const shown = () =>
  STUDENTS.map((s) => s.roll_no).filter((roll) => screen.queryByText(roll));

describe("FeedbackStatus", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    axios.get.mockReset();
    axios.get.mockResolvedValue({ data: { ...TERM, students: STUDENTS } });
    downloadExcel.mockReset();
    downloadExcel.mockResolvedValue();
  });

  it("opens on the server's term with every other filter on All", async () => {
    await renderPage();
    expect(axios.get.mock.calls[0][0]).toBe(feedbackStatusRoute);
    // A Select shows a new value one render after the table does.
    await waitFor(() => expect(select("Academic Year")).toHaveValue("2025-26"));
    expect(select("Semester Type")).toHaveValue("Odd Semester");
    expect(select("Programme Type")).toHaveValue("All programmes");
    expect(select("Status")).toHaveValue("All");
    expect(shown()).toHaveLength(4);
    expect(screen.getByText("Submitted: 1")).toBeInTheDocument();
    expect(screen.getByText("Not submitted: 2")).toBeInTheDocument();
    expect(screen.getByText("No feedback needed: 1")).toBeInTheDocument();
    expect(screen.getByText("2026-12-24 15:30")).toBeInTheDocument();
  });

  it("narrows by programme type, discipline, batch and status", async () => {
    await renderPage();
    choose("Programme Type", "UG");
    expect(shown()).toEqual(["25BCS001", "25BME002", "24BCS003"]);
    choose("Discipline", "CSE");
    expect(shown()).toEqual(["25BCS001", "24BCS003"]);
    choose("Batch", "2025");
    expect(shown()).toEqual(["25BCS001"]);
    choose("Status", "Not submitted");
    expect(shown()).toEqual([]);
    // The counts are of the students picked, whatever the status shown.
    expect(screen.getByText("Submitted: 1")).toBeInTheDocument();
  });

  it("asks for the term picked, and drops a choice it does not have", async () => {
    await renderPage();
    choose("Programme Type", "PG");
    axios.get.mockResolvedValue({
      data: { ...TERM, session: "2024-25", students: STUDENTS.slice(0, 2) },
    });
    choose("Academic Year", "2024-25");
    await waitFor(() => expect(shown()).toEqual(["25BCS001", "25BME002"]));
    const url = new URL(axios.get.mock.calls.at(-1)[0], "http://x");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      session: "2024-25",
      semester_type: "Odd Semester",
    });
    await waitFor(() =>
      expect(select("Programme Type")).toHaveValue("All programmes"),
    );
  });

  it("exports the students shown, named after the filters", async () => {
    await renderPage();
    choose("Programme Type", "UG");
    choose("Status", "Not submitted");
    fireEvent.click(screen.getByRole("button", { name: "Download Excel" }));
    await waitFor(() => expect(downloadExcel).toHaveBeenCalledTimes(1));
    const { rows, filename } = downloadExcel.mock.calls[0][0];
    expect(rows.map((row) => row.roll_no)).toEqual(["25BME002"]);
    expect(filename).toBe(
      "Feedback Status 2025-26 Odd Semester UG Not submitted",
    );
  });

  it("says when nobody is registered in the term", async () => {
    axios.get.mockResolvedValue({ data: { ...TERM, students: [] } });
    render(
      <Provider store={store}>
        <MantineProvider theme={theme}>
          <FeedbackStatus />
        </MantineProvider>
      </Provider>,
    );
    expect(
      await screen.findByText(
        "No student is registered for Odd Semester 2025-26.",
      ),
    ).toBeInTheDocument();
  });

  it("offers to try again when the list cannot be loaded", async () => {
    axios.get.mockRejectedValue(new Error("down"));
    render(
      <Provider store={store}>
        <MantineProvider theme={theme}>
          <FeedbackStatus />
        </MantineProvider>
      </Provider>,
    );
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
