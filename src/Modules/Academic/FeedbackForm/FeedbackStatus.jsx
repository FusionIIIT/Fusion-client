import { useMemo, useState } from "react";
import { Card, Group, Select, Text } from "@mantine/core";

import ReportTable from "../../Database/ReportTable";
import {
  ScholarDataState,
  useScholarData,
} from "../../ThesisResearch/ScholarData";
import { feedbackStatusRoute } from "../../../routes/academicRoutes";
import { buildSessionOptions } from "../../../lib/academicYear";
import { ALL, withAll } from "../../../lib/termFilter";

const LEVEL_LABELS = { UG: "UG", PG: "PG", PHD: "PhD" };
const STATUS_LABELS = {
  submitted: "Submitted",
  pending: "Not submitted",
  not_needed: "No feedback needed",
};
const STATUS_COLORS = {
  submitted: "green",
  pending: "red",
  not_needed: "gray",
};

const COLUMNS = [
  { key: "roll_no", label: "Roll No." },
  { key: "name", label: "Name" },
  { key: "programme", label: "Programme" },
  { key: "discipline", label: "Discipline" },
  { key: "batch", label: "Batch" },
  { key: "semester", label: "Semester" },
  { key: "status", label: "Status" },
  {
    key: "submitted_at",
    label: "Submitted On",
    format: (value) => value || "—",
  },
];

const FILTERS = [
  { key: "level", label: "Programme Type", all: "All programmes" },
  { key: "discipline", label: "Discipline", all: "All disciplines" },
  { key: "batch", label: "Batch", all: "All batches", newestFirst: true },
];

const toRow = (student) => ({
  ...student,
  level: LEVEL_LABELS[student.level] ?? "",
  status: STATUS_LABELS[student.status],
  // "2026-12-24 15:30" reads well and sorts by time, here and in Excel.
  submitted_at: (student.submitted_at ?? "").slice(0, 16).replace("T", " "),
});

// Only the values the list has, so no choice leads to an empty table.
const choicesOf = (rows, { key, newestFirst }) => {
  const values = [...new Set(rows.map((row) => row[key]).filter(Boolean))]
    .map(String)
    .sort();
  return newestFirst ? values.reverse() : values;
};

export default function FeedbackStatus() {
  // Until a term is picked, the server gives the one being collected now.
  const [picked, setPicked] = useState(null);
  const [chosen, setChosen] = useState({});
  const { data, error, retry } = useScholarData(
    picked
      ? `${feedbackStatusRoute}?${new URLSearchParams(picked)}`
      : feedbackStatusRoute,
  );

  const rows = useMemo(() => (data?.students ?? []).map(toRow), [data]);
  const filters = FILTERS.map((filter) => {
    const choices = choicesOf(rows, filter);
    // A choice the new term does not have counts as All.
    const value = choices.includes(chosen[filter.key])
      ? chosen[filter.key]
      : ALL;
    return { ...filter, choices, value };
  });
  const status = chosen.status ?? ALL;

  // Everything but the status, so the counts say how many of these students
  // have submitted.
  const inFilters = rows.filter((row) =>
    filters.every(
      ({ key, value }) => value === ALL || String(row[key]) === value,
    ),
  );
  const visible =
    status === ALL
      ? inFilters
      : inFilters.filter((row) => row.status === status);

  const term = picked ?? {
    session: data?.session ?? null,
    semester_type: data?.semester_type ?? null,
  };
  const choose = (key) => (value) => setChosen({ ...chosen, [key]: value });
  const pick = (key) => (value) => setPicked({ ...term, [key]: value });
  const width = { base: "100%", sm: 170 };

  return (
    <Card shadow="sm" p="lg" radius="md" withBorder>
      <Group gap="sm" mb="md" align="flex-end">
        <Select
          label="Academic Year"
          data={buildSessionOptions(new Date().getFullYear())}
          value={term.session}
          onChange={pick("session")}
          disabled={!term.session}
          allowDeselect={false}
          w={width}
        />
        <Select
          label="Semester Type"
          data={["Odd Semester", "Even Semester"]}
          value={term.semester_type}
          onChange={pick("semester_type")}
          disabled={!term.session}
          allowDeselect={false}
          w={width}
        />
        {filters.map(({ key, label, all, choices, value }) => (
          <Select
            key={key}
            label={label}
            data={withAll(choices, all)}
            value={value}
            onChange={choose(key)}
            allowDeselect={false}
            w={width}
          />
        ))}
        <Select
          label="Status"
          data={withAll(Object.values(STATUS_LABELS), "All")}
          value={status}
          onChange={choose("status")}
          allowDeselect={false}
          w={width}
        />
      </Group>

      {!data && (
        <ScholarDataState
          error={error}
          title="Could not load the feedback status"
          onRetry={retry}
        />
      )}
      {data && !rows.length && (
        <Text c="dimmed" ta="center" py="xl">
          No student is registered for {data.semester_type} {data.session}.
        </Text>
      )}
      {rows.length > 0 && (
        <ReportTable
          columns={COLUMNS}
          rows={visible}
          filename={[
            "Feedback Status",
            data.session,
            data.semester_type,
            ...[...filters.map((f) => f.value), status].filter(
              (value) => value !== ALL,
            ),
          ].join(" ")}
          badges={Object.entries(STATUS_LABELS).map(([key, label]) => ({
            label: `${label}: ${inFilters.filter((row) => row.status === label).length}`,
            color: STATUS_COLORS[key],
          }))}
        />
      )}
    </Card>
  );
}
