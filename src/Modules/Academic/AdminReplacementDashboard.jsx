import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Title,
  Select,
  Group,
  Button,
  Table,
  Text,
  Loader,
  Alert,
  Card,
  Stack,
  Tabs,
  Badge,
  Modal,
  Checkbox,
  ActionIcon,
} from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import {
  IconFileDownload,
  IconTrash,
  IconArrowBackUp,
} from "@tabler/icons-react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import * as XLSX from "xlsx";

import {
  adminListRequestsRoute,
  allotReplacementCoursesRoute,
  revertReplacementRequestsRoute,
  deleteReplacementRequestsRoute,
} from "../../routes/academicRoutes";
import { buildSessionLabels } from "../../lib/academicYear";
import {
  ALL,
  dashboardStart,
  isSingleTerm,
  termParams,
  withAll,
} from "../../lib/termFilter";
import { getApiErrorMessage } from "../../helper/apiError";

const SEMESTER_CHOICES = [
  { value: "Odd Semester", label: "Odd Semester" },
  { value: "Even Semester", label: "Even Semester" },
  { value: "Summer Semester", label: "Summer Semester" },
];

const generateAcademicYears = () =>
  buildSessionLabels(new Date().getFullYear());

export default function AdminReplacementDashboard() {
  // A dashboard card opens this page on all pending requests of every term.
  const [searchParams] = useSearchParams();
  const { fromDashboard } = dashboardStart(searchParams);
  const [year, setYear] = useState(fromDashboard ? ALL : "");
  const [semester, setSemester] = useState(fromDashboard ? ALL : "");
  const [semesterNo, setSemesterNo] = useState("");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [allocating, setAllocating] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedPendingIds, setSelectedPendingIds] = useState(new Set());
  const [selectedProcessedIds, setSelectedProcessedIds] = useState(new Set());
  const [deleteModal, setDeleteModal] = useState({ open: false, ids: [] });
  const [deleting, setDeleting] = useState(false);
  const [revertModal, setRevertModal] = useState({ open: false, ids: [] });
  const [reverting, setReverting] = useState(false);
  const [activeTab, setActiveTab] = useState("pending");
  const academicYears = generateAcademicYears();

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === "Pending"),
    [requests],
  );

  // Distinct semesters across all requests (pending + processed), for the semester-wise filter.
  const semesterOptions = useMemo(
    () =>
      Array.from(
        new Set(requests.map((r) => r.semester).filter((s) => s != null)),
      )
        .sort((a, b) => a - b)
        .map((s) => ({ value: String(s), label: `Semester ${s}` })),
    [requests],
  );

  // Pending requests after applying the semester-wise filter (empty = all).
  const visiblePendingRequests = useMemo(
    () =>
      semesterNo
        ? pendingRequests.filter((r) => String(r.semester) === semesterNo)
        : pendingRequests,
    [pendingRequests, semesterNo],
  );

  const processedRequests = useMemo(
    () => requests.filter((r) => r.status !== "Pending"),
    [requests],
  );

  const filteredProcessedRequests = useMemo(
    () =>
      processedRequests
        .filter((r) => (statusFilter ? r.status === statusFilter : true))
        .filter((r) => (semesterNo ? String(r.semester) === semesterNo : true)),
    [processedRequests, statusFilter, semesterNo],
  );

  const rejectedRequests = useMemo(
    () => filteredProcessedRequests.filter((r) => r.status === "Rejected"),
    [filteredProcessedRequests],
  );

  const fetchRequests = useCallback(() => {
    if (!year || !semester) return;

    const token = localStorage.getItem("authToken");
    if (!token) {
      setError("No auth token found");
      return;
    }

    setLoading(true);
    setError(null);
    setSelectedPendingIds(new Set());
    setSelectedProcessedIds(new Set());

    axios
      .get(adminListRequestsRoute, {
        params: termParams({ academic_year: year, semester_type: semester }),
        headers: { Authorization: `Token ${token}` },
      })
      .then(({ data }) => setRequests(Array.isArray(data) ? data : []))
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [year, semester]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleAllocate = () => {
    if (!isSingleTerm(year, semester)) {
      showNotification({
        title: "Missing filters",
        message: "Choose one academic year and semester type to allot.",
        color: "yellow",
      });
      return;
    }

    if (selectedPendingIds.size === 0) {
      showNotification({
        title: "No requests selected",
        message:
          "Select the requests you want to allot, then click Start Allotment.",
        color: "yellow",
      });
      return;
    }

    const token = localStorage.getItem("authToken");
    if (!token) {
      showNotification({
        title: "Auth Error",
        message: "No token found",
        color: "red",
      });
      return;
    }

    const ids = Array.from(selectedPendingIds);
    setAllocating(true);
    axios
      .post(
        allotReplacementCoursesRoute,
        { academic_year: year, semester_type: semester, request_ids: ids },
        { headers: { Authorization: `Token ${token}` } },
      )
      .then(() => {
        showNotification({
          title: "Allocation Complete",
          message: `${ids.length} selected request(s) processed.`,
          color: "green",
        });
        setSelectedPendingIds(new Set());
        fetchRequests(); // Refresh after allocation
      })
      .catch((err) => {
        showNotification({
          title: "Allocation Error",
          message: getApiErrorMessage(err),
          color: "red",
        });
      })
      .finally(() => setAllocating(false));
  };

  const togglePendingSelection = useCallback((id) => {
    setSelectedPendingIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  }, []);

  const toggleProcessedSelection = useCallback((id) => {
    setSelectedProcessedIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  }, []);

  const toggleSelectAllPending = useCallback(() => {
    const allVisibleSelected =
      visiblePendingRequests.length > 0 &&
      visiblePendingRequests.every((r) => selectedPendingIds.has(r.id));
    setSelectedPendingIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visiblePendingRequests.forEach((r) => next.delete(r.id));
      } else {
        visiblePendingRequests.forEach((r) => next.add(r.id));
      }
      return next;
    });
  }, [selectedPendingIds, visiblePendingRequests]);

  const toggleSelectAllRejected = useCallback(() => {
    if (
      selectedProcessedIds.size === rejectedRequests.length &&
      rejectedRequests.length > 0
    ) {
      setSelectedProcessedIds(new Set());
    } else {
      setSelectedProcessedIds(new Set(rejectedRequests.map((r) => r.id)));
    }
  }, [selectedProcessedIds.size, rejectedRequests]);

  const openDeleteModal = useCallback((ids) => {
    setDeleteModal({ open: true, ids: Array.isArray(ids) ? ids : [ids] });
  }, []);

  const closeDeleteModal = useCallback(() => {
    setDeleteModal({ open: false, ids: [] });
  }, []);

  const openRevertModal = useCallback((ids) => {
    setRevertModal({ open: true, ids: Array.isArray(ids) ? ids : [ids] });
  }, []);

  const closeRevertModal = useCallback(() => {
    setRevertModal({ open: false, ids: [] });
  }, []);

  const handleDelete = useCallback(async () => {
    const { ids } = deleteModal;
    if (ids.length === 0) return;

    const token = localStorage.getItem("authToken");
    if (!token) {
      showNotification({
        title: "Authentication Error",
        message: "Please login again",
        color: "red",
      });
      return;
    }

    setDeleting(true);
    try {
      const response = await axios.post(
        deleteReplacementRequestsRoute,
        { request_ids: ids },
        { headers: { Authorization: `Token ${token}` } },
      );

      showNotification({
        title: "Success",
        message: `Deleted ${response.data.deleted} request(s)`,
        color: "green",
      });

      setSelectedPendingIds((prev) => {
        const newSet = new Set(prev);
        ids.forEach((id) => newSet.delete(id));
        return newSet;
      });

      closeDeleteModal();
      await fetchRequests();
    } catch (err) {
      showNotification({
        title: "Delete Failed",
        message: getApiErrorMessage(err),
        color: "red",
      });
    } finally {
      setDeleting(false);
    }
  }, [deleteModal, fetchRequests, closeDeleteModal]);

  const handleBulkDelete = useCallback(() => {
    if (selectedPendingIds.size === 0) {
      showNotification({
        title: "No Selection",
        message: "Please select at least one request to delete",
        color: "yellow",
      });
      return;
    }
    openDeleteModal(Array.from(selectedPendingIds));
  }, [selectedPendingIds, openDeleteModal]);

  const handleRevertToPending = useCallback(async () => {
    const idArray = revertModal.ids;
    const token = localStorage.getItem("authToken");
    if (!token) {
      showNotification({
        title: "Authentication Error",
        message: "Please login again",
        color: "red",
      });
      return;
    }

    setReverting(true);
    try {
      const response = await axios.post(
        revertReplacementRequestsRoute,
        { request_ids: idArray },
        { headers: { Authorization: `Token ${token}` } },
      );

      showNotification({
        title: "Success",
        message: `Reverted ${response.data.reverted} request(s) to Pending`,
        color: "green",
      });

      setSelectedProcessedIds((prev) => {
        const newSet = new Set(prev);
        idArray.forEach((id) => newSet.delete(id));
        return newSet;
      });

      closeRevertModal();
      await fetchRequests();
    } catch (err) {
      showNotification({
        title: "Revert Failed",
        message: getApiErrorMessage(err),
        color: "red",
      });
    } finally {
      setReverting(false);
    }
  }, [revertModal.ids, fetchRequests, closeRevertModal]);

  const handleBulkRevert = useCallback(() => {
    if (selectedProcessedIds.size === 0) {
      showNotification({
        title: "No Selection",
        message: "Please select at least one rejected request to revert",
        color: "yellow",
      });
      return;
    }
    openRevertModal(Array.from(selectedProcessedIds));
  }, [selectedProcessedIds, openRevertModal]);

  const handleExportToExcel = useCallback(
    (data, type) => {
      if (data.length === 0) {
        showNotification({
          title: "No Data",
          message: "No data to export",
          color: "yellow",
        });
        return;
      }

      const exportData = data.map((r, index) => ({
        "S. No.": index + 1,
        Student: r.student,
        "Student Name": r.student_name || "",
        Slot: r.slot,
        "Old Course": r.old_course,
        "Old Course Name": r.old_course_name || "",
        "New Course": r.new_course,
        "New Course Name": r.new_course_name || "",
        Status: r.status,
        "Requested At": new Date(r.created_at).toLocaleString(),
        "Processed At": r.processed_at
          ? new Date(r.processed_at).toLocaleString()
          : "",
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Replacements");

      const fileName = `Replacement_${type}_${year}_${semester.replace(/\s+/g, "_")}.xlsx`;
      XLSX.writeFile(workbook, fileName);

      showNotification({
        title: "Export Successful",
        message: `Data exported to ${fileName}`,
        color: "green",
      });
    },
    [year, semester],
  );

  const renderPendingTable = (data) => (
    <Table highlightOnHover withTableBorder>
      <thead>
        <tr>
          <th style={{ width: 50 }}>
            <Checkbox
              checked={
                data.length > 0 &&
                data.every((r) => selectedPendingIds.has(r.id))
              }
              onChange={toggleSelectAllPending}
              indeterminate={
                data.some((r) => selectedPendingIds.has(r.id)) &&
                !data.every((r) => selectedPendingIds.has(r.id))
              }
            />
          </th>
          <th>S. No.</th>
          <th>Student</th>
          <th>Sem</th>
          <th>Slot</th>
          <th>Old</th>
          <th>New</th>
          <th>Status</th>
          <th>Requested At</th>
          <th style={{ width: 80 }}>Actions</th>
        </tr>
      </thead>
      <tbody>
        {data.map((r, index) => (
          <tr key={r.id}>
            <td>
              <Checkbox
                checked={selectedPendingIds.has(r.id)}
                onChange={() => togglePendingSelection(r.id)}
              />
            </td>
            <td>{index + 1}</td>
            <td>
              <Text size="sm" fw={500}>
                {r.student}
              </Text>
              <Text size="xs" c="dimmed">
                {r.student_name}
              </Text>
            </td>
            <td>{r.semester ?? "-"}</td>
            <td>{r.slot}</td>
            <td>
              <Text size="sm" fw={500}>
                {r.old_course}
              </Text>
              <Text size="xs" c="dimmed">
                {r.old_course_name}
              </Text>
            </td>
            <td>
              <Text size="sm" fw={500}>
                {r.new_course}
              </Text>
              <Text size="xs" c="dimmed">
                {r.new_course_name}
              </Text>
            </td>
            <td>
              <Badge color="yellow" variant="filled">
                {r.status}
              </Badge>
            </td>
            <td>{new Date(r.created_at).toLocaleString()}</td>
            <td>
              <ActionIcon
                color="red"
                variant="subtle"
                onClick={() => openDeleteModal(r.id)}
                title="Delete request"
              >
                <IconTrash size={18} />
              </ActionIcon>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );

  const renderProcessedTable = (data, showFilter = false) => (
    <Table highlightOnHover withTableBorder>
      <thead>
        <tr>
          {statusFilter === "Rejected" && (
            <th style={{ width: 50 }}>
              <Checkbox
                checked={
                  selectedProcessedIds.size === rejectedRequests.length &&
                  rejectedRequests.length > 0
                }
                onChange={toggleSelectAllRejected}
                indeterminate={
                  selectedProcessedIds.size > 0 &&
                  selectedProcessedIds.size < rejectedRequests.length
                }
              />
            </th>
          )}
          <th>S. No.</th>
          <th>Student</th>
          <th>Sem</th>
          <th>Slot</th>
          <th>Old</th>
          <th>New</th>
          <th>
            <Group gap="xs" justify="space-between">
              <span>Status</span>
              {showFilter && (
                <Select
                  placeholder="All"
                  value={statusFilter}
                  onChange={setStatusFilter}
                  data={[
                    { value: "", label: "All" },
                    { value: "Approved", label: "Approved" },
                    { value: "Rejected", label: "Rejected" },
                  ]}
                  size="xs"
                  style={{ width: 100 }}
                  clearable
                />
              )}
            </Group>
          </th>
          <th>Requested At</th>
          {data.some((r) => r.processed_at) && <th>Processed At</th>}
          {statusFilter === "Rejected" && (
            <th style={{ width: 80 }}>Actions</th>
          )}
        </tr>
      </thead>
      <tbody>
        {data.map((r, index) => (
          <tr key={r.id}>
            {statusFilter === "Rejected" && (
              <td>
                <Checkbox
                  checked={selectedProcessedIds.has(r.id)}
                  onChange={() => toggleProcessedSelection(r.id)}
                />
              </td>
            )}
            <td>{index + 1}</td>
            <td>
              <Text size="sm" fw={500}>
                {r.student}
              </Text>
              <Text size="xs" c="dimmed">
                {r.student_name}
              </Text>
            </td>
            <td>{r.semester ?? "-"}</td>
            <td>{r.slot}</td>
            <td>
              <Text size="sm" fw={500}>
                {r.old_course}
              </Text>
              <Text size="xs" c="dimmed">
                {r.old_course_name}
              </Text>
            </td>
            <td>
              <Text size="sm" fw={500}>
                {r.new_course}
              </Text>
              <Text size="xs" c="dimmed">
                {r.new_course_name}
              </Text>
            </td>
            <td>
              <Badge
                color={
                  r.status === "Approved"
                    ? "green"
                    : r.status === "Rejected"
                      ? "red"
                      : "yellow"
                }
                variant="filled"
              >
                {r.status}
              </Badge>
            </td>
            <td>{new Date(r.created_at).toLocaleString()}</td>
            {data.some((req) => req.processed_at) && (
              <td>
                {r.processed_at
                  ? new Date(r.processed_at).toLocaleString()
                  : "-"}
              </td>
            )}
            {statusFilter === "Rejected" && (
              <td>
                <ActionIcon
                  color="blue"
                  variant="subtle"
                  onClick={() => openRevertModal(r.id)}
                  title="Revert to Pending"
                  loading={reverting}
                >
                  <IconArrowBackUp size={18} />
                </ActionIcon>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  );

  return (
    <>
      <Card>
        <Stack gap="md">
          <Group grow align="flex-start">
            <Select
              label="Academic Year"
              placeholder="e.g. 2025-26"
              data={withAll(academicYears, "All years")}
              value={year}
              onChange={setYear}
            />
            <Select
              label="Semester Type"
              placeholder="Select one"
              data={withAll(SEMESTER_CHOICES, "All semester types")}
              value={semester}
              onChange={setSemester}
            />
            <Select
              label="Semester"
              placeholder="All semesters"
              data={semesterOptions}
              value={semesterNo}
              onChange={setSemesterNo}
              clearable
              disabled={semesterOptions.length === 0}
            />
          </Group>

          <Group justify="flex-start" gap="xs">
            <Button
              size="sm"
              onClick={fetchRequests}
              loading={loading}
              disabled={!year || !semester}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              color="green"
              onClick={handleAllocate}
              loading={allocating}
              disabled={
                !isSingleTerm(year, semester) || selectedPendingIds.size === 0
              }
            >
              Start Allotment ({selectedPendingIds.size})
            </Button>
          </Group>
          {year && semester && !isSingleTerm(year, semester) && (
            <Text size="xs" c="dimmed">
              Choose one academic year and semester type to allot.
            </Text>
          )}
        </Stack>
      </Card>

      {loading ? (
        <Card mt="md">
          <Loader size="lg" />
        </Card>
      ) : error ? (
        <Alert title="Error" color="red" mt="md">
          {error}
        </Alert>
      ) : !year || !semester ? (
        <Alert color="gray" mt="md">
          Select academic year and semester to view replacement requests.
        </Alert>
      ) : (
        <Tabs value={activeTab} onChange={setActiveTab} mt="md">
          <Tabs.List>
            <Tabs.Tab value="pending">
              Pending Requests ({pendingRequests.length})
            </Tabs.Tab>
            <Tabs.Tab value="processed">
              Processed Requests ({processedRequests.length})
            </Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="pending" pt="md">
            {pendingRequests.length > 0 ? (
              <Card>
                <Group justify="space-between" mb="md">
                  <Title order={4}>Pending Requests</Title>
                  <Group gap="xs">
                    <Button
                      size="sm"
                      color="red"
                      variant="outline"
                      onClick={handleBulkDelete}
                      disabled={selectedPendingIds.size === 0}
                    >
                      Delete ({selectedPendingIds.size})
                    </Button>
                    <Button
                      size="sm"
                      color="blue"
                      onClick={() =>
                        handleExportToExcel(pendingRequests, "Pending")
                      }
                      leftSection={<IconFileDownload size={16} />}
                    >
                      Export to Excel
                    </Button>
                  </Group>
                </Group>
                {renderPendingTable(visiblePendingRequests)}
              </Card>
            ) : (
              <Alert color="blue">No pending replacement requests.</Alert>
            )}
          </Tabs.Panel>

          <Tabs.Panel value="processed" pt="md">
            {processedRequests.length > 0 ? (
              <Card>
                <Group justify="space-between" mb="md">
                  <Title order={4}>Processed Requests</Title>
                  <Group gap="xs">
                    {statusFilter === "Rejected" && (
                      <Button
                        size="sm"
                        color="blue"
                        variant="outline"
                        onClick={handleBulkRevert}
                        disabled={selectedProcessedIds.size === 0}
                        leftSection={<IconArrowBackUp size={16} />}
                        loading={reverting}
                      >
                        Revert to Pending ({selectedProcessedIds.size})
                      </Button>
                    )}
                    <Button
                      size="sm"
                      color="blue"
                      onClick={() =>
                        handleExportToExcel(
                          filteredProcessedRequests,
                          "Processed",
                        )
                      }
                      leftSection={<IconFileDownload size={16} />}
                    >
                      Export to Excel
                    </Button>
                  </Group>
                </Group>
                {renderProcessedTable(filteredProcessedRequests, true)}
              </Card>
            ) : (
              <Alert color="blue">No processed replacement requests.</Alert>
            )}
          </Tabs.Panel>
        </Tabs>
      )}

      <Modal
        opened={deleteModal.open}
        onClose={closeDeleteModal}
        title="Confirm Deletion"
        centered
        closeOnClickOutside={!deleting}
        closeOnEscape={!deleting}
      >
        <Text size="sm" mb="md" fw={500}>
          Are you sure you want to permanently delete {deleteModal.ids.length}{" "}
          replacement request{deleteModal.ids.length > 1 ? "s" : ""}?
        </Text>
        <Text size="sm" c="dimmed" mb="md">
          This action cannot be undone.
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button
            variant="outline"
            onClick={closeDeleteModal}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button color="red" onClick={handleDelete} loading={deleting}>
            Delete
          </Button>
        </Group>
      </Modal>

      <Modal
        opened={revertModal.open}
        onClose={closeRevertModal}
        title="Confirm Revert to Pending"
        centered
        closeOnClickOutside={!reverting}
        closeOnEscape={!reverting}
      >
        <Text size="sm" mb="md" fw={500}>
          Are you sure you want to revert {revertModal.ids.length} rejected
          request{revertModal.ids.length > 1 ? "s" : ""} back to Pending status?
        </Text>
        <Text size="sm" c="dimmed" mb="md">
          The request{revertModal.ids.length > 1 ? "s" : ""} will be moved back
          to the Pending Requests tab.
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button
            variant="outline"
            onClick={closeRevertModal}
            disabled={reverting}
          >
            Cancel
          </Button>
          <Button
            color="blue"
            onClick={handleRevertToPending}
            loading={reverting}
          >
            Revert to Pending
          </Button>
        </Group>
      </Modal>
    </>
  );
}
