import { useState } from "react";
import { Button, Group, Select, Stack, Text } from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import { IconFileSpreadsheet } from "@tabler/icons-react";
import axios from "axios";
import { databaseNadSheetRoute } from "../../../routes/academicRoutes";
import ReportTable from "../ReportTable";
import {
  asOptions,
  authHeaders,
  fileName,
  optional,
  useBatchFilters,
} from "./batchFilters";
import { fetchButton, filtersShape } from "./SpiCpiReport";

// One CSV line: a value with a comma, quote or line break is quoted and its
// quotes doubled; everything else is written as is, like the NAD sheets the
// office uploaded before (no byte order mark, "\n" line ends).
const csvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (columns, rows) =>
  [columns, ...rows].map((row) => `${row.map(csvCell).join(",")}\n`).join("");

function downloadCsv(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The few columns shown on screen; the CSV has every NAD column.
const PREVIEW = [
  ["RROLL", "Roll No"],
  ["CNAME", "Name"],
  ["STREAM", "Discipline"],
  ["SEM", "Semester"],
  ["SESSION", "Session"],
  ["TOT_CREDIT", "Credits"],
  ["SGPA", "SGPA"],
  ["CGPA", "CGPA"],
  ["RESULT", "Result"],
  ["ABC_ACCOUNT_ID", "ABC ID"],
];

export default function NadSheetReport({ filters }) {
  const batchFilters = useBatchFilters(filters);
  const [semester, setSemester] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(databaseNadSheetRoute, {
        params: { ...batchFilters.params, ...(semester ? { semester } : {}) },
        headers: authHeaders(),
      });
      setResult({ ...data, ...batchFilters.chosen, semester });
      if (!data.count) {
        showNotification({
          title: "Nothing found",
          message: "No graded semesters for those students.",
          color: "yellow",
        });
      }
    } catch (error) {
      showNotification({
        title: "Error",
        message:
          error.response?.data?.detail || "Could not load the NAD sheet.",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  };

  const name = result
    ? fileName("NAD", result, result.semester && `sem${result.semester}`)
    : "";
  const previewColumns = PREVIEW.filter(([key]) =>
    result?.columns.includes(key),
  ).map(([key, label]) => ({ key, label }));
  const previewRows = (result?.rows || []).map((row) =>
    Object.fromEntries(result.columns.map((column, i) => [column, row[i]])),
  );

  return (
    <Stack gap="md">
      <Group align="flex-end" gap="md">
        {batchFilters.fields}
        <Select
          label={optional("Semester")}
          placeholder="All semesters"
          data={asOptions(filters.semesters)}
          value={semester}
          onChange={setSemester}
          clearable
          style={{ flex: 1, minWidth: 150 }}
        />
        {fetchButton(run, loading, !batchFilters.batch)}
      </Group>

      {result ? (
        <>
          <Group>
            <Button
              leftSection={<IconFileSpreadsheet size={16} />}
              onClick={() =>
                downloadCsv(toCsv(result.columns, result.rows), `${name}.csv`)
              }
              disabled={!result.count}
            >
              Download NAD sheet (CSV)
            </Button>
            <Text size="sm" c="dimmed">
              Every NAD column, {result.columns.length} in all, in the NAD
              order. The table below is a preview.
            </Text>
          </Group>
          <ReportTable
            columns={previewColumns}
            rows={previewRows}
            filename={`${name}_preview`}
            badges={[
              { label: `${result.students} students`, color: "grape" },
              {
                label: result.semester
                  ? `Semester ${result.semester}`
                  : "All graded semesters",
                color: "teal",
              },
            ]}
          />
        </>
      ) : (
        <Text size="sm" c="dimmed">
          Choose a batch, and a programme, discipline or semester if you want
          one, then fetch. Each student gets one row per graded semester;
          columns Fusion has no data for are left blank.
        </Text>
      )}
    </Stack>
  );
}

NadSheetReport.propTypes = { filters: filtersShape.isRequired };
