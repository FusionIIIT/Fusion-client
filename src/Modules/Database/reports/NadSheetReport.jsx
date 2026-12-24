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
import { downloadFile, toCsv } from "../../../helper/exportTable";
import { fetchButton, filtersShape } from "./SpiCpiReport";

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
                // No byte order mark: the same bytes the office uploaded before.
                downloadFile(
                  toCsv(result.columns, result.rows),
                  "text/csv",
                  `${name}.csv`,
                )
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
            csv={false}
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
