import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Group,
  List,
  Select,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import axios from "axios";
import PropTypes from "prop-types";

import { FormModal } from "../../ui/components/FormModal";
import { PageTabs } from "../../ui/components/PageTabs";
import ReportTable from "../Database/ReportTable";
import { formatStamp } from "../../lib/datetime";
import {
  adminThesisProposalHistoryRoute,
  adminThesisProposalRoute,
  adminThesisProposalsRoute,
  adminThesisResubmissionRoute,
  facultyListRoute,
} from "../../routes/academicRoutes";
import { ScholarDataState, authHeaders, useScholarData } from "./ScholarData";
import { filterChoices, filterScholars } from "./ScholarList";
import ThesisProposalFields from "./ThesisProposalFields";
import {
  EMPTY_PROPOSAL,
  facultyOptions,
  hasExternal,
  proposalErrors,
} from "./proposalForm";

const FIELDS = Object.keys(EMPTY_PROPOSAL);
const REASON_LIMIT = 500;
const NAMED = 10;

const orDash = (value) => value || "—";
const day = (value) => (value ? formatStamp(value).day : "—");

const COLUMNS = [
  { key: "roll_no", label: "Roll No." },
  { key: "name", label: "Name" },
  { key: "programme", label: "Programme" },
  { key: "discipline", label: "Discipline" },
  { key: "admission_year", label: "Batch" },
  { key: "supervisor", label: "Supervisor" },
  { key: "co_supervisors", label: "Co-supervisor", format: orDash },
  { key: "category", label: "Category" },
  { key: "broad_area", label: "Broad area" },
  { key: "status_label", label: "Status" },
  { key: "updated_on", label: "Last action", format: day },
];
const FILTERS = [
  { key: "programme", label: "Programme" },
  { key: "admission_year", label: "Batch", newestFirst: true },
  { key: "discipline", label: "Discipline" },
  { key: "supervisor", label: "Supervisor" },
  { key: "status_label", label: "Status" },
];
const HISTORY_COLUMNS = [
  { key: "done_at", label: "Date and time" },
  { key: "roll_no", label: "Roll No." },
  { key: "name", label: "Name" },
  { key: "action", label: "Action" },
  { key: "changes", label: "What changed", format: orDash },
  { key: "reason", label: "Reason", format: orDash },
  { key: "done_by", label: "Done by" },
];
const TABS = [
  { value: "proposals", label: "Proposals" },
  { value: "history", label: "History" },
];

const toRow = (proposal) => ({
  ...proposal,
  co_supervisors: [
    proposal.co_supervisor,
    proposal.external_name && `${proposal.external_name} (external)`,
  ]
    .filter(Boolean)
    .join(", "),
});

const done = (title, message, color = "green") =>
  showNotification({ title, message, color });

function ReasonInput({ value, onChange, description }) {
  return (
    <Textarea
      label="Reason"
      description={description}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
      maxLength={REASON_LIMIT}
      minRows={2}
      autosize
      required
    />
  );
}

ReasonInput.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  description: PropTypes.string.isRequired,
};

const proposalShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  roll_no: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  supervisor_id: PropTypes.string,
  supervisor: PropTypes.string,
  co_supervisor_id: PropTypes.string,
  co_supervisor: PropTypes.string,
  status: PropTypes.string,
  status_label: PropTypes.string,
});

// Runs one save at a time and keeps the dialog open, with its error, if it fails.
function useSave(send, onSaved) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const { data } = await send();
      onSaved(data);
    } catch (e) {
      setError(e);
      setSaving(false);
    }
  };
  return { save, saving, error };
}

// What saving does to the approvals, said before it is done.
function effectOf(proposal, changes) {
  if (!("supervisor_id" in changes) && !("co_supervisor_id" in changes))
    return null;
  if (proposal.status === "dean_approved")
    return "The new supervisors apply at once and the proposal stays approved. The RPC is updated, and the student and the supervisors are told.";
  if (
    proposal.status === "returned_to_student" ||
    !(changes.supervisor_id || changes.co_supervisor_id)
  )
    return null;
  return "The proposal goes back to the supervisor. The supervisor and any co-supervisor have to consent.";
}

function EditModal({ proposal, onClose, onSaved }) {
  const [form, setForm] = useState(() =>
    Object.fromEntries(
      FIELDS.map((field) => [field, proposal[field] || EMPTY_PROPOSAL[field]]),
    ),
  );
  const [original] = useState(form);
  const [reason, setReason] = useState("");
  // Until the list arrives, the two names already on the proposal still show.
  const [faculty, setFaculty] = useState(() =>
    [
      [proposal.supervisor_id, proposal.supervisor],
      [proposal.co_supervisor_id, proposal.co_supervisor],
    ]
      .filter(([id]) => id)
      .map(([value, label]) => ({ value, label, active: true })),
  );
  const [facultyFailed, setFacultyFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    axios
      .get(facultyListRoute, {
        headers: authHeaders(),
        signal: controller.signal,
      })
      .then(({ data }) => setFaculty(facultyOptions(data)))
      .catch(() => {
        if (!controller.signal.aborted) setFacultyFailed(true);
      });
    return () => controller.abort();
  }, []);

  const changes = Object.fromEntries(
    FIELDS.filter((field) => (form[field] ?? "") !== (original[field] ?? ""))
      // null, not undefined: a cleared co-supervisor has to reach the server.
      .map((field) => [field, form[field] ?? null]),
  );
  const changed = Object.keys(changes);
  // Old gaps in the external details do not stop another correction.
  const externalChanged = changed.some((field) => field.startsWith("external"));
  const errors = Object.fromEntries(
    Object.entries(proposalErrors(form)).filter(
      ([field]) => externalChanged || !field.startsWith("external"),
    ),
  );
  const effect = effectOf(proposal, changes);

  const { save, saving, error } = useSave(
    () =>
      axios.patch(
        adminThesisProposalRoute(proposal.id),
        { ...changes, reason },
        { headers: authHeaders() },
      ),
    (data) => {
      done("Thesis proposal changed", `${proposal.roll_no}: ${data.message}`);
      onSaved(data.proposal);
    },
  );

  const blocked =
    (!changed.length && "Nothing changed yet.") ||
    (Object.keys(errors).length && "Fill in the marked fields.") ||
    (!reason.trim() && "Give the reason.");

  return (
    <FormModal
      opened
      onClose={onClose}
      title="Edit thesis proposal"
      subtitle={`${proposal.name} (${proposal.roll_no}) · ${proposal.status_label}`}
      onSubmit={save}
      submitting={saving}
      error={error}
      disabled={Boolean(blocked)}
      disabledReason={blocked || undefined}
      size="xl"
    >
      <Stack>
        {facultyFailed && (
          <Alert color="orange">
            Could not load the faculty list, so the supervisors cannot be
            changed now. Close this and try again.
          </Alert>
        )}
        <div>
          <ThesisProposalFields
            form={form}
            onChange={(patch) => setForm((now) => ({ ...now, ...patch }))}
            faculty={faculty}
            errors={errors}
            externalNote={
              hasExternal(form)
                ? "Fill all four, or clear all four to remove this person."
                : "Only for a guide from outside IIITDM Jabalpur."
            }
          />
        </div>
        {effect && <Alert color="blue">{effect}</Alert>}
        <ReasonInput
          value={reason}
          onChange={setReason}
          description="The student and the supervisors see this."
        />
      </Stack>
    </FormModal>
  );
}

EditModal.propTypes = {
  proposal: proposalShape.isRequired,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};

function DeleteModal({ proposal, onClose, onDeleted }) {
  const [reason, setReason] = useState("");
  const { save, saving, error } = useSave(
    () =>
      axios.delete(adminThesisProposalRoute(proposal.id), {
        headers: authHeaders(),
        data: { reason },
      }),
    (data) => {
      done("Thesis proposal deleted", `${proposal.roll_no}: ${data.message}`);
      onDeleted();
    },
  );
  return (
    <FormModal
      opened
      onClose={onClose}
      title="Delete thesis proposal"
      subtitle={`${proposal.name} (${proposal.roll_no})`}
      onSubmit={save}
      submitLabel="Delete proposal"
      submitting={saving}
      error={error}
      danger
      disabled={!reason.trim()}
      disabledReason="Give the reason."
      size="md"
    >
      <Stack>
        <Text size="sm">
          This removes the proposal with {proposal.supervisor}. The student can
          then submit a new one. The deleted details stay in the History tab.
        </Text>
        <ReasonInput
          value={reason}
          onChange={setReason}
          description="The student and the supervisors see this."
        />
      </Stack>
    </FormModal>
  );
}

DeleteModal.propTypes = {
  proposal: proposalShape.isRequired,
  onClose: PropTypes.func.isRequired,
  onDeleted: PropTypes.func.isRequired,
};

function ResubmissionModal({ proposals, onClose, onAllowed }) {
  const [reason, setReason] = useState("");
  const { save, saving, error } = useSave(
    () =>
      axios.post(
        adminThesisResubmissionRoute,
        { ids: proposals.map((proposal) => proposal.id), reason },
        { headers: authHeaders() },
      ),
    ({ allowed, refused }) => {
      if (allowed.length)
        done(
          "Resubmission allowed",
          `${allowed.length} student${allowed.length > 1 ? "s" : ""} can now correct the form.`,
        );
      if (refused.length)
        done(
          `Not allowed for ${refused.length}`,
          refused.map((r) => `${r.roll_no}: ${r.reason}`).join(" "),
          "orange",
        );
      onAllowed(allowed);
    },
  );
  const approved = proposals.filter((p) => p.status === "dean_approved").length;
  const more = proposals.length - NAMED;

  return (
    <FormModal
      opened
      onClose={onClose}
      title="Allow resubmission"
      subtitle={`${proposals.length} student${proposals.length > 1 ? "s" : ""}`}
      onSubmit={save}
      submitLabel="Allow resubmission"
      submitting={saving}
      error={error}
      disabled={!reason.trim()}
      disabledReason="Give the reason."
      size="md"
    >
      <Stack>
        <Text size="sm">
          Each student is told, and corrects their own form with the old details
          filled in. After that it needs the supervisor, the HOD and the Dean
          again.
        </Text>
        <List size="sm">
          {proposals.slice(0, NAMED).map((proposal) => (
            <List.Item key={proposal.id}>
              {proposal.roll_no} {proposal.name}
            </List.Item>
          ))}
          {more > 0 && <List.Item>and {more} more</List.Item>}
        </List>
        {approved > 0 && (
          <Alert color="orange">
            {approved} of these {approved > 1 ? "are" : "is"} already approved
            by the Dean and will lose that approval.
          </Alert>
        )}
        <ReasonInput
          value={reason}
          onChange={setReason}
          description="The students see this on their form."
        />
      </Stack>
    </FormModal>
  );
}

ResubmissionModal.propTypes = {
  proposals: PropTypes.arrayOf(proposalShape).isRequired,
  onClose: PropTypes.func.isRequired,
  onAllowed: PropTypes.func.isRequired,
};

function Proposals() {
  const { data, setData, error, retry } = useScholarData(
    adminThesisProposalsRoute,
  );
  const [chosen, setChosen] = useState({});
  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [allowing, setAllowing] = useState(false);

  const rows = useMemo(() => data?.proposals.map(toRow) ?? [], [data]);
  const visible = useMemo(() => filterScholars(rows, chosen), [rows, chosen]);

  if (!data) {
    return (
      <ScholarDataState
        error={error}
        title="Could not load the thesis proposals"
        onRetry={retry}
      />
    );
  }
  if (!rows.length) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        No student has submitted a thesis proposal yet.
      </Text>
    );
  }

  const replace = (changed) => {
    const byId = new Map(changed.map((proposal) => [proposal.id, proposal]));
    setData({
      ...data,
      proposals: data.proposals.map((p) => byId.get(p.id) ?? p),
    });
  };
  // A filter chosen after ticking must not leave hidden rows ticked.
  const filterBy = (filters) => {
    setChosen(filters);
    setSelected([]);
  };

  return (
    <Card shadow="sm" p="lg" radius="md" withBorder>
      <Group gap="sm" mb="md" align="flex-end">
        {FILTERS.map((filter) => (
          <Select
            key={filter.key}
            label={filter.label}
            placeholder="All"
            data={filterChoices(rows, filter)}
            value={chosen[filter.key] ?? null}
            onChange={(value) => filterBy({ ...chosen, [filter.key]: value })}
            searchable={filter.key === "supervisor"}
            clearable
            w={{ base: "100%", sm: 190 }}
          />
        ))}
        <Button
          variant="subtle"
          onClick={() => filterBy({})}
          disabled={!Object.values(chosen).some(Boolean)}
        >
          Clear filters
        </Button>
      </Group>

      <Group mb="md" gap="sm">
        <Button disabled={!selected.length} onClick={() => setAllowing(true)}>
          Allow resubmission{selected.length ? ` (${selected.length})` : ""}
        </Button>
        <Text size="sm" c="dimmed">
          Tick the students who should correct their own form.
        </Text>
      </Group>

      <ReportTable
        columns={COLUMNS}
        rows={visible}
        filename="Thesis Proposals"
        selection={{
          selected,
          onChange: setSelected,
          labelOf: (row) => row.roll_no,
          refusalOf: (row) => row.resubmission_refusal,
        }}
        renderAction={(row) => (
          <Stack gap={6} align="center">
            <Button
              size="compact-xs"
              variant="light"
              disabled={row.locked}
              aria-label={`Edit ${row.roll_no}`}
              onClick={() => setEditing(row)}
            >
              Edit
            </Button>
            <span title={row.deletion_refusal ?? undefined}>
              <Button
                size="compact-xs"
                variant="light"
                color="red"
                disabled={Boolean(row.deletion_refusal)}
                aria-label={`Delete ${row.roll_no}`}
                onClick={() => setDeleting(row)}
              >
                Delete
              </Button>
            </span>
          </Stack>
        )}
      />

      {editing && (
        <EditModal
          key={editing.id}
          proposal={editing}
          onClose={() => setEditing(null)}
          onSaved={(proposal) => {
            replace([proposal]);
            setEditing(null);
          }}
        />
      )}
      {deleting && (
        <DeleteModal
          key={deleting.id}
          proposal={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setData({
              ...data,
              proposals: data.proposals.filter((p) => p.id !== deleting.id),
            });
            setSelected(selected.filter((id) => id !== deleting.id));
            setDeleting(null);
          }}
        />
      )}
      {allowing && (
        <ResubmissionModal
          proposals={rows.filter((row) => selected.includes(row.id))}
          onClose={() => setAllowing(false)}
          onAllowed={(allowed) => {
            replace(allowed);
            setSelected([]);
            setAllowing(false);
          }}
        />
      )}
    </Card>
  );
}

const inWords = ({ field, old, new: now }) =>
  now ? `${field}: ${old || "empty"} → ${now}` : `${field}: ${old} removed`;

const toHistoryRow = (record) => ({
  ...record,
  // "2026-12-29 14:05" reads well and sorts by time, here and in Excel.
  done_at: record.done_at.slice(0, 16).replace("T", " "),
  changes: record.changes.map(inWords).join("; "),
});

function History() {
  const { data, error, retry } = useScholarData(
    adminThesisProposalHistoryRoute,
  );
  const rows = useMemo(() => data?.history.map(toHistoryRow) ?? [], [data]);
  if (!data) {
    return (
      <ScholarDataState
        error={error}
        title="Could not load the history"
        onRetry={retry}
      />
    );
  }
  return (
    <Card shadow="sm" p="lg" radius="md" withBorder>
      <ReportTable
        columns={HISTORY_COLUMNS}
        rows={rows}
        filename="Thesis Proposal History"
      />
    </Card>
  );
}

export default function AdminThesisProposals() {
  const [tab, setTab] = useState("proposals");
  return (
    <>
      <PageTabs value={tab} onChange={setTab} tabs={TABS} />
      {tab === "history" ? <History /> : <Proposals />}
    </>
  );
}
