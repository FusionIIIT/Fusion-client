import React, { useState, useEffect } from "react";
import {
  Card,
  Text,
  Button,
  Center,
  Loader,
  Space,
  Badge,
  Divider,
  Alert,
  Group,
  Modal,
  Stack,
  Table,
} from "@mantine/core";
import { IconDownload, IconAlertCircle } from "@tabler/icons-react";
import { showNotification } from "@mantine/notifications";
import axios from "axios";
import {
  thesisProposalRoute,
  thesisProposalDownloadRoute,
  facultyListRoute,
} from "../../routes/academicRoutes";
import ThesisProposalFields from "./ThesisProposalFields";
import {
  EMPTY_PROPOSAL,
  facultyOptions,
  hasExternal,
  proposalErrors,
} from "./proposalForm";

const PROPOSAL_COLOR = {
  supervisor_pending: "yellow",
  hod_pending: "blue",
  hod_rejected: "orange",
  dean_rejected: "orange",
  supervisor_approved: "blue",
  hod_approved: "teal",
  dean_pending: "orange",
  dean_approved: "green",
  returned_to_student: "orange",
  rejected: "red",
};
const PROPOSAL_LABEL = {
  supervisor_pending: "Submitted — Pending Supervisor",
  hod_pending: "Supervisor Approved — Pending HOD",
  hod_rejected: "Sent Back by HOD to Supervisor",
  dean_rejected: "Sent Back by Dean to HOD",
  supervisor_approved: "Supervisor Approved",
  hod_approved: "HOD Approved — Pending Dean",
  dean_pending: "Pending Dean",
  dean_approved: "Dean Approved",
  returned_to_student: "Returned to You for Correction",
  rejected: "Rejected",
};

export default function ThesisProposalPage() {
  const [thesis, setThesis] = useState(null);
  const [form, setForm] = useState(EMPTY_PROPOSAL);
  // Empty fields are marked once the student has tried to go on.
  const [checked, setChecked] = useState(false);
  const [facOpts, setFacOpts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      const token = localStorage.getItem("authToken");
      if (!token) {
        setError(new Error("No auth token. Please log in."));
        setLoading(false);
        return;
      }
      const headers = { Authorization: `Token ${token}` };

      try {
        const [tRes, fRes] = await Promise.all([
          axios.get(thesisProposalRoute, { headers }),
          axios.get(facultyListRoute, { headers }),
        ]);
        const t = tRes.data;
        if (t.id) {
          setThesis(t);
          setForm({
            category: t.category,
            broad_area: t.broad_area,
            research_theme: t.research_theme,
            supervisor_id: t.supervisor.id,
            co_supervisor_id: t.co_supervisor?.id || null,
            external_name: t.external.ext_name,
            external_email: t.external.ext_email,
            external_discipline: t.external.ext_discipline,
            external_institution: t.external.ext_institution,
          });
        }
        setFacOpts(facultyOptions(fRes.data));
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading)
    return (
      <Center style={{ height: 200 }}>
        <Loader size="lg" color="blue" />
      </Center>
    );
  if (error)
    return (
      <Alert color="red" icon={<IconAlertCircle size={16} />}>
        Error loading data: {error.message}
      </Alert>
    );

  const status = thesis?.status;
  const isReturned = status === "returned_to_student";
  const canEdit = !thesis || isReturned;
  const isApproved = status === "dean_approved";

  const review = () => {
    setChecked(true);
    if (!Object.keys(proposalErrors(form)).length) setPreview(true);
  };

  const handleSubmit = async () => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      showNotification({
        title: "Auth Error",
        message: "No auth token found. Please log in.",
        color: "red",
      });
      return;
    }
    const headers = { Authorization: `Token ${token}` };

    setSubmitting(true);
    try {
      await axios.post(thesisProposalRoute, form, { headers });
      const res = await axios.get(thesisProposalRoute, { headers });
      setThesis(res.data);
      setPreview(false);
      showNotification({
        title: "Success",
        message: "Thesis proposal submitted.",
        color: "green",
      });
    } catch (e) {
      showNotification({
        title: "Submit Error",
        message: e.response?.data?.error || "Submission failed",
        color: "red",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async () => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      showNotification({
        title: "Auth Error",
        message: "No auth token found. Please log in.",
        color: "red",
      });
      return;
    }

    try {
      const res = await axios.get(thesisProposalDownloadRoute, {
        headers: { Authorization: `Token ${token}` },
        responseType: "blob",
      });

      const url = window.URL.createObjectURL(
        new Blob([res.data], { type: "application/pdf" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "thesis_proposal.pdf");
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      showNotification({
        title: "Download Error",
        message: e.response?.data?.error || "Could not download PDF",
        color: "red",
      });
    }
  };

  return (
    <Card shadow="sm" p="lg" radius="md" withBorder>
      <Text c="dimmed" mb="md">
        Propose your thesis topic and choose your supervisor for approval.
      </Text>

      {thesis && (
        <Card
          p="sm"
          radius="sm"
          mb="md"
          withBorder
          style={{ background: "#f0f7ff", borderColor: "#bfdbfe" }}
        >
          <Group justify="space-between">
            <Text size="sm" c="dimmed">
              Current Status
            </Text>
            <Badge color={PROPOSAL_COLOR[status] || "gray"} variant="filled">
              {PROPOSAL_LABEL[status] ||
                (status ? status.replace(/_/g, " ") : "Not Submitted")}
            </Badge>
          </Group>
        </Card>
      )}

      {isReturned && (
        <Alert color="orange" icon={<IconAlertCircle size={16} />} mb="md">
          The academic office opened your form for correction. Correct it and
          submit it again.
          {thesis.return_reason && ` Reason: ${thesis.return_reason}`}
        </Alert>
      )}

      <ThesisProposalFields
        form={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        faculty={facOpts}
        errors={checked ? proposalErrors(form) : {}}
        disabled={!canEdit}
        externalNote="Only for a guide from outside IIITDM Jabalpur; fill all four. Leave this empty if you have none; do not enter your own details."
      />

      <Space h="lg" />

      {canEdit && (
        <Button fullWidth color="blue" onClick={review}>
          Review &amp; Submit
        </Button>
      )}

      {!canEdit && !isApproved && (
        <Alert color="yellow" icon={<IconAlertCircle size={16} />} mt="sm">
          Your form has been submitted and cannot be edited any further.
        </Alert>
      )}

      <Modal
        opened={preview}
        onClose={() => setPreview(false)}
        title="Review Thesis Proposal"
        size="lg"
      >
        <Stack gap="md">
          <Table withTableBorder>
            <Table.Tbody>
              {[
                { label: "Category", value: form.category },
                { label: "Broad Area", value: form.broad_area || "—" },
                {
                  label: "Research Theme",
                  value: form.research_theme || "—",
                },
                {
                  label: "Supervisor",
                  value:
                    facOpts.find((f) => f.value === form.supervisor_id)
                      ?.label || "—",
                },
                {
                  label: "Co-Supervisor",
                  value:
                    facOpts.find((f) => f.value === form.co_supervisor_id)
                      ?.label || "—",
                },
              ].map((row) => (
                <Table.Tr key={row.label}>
                  <Table.Th style={{ whiteSpace: "nowrap", width: "1%" }}>
                    {row.label}
                  </Table.Th>
                  <Table.Td>{row.value}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>

          {hasExternal(form) && (
            <>
              <Divider label="External Co-Supervisor" labelPosition="left" />
              <Table withTableBorder>
                <Table.Tbody>
                  {[
                    { label: "Name", value: form.external_name || "—" },
                    { label: "Email", value: form.external_email || "—" },
                    {
                      label: "Discipline",
                      value: form.external_discipline || "—",
                    },
                    {
                      label: "Institution",
                      value: form.external_institution || "—",
                    },
                  ].map((row) => (
                    <Table.Tr key={row.label}>
                      <Table.Th style={{ whiteSpace: "nowrap", width: "1%" }}>
                        {row.label}
                      </Table.Th>
                      <Table.Td>{row.value}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </>
          )}
        </Stack>
        <Group justify="flex-end" mt="md">
          <Button variant="outline" onClick={() => setPreview(false)}>
            Back to Edit
          </Button>
          <Button color="blue" loading={submitting} onClick={handleSubmit}>
            Confirm &amp; Submit
          </Button>
        </Group>
      </Modal>

      {isApproved && (
        <Button
          fullWidth
          variant="outline"
          color="blue"
          mt="sm"
          leftSection={<IconDownload size={16} />}
          onClick={handleDownload}
        >
          Download Approved Form (PDF)
        </Button>
      )}
    </Card>
  );
}
