import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ThesisReviewTabs from "./ThesisReviewTabs";
import { downloadCsv } from "../../helper/exportTable";

vi.mock("../../helper/exportTable", () => ({
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
}));

const proposal = (id, extra = {}) => ({
  id,
  student_roll: `25MCSA0${id}`,
  student_name: `Student ${id}`,
  programme_category: "PG",
  supervisor: { name: "Dr. Rao" },
  co_supervisor: null,
  category: "Regular",
  broad_area: "Vision",
  research_theme:
    "A theme that is longer than the thirty letters it was once cut to",
  status: "dean_approved",
  submitted_on: "2026-01-05",
  updated_on: "2026-02-10",
  hod_remarks: "",
  dean_remarks: "Good",
  historical: false,
  ...extra,
});

const onOpen = vi.fn();
const show = () =>
  render(
    <MantineProvider>
      <ThesisReviewTabs
        pending={[
          proposal(1, { status: "supervisor_pending", historical: true }),
        ]}
        reviewed={[
          {
            value: "approved",
            label: "Approved",
            proposals: [proposal(2), proposal(3, { historical: true })],
          },
          {
            value: "rejected",
            label: "Rejected",
            proposals: [
              proposal(4, { status: "hod_rejected", historical: true }),
            ],
          },
        ]}
        onOpen={onOpen}
      />
    </MantineProvider>,
  );
const rolls = () =>
  within(screen.getByRole("tabpanel"))
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);
const open = (name) => fireEvent.click(screen.getByRole("tab", { name }));

describe("ThesisReviewTabs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps the last six months apart from the older reviews", () => {
    show();
    open("Approved (1)");
    expect(rolls()).toEqual(["25MCSA02"]);
    expect(screen.getByRole("tab", { name: "Rejected (0)" })).toBeVisible();
    open("Historical (2)");
    expect(rolls()).toEqual(["25MCSA03", "25MCSA04"]);
  });

  it("never moves one that still needs action to Historical", () => {
    show();
    expect(screen.getByRole("tab", { name: "Pending (1)" })).toBeVisible();
    expect(rolls()).toEqual(["25MCSA01"]);
  });

  it("opens an old review", () => {
    show();
    open("Historical (2)");
    fireEvent.click(
      within(screen.getByRole("tabpanel")).getAllByRole("button", {
        name: "Review thesis for Student 3",
      })[0],
    );
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
  });

  it("downloads the tab's reviews with the details the table leaves out", () => {
    show();
    open("Historical (2)");
    fireEvent.click(
      screen.getByLabelText("Download Thesis Reviews Historical as CSV"),
    );
    const [{ rows, filename }] = downloadCsv.mock.calls[0];
    expect(filename).toBe("Thesis Reviews Historical");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      "Roll No": "25MCSA03",
      Status: "Approved",
      "Broad area": "Vision",
      "Submitted on": "05/01/2026",
      "Last action": "10/02/2026",
      "Dean remarks": "Good",
      Theme:
        "A theme that is longer than the thirty letters it was once cut to",
    });
  });
});
