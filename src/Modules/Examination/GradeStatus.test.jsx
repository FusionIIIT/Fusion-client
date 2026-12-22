import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import GradeStatus from "./GradeStatus";
import { filterGradeStatus, gradeStatusCounts } from "./gradeStatusUtils";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("react-redux", () => ({
  useSelector: (select) => select({ user: { role: "acadadmin" } }),
}));

const row = (code, submitted, isSwayam) => ({
  course_code: code,
  course_name: `${code} name`,
  course_id: code,
  section_label: null,
  professor_name: isSwayam ? "Not Assigned" : "Asha Rao",
  submitted,
  submitted_at: null,
  verified: "Not Verified",
  validated: "Not Validated",
  resubmit_open: false,
  credits: 3,
  version: 1,
  is_swayam: isSwayam,
});

const rows = [
  row("CS1001", "Submitted", false),
  row("ME2002", "Not Submitted", false),
  row("SWC131", "Submitted", true),
  row("SWC134", "Not Submitted", true),
  row("SWD103", "Not Submitted", true),
];

const codes = (list) => list.map((r) => r.course_code);

describe("filterGradeStatus", () => {
  const all = { showSubmitted: true, showNotSubmitted: true };

  it("shows every course while the SWAYAM switch is off", () => {
    expect(
      codes(filterGradeStatus(rows, { ...all, swayamOnly: false })),
    ).toEqual(codes(rows));
  });

  it("shows only SWAYAM courses while the switch is on", () => {
    expect(
      codes(filterGradeStatus(rows, { ...all, swayamOnly: true })),
    ).toEqual(["SWC131", "SWC134", "SWD103"]);
  });

  it("combines the SWAYAM switch with the submitted switches", () => {
    expect(
      codes(
        filterGradeStatus(rows, {
          showSubmitted: false,
          showNotSubmitted: true,
          swayamOnly: true,
        }),
      ),
    ).toEqual(["SWC134", "SWD103"]);
  });
});

describe("gradeStatusCounts", () => {
  it("counts every course while the switch is off", () => {
    expect(gradeStatusCounts(rows, false)).toMatchObject({
      swayam: 3,
      submitted: 2,
      notSubmitted: 3,
    });
  });

  it("counts only SWAYAM courses while the switch is on", () => {
    expect(gradeStatusCounts(rows, true)).toMatchObject({
      swayam: 3,
      submitted: 1,
      notSubmitted: 2,
    });
  });
});

async function choose(label, option) {
  fireEvent.click(screen.getByRole("textbox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

async function loadStatus() {
  axios.get.mockResolvedValueOnce({ data: { academic_years: ["2026-27"] } });
  axios.post.mockResolvedValueOnce({ data: { grade_status: rows } });
  await act(async () => {
    render(
      <MantineProvider theme={theme}>
        <GradeStatus />
      </MantineProvider>,
    );
  });
  await choose(/academic year/i, "2026-27");
  await choose(/semester type/i, "Odd Semester");
  fireEvent.click(screen.getByRole("button", { name: "View Grade Status" }));
  await screen.findByText("CS1001");
}

describe("Grade Status page", () => {
  beforeEach(() => {
    axios.get.mockReset();
    axios.post.mockReset();
    // jsdom has no scrollIntoView, which the Select dropdown calls.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("filters to SWAYAM courses with the switch, off by default", async () => {
    await loadStatus();
    const toggle = screen.getByRole("switch", { name: "Only SWAYAM courses" });
    expect(toggle.checked).toBe(false);
    const table = () => screen.getByRole("table");
    expect(within(table()).getByText("CS1001")).toBeTruthy();
    expect(within(table()).getByText("SWC131")).toBeTruthy();

    fireEvent.click(toggle);
    expect(within(table()).queryByText("CS1001")).toBeNull();
    expect(within(table()).queryByText("ME2002")).toBeNull();
    expect(within(table()).getByText("SWC131")).toBeTruthy();
    expect(within(table()).getByText("SWD103")).toBeTruthy();

    fireEvent.click(toggle);
    expect(within(table()).getByText("CS1001")).toBeTruthy();
  });
});
