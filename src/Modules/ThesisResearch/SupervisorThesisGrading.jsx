/**
 * SupervisorThesisGrading.jsx
 *
 * Faculty supervisor view for submitting S/X grades on student thesis
 * evaluation blocks.  Each verified ThesisRegistration has N blocks where
 * N = credits ÷ 3.  Supervisors submit grades for ALL of a student's blocks
 * together (manually, or via Excel upload) — no partial, block-at-a-time
 * submission. A grade can still be updated until the admin verifies it.
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Card,
  Text,
  Select,
  Button,
  Table,
  Badge,
  Loader,
  Center,
  Group,
  Stack,
  Popover,
  ActionIcon,
  Textarea,
  Alert,
  Divider,
  Tooltip,
  FileInput,
  Modal,
  ScrollArea,
  NumberInput,
  Anchor,
} from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import {
  IconAlertCircle,
  IconCheck,
  IconChalkboard,
  IconDownload,
  IconUpload,
  IconNote,
} from "@tabler/icons-react";
import axios from "axios";
import PropTypes from "prop-types";
import {
  supervisorThesisGradesRoute,
  supervisorDownloadAllThesisGradesTemplateRoute,
  supervisorUploadAllThesisGradesRoute,
  supervisorBulkSubmitAllThesisGradesRoute,
  supervisorThesisDecimalScoresRoute,
} from "../../routes/academicRoutes";
import { host } from "../../routes/globalRoutes";
import TableExport from "../../components/TableExport";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const gradeColor = (g) => (g === "S" ? "green" : g === "X" ? "red" : "gray");
const gradeLabel = (g) =>
  g === "S" ? "Satisfactory" : g === "X" ? "Unsatisfactory" : "—";
const fileUrl = (url) =>
  url.startsWith("http")
    ? url
    : `${host}${url.startsWith("/") ? "" : "/"}${url}`;

function ThesisTitleCell({ title }) {
  if (!title) {
    return (
      <Text size="xs" c="dimmed">
        —
      </Text>
    );
  }
  if (title.length <= 50) {
    return <Text size="xs">{title}</Text>;
  }
  return (
    <Tooltip label={title} multiline w={300} withArrow>
      {/* Cut by its width only, so a download still has the whole title. */}
      <Text size="xs" truncate maw={320} mx="auto" style={{ cursor: "help" }}>
        {title}
      </Text>
    </Tooltip>
  );
}

ThesisTitleCell.propTypes = {
  title: PropTypes.string,
};

ThesisTitleCell.defaultProps = {
  title: "",
};

// ─────────────────────────────────────────────────────────────────────────────
// Sub-component: one grade dropdown (or a locked badge) for a single
// evaluation, rendered inline alongside its siblings inside one shared
// "Grades" cell — not its own column. Remarks are captured once per student
// row (see RegistrationGradeRow), not per grade — matching the Excel upload
// flow, which only ever had one remarks column per student.
// ─────────────────────────────────────────────────────────────────────────────
function GradeCell({ ev, grade, onGradeChange }) {
  const locked = ev.verified || ev.announced;

  if (locked) {
    return (
      <Tooltip
        label={ev.remarks || "No remarks"}
        disabled={!ev.remarks}
        withArrow
      >
        <Badge color={gradeColor(ev.grade)}>{gradeLabel(ev.grade)}</Badge>
      </Tooltip>
    );
  }

  return (
    <Select
      size="xs"
      placeholder="—"
      value={grade ?? null}
      onChange={(v) => onGradeChange(ev.block_number, v)}
      data={[
        { value: "S", label: "S" },
        { value: "X", label: "X" },
      ]}
      clearable
      w={60}
    />
  );
}

GradeCell.propTypes = {
  ev: PropTypes.shape({
    block_number: PropTypes.number.isRequired,
    grade: PropTypes.string,
    remarks: PropTypes.string,
    verified: PropTypes.bool,
    announced: PropTypes.bool,
  }).isRequired,
  grade: PropTypes.string,
  onGradeChange: PropTypes.func.isRequired,
};

GradeCell.defaultProps = {
  grade: null,
};

// ─────────────────────────────────────────────────────────────────────────────
// Sub-component: one row per thesis registration, with every grade shown
// together in a single "Grades" cell and a single remark that applies to all
// of them — matching the Excel upload flow, which only ever had one remarks
// column per student. Submit is only enabled once every unlocked grade is
// chosen, and sends them all together in a single bulk request — no partial
// submission.
// ─────────────────────────────────────────────────────────────────────────────
function RegistrationGradeRow({ blocksByNumber, submittedByName, onGraded }) {
  const blocks = Object.values(blocksByNumber).sort(
    (a, b) => a.block_number - b.block_number,
  );
  const reg = blocks[0].registration;

  const [grades, setGrades] = useState(() => {
    const init = {};
    blocks.forEach((ev) => {
      init[ev.block_number] = ev.grade || null;
    });
    return init;
  });
  const [remark, setRemark] = useState(
    () => blocks.find((ev) => ev.remarks)?.remarks || "",
  );
  const [saving, setSaving] = useState(false);

  const updateGrade = useCallback((blockNum, value) => {
    setGrades((prev) => ({ ...prev, [blockNum]: value }));
  }, []);

  const unlockedBlocks = blocks.filter((ev) => !(ev.verified || ev.announced));
  const allGraded =
    unlockedBlocks.length > 0 &&
    unlockedBlocks.every((ev) => !!grades[ev.block_number]);
  // True once every draft matches what's already saved server-side — used to
  // keep Submit disabled after a successful save instead of letting the same
  // grades be resubmitted on every click until the admin verifies them.
  const isDirty = unlockedBlocks.some(
    (ev) =>
      (grades[ev.block_number] ?? null) !== (ev.grade ?? null) ||
      (remark ?? "") !== (ev.remarks ?? ""),
  );
  const canSubmit = allGraded && isDirty;

  const handleSubmit = async () => {
    setSaving(true);
    const token = localStorage.getItem("authToken");
    const submissions = unlockedBlocks.map((ev) => ({
      evaluation_id: ev.id,
      grade: grades[ev.block_number],
      remarks: remark,
    }));

    try {
      const res = await axios.post(
        supervisorBulkSubmitAllThesisGradesRoute,
        { submissions },
        { headers: { Authorization: `Token ${token}` } },
      );

      const failedIds = new Set(
        (res.data.errors || []).map((e) => e.evaluation_id),
      );
      let successCount = 0;

      unlockedBlocks.forEach((ev) => {
        if (failedIds.has(ev.id)) return;
        successCount += 1;
        onGraded({
          ...ev,
          grade: grades[ev.block_number],
          remarks: remark,
          submitted_by: submittedByName,
          submitted_at: new Date().toISOString(),
        });
      });

      if (successCount > 0) {
        showNotification({
          title: "Grades saved",
          message: `${successCount} grade${successCount > 1 ? "s" : ""} submitted for ${reg.student.name}`,
          color: "green",
          icon: <IconCheck size={16} />,
        });
      }
      if (res.data.error_count > 0) {
        showNotification({
          title: "Some grades failed",
          message: res.data.errors.map((e) => e.error).join("; "),
          color: "red",
          icon: <IconAlertCircle size={16} />,
        });
      }
    } catch (e) {
      showNotification({
        title: "Error",
        message: e.response?.data?.error || "Failed to submit grades",
        color: "red",
        icon: <IconAlertCircle size={16} />,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Table.Tr>
      <Table.Td>{reg.student.id}</Table.Td>
      <Table.Td>{reg.student.name}</Table.Td>
      <Table.Td>{reg.semester_no}</Table.Td>
      <Table.Td>{reg.thesis_code}</Table.Td>
      <Table.Td>
        <ThesisTitleCell title={reg.thesis_title} />
      </Table.Td>
      <Table.Td>
        <Group gap="sm" wrap="nowrap">
          {blocks.map((ev) => (
            <GradeCell
              key={ev.block_number}
              ev={ev}
              grade={grades[ev.block_number]}
              onGradeChange={updateGrade}
            />
          ))}
        </Group>
      </Table.Td>
      <Table.Td>
        <Popover width={280} withArrow trapFocus shadow="md">
          <Popover.Target>
            <ActionIcon
              variant="subtle"
              size="sm"
              color={remark ? "blue" : "gray"}
              aria-label={`Remarks for ${reg.student.name}`}
              disabled={unlockedBlocks.length === 0}
            >
              <IconNote size={16} />
            </ActionIcon>
          </Popover.Target>
          <Popover.Dropdown>
            <Textarea
              size="xs"
              label="Remarks (applies to all grades above)"
              placeholder="Add a remark"
              value={remark}
              onChange={(e) => setRemark(e.currentTarget.value)}
              autosize
              minRows={2}
              maxRows={4}
            />
          </Popover.Dropdown>
        </Popover>
      </Table.Td>
      <Table.Td>
        <Tooltip
          label={
            !allGraded
              ? "Grade every entry above before submitting"
              : "No changes to submit — already graded"
          }
          disabled={canSubmit || unlockedBlocks.length === 0}
          withArrow
        >
          <Button
            size="xs"
            color={allGraded && !isDirty ? "gray" : "blue"}
            loading={saving}
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {unlockedBlocks.length === 0
              ? "Submit"
              : allGraded && !isDirty
                ? "Graded"
                : `Submit (${unlockedBlocks.length})`}
          </Button>
        </Tooltip>
      </Table.Td>
    </Table.Tr>
  );
}

RegistrationGradeRow.propTypes = {
  // Keyed by block_number -- each value is an evaluation block sharing the
  // same shape as GradeCell's `ev`, plus its parent `registration`.
  // eslint-disable-next-line react/forbid-prop-types
  blocksByNumber: PropTypes.object.isRequired,
  submittedByName: PropTypes.string.isRequired,
  onGraded: PropTypes.func.isRequired,
};

// ─────────────────────────────────────────────────────────────────────────────
// Sub-component: one row for a decimal-mode (PG final-thesis semester)
// registration -- a single evaluation scored out of 100 instead of S/X
// blocks. Submitting here forwards the score to HOD, same as the endpoint
// that used to live behind its own "PG Thesis Scores" tab; blocked until the
// student's synopsis + report are uploaded.
// ─────────────────────────────────────────────────────────────────────────────
function DecimalGradeRow({ ev, onGraded }) {
  const { registration: reg } = ev;
  const [score, setScore] = useState("");
  const [saving, setSaving] = useState(false);
  const hasSubmission = ev.synopsis_url && ev.thesis_report_url;
  const alreadyScored = ev.supervisor_score !== null;

  const handleSubmit = async () => {
    if (score === "" || score === undefined) return;
    setSaving(true);
    try {
      const token = localStorage.getItem("authToken");
      await axios.post(
        supervisorThesisDecimalScoresRoute,
        { evaluation_id: ev.id, score },
        { headers: { Authorization: `Token ${token}` } },
      );
      showNotification({
        title: "Score submitted",
        message: `Forwarded to HOD for ${reg.student.name}`,
        color: "green",
        icon: <IconCheck size={16} />,
      });
      onGraded({ ...ev, supervisor_score: score });
    } catch (e) {
      showNotification({
        title: "Error",
        message: e.response?.data?.error || "Failed to submit score",
        color: "red",
        icon: <IconAlertCircle size={16} />,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Table.Tr>
      <Table.Td>{reg.student.id}</Table.Td>
      <Table.Td>{reg.student.name}</Table.Td>
      <Table.Td>{reg.semester_no}</Table.Td>
      <Table.Td>{reg.thesis_code}</Table.Td>
      <Table.Td>
        <ThesisTitleCell title={reg.thesis_title} />
      </Table.Td>
      <Table.Td>
        <Stack gap={6}>
          {hasSubmission ? (
            <Group gap="md">
              <Anchor
                size="xs"
                href={fileUrl(ev.synopsis_url)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Synopsis
              </Anchor>
              <Anchor
                size="xs"
                href={fileUrl(ev.thesis_report_url)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Thesis Report
              </Anchor>
            </Group>
          ) : (
            <Badge size="xs" color="yellow" variant="light">
              Not submitted
            </Badge>
          )}
          {alreadyScored ? (
            <Badge color="blue" variant="light">
              Score: {ev.supervisor_score}
            </Badge>
          ) : !hasSubmission ? (
            <Text size="xs" c="dimmed">
              Awaiting thesis submission
            </Text>
          ) : (
            <NumberInput
              size="xs"
              min={0}
              max={100}
              decimalScale={1}
              placeholder="0-100"
              value={score}
              onChange={setScore}
              w={120}
            />
          )}
        </Stack>
      </Table.Td>
      <Table.Td>
        <Text size="xs" c="dimmed">
          —
        </Text>
      </Table.Td>
      <Table.Td>
        {!alreadyScored && hasSubmission && (
          <Button
            size="xs"
            loading={saving}
            disabled={score === "" || score === undefined}
            onClick={handleSubmit}
          >
            Submit
          </Button>
        )}
      </Table.Td>
    </Table.Tr>
  );
}

DecimalGradeRow.propTypes = {
  ev: PropTypes.shape({
    id: PropTypes.number.isRequired,
    supervisor_score: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    synopsis_url: PropTypes.string,
    thesis_report_url: PropTypes.string,
    registration: PropTypes.shape({
      semester_no: PropTypes.number,
      thesis_code: PropTypes.string,
      thesis_title: PropTypes.string,
      student: PropTypes.shape({
        id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        name: PropTypes.string,
      }),
    }).isRequired,
  }).isRequired,
  onGraded: PropTypes.func.isRequired,
};

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function SupervisorThesisGrading() {
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [semFilter, setSemFilter] = useState("");
  const [gradedFilter, setGradedFilter] = useState(""); // "" | "false" | "true"
  const [programmeFilter, setProgrammeFilter] = useState(""); // "" | "PG" | "PHD"

  // Excel upload (all blocks at once) state
  const [uploadAllFile, setUploadAllFile] = useState(null);
  const [uploadingAll, setUploadingAll] = useState(false);
  const [previewAllData, setPreviewAllData] = useState(null);
  const [previewAllModalOpen, setPreviewAllModalOpen] = useState(false);
  const [submittingAll, setSubmittingAll] = useState(false);

  // Upload method selection
  const [uploadMethod, setUploadMethod] = useState("manual");

  // Get user information
  const getUserName = () => {
    try {
      const userInfo = localStorage.getItem("userInfo");
      if (userInfo) {
        const user = JSON.parse(userInfo);
        return user.name || user.username || "Supervisor";
      }
    } catch (e) {
      console.error("Error getting user info:", e);
    }
    return "Supervisor";
  };

  const authHeaders = () => ({
    Authorization: `Token ${localStorage.getItem("authToken")}`,
  });

  const fetchEvaluations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (semFilter) params.semester = semFilter;
      if (gradedFilter) params.graded = gradedFilter;
      const res = await axios.get(supervisorThesisGradesRoute, {
        headers: authHeaders(),
        params,
      });
      setEvaluations(res.data.evaluations || []);
    } catch (e) {
      setError(e.response?.data?.error || e.message || "Failed to load grades");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semFilter, gradedFilter]);

  useEffect(() => {
    fetchEvaluations();
  }, [fetchEvaluations]);

  // Update one evaluation in the list after supervisor submits
  const handleGraded = useCallback((updated) => {
    setEvaluations((prev) =>
      prev.map((ev) => (ev.id === updated.id ? updated : ev)),
    );
  }, []);

  // All Blocks (Excel) Handlers
  const handleDownloadAllTemplate = async () => {
    try {
      const res = await axios.get(
        supervisorDownloadAllThesisGradesTemplateRoute,
        {
          headers: authHeaders(),
          responseType: "blob",
        },
      );

      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Thesis_Grades_All_${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (e) {
      const errorMsg = e.response?.data?.error || "Failed to download template";
      console.error("Download all grades template error:", e);
      showNotification({
        title: "Error",
        message: errorMsg,
        color: "red",
        icon: <IconAlertCircle size={16} />,
      });
    }
  };

  const handleUploadAllFile = async () => {
    if (!uploadAllFile) {
      showNotification({
        title: "Select a file",
        message: "Please select an Excel file to upload.",
        color: "yellow",
        icon: <IconAlertCircle size={16} />,
      });
      return;
    }

    setUploadingAll(true);
    try {
      const formData = new FormData();
      formData.append("file", uploadAllFile);

      const res = await axios.post(
        supervisorUploadAllThesisGradesRoute,
        formData,
        {
          headers: {
            ...authHeaders(),
            "Content-Type": "multipart/form-data",
          },
        },
      );

      setPreviewAllData(res.data);
      setPreviewAllModalOpen(true);
      setUploadAllFile(null);
    } catch (e) {
      showNotification({
        title: "Error",
        message: e.response?.data?.error || "Failed to upload file",
        color: "red",
        icon: <IconAlertCircle size={16} />,
      });
    } finally {
      setUploadingAll(false);
    }
  };

  const handleBulkSubmitAll = async () => {
    if (
      !previewAllData ||
      !previewAllData.valid_rows ||
      previewAllData.valid_rows.length === 0
    ) {
      return;
    }

    setSubmittingAll(true);
    try {
      const res = await axios.post(
        supervisorBulkSubmitAllThesisGradesRoute,
        { submissions: previewAllData.valid_rows },
        { headers: authHeaders() },
      );

      showNotification({
        title: "Grades submitted",
        message: `Successfully submitted ${res.data.success_count} grades.`,
        color: "green",
        icon: <IconCheck size={16} />,
      });

      // Update evaluations
      const submittedIds = new Set(
        previewAllData.valid_rows.map((r) => r.evaluation_id),
      );
      const submissionMap = new Map(
        previewAllData.valid_rows.map((r) => [r.evaluation_id, r]),
      );

      setEvaluations((prev) =>
        prev.map((ev) => {
          if (!submittedIds.has(ev.id)) return ev;
          const submission = submissionMap.get(ev.id);
          return {
            ...ev,
            grade: submission.grade,
            remarks: submission.remarks,
            submitted_at: new Date().toISOString(),
            submitted_by: getUserName(),
          };
        }),
      );

      setPreviewAllModalOpen(false);
      setPreviewAllData(null);
    } catch (e) {
      showNotification({
        title: "Error",
        message: e.response?.data?.error || "Failed to submit grades",
        color: "red",
        icon: <IconAlertCircle size={16} />,
      });
    } finally {
      setSubmittingAll(false);
    }
  };

  // Group the flat block list into one entry per thesis registration, so the
  // manual-entry table shows one row per student instead of one row per block.
  const groupedRegistrations = useMemo(() => {
    const map = new Map();
    evaluations
      .filter(
        (ev) =>
          !programmeFilter ||
          ev.registration.programme_category === programmeFilter,
      )
      .forEach((ev) => {
        const key = ev.registration.id;
        if (!map.has(key)) map.set(key, {});
        map.get(key)[ev.block_number] = ev;
      });
    return Array.from(map.entries());
  }, [evaluations, programmeFilter]);

  // Build unique semester options from loaded data
  const semOptions = [
    { value: "", label: "All Semesters" },
    ...Array.from(
      new Set(evaluations.map((ev) => String(ev.registration.semester_no))),
    )
      .sort((a, b) => Number(a) - Number(b))
      .map((s) => ({ value: s, label: `Semester ${s}` })),
  ];

  return (
    <Card shadow="sm" p="lg" radius="md" withBorder mb="xl">
      <Stack gap="md">
        <Text size="sm" c="dimmed" ta="center">
          Submit S (Satisfactory) or X (Unsatisfactory) grades for your
          supervised students. All of a student&apos;s grades must be submitted
          together — no partial submission. PG&apos;s final thesis semester
          instead takes a single score out of 100.
        </Text>

        <Divider />

        {/* Upload Methods Tabs */}
        <Group gap="xs" mb="lg">
          <Button
            onClick={() => setUploadMethod("manual")}
            variant={uploadMethod === "manual" ? "filled" : "light"}
            color="blue"
            size="md"
            radius="md"
            bd={
              uploadMethod === "manual"
                ? "1px solid var(--mantine-color-blue-6)"
                : "1px solid var(--mantine-color-blue-2)"
            }
          >
            Manual Entry
          </Button>
          <Button
            onClick={() => setUploadMethod("complete")}
            variant={uploadMethod === "complete" ? "filled" : "light"}
            color="blue"
            size="md"
            radius="md"
            bd={
              uploadMethod === "complete"
                ? "1px solid var(--mantine-color-blue-6)"
                : "1px solid var(--mantine-color-blue-2)"
            }
          >
            Excel Upload
          </Button>
        </Group>

        {/* Manual Entry Content */}
        {uploadMethod === "manual" && (
          <Stack gap="md">
            <div>
              <Text size="sm" fw={600} mb="sm" c="blue">
                Manual Grade Entry
              </Text>
              <Text size="sm" c="dimmed" mb="md">
                Grade every entry for a student, then submit them all at once
                with the button at the end of the row.
              </Text>
            </div>

            {/* Filters */}
            <Group>
              <Select
                label="Filter by Programme"
                placeholder="All (PG + PhD)"
                value={programmeFilter}
                onChange={(v) => setProgrammeFilter(v || "")}
                data={[
                  { value: "PG", label: "PG" },
                  { value: "PHD", label: "PhD" },
                ]}
                clearable
                w={200}
              />
              <Select
                label="Filter by Semester"
                placeholder="All Semesters"
                value={semFilter}
                onChange={(v) => setSemFilter(v || "")}
                data={semOptions}
                clearable
                w={200}
              />
              <Select
                label="Filter by Status"
                placeholder="All"
                value={gradedFilter}
                onChange={(v) => setGradedFilter(v || "")}
                data={[
                  { value: "", label: "All" },
                  { value: "false", label: "Pending (not yet graded)" },
                  { value: "true", label: "Graded" },
                ]}
                w={220}
              />
              <Button
                variant="light"
                mt="xl"
                onClick={fetchEvaluations}
                leftSection={<IconChalkboard size={16} />}
              >
                Refresh
              </Button>
            </Group>

            {/* Body */}
            {loading ? (
              <Center py="xl">
                <Loader />
              </Center>
            ) : error ? (
              <Alert color="red" icon={<IconAlertCircle size={16} />}>
                {error}
              </Alert>
            ) : evaluations.length === 0 ? (
              <Text ta="center" c="dimmed" py="xl">
                No grade entries found for the selected filters.
              </Text>
            ) : (
              <ScrollArea>
                <TableExport filename="Thesis Grading">
                  <Table
                    striped
                    highlightOnHover
                    withTableBorder
                    withColumnBorders
                  >
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Roll No</Table.Th>
                        <Table.Th>Student</Table.Th>
                        <Table.Th>Semester</Table.Th>
                        <Table.Th>Thesis Code</Table.Th>
                        <Table.Th>Thesis Title</Table.Th>
                        <Table.Th>Grades</Table.Th>
                        <Table.Th>Remarks</Table.Th>
                        <Table.Th>Action</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {groupedRegistrations.map(
                        ([registrationId, blocksByNumber]) => {
                          const blocks = Object.values(blocksByNumber);
                          if (blocks[0].evaluation_type === "decimal") {
                            return (
                              <DecimalGradeRow
                                key={registrationId}
                                ev={blocks[0]}
                                onGraded={handleGraded}
                              />
                            );
                          }
                          return (
                            <RegistrationGradeRow
                              key={registrationId}
                              blocksByNumber={blocksByNumber}
                              submittedByName={getUserName()}
                              onGraded={handleGraded}
                            />
                          );
                        },
                      )}
                    </Table.Tbody>
                  </Table>
                </TableExport>
              </ScrollArea>
            )}
          </Stack>
        )}

        {/* Excel Upload Content */}
        {uploadMethod === "complete" && (
          <Stack gap="md">
            <div>
              <Text size="sm" fw={600} mb="sm" c="green">
                Excel Upload (All Grades at Once)
              </Text>
              <Text size="sm" c="dimmed" mb="md">
                Download a single template with all ungraded entries and
                students, fill in every grade for each student, and submit in
                bulk. A row missing any of that student&apos;s grades is
                rejected — there is no partial submission here either.
              </Text>
            </div>

            {/* Download Template */}
            <div>
              <Text size="sm" fw={500} mb="xs">
                Step 1: Download Template
              </Text>
              <Group>
                <Button
                  variant="default"
                  leftSection={<IconDownload size={16} />}
                  onClick={handleDownloadAllTemplate}
                  disabled={loading}
                >
                  Download Template
                </Button>
              </Group>
            </div>

            {/* Upload File */}
            <div>
              <Text size="sm" fw={500} mb="xs">
                Step 2: Upload Grades
              </Text>
              <Group>
                <FileInput
                  label="Select Excel File"
                  placeholder="Choose .xlsx or .xls file"
                  value={uploadAllFile}
                  onChange={setUploadAllFile}
                  accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  w={250}
                />
                <Button
                  leftSection={<IconUpload size={16} />}
                  onClick={handleUploadAllFile}
                  loading={uploadingAll}
                  disabled={!uploadAllFile}
                  color="green"
                  mt="lg"
                >
                  Upload & Preview
                </Button>
              </Group>
            </div>
          </Stack>
        )}
      </Stack>

      {/* Excel Upload Preview Modal */}
      <Modal
        opened={previewAllModalOpen}
        onClose={() => setPreviewAllModalOpen(false)}
        title="Excel Upload Preview"
        size="xl"
      >
        {previewAllData && (
          <Stack gap="md">
            <div>
              <Text fw={700} size="sm" mb="xs">
                Valid Rows ({previewAllData.valid_rows?.length || 0})
              </Text>
              {previewAllData.valid_rows &&
              previewAllData.valid_rows.length > 0 ? (
                <ScrollArea>
                  <Table size="xs" striped>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Roll Number</Table.Th>
                        <Table.Th>Grade #</Table.Th>
                        <Table.Th>Grade</Table.Th>
                        <Table.Th>Remarks</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {previewAllData.valid_rows.map((row, idx) => (
                        <Table.Tr key={idx} bg="green.0">
                          <Table.Td>{row.roll_no}</Table.Td>
                          <Table.Td>{row.block_number}</Table.Td>
                          <Table.Td>
                            <Badge color={row.grade === "S" ? "green" : "red"}>
                              {row.grade}
                            </Badge>
                          </Table.Td>
                          <Table.Td>{row.remarks || "—"}</Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </ScrollArea>
              ) : (
                <Text size="sm" c="dimmed">
                  No valid rows
                </Text>
              )}
            </div>

            {previewAllData.invalid_rows &&
              previewAllData.invalid_rows.length > 0 && (
                <div>
                  <Text fw={700} size="sm" mb="xs" c="red">
                    Invalid Rows ({previewAllData.invalid_rows.length})
                  </Text>
                  <ScrollArea>
                    <Table size="xs" striped>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Row #</Table.Th>
                          <Table.Th>Roll Number</Table.Th>
                          <Table.Th>Errors</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {previewAllData.invalid_rows.map((row, idx) => (
                          <Table.Tr key={idx} bg="red.0">
                            <Table.Td>{row.row_num}</Table.Td>
                            <Table.Td>{row.roll_no}</Table.Td>
                            <Table.Td>
                              <Stack gap={0}>
                                {row.errors.map((err, i) => (
                                  <Text key={i} size="xs" c="red">
                                    • {err}
                                  </Text>
                                ))}
                              </Stack>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </ScrollArea>
                </div>
              )}

            <Group grow>
              <Button
                variant="default"
                onClick={() => setPreviewAllModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                color="green"
                onClick={handleBulkSubmitAll}
                loading={submittingAll}
                disabled={(previewAllData.valid_rows?.length || 0) === 0}
              >
                Submit {previewAllData.valid_rows?.length || 0} Valid Grades
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Card>
  );
}
