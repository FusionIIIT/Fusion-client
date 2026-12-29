import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import {
  Badge,
  Button,
  Checkbox,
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

import { downloadCsv, downloadExcel } from "../../helper/exportTable";

// Every report shows a serial number, searches across all its columns and
// exports what is on screen, so that behaviour lives here rather than in each.
const SERIAL_LABEL = "S. No.";
// A whole term can be 16,000 registrations; drawing them all freezes the page.
// Search, sort, totals and the downloaded file still use every row.
export const DRAW_LIMIT = 1000;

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
  selection = null,
  csv = true,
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

  // Search first, then sort; S. No. and the downloads follow what is shown.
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

  // "Select all" takes the rows the search shows, and only those allowed.
  const selectable = selection
    ? visible.filter((row) => !selection.refusalOf(row)).map((row) => row.id)
    : [];
  const ticked = selectable.filter((id) => selection.selected.includes(id));
  const allTicked =
    selectable.length > 0 && ticked.length === selectable.length;
  const toggle = (ids, on) => {
    const others = selection.selected.filter((id) => !ids.includes(id));
    selection.onChange(on ? [...others, ...ids] : others);
  };

  const [exporting, setExporting] = useState(false);
  const table = { columns, rows: visible, filename, total };

  const saveExcel = async () => {
    setExporting(true);
    try {
      await downloadExcel(table);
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
        <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
          <Button
            variant="light"
            leftSection={<IconDownload size={16} />}
            onClick={saveExcel}
            loading={exporting}
            disabled={!visible.length}
          >
            Download Excel
          </Button>
          {csv && (
            <Button
              variant="light"
              leftSection={<IconDownload size={16} />}
              onClick={() => downloadCsv(table)}
              disabled={!visible.length}
            >
              Download CSV
            </Button>
          )}
        </Group>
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
          find others; a download has all {visible.length}.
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
                {selection && (
                  <Table.Th w={44}>
                    <Checkbox
                      aria-label="Select all"
                      checked={allTicked}
                      indeterminate={ticked.length > 0 && !allTicked}
                      disabled={!selectable.length}
                      onChange={() => toggle(selectable, !allTicked)}
                    />
                  </Table.Th>
                )}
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
                  {selection && (
                    <Table.Td title={selection.refusalOf(row) ?? undefined}>
                      <Checkbox
                        aria-label={`Select ${selection.labelOf(row)}`}
                        checked={selection.selected.includes(row.id)}
                        disabled={Boolean(selection.refusalOf(row))}
                        onChange={(event) =>
                          toggle([row.id], event.currentTarget.checked)
                        }
                      />
                    </Table.Td>
                  )}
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
                  {selection && <Table.Td />}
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
  // Tick boxes in a first column; rows need an `id`. `refusalOf` says why a row
  // cannot be ticked, or null.
  selection: PropTypes.shape({
    selected: PropTypes.arrayOf(PropTypes.number).isRequired,
    onChange: PropTypes.func.isRequired,
    labelOf: PropTypes.func.isRequired,
    refusalOf: PropTypes.func.isRequired,
  }),
  csv: PropTypes.bool,
};
