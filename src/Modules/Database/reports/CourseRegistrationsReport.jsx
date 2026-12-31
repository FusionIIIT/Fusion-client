import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Button, Group, Select, Stack, Text } from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import { IconSearch } from "@tabler/icons-react";
import axios from "axios";
import { databaseCourseRegistrationsRoute } from "../../../routes/academicRoutes";
import ReportTable from "../ReportTable";
import { PROGRAMME_LABELS, optional } from "./batchFilters";

const COLUMNS = [
  { key: "roll_no", label: "Roll No" },
  { key: "student_name", label: "Student Name" },
  { key: "branch", label: "Branch" },
  { key: "batch", label: "Batch" },
  { key: "programme", label: "Programme" },
  { key: "semester", label: "Semester" },
  { key: "course_slot", label: "Course Slot" },
  { key: "course_code", label: "Course Code" },
  { key: "course_name", label: "Course Name" },
  { key: "course_credit", label: "Credit" },
  { key: "registration_type", label: "Reg. Type" },
];

const asOptions = (values) =>
  (values || []).map((v) => ({ value: String(v), label: String(v) }));

export default function CourseRegistrationsReport({ filters }) {
  const [session, setSession] = useState(null);
  const [semesterType, setSemesterType] = useState(null);
  const [batch, setBatch] = useState(null);
  const [programme, setProgramme] = useState(null);
  const [batchId, setBatchId] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  // Session and semester type are required; batch, programme and programme
  // batch each narrow the term and may be left empty.
  const ready = Boolean(session && semesterType);

  const programmes = (filters.programme_categories || []).map((c) => ({
    value: c,
    label: PROGRAMME_LABELS[c] || c,
  }));

  // Every programme batch, as the Transcript page names them, narrowed to the
  // batch year and programme if those are chosen.
  const programmeBatches = useMemo(
    () =>
      (filters.discipline_batches || [])
        .filter(
          (b) =>
            (!batch || String(b.year) === batch) &&
            (!programme || b.category === programme),
        )
        .map((b) => ({ value: String(b.id), label: b.full_label || b.label })),
    [filters, batch, programme],
  );

  // A chosen programme batch that the new batch or programme rules out is
  // cleared.
  const narrow = (setter) => (value) => {
    setter(value);
    setBatchId(null);
  };

  const params = {
    session,
    semester_type: semesterType,
    ...(batch ? { batch } : {}),
    ...(programme ? { programme_type: programme } : {}),
    ...(batchId ? { batch_id: batchId } : {}),
  };

  const filename = [
    "course_registrations",
    session,
    String(semesterType).replace(/\s+/g, "_"),
    batch,
    programme && PROGRAMME_LABELS[programme],
    batchId &&
      programmeBatches
        .find((b) => b.value === batchId)
        ?.label.replace(/\W+/g, "_"),
  ]
    .filter(Boolean)
    .join("_");

  const run = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("authToken");
      const { data } = await axios.get(databaseCourseRegistrationsRoute, {
        params,
        headers: token ? { Authorization: `Token ${token}` } : {},
      });
      setResult({ ...data, filename });
      if (!data.count) {
        showNotification({
          title: "Nothing found",
          message: "No registrations match those filters.",
          color: "yellow",
        });
      }
    } catch (error) {
      showNotification({
        title: "Error",
        message:
          error.response?.data?.detail || "Could not load the registrations.",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack gap="md">
      <Group align="flex-end" gap="md" wrap="wrap">
        <Select
          label="Session"
          placeholder="Select session"
          data={asOptions(filters.sessions)}
          value={session}
          onChange={setSession}
          style={{ flex: 1, minWidth: 150 }}
        />
        <Select
          label="Semester Type"
          placeholder="Select semester type"
          data={asOptions(filters.semester_types)}
          value={semesterType}
          onChange={setSemesterType}
          style={{ flex: 1, minWidth: 170 }}
        />
        <Select
          label={optional("Batch")}
          placeholder="All batches"
          data={asOptions(filters.batches)}
          value={batch}
          onChange={narrow(setBatch)}
          clearable
          style={{ flex: 1, minWidth: 130 }}
        />
        <Select
          label={optional("Programme")}
          placeholder="All programmes"
          data={programmes}
          value={programme}
          onChange={narrow(setProgramme)}
          clearable
          style={{ flex: 1, minWidth: 140 }}
        />
        <Select
          label={optional("Programme Batch")}
          placeholder="All programme batches"
          data={programmeBatches}
          value={batchId}
          onChange={setBatchId}
          searchable
          clearable
          nothingFoundMessage="No programme batch"
          style={{ flex: 2, minWidth: 260 }}
        />
        <Button
          leftSection={<IconSearch size={16} />}
          onClick={run}
          loading={loading}
          disabled={!ready}
          style={{ flexShrink: 0 }}
        >
          Fetch
        </Button>
      </Group>

      {result ? (
        <ReportTable
          columns={COLUMNS}
          rows={result.rows}
          filename={result.filename}
          badges={[
            { label: `${result.students} students`, color: "grape" },
            { label: `${result.credits} credits`, color: "teal" },
          ]}
        />
      ) : (
        <Text size="sm" c="dimmed">
          Choose a session and semester type, and a batch, programme or
          programme batch if you want only those, then fetch.
        </Text>
      )}
    </Stack>
  );
}

CourseRegistrationsReport.propTypes = {
  filters: PropTypes.shape({
    sessions: PropTypes.arrayOf(PropTypes.string),
    semester_types: PropTypes.arrayOf(PropTypes.string),
    batches: PropTypes.arrayOf(PropTypes.number),
    programme_categories: PropTypes.arrayOf(PropTypes.string),
    discipline_batches: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.number,
        year: PropTypes.number,
        label: PropTypes.string,
        full_label: PropTypes.string,
        category: PropTypes.string,
      }),
    ),
  }).isRequired,
};
