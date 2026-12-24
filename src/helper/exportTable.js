// Turns a table into an Excel or CSV file the browser downloads. Columns are
// { key, label, format?, numFmt? }; rows are objects by column key.
const SERIAL_LABEL = "S. No.";
const HEADER_FILL = "FF366092";

// One CSV line: a value with a comma, quote or line break is quoted and its
// quotes doubled; everything else is written as is.
const csvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (columns, rows) =>
  [columns, ...rows].map((row) => `${row.map(csvCell).join(",")}\n`).join("");

export function downloadFile(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Excel runs a CSV cell that starts like a formula, and names, themes and
// remarks are typed in by people, so such text gets a leading apostrophe.
const inert = (value) =>
  typeof value === "string" &&
  /^[=+\-@\t\r]/.test(value) &&
  !/^-?\d+(\.\d+)?$/.test(value)
    ? `'${value}`
    : value;

// As the workbook has it, with a number written the way the screen shows it.
const csvValue = (column, row) => {
  const value = row[column.key] ?? "";
  return inert(column.numFmt && column.format ? column.format(value) : value);
};

export function csvText(columns, rows, total = null) {
  const line = (row) => columns.map((column) => csvValue(column, row));
  return toCsv(
    [SERIAL_LABEL, ...columns.map((column) => column.label)],
    [
      ...rows.map((row, index) => [index + 1, ...line(row)]),
      ...(total ? [["", ...line(total)]] : []),
    ],
  );
}

export function downloadCsv({ columns, rows, filename, total }) {
  // The byte order mark makes Excel read names in any script correctly.
  downloadFile(
    `\uFEFF${csvText(columns, rows, total)}`,
    "text/csv;charset=utf-8",
    `${filename}.csv`,
  );
}

// A ruled grid with the header the office's other exports have. exceljs is
// lazy-loaded.
export async function downloadExcel({ columns, rows, filename, total }) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  // Excel refuses these characters, and more than 31, in a sheet's name.
  const sheet = workbook.addWorksheet(
    filename.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Report",
  );

  sheet.columns = [
    { header: SERIAL_LABEL, key: "__serial__", width: 8 },
    ...columns.map((column) => ({
      header: column.label,
      key: column.key,
      width: Math.max(12, Math.min(45, column.label.length + 6)),
      ...(column.numFmt ? { style: { numFmt: column.numFmt } } : {}),
    })),
  ];

  rows.forEach((row, index) => {
    sheet.addRow({
      __serial__: index + 1,
      ...Object.fromEntries(
        columns.map((column) => [column.key, row[column.key] ?? ""]),
      ),
    });
  });

  if (total) {
    sheet.addRow({ __serial__: "", ...total }).font = { bold: true };
  }

  const thin = { style: "thin", color: { argb: "FF9AA5B1" } };
  sheet.eachRow((row, rowNumber) => {
    row.eachCell((cell) => {
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      cell.alignment = { vertical: "middle", wrapText: true };
      if (rowNumber === 1) {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: HEADER_FILL },
        };
        cell.alignment = { vertical: "middle", horizontal: "center" };
      }
    });
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  downloadFile(
    await workbook.xlsx.writeBuffer(),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    `${filename}.xlsx`,
  );
}
