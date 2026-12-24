import { Badge, Button, Checkbox, MantineProvider, Table } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { showNotification } from "@mantine/notifications";
import { beforeEach, describe, expect, it, vi } from "vitest";

import FusionTable from "./FusionTable";
import TableExport, { readTable } from "./TableExport";
import { downloadCsv } from "../helper/exportTable";

vi.mock("../helper/exportTable", () => ({
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
}));
vi.mock("@mantine/notifications", () => ({ showNotification: vi.fn() }));

const show = (children) =>
  render(
    <MantineProvider>
      <TableExport filename="Seminars">{children}</TableExport>
    </MantineProvider>,
  );
const table = () => readTable(document.querySelector("table"));
const values = ({ rows }) => rows.map((row) => Object.values(row));

describe("TableExport", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads the rows on screen, without tick boxes and buttons", () => {
    show(
      <Table>
        <thead>
          <tr>
            <th>
              <Checkbox />
            </th>
            <th>Roll No</th>
            <th>Credits</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <Checkbox />
            </td>
            <td>1914601</td>
            <td>{3}</td>
            <td>
              <Badge>Verified</Badge>
              <Badge>{2} blocks</Badge>
            </td>
            <td>
              <Button>View</Button>
            </td>
          </tr>
        </tbody>
      </Table>,
    );
    fireEvent.click(screen.getByLabelText("Download Seminars as CSV"));
    const [saved] = downloadCsv.mock.calls[0];
    expect(saved.filename).toBe("Seminars");
    expect(saved.columns.map((column) => column.label)).toEqual([
      "Roll No",
      "Credits",
      "Status",
    ]);
    // The roll number stays text; the credits are a number.
    expect(saved.columns.map(({ key }) => saved.rows[0][key])).toEqual([
      "1914601",
      3,
      "Verified 2 blocks",
    ]);
  });

  it("takes what is typed in a box, and leaves a dash empty", () => {
    show(
      <Table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <input aria-label="Rank" readOnly value="2" />
            </td>
            <td>—</td>
          </tr>
        </tbody>
      </Table>,
    );
    expect(values(table())).toEqual([[2, ""]]);
  });

  it("repeats a grouped cell in each of its rows", () => {
    show(
      <FusionTable
        columnNames={["Batch", "Student"]}
        groupBy="Batch"
        elements={[
          { Batch: "M.Tech", Student: "A" },
          { Batch: "M.Tech", Student: "B" },
          { Batch: "PhD", Student: "C" },
        ]}
      />,
    );
    expect(values(table())).toEqual([
      ["M.Tech", "A"],
      ["M.Tech", "B"],
      ["PhD", "C"],
    ]);
  });

  it("says so when there is nothing to download", () => {
    show(
      <Table>
        <thead>
          <tr>
            <th>Roll No</th>
            <th>Student</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={2}>No records.</td>
          </tr>
        </tbody>
      </Table>,
    );
    fireEvent.click(screen.getByLabelText("Download Seminars as CSV"));
    expect(downloadCsv).not.toHaveBeenCalled();
    expect(showNotification).toHaveBeenCalledWith({
      message: "There are no rows to download.",
    });
  });
});
