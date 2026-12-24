import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import {
  Badge,
  Button,
  Group,
  Stack,
  Table,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import {
  IconChevronDown,
  IconChevronUp,
  IconDownload,
  IconSearch,
  IconSelector,
} from "@tabler/icons-react";

// Every report shows a serial number, searches across all its columns and
// exports what is on screen, so that behaviour lives here rather than in each.
const SERIAL_LABEL = "S. No.";
// A whole term can be 16,000 registrations; drawing them all freezes the page.
// Search, sort, totals and the Excel file still use every row.
export const DRAW_LIMIT = 1000;
const HEADER_FILL = "FF366092";

// A column may give `format` for how a value reads on screen and `numFmt` for
// the same in Excel, so a number can show as "7.0" yet export as a number.
const shown = (column, row) =>
  column.format ? column.format(row[column.key]) : row[column.key];

// Sorting compares the stored value, not the text on screen, so 10 comes after
// 9 and 7.25 before 7.5. A number kept as text ("148") sorts as a number; any
// other text sorts by letters, with digit runs in order ("Summer 2" before
// "Summer 10"). Empty cells and "-" go last in either direction.
const NUMBER = /^-?\d+(\.\d+)?$/;
const asNumber = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && NUMBER.test(value.trim())) {
    return Number(value);
  }
  return null;
};
const isEmpty = (value) =>
  value === null ||
  value === undefined ||
  (typeof value === "string" && ["", "-"].includes(value.trim()));

export function compareValues(a, b) {
  const x = asNumber(a);
  const y = asNumber(b);
  if (x !== null && y !== null) return x - y;
  if (x !== null) return -1; // numbers before text, e.g. 4 before "Summer 2"
  if (y !== null) return 1;
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function sortRows(rows, key, direction) {
  const sign = direction === "desc" ? -1 : 1;
  // Array.prototype.sort is stable, so ties keep the order the server sent.
  return [...rows].sort((p, q) => {
    const a = p[key];
    const b = q[key];
    if (isEmpty(a) || isEmpty(b)) return isEmpty(a) - isEmpty(b);
    return sign * compareValues(a, b);
  });
}

// Each click on a header goes ascending, then descending, then back to the
// order the report came in.
const NEXT = { none: "asc", asc: "desc", desc: "none" };
const ARIA = { asc: "ascending", desc: "descending", none: "none" };
const SORT_ICON = {
  asc: IconChevronUp,
  desc: IconChevronDown,
  none: IconSelector,
};

// The total row of a report that sums some of its columns: each summed column
// adds up the rows given, and the first column not summed reads "Total".
export function totalRow(columns, rows, keys) {
  if (!keys?.length) return null;
  const label = columns.find((column) => !keys.includes(column.key))?.key;
  return Object.fromEntries(
    columns.map((column) => {
      if (keys.includes(column.key)) {
        return [
          column.key,
          rows.reduce((sum, row) => sum + (Number(row[column.key]) || 0), 0),
        ];
      }
      return [column.key, column.key === label ? "Total" : ""];
    }),
  );
}

// A workbook rather than a csv, so the export carries the ruled grid and
// header the office's other exports have. exceljs is lazy-loaded.
async function writeWorkbook(columns, rows, filename, sheetName, total) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31) || "Report");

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

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const NO_TOTALS = [];

// The action column stays in view while a wide table scrolls sideways.
const PINNED = { position: "sticky", right: 0 };
const PINNED_CELL = {
  ...PINNED,
  background: "#ffffff",
  boxShadow: "-1px 0 0 #dee2e6",
};

export default function ReportTable({
  columns,
  rows,
  filename,
  badges = [],
  totals = NO_TOTALS,
  renderAction = null,
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: null, direction: "none" });

  // A sort on a column the report no longer shows (e.g. Semester after one
  // semester is fetched) is ignored rather than applied to hidden data.
  const sortKey = columns.some((column) => column.key === sort.key)
    ? sort.key
    : null;
  const directionOf = (key) => (key === sortKey ? sort.direction : "none");

  const toggleSort = (key) => {
    const direction = NEXT[directionOf(key)];
    setSort({ key: direction === "none" ? null : key, direction });
  };

  // Search first, then sort; S. No. and the Excel file follow what is shown.
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const found = needle
      ? rows.filter((row) =>
          columns.some((column) =>
            String(shown(column, row) ?? "")
              .toLowerCase()
              .includes(needle),
          ),
        )
      : rows;
    return sortKey ? sortRows(found, sortKey, sort.direction) : found;
  }, [columns, rows, query, sortKey, sort.direction]);

  // Totals add up the rows shown, so a search gives the total of what it found.
  const total = useMemo(
    () => totalRow(columns, visible, totals),
    [columns, visible, totals],
  );

  const [exporting, setExporting] = useState(false);

  const download = async () => {
    setExporting(true);
    try {
      await writeWorkbook(
        columns,
        visible,
        `${filename}.xlsx`,
        filename,
        total,
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
        <TextInput
          leftSection={<IconSearch size={16} />}
          placeholder="Search these rows"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          style={{ flex: 1, minWidth: 220, maxWidth: 420 }}
        />
        <Button
          variant="light"
          leftSection={<IconDownload size={16} />}
          onClick={download}
          loading={exporting}
          disabled={!visible.length}
          style={{ flexShrink: 0 }}
        >
          Download Excel
        </Button>
      </Group>

      <Group gap="xs">
        <Badge color="blue">
          {query.trim()
            ? `${visible.length} of ${rows.length} rows`
            : `${rows.length} rows`}
        </Badge>
        {badges?.map((badge) => (
          <Badge key={badge.label} color={badge.color}>
            {badge.label}
          </Badge>
        ))}
      </Group>

      {visible.length > DRAW_LIMIT && (
        <Text size="sm" c="dimmed">
          Showing the first {DRAW_LIMIT} of {visible.length} rows. Search to
          find others; Download Excel has all {visible.length}.
        </Text>
      )}

      {visible.length === 0 ? (
        <Text size="sm" c="dimmed">
          {rows.length ? "Nothing matches that search." : "No rows to show."}
        </Text>
      ) : (
        // One box that scrolls both ways, so the header and the action column
        // stick to it (ScrollArea.Autosize widens to fit the table instead).
        <div style={{ maxHeight: "58vh", overflow: "auto" }}>
          <Table striped highlightOnHover withTableBorder miw={1100}>
            <Table.Thead
              style={{
                position: "sticky",
                top: 0,
                zIndex: 1,
                background: "#f8fafc",
              }}
            >
              <Table.Tr>
                <Table.Th w={70}>{SERIAL_LABEL}</Table.Th>
                {columns.map((column) => {
                  const direction = directionOf(column.key);
                  const Icon = SORT_ICON[direction];
                  return (
                    <Table.Th key={column.key} aria-sort={ARIA[direction]}>
                      <UnstyledButton
                        onClick={() => toggleSort(column.key)}
                        title={`Sort by ${column.label}`}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          font: "inherit",
                          color: "inherit",
                        }}
                      >
                        {column.label}
                        <Icon
                          size={14}
                          aria-hidden
                          style={{
                            flexShrink: 0,
                            opacity: direction === "none" ? 0.45 : 1,
                          }}
                        />
                      </UnstyledButton>
                    </Table.Th>
                  );
                })}
                {renderAction && <Table.Th style={PINNED}>Action</Table.Th>}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {visible.slice(0, DRAW_LIMIT).map((row, index) => (
                <Table.Tr
                  key={`${index}-${columns.map((c) => row[c.key]).join("|")}`}
                >
                  <Table.Td>{index + 1}</Table.Td>
                  {columns.map((column) => (
                    <Table.Td key={column.key}>{shown(column, row)}</Table.Td>
                  ))}
                  {renderAction && (
                    <Table.Td style={PINNED_CELL}>{renderAction(row)}</Table.Td>
                  )}
                </Table.Tr>
              ))}
            </Table.Tbody>
            {total && (
              <Table.Tfoot style={{ position: "sticky", bottom: 0 }}>
                <Table.Tr>
                  <Table.Td />
                  {columns.map((column) => (
                    <Table.Td key={column.key}>{total[column.key]}</Table.Td>
                  ))}
                  {renderAction && <Table.Td />}
                </Table.Tr>
              </Table.Tfoot>
            )}
          </Table>
        </div>
      )}
    </Stack>
  );
}

ReportTable.propTypes = {
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string,
      label: PropTypes.string,
      format: PropTypes.func,
      numFmt: PropTypes.string,
    }),
  ).isRequired,
  rows: PropTypes.arrayOf(PropTypes.objectOf(PropTypes.any)).isRequired,
  filename: PropTypes.string.isRequired,
  badges: PropTypes.arrayOf(
    PropTypes.shape({ label: PropTypes.string, color: PropTypes.string }),
  ),
  // Keys of columns to add up in a total row under the table and the Excel.
  totals: PropTypes.arrayOf(PropTypes.string),
  // What to draw in a last column, e.g. an Edit button; not sorted or exported.
  renderAction: PropTypes.func,
};
