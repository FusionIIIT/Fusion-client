import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Center,
  Group,
  Loader,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import axios from "axios";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";

import { ErrorState } from "../../ui/components/ErrorState";
import { FormModal } from "../../ui/components/FormModal";
import ReportTable from "../Database/ReportTable";
import {
  scholarDefenceDateRoute,
  scholarListRoute,
} from "../../routes/academicRoutes";
import { formatStamp } from "../../lib/datetime";

const authHeaders = () => ({
  Authorization: `Token ${localStorage.getItem("authToken")}`,
});

const orDash = (value) => value || "—";

const COLUMNS = [
  { key: "name", label: "Name" },
  { key: "roll_no", label: "Roll No." },
  { key: "programme", label: "Programme" },
  { key: "discipline", label: "Discipline" },
  { key: "admission_year", label: "Admitted" },
  {
    key: "supervisor",
    label: "Supervisor",
    format: (value) => value || "Not recorded",
  },
  { key: "co_supervisors", label: "Co-supervisor", format: orDash },
  { key: "my_role", label: "My role", only: ["own"] },
  { key: "topic_status", label: "Supervisor approval", format: orDash },
  { key: "status", label: "Status" },
  {
    key: "defence_date",
    label: "Date of defence",
    format: (value) => (value ? formatStamp(value).day : "—"),
  },
];

const EMPTY = {
  own: "No scholar has registered you as supervisor or co-supervisor yet.",
  discipline: "There are no thesis scholars in your discipline yet.",
  all: "There are no thesis scholars yet.",
};

const FILTERS = [
  { key: "discipline", label: "Discipline", only: ["all"] },
  { key: "programme", label: "Programme" },
  { key: "admission_year", label: "Admission year", newestFirst: true },
  { key: "status", label: "Status" },
  {
    key: "defence_year",
    label: "Defence in academic year",
    newestFirst: true,
  },
];

const appliesTo = (scope) => (item) => !item.only || item.only.includes(scope);

// Only the values the list has, so no choice leads to an empty table.
export function filterChoices(rows, { key, newestFirst }) {
  const values = [...new Set(rows.map((row) => row[key]).filter(Boolean))].map(
    String,
  );
  values.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return newestFirst ? values.reverse() : values;
}

export function filterScholars(rows, chosen) {
  const wanted = Object.entries(chosen).filter(([, value]) => value);
  return rows.filter((row) =>
    wanted.every(([key, value]) => String(row[key] ?? "") === value),
  );
}

const toRow = (scholar) => ({
  ...scholar,
  co_supervisors: [
    scholar.co_supervisor,
    scholar.external_co_supervisor &&
      `${scholar.external_co_supervisor} (external)`,
  ]
    .filter(Boolean)
    .join(", "),
});

function DefenceDateModal({ scholar, onClose, onSaved }) {
  const recorded = scholar.defence_date ?? "";
  const [date, setDate] = useState(recorded);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const { data } = await axios.post(
        scholarDefenceDateRoute(scholar.roll_no),
        { defence_date: date },
        { headers: authHeaders() },
      );
      showNotification({
        title: date ? "Date of defence saved" : "Date of defence removed",
        message: `${scholar.name} (${scholar.roll_no})`,
        color: "green",
      });
      onSaved(data);
    } catch (e) {
      setError(e);
      setSaving(false);
    }
  };

  return (
    <FormModal
      opened
      onClose={onClose}
      title="Date of defence"
      subtitle={`${scholar.name} (${scholar.roll_no})`}
      onSubmit={save}
      submitLabel={recorded && !date ? "Remove date" : "Save"}
      submitting={saving}
      error={error}
      disabled={date === recorded}
      size="md"
    >
      <TextInput
        type="date"
        label="Date of defence"
        description={
          recorded ? "Clear the date and save to remove it." : undefined
        }
        value={date}
        onChange={(event) => setDate(event.currentTarget.value)}
      />
    </FormModal>
  );
}

DefenceDateModal.propTypes = {
  scholar: PropTypes.shape({
    roll_no: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    defence_date: PropTypes.string,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};

export default function ScholarList() {
  const role = useSelector((state) => state.user.role);
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [chosen, setChosen] = useState({});
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setList(null);
    setError(null);
    setChosen({});
    axios
      .get(scholarListRoute, {
        headers: authHeaders(),
        signal: controller.signal,
      })
      .then(({ data }) =>
        setList({ scope: data.scope, rows: data.scholars.map(toRow) }),
      )
      .catch((e) => {
        if (!controller.signal.aborted) setError(e);
      });
    return () => controller.abort();
  }, [role, attempt]);

  const columns = useMemo(
    () => COLUMNS.filter(appliesTo(list?.scope)),
    [list?.scope],
  );
  const visible = useMemo(
    () => filterScholars(list?.rows ?? [], chosen),
    [list, chosen],
  );

  if (error) {
    return (
      <Stack align="flex-start">
        <ErrorState error={error} title="Could not load the scholar list" />
        <Button variant="light" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </Button>
      </Stack>
    );
  }
  if (!list) {
    return (
      <Center py="xl">
        <Loader size="sm" aria-label="Loading scholars" />
      </Center>
    );
  }
  if (!list.rows.length) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        {EMPTY[list.scope]}
      </Text>
    );
  }

  const unsupervised = visible.filter((row) => !row.supervisor).length;
  const saved = (scholar) => {
    setList({
      ...list,
      rows: list.rows.map((row) =>
        row.roll_no === scholar.roll_no ? toRow(scholar) : row,
      ),
    });
    setEditing(null);
  };

  return (
    <Card shadow="sm" p="lg" radius="md" withBorder>
      <Group gap="sm" mb="md" align="flex-end">
        {FILTERS.filter(appliesTo(list.scope)).map((filter) => {
          const choices = filterChoices(list.rows, filter);
          return (
            <Select
              key={filter.key}
              label={filter.label}
              placeholder="All"
              data={choices}
              value={chosen[filter.key] ?? null}
              onChange={(value) =>
                setChosen({ ...chosen, [filter.key]: value })
              }
              disabled={!choices.length}
              clearable
              w={{ base: "100%", sm: 190 }}
            />
          );
        })}
        <Button
          variant="subtle"
          onClick={() => setChosen({})}
          disabled={!Object.values(chosen).some(Boolean)}
        >
          Clear filters
        </Button>
      </Group>

      <ReportTable
        columns={columns}
        rows={visible}
        filename="Scholar List"
        badges={
          unsupervised
            ? [
                {
                  label: `${unsupervised} without a supervisor`,
                  color: "orange",
                },
              ]
            : []
        }
        renderAction={
          role === "acadadmin"
            ? (row) => (
                <Button
                  size="compact-xs"
                  variant="light"
                  disabled={row.locked}
                  aria-label={`${row.defence_date ? "Edit" : "Add"} date of defence of ${row.roll_no}`}
                  onClick={() => setEditing(row)}
                >
                  {row.defence_date ? "Edit date" : "Add date"}
                </Button>
              )
            : null
        }
      />

      {editing && (
        <DefenceDateModal
          key={editing.roll_no}
          scholar={editing}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
    </Card>
  );
}
