import { useState } from "react";
import { Alert, Card, Select, Text } from "@mantine/core";

import ReportTable from "../Database/ReportTable";
import { supervisorLoadRoute } from "../../routes/academicRoutes";
import { ScholarDataState, useScholarData } from "./ScholarData";

const COLUMNS = [
  { key: "name", label: "Supervisor" },
  { key: "discipline", label: "Discipline" },
  { key: "pg_single", label: "PG single" },
  { key: "pg_shared", label: "PG shared" },
  { key: "phd_single", label: "PhD single" },
  { key: "phd_shared", label: "PhD shared" },
  { key: "total", label: "Total" },
  { key: "awaiting", label: "Awaiting approval" },
];

export default function SupervisorLoad() {
  const { data, error, retry } = useScholarData(supervisorLoadRoute);
  const [discipline, setDiscipline] = useState(null);

  if (!data) {
    return (
      <ScholarDataState
        error={error}
        title="Could not load the supervisor load"
        onRetry={retry}
      />
    );
  }

  const disciplines = [
    ...new Set(data.supervisors.map((row) => row.discipline).filter(Boolean)),
  ].sort();
  const rows = data.supervisors.filter(
    (row) => !discipline || row.discipline === discipline,
  );

  return (
    <Card shadow="sm" p="lg" radius="md" withBorder>
      <Text size="sm" c="dimmed" mb="md">
        Counts scholars whose proposal the Dean has approved, until their
        defence. Shared means there is also a co-supervisor, from here or
        outside.
      </Text>
      {data.unrecorded > 0 && (
        <Alert color="orange" mb="md">
          {data.unrecorded === 1
            ? "1 current scholar has no supervisor recorded"
            : `${data.unrecorded} current scholars have no supervisor recorded`}
          , so the real load may be higher than shown.
        </Alert>
      )}
      {data.scope === "all" && (
        <Select
          label="Discipline"
          placeholder="All"
          data={disciplines}
          value={discipline}
          onChange={setDiscipline}
          clearable
          mb="md"
          w={{ base: "100%", sm: 190 }}
        />
      )}
      <ReportTable columns={COLUMNS} rows={rows} filename="Supervisor Load" />
    </Card>
  );
}
