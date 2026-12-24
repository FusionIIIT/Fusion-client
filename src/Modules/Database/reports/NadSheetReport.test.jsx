import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import NadSheetReport from "./NadSheetReport";
import { toCsv } from "../../../helper/exportTable";
import { databaseNadSheetRoute } from "../../../routes/academicRoutes";
import { theme } from "../../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));
vi.mock("@mantine/notifications", () => ({ showNotification: vi.fn() }));

const FILTERS = {
  batches: [2023],
  semesters: [1, 2, 3],
  programme_categories: ["UG", "PG", "PHD"],
  discipline_batches: [
    { id: 9, year: 2023, label: "B.Tech CSE", category: "UG" },
  ],
};

const COLUMNS = ["RROLL", "CNAME", "SEM", "SGPA", "CGPA", "RESULT", "SUB1NM"];
const SHEET = {
  columns: COLUMNS,
  rows: [["23BCS001", "AADARSH NAYAK", "I", "8.3", "8.3", "PASS", "Maths, I"]],
  count: 1,
  students: 1,
};

function choose(label, option) {
  fireEvent.click(screen.getByRole("textbox", { name: label }));
  fireEvent.click(screen.getByRole("option", { name: option }));
}

describe("toCsv", () => {
  it("writes the header and rows in the given order, quoting where needed", () => {
    expect(
      toCsv(
        ["A", "B", "C"],
        [
          ["1", 'say "hi"', "x,y"],
          ["", "2", ""],
        ],
      ),
    ).toBe('A,B,C\n1,"say ""hi""","x,y"\n,2,\n');
  });
});

describe("NadSheetReport", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => "token"),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    Element.prototype.scrollIntoView = vi.fn();
    axios.get.mockReset();
    axios.get.mockResolvedValue({ data: SHEET });
    render(
      <MantineProvider theme={theme}>
        <NadSheetReport filters={FILTERS} />
      </MantineProvider>,
    );
  });

  it("fetches a batch, with discipline and semester when chosen", () => {
    expect(screen.getByRole("button", { name: "Fetch" })).toBeDisabled();
    choose("Batch", "2023");
    choose("Discipline (optional)", "B.Tech CSE");
    choose("Semester (optional)", "1");
    fireEvent.click(screen.getByRole("button", { name: "Fetch" }));
    expect(axios.get).toHaveBeenCalledWith(
      databaseNadSheetRoute,
      expect.objectContaining({
        params: { batch: "2023", batch_id: "9", semester: "1" },
      }),
    );
  });

  it("previews the rows and offers the NAD sheet as CSV", async () => {
    choose("Batch", "2023");
    fireEvent.click(screen.getByRole("button", { name: "Fetch" }));
    await waitFor(() =>
      expect(screen.getByText("AADARSH NAYAK")).toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Download NAD sheet (CSV)" }),
    ).toBeEnabled();
  });
});
