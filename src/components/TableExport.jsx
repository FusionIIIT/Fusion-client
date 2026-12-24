import { useRef } from "react";
import { Stack } from "@mantine/core";
import PropTypes from "prop-types";

import ExportButtons from "./ExportButtons";

const SKIPPED = "button, svg, style, [type=hidden], [type=checkbox]";

// The text of a cell as it reads on screen: separate elements are kept apart,
// a filled-in box gives its value, and buttons are left out.
function cellText(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.data;
  if (node.nodeType !== Node.ELEMENT_NODE || node.matches(SKIPPED)) return "";
  if (node.matches("input, textarea, select")) return ` ${node.value} `;
  return ` ${[...node.childNodes].map(cellText).join("")} `;
}

// A dash on screen means nothing is there; a short number is stored as one.
function cellValue(cell) {
  const text = cellText(cell).replace(/\s+/g, " ").trim();
  if (["—", "-", "N/A"].includes(text)) return "";
  return /^(0|[1-9]\d{0,3})(\.\d+)?$/.test(text) ? Number(text) : text;
}

// { columns, rows } of a table on the page, without its button and tick-box
// columns. A cell spanning several rows is repeated in each of them.
export function readTable(table) {
  const headers = [...table.querySelectorAll("thead th")].map((th) =>
    cellText(th).replace(/\s+/g, " ").trim(),
  );
  const columns = headers
    .map((label, index) => ({ key: String(index), label }))
    .filter(({ label }) => label && !/^actions?$/i.test(label));

  const rows = [];
  const spans = headers.map(() => ({ left: 0, value: "" }));
  [...table.tBodies].forEach((body) =>
    [...body.rows].forEach((tr) => {
      // "Nothing to show" is one cell across the whole table, not a row.
      if (tr.cells.length === 1 && tr.cells[0].colSpan > 1) return;
      const cells = [...tr.cells];
      const row = {};
      spans.forEach((span, index) => {
        if (span.left > 0) {
          span.left -= 1;
        } else {
          const cell = cells.shift();
          span.value = cell ? cellValue(cell) : "";
          span.left = (cell?.rowSpan || 1) - 1;
        }
        row[index] = span.value;
      });
      rows.push(row);
    }),
  );
  return { columns, rows };
}

// Puts Excel and CSV buttons over the table inside it; they download the rows
// that table is showing.
export default function TableExport({ filename, children }) {
  const area = useRef(null);
  return (
    <Stack gap="xs">
      <ExportButtons
        filename={filename}
        getTable={() => {
          const table = area.current?.querySelector("table");
          return table ? readTable(table) : null;
        }}
      />
      <div ref={area}>{children}</div>
    </Stack>
  );
}

TableExport.propTypes = {
  filename: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
};
