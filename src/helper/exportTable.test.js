import ExcelJS from "exceljs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { csvText, downloadCsv, downloadExcel } from "./exportTable";

const columns = [
  { key: "name", label: "Name" },
  { key: "cpi", label: "CPI", numFmt: "0.0", format: (v) => v.toFixed(1) },
];

describe("csvText", () => {
  it("numbers the rows, shows decimals as on screen and quotes commas", () => {
    expect(
      csvText(columns, [
        { name: "Rao, A", cpi: 8 },
        { name: "Das", cpi: 7.5 },
      ]),
    ).toBe('S. No.,Name,CPI\n1,"Rao, A",8.0\n2,Das,7.5\n');
  });

  it("ends with the total row when there is one", () => {
    expect(
      csvText(columns.slice(0, 1), [{ name: "Das" }], { name: "Total" }),
    ).toBe("S. No.,Name\n1,Das\n,Total\n");
  });

  it("does not let typed-in text run as a formula", () => {
    const only = columns.slice(0, 1);
    const cell = (name) => csvText(only, [{ name }]).split("\n")[1];
    expect(cell("=1+1")).toBe("1,'=1+1");
    expect(cell("@SUM(A1)")).toBe("1,'@SUM(A1)");
    expect(cell("-2.5")).toBe("1,-2.5");
    expect(cell(null)).toBe("1,");
  });
});

describe("downloads", () => {
  let saved;
  beforeEach(() => {
    saved = [];
    URL.createObjectURL = vi.fn((blob) => {
      saved.push({ blob });
      return "blob:x";
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      function click() {
        saved.at(-1).name = this.download;
      },
    );
  });
  afterEach(() => vi.restoreAllMocks());

  const table = { columns, rows: [{ name: "Das", cpi: 8 }], filename: "A/B" };
  const bytes = (blob) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsArrayBuffer(blob);
    });

  it("saves a CSV that Excel reads as UTF-8", async () => {
    downloadCsv(table);
    expect(saved[0].name).toBe("A/B.csv");
    const start = new Uint8Array(await bytes(saved[0].blob)).slice(0, 3);
    expect([...start]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("saves a workbook with numbers kept as numbers", async () => {
    await downloadExcel(table);
    expect(saved[0].name).toBe("A/B.xlsx");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await bytes(saved[0].blob));
    const [sheet] = workbook.worksheets;
    expect(sheet.name).toBe("A B");
    expect(sheet.getRow(1).values.slice(1)).toEqual(["S. No.", "Name", "CPI"]);
    expect(sheet.getRow(2).values.slice(1)).toEqual([1, "Das", 8]);
  });
});
