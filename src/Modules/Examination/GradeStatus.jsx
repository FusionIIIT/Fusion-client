import React, { useState, useEffect } from "react";
import {
  Card,
  Paper,
  Table,
  Text,
  Group,
  Button,
  Loader,
  Alert,
  Select,
  Stack,
  Badge,
  Center,
  Switch,
  Grid,
  Flex,
  Modal,
  ActionIcon,
} from "@mantine/core";
import { IconDownload, IconEye, IconAlertCircle } from "@tabler/icons-react";
import { showNotification } from "@mantine/notifications";
import axios from "axios";
import { useSelector } from "react-redux";
import {
  grade_status,
  get_student_grades_academic_years,
  download_grades_prof,
} from "./routes/examinationRoutes.jsx";
import {
  canAllowResubmission,
  filterGradeStatus,
  formatSubmittedAt,
  gradeStatusCounts,
} from "./gradeStatusUtils";
import GradeStatusBadge from "./GradeStatusBadge";
import { saveBlob } from "./gradeSheetPdf";
import AllowResubmissionModal from "./AllowResubmissionModal";

export default function GradeStatus() {
  const userRole = useSelector((state) => state.user.role);
  const showResubmission = canAllowResubmission(userRole);
  const [gradeStatusData, setGradeStatusData] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [selectedAcademicYear, setSelectedAcademicYear] = useState("");
  const [selectedSemesterType, setSelectedSemesterType] = useState("");

  // Filter toggles
  const [showSubmitted, setShowSubmitted] = useState(true);
  const [showNotSubmitted, setShowNotSubmitted] = useState(true);
  const [swayamOnly, setSwayamOnly] = useState(false);
  const [viewModal, setViewModal] = useState({
    open: false,
    pdfUrl: null,
    loading: false,
    error: null,
    title: "",
  });
  // Grade Status row being reopened for resubmission (null when closed).
  const [resubmitRow, setResubmitRow] = useState(null);

  const semesterTypes = [
    { value: "Odd Semester", label: "Odd Semester" },
    { value: "Even Semester", label: "Even Semester" },
    { value: "Summer Semester", label: "Summer Semester" },
  ];

  // Fetch academic years on component mount
  useEffect(() => {
    const fetchAcademicYears = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const response = await axios.get(get_student_grades_academic_years, {
          headers: { Authorization: `Token ${token}` },
        });
        setAcademicYears(
          response.data.academic_years
            .slice()
            .sort((a, b) => b.localeCompare(a))
            .map((year) => ({
              value: year,
              label: year,
            })),
        );
      } catch (err) {
        console.error("Error fetching academic years:", err);
        showNotification({
          title: "Error",
          message: "Failed to fetch academic years",
          color: "red",
        });
      }
    };

    fetchAcademicYears();
  }, []);

  // Fetch grade status when both academic year and semester type are selected
  const fetchGradeStatus = async () => {
    if (!selectedAcademicYear || !selectedSemesterType) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        grade_status,
        {
          Role: userRole,
          academic_year: selectedAcademicYear,
          semester_type: selectedSemesterType,
        },
        {
          headers: { Authorization: `Token ${token}` },
        },
      );

      setGradeStatusData(response.data.grade_status);
    } catch (err) {
      console.error("Error fetching grade status:", err);
      setError("Failed to fetch grade status data");
      showNotification({
        title: "Error",
        message: "Failed to fetch grade status data",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleViewGrades = async (course) => {
    const sectionSuffix =
      course.section_label && course.section_label !== "—"
        ? ` — Section ${course.section_label}`
        : "";
    setViewModal({
      open: true,
      pdfUrl: null,
      loading: true,
      error: null,
      title: `${course.course_code} - ${course.course_name}${sectionSuffix}`,
    });
    try {
      const token = localStorage.getItem("authToken");
      const response = await axios({
        url: download_grades_prof,
        method: "POST",
        data: {
          Role: userRole,
          course_id: course.course_id,
          course_instructor: course.course_instructor_id,
          academic_year: selectedAcademicYear,
          semester_type: selectedSemesterType,
        },
        headers: { Authorization: `Token ${token}` },
        responseType: "blob",
      });
      const sectionPart =
        course.section_label && course.section_label !== "—"
          ? `_Section_${course.section_label}`
          : "";
      const fileName = `${course.course_code}_${course.course_name.replace(/[/\\?%*:|"<>]/g, "_")}${sectionPart}.pdf`;
      const pdfUrl = URL.createObjectURL(
        new File([response.data], fileName, { type: "application/pdf" }),
      );
      setViewModal((prev) => ({
        ...prev,
        loading: false,
        pdfUrl,
        pdfBlob: response.data,
        fileName,
      }));
    } catch (err) {
      let errorMessage = "Failed to load grades. Please try again.";
      try {
        if (err.response?.data) {
          const rawText = await err.response.data.text?.();
          const parsed = JSON.parse(rawText);
          if (parsed?.error) errorMessage = parsed.error;
        }
      } catch {
        // not a JSON error body: keep the generic message
      }
      setViewModal((prev) => ({
        ...prev,
        loading: false,
        error: errorMessage,
      }));
    }
  };

  const closeViewModal = () => {
    if (viewModal.pdfUrl) URL.revokeObjectURL(viewModal.pdfUrl);
    setViewModal({
      open: false,
      pdfUrl: null,
      loading: false,
      error: null,
      title: "",
    });
  };

  const handleResubmissionAllowed = (row) => {
    setGradeStatusData((rows) =>
      rows.map((r) =>
        r.course_id === row.course_id &&
        r.course_instructor_id === row.course_instructor_id
          ? { ...r, resubmit_open: true }
          : r,
      ),
    );
    showNotification({
      title: "Resubmission allowed",
      message: `${row.professor_name} can upload the grades of ${row.course_code} again.`,
      color: "green",
    });
  };

  const getFilteredData = () =>
    filterGradeStatus(gradeStatusData, {
      showSubmitted,
      showNotSubmitted,
      swayamOnly,
    });

  // Get counts for different statuses
  const getCounts = () => gradeStatusCounts(gradeStatusData, swayamOnly);

  // Export to Excel function
  const exportToExcel = () => {
    const filteredData = getFilteredData();

    // Create CSV content
    const headers = [
      "Course Code",
      "Course Name",
      "Section",
      "Professor Name",
      "Credits",
      "Submitted",
      "Submitted At",
      "Verified",
      ...(showResubmission ? ["Resubmission Open"] : []),
      "Validated",
    ];
    const csvContent = [
      headers.join(","),
      ...filteredData.map((course) =>
        [
          course.course_code,
          `"${course.course_name}"`,
          course.section_label || "-",
          `"${course.professor_name}"`,
          course.credits,
          course.submitted,
          `"${formatSubmittedAt(course.submitted_at)}"`,
          course.verified,
          ...(showResubmission ? [course.resubmit_open ? "Yes" : "No"] : []),
          course.validated,
        ].join(","),
      ),
    ].join("\n");

    // Create and download file
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `Grade_Status_${selectedAcademicYear}_${selectedSemesterType.replace(" ", "_")}.csv`,
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showNotification({
      title: "Export Successful",
      message: "Grade status data exported to Excel successfully",
      color: "green",
    });
  };

  const renderTable = () => {
    const filteredData = getFilteredData();

    if (filteredData.length === 0) {
      return (
        <Center style={{ minHeight: 200 }}>
          <Text c="dimmed">No courses match the current filter settings</Text>
        </Center>
      );
    }

    const rows = filteredData.map((course) => (
      <Table.Tr key={`${course.course_id}-${course.section_label || "x"}`}>
        <Table.Td>
          <Text fw={500}>{course.course_code}</Text>
        </Table.Td>
        <Table.Td>
          <Text size="sm">{course.course_name}</Text>
          <Text size="xs" c="dimmed">
            Credits: {course.credits} | Version: {course.version}
          </Text>
        </Table.Td>
        <Table.Td>
          <Text size="sm">{course.section_label || "—"}</Text>
        </Table.Td>
        <Table.Td>
          <Text size="sm">{course.professor_name}</Text>
        </Table.Td>
        <Table.Td>
          <ActionIcon
            variant="light"
            color="blue"
            size="sm"
            onClick={() => handleViewGrades(course)}
            title="View submitted grade sheet"
          >
            <IconEye size={16} />
          </ActionIcon>
        </Table.Td>
        <Table.Td>
          <GradeStatusBadge status={course.submitted} type="submitted" />
          {course.submitted === "Submitted" && course.submitted_at && (
            <Text size="xs" c="dimmed" mt={4}>
              {formatSubmittedAt(course.submitted_at)}
            </Text>
          )}
        </Table.Td>
        <Table.Td>
          <GradeStatusBadge status={course.verified} type="verified" />
        </Table.Td>
        <Table.Td>
          <GradeStatusBadge status={course.validated} type="validated" />
        </Table.Td>
        {showResubmission && (
          <Table.Td>
            {course.submitted !== "Submitted" && (
              <Text size="xs" c="dimmed">
                —
              </Text>
            )}
            {course.submitted === "Submitted" && course.resubmit_open && (
              <Badge color="yellow" variant="light" size="sm">
                Open
              </Badge>
            )}
            {course.submitted === "Submitted" && !course.resubmit_open && (
              <Button
                size="compact-xs"
                variant="light"
                color="orange"
                onClick={() => setResubmitRow(course)}
              >
                Allow
              </Button>
            )}
          </Table.Td>
        )}
      </Table.Tr>
    ));

    return (
      <Table striped highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Course Code</Table.Th>
            <Table.Th>Course Name</Table.Th>
            <Table.Th>Section</Table.Th>
            <Table.Th>Professor Name</Table.Th>
            <Table.Th>View</Table.Th>
            <Table.Th>Submitted</Table.Th>
            <Table.Th>Verified</Table.Th>
            <Table.Th>Validated</Table.Th>
            {showResubmission && <Table.Th>Resubmission</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>{rows}</Table.Tbody>
      </Table>
    );
  };

  return (
    <Card shadow="sm" p="md" radius="md" withBorder>
      <Paper p="md" style={{ position: "relative" }}>
        {error && (
          <Alert
            color="red"
            mb="md"
            title="Error"
            onClose={() => setError(null)}
          >
            {error}
          </Alert>
        )}

        <Grid gutter="md">
          <Grid.Col xs={12} sm={6}>
            <Select
              label="Academic Year"
              placeholder="Select academic year"
              value={selectedAcademicYear}
              onChange={setSelectedAcademicYear}
              data={academicYears}
              disabled={loading}
              required
            />
          </Grid.Col>
          <Grid.Col xs={12} sm={6}>
            <Select
              label="Semester Type"
              placeholder="Select semester type"
              value={selectedSemesterType}
              onChange={setSelectedSemesterType}
              data={semesterTypes}
              disabled={loading}
              required
            />
          </Grid.Col>
        </Grid>

        {selectedAcademicYear && selectedSemesterType && (
          <Grid gutter="md" mt="md">
            <Grid.Col xs={12} sm={8}>
              {/* Empty space for alignment */}
            </Grid.Col>
            <Grid.Col
              xs={12}
              sm={4}
              style={{ display: "flex", alignItems: "flex-end" }}
            >
              <Button
                onClick={fetchGradeStatus}
                fullWidth
                disabled={
                  !selectedAcademicYear || !selectedSemesterType || loading
                }
                size="md"
                loading={loading}
              >
                View Grade Status
              </Button>
            </Grid.Col>
          </Grid>
        )}

        {selectedAcademicYear &&
          selectedSemesterType &&
          !loading &&
          gradeStatusData.length > 0 && (
            <Stack gap="md" mt="md">
              <Group justify="space-between" align="center">
                <Text fw={600}>
                  Grade Status - {selectedAcademicYear} ({selectedSemesterType})
                </Text>
                <Group gap="lg">
                  <Flex align="center" gap="sm">
                    <Switch
                      checked={swayamOnly}
                      onChange={(event) =>
                        setSwayamOnly(event.currentTarget.checked)
                      }
                      color="violet"
                      aria-label="Only SWAYAM courses"
                      size="sm"
                    />
                    <Group gap="xs">
                      <Badge color="violet" variant="filled" size="sm">
                        Swayam
                      </Badge>
                      <Text size="sm" c="dimmed">
                        ({getCounts().swayam})
                      </Text>
                    </Group>
                  </Flex>
                  <Flex align="center" gap="sm">
                    <Switch
                      checked={showSubmitted}
                      onChange={(event) =>
                        setShowSubmitted(event.currentTarget.checked)
                      }
                      color="green"
                      label=""
                      size="sm"
                    />
                    <Group gap="xs">
                      <Badge color="green" variant="filled" size="sm">
                        Submitted
                      </Badge>
                      <Text size="sm" c="dimmed">
                        ({getCounts().submitted})
                      </Text>
                    </Group>
                  </Flex>
                  <Flex align="center" gap="sm">
                    <Switch
                      checked={showNotSubmitted}
                      onChange={(event) =>
                        setShowNotSubmitted(event.currentTarget.checked)
                      }
                      color="red"
                      label=""
                      size="sm"
                    />
                    <Group gap="xs">
                      <Badge color="red" variant="filled" size="sm">
                        Not Submitted
                      </Badge>
                      <Text size="sm" c="dimmed">
                        ({getCounts().notSubmitted})
                      </Text>
                    </Group>
                  </Flex>
                  <Button
                    onClick={exportToExcel}
                    leftSection={<IconDownload size={16} />}
                    variant="outline"
                    color="blue"
                    size="sm"
                  >
                    Export Excel
                  </Button>
                </Group>
              </Group>

              <Paper withBorder style={{ overflow: "auto" }}>
                {renderTable()}
              </Paper>

              <Group gap="xl">
                <Text size="sm" c="dimmed">
                  <strong>Legend:</strong>
                </Text>
                <Group gap="sm">
                  <GradeStatusBadge status="Submitted" type="submitted" />
                  <Text size="xs">Professor Submitted</Text>
                </Group>
                <Group gap="sm">
                  <GradeStatusBadge status="Verified" type="verified" />
                  <Text size="xs">Admin Verified</Text>
                </Group>
                <Group gap="sm">
                  <GradeStatusBadge status="Validated" type="validated" />
                  <Text size="xs">Dean Validated</Text>
                </Group>
                <Group gap="sm">
                  <Badge color="yellow" variant="light" size="sm">
                    Open
                  </Badge>
                  <Text size="xs">Professor may upload again</Text>
                </Group>
              </Group>
            </Stack>
          )}
      </Paper>
      <AllowResubmissionModal
        opened={showResubmission && resubmitRow !== null}
        onClose={() => setResubmitRow(null)}
        offerings={resubmitRow ? [resubmitRow] : []}
        academicYear={selectedAcademicYear}
        semesterType={selectedSemesterType}
        onAllowed={handleResubmissionAllowed}
      />
      {/* View Grade PDF Modal */}
      <Modal
        opened={viewModal.open}
        onClose={closeViewModal}
        title={
          <Group gap="md">
            <Text fw={600}>{viewModal.title}</Text>
            {viewModal.pdfBlob && (
              <Button
                size="xs"
                variant="light"
                leftSection={<IconDownload size={14} />}
                onClick={() =>
                  saveBlob(
                    new Blob([viewModal.pdfBlob], { type: "application/pdf" }),
                    viewModal.fileName,
                  )
                }
              >
                Download PDF
              </Button>
            )}
          </Group>
        }
        size="90%"
        styles={{ body: { padding: 0, height: "80vh" } }}
      >
        {viewModal.loading && (
          <Center style={{ height: "80vh" }}>
            <Loader />
          </Center>
        )}
        {viewModal.error && (
          <Center style={{ height: "80vh" }}>
            <Alert
              color="red"
              title="Unable to Load Grades"
              icon={<IconAlertCircle size={18} />}
              maw={420}
            >
              {viewModal.error}
            </Alert>
          </Center>
        )}
        {viewModal.pdfUrl && (
          <iframe
            src={viewModal.pdfUrl}
            style={{ width: "100%", height: "80vh", border: "none" }}
            title="Grade Sheet PDF"
          />
        )}
      </Modal>
    </Card>
  );
}
