import React, { useState, useEffect } from "react";
import {
  Card,
  Paper,
  Select,
  Grid,
  Button,
  Table,
  Stack,
  Text,
  Group,
  Center,
  Alert,
  Switch,
} from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { showNotification } from "@mantine/notifications";
import axios from "axios";
import { useSelector } from "react-redux";
import {
  get_student_grades_academic_years,
  grade_summary,
} from "./routes/examinationRoutes.jsx";

// Grade columns in display order: response key, header and cell colours.
const GRADE_COLUMNS = [
  { key: "grade_o", label: "O", head: "#d0ebff", cell: "#e7f5ff" },
  { key: "grade_a_plus", label: "A+", head: "#d0ebff", cell: "#e7f5ff" },
  { key: "grade_a", label: "A", head: "#d0ebff", cell: "#e7f5ff" },
  { key: "grade_b_plus", label: "B+", head: "#ffe0b2", cell: "#fff3e0" },
  { key: "grade_b", label: "B", head: "#ffe0b2", cell: "#fff3e0" },
  { key: "grade_c_plus", label: "C+", head: "#fff4cc", cell: "#fff9e6" },
  { key: "grade_c", label: "C", head: "#fff4cc", cell: "#fff9e6" },
  { key: "grade_d_plus", label: "D+", head: "#ffd9cc", cell: "#ffeee6" },
  { key: "grade_d", label: "D", head: "#ffd9cc", cell: "#ffeee6" },
  { key: "grade_f", label: "F", head: "#ffcccc", cell: "#ffe6e6", red: true },
  { key: "grade_cd", label: "CD", head: "#e9ecef", cell: "#f3f4f6" },
  { key: "grade_s", label: "S", head: "#e9ecef", cell: "#f3f4f6" },
  { key: "grade_x", label: "X", head: "#e9ecef", cell: "#f3f4f6" },
];

export const sectionName = (section) =>
  section.section_label
    ? `Section ${section.section_label}`
    : "No section recorded";

const csvText = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

// One CSV line per course. With sections on, a Section column is added and
// each section-wise course is followed by one line per section; the Section
// column is blank on a single-offering course. With sections off the file is
// the plain course list.
export function gradeSummaryCsv(courses, withSections = false) {
  const headers = [
    "S.No.",
    "Course Code",
    "Course Name",
    ...(withSections ? ["Section"] : []),
    "Course Instructor",
    ...GRADE_COLUMNS.map((column) => column.label),
    "Total Students",
  ];
  const lines = [headers.join(",")];
  courses.forEach((course) => {
    const sections = withSections ? course.sections || [] : [];
    lines.push(
      [
        course.sno,
        course.course_code,
        csvText(course.course_name),
        ...(withSections
          ? [csvText(sections.length ? "All sections" : "")]
          : []),
        csvText(course.course_instructor || "N/A"),
        ...GRADE_COLUMNS.map((column) => course[column.key]),
        course.total_students,
      ].join(","),
    );
    sections.forEach((section) => {
      lines.push(
        [
          "",
          course.course_code,
          csvText(course.course_name),
          csvText(sectionName(section)),
          csvText(section.instructor || "N/A"),
          ...GRADE_COLUMNS.map((column) => section[column.key]),
          section.total_students,
        ].join(","),
      );
    });
  });
  return lines.join("\n");
}

export default function GradeSummary() {
  const userRole = useSelector((state) => state.user.role);
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(false);
  const [gradeSummaryData, setGradeSummaryData] = useState([]);
  const [error, setError] = useState(null);
  const [showSections, setShowSections] = useState(false);

  const [selectedAcademicYear, setSelectedAcademicYear] = useState("");
  const [selectedSemesterType, setSelectedSemesterType] = useState("");

  const semesterTypes = [
    { value: "Odd Semester", label: "Odd Semester" },
    { value: "Even Semester", label: "Even Semester" },
    { value: "Summer Semester", label: "Summer Semester" },
  ];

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

  const fetchGradeSummary = async () => {
    if (!selectedAcademicYear || !selectedSemesterType) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        grade_summary,
        {
          Role: userRole,
          academic_year: selectedAcademicYear,
          semester_type: selectedSemesterType,
        },
        {
          headers: { Authorization: `Token ${token}` },
        },
      );

      setGradeSummaryData(response.data.grade_summary);
    } catch (err) {
      console.error("Error fetching grade summary:", err);
      setError("Failed to fetch grade summary data");
      showNotification({
        title: "Error",
        message: "Failed to fetch grade summary data",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  };

  const exportToExcel = () => {
    const csvContent = gradeSummaryCsv(gradeSummaryData, showSections);

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `Grade_Summary_${selectedAcademicYear}_${selectedSemesterType.replace(" ", "_")}.csv`,
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showNotification({
      title: "Export Successful",
      message: "Grade summary data exported to Excel successfully",
      color: "green",
    });
  };

  const hasSections = gradeSummaryData.some(
    (course) => (course.sections || []).length > 0,
  );

  const renderTable = () => {
    if (gradeSummaryData.length === 0) {
      return (
        <Center style={{ minHeight: 200 }}>
          <Text c="dimmed">No data available for the selected filters</Text>
        </Center>
      );
    }

    const gradeCells = (row, muted) =>
      GRADE_COLUMNS.map((column) => (
        <Table.Td
          key={column.key}
          style={{
            textAlign: "center",
            backgroundColor: muted ? "#fbfcfd" : column.cell,
          }}
        >
          <Text
            size="sm"
            fw={column.red ? 600 : 500}
            c={column.red ? "red" : muted ? "dimmed" : undefined}
          >
            {row[column.key]}
          </Text>
        </Table.Td>
      ));

    const rows = gradeSummaryData.flatMap((course) => {
      const sections = showSections ? course.sections || [] : [];
      const courseRow = (
        <Table.Tr key={course.sno}>
          <Table.Td style={{ textAlign: "center", backgroundColor: "#f8f9fa" }}>
            <Text size="sm" fw={500}>
              {course.sno}
            </Text>
          </Table.Td>
          <Table.Td style={{ minWidth: "100px" }}>
            <Text fw={600} c="blue">
              {course.course_code}
            </Text>
          </Table.Td>
          <Table.Td style={{ minWidth: "250px" }}>
            <Text size="sm" fw={500}>
              {course.course_name}
            </Text>
          </Table.Td>
          <Table.Td style={{ minWidth: "200px" }}>
            <Text size="sm" c="dimmed">
              {course.course_instructor || "N/A"}
            </Text>
          </Table.Td>
          {gradeCells(course, false)}
          <Table.Td style={{ textAlign: "center", backgroundColor: "#e8f5e9" }}>
            <Text size="sm" fw={700} c="green">
              {course.total_students}
            </Text>
          </Table.Td>
        </Table.Tr>
      );
      if (sections.length === 0) return [courseRow];
      return [
        courseRow,
        ...sections.map((section) => (
          <Table.Tr
            key={`${course.sno}-${section.section_label ?? "none"}-${section.instructor}`}
            style={{ backgroundColor: "#fbfcfd" }}
          >
            <Table.Td style={{ backgroundColor: "#f8f9fa" }} />
            <Table.Td colSpan={2} style={{ paddingLeft: 40 }}>
              <Text size="sm" fw={500}>
                {sectionName(section)}
              </Text>
            </Table.Td>
            <Table.Td>
              <Text size="sm" c="dimmed">
                {section.instructor || "N/A"}
              </Text>
            </Table.Td>
            {gradeCells(section, true)}
            <Table.Td
              style={{ textAlign: "center", backgroundColor: "#f1f8f2" }}
            >
              <Text size="sm" fw={600} c="green">
                {section.total_students}
              </Text>
            </Table.Td>
          </Table.Tr>
        )),
      ];
    });

    return (
      <Table striped={false} highlightOnHover withTableBorder>
        <Table.Thead>
          <Table.Tr style={{ backgroundColor: "#f1f3f5" }}>
            <Table.Th style={{ textAlign: "center", fontWeight: 600 }}>
              S.No.
            </Table.Th>
            <Table.Th style={{ fontWeight: 600 }}>Course Code</Table.Th>
            <Table.Th style={{ fontWeight: 600 }}>Course Name</Table.Th>
            <Table.Th style={{ fontWeight: 600 }}>Course Instructor</Table.Th>
            {GRADE_COLUMNS.map((column) => (
              <Table.Th
                key={column.key}
                style={{
                  textAlign: "center",
                  fontWeight: 600,
                  backgroundColor: column.head,
                }}
              >
                {column.label}
              </Table.Th>
            ))}
            <Table.Th
              style={{
                textAlign: "center",
                fontWeight: 600,
                backgroundColor: "#c8e6c9",
              }}
            >
              Total
            </Table.Th>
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
            <Grid.Col xs={12} sm={8} />
            <Grid.Col
              xs={12}
              sm={4}
              style={{ display: "flex", alignItems: "flex-end" }}
            >
              <Button
                onClick={fetchGradeSummary}
                fullWidth
                disabled={
                  !selectedAcademicYear || !selectedSemesterType || loading
                }
                size="md"
                loading={loading}
              >
                View Grade Summary
              </Button>
            </Grid.Col>
          </Grid>
        )}

        {selectedAcademicYear &&
          selectedSemesterType &&
          !loading &&
          gradeSummaryData.length > 0 && (
            <Stack gap="md" mt="md">
              <Group justify="space-between" align="center">
                <Text fw={600}>
                  Grade Summary - {selectedAcademicYear} ({selectedSemesterType}
                  )
                </Text>
                <Group gap="md">
                  <Switch
                    label="Show sections"
                    checked={showSections}
                    onChange={(event) =>
                      setShowSections(event.currentTarget.checked)
                    }
                    disabled={!hasSections}
                    title={
                      hasSections
                        ? "Show each section's split under its course"
                        : "No course in this term was graded section-wise"
                    }
                  />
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
            </Stack>
          )}

        {selectedAcademicYear &&
          selectedSemesterType &&
          !loading &&
          gradeSummaryData.length === 0 && (
            <Paper mt="xl" p="xl" withBorder>
              <Center>
                <Stack align="center" gap="md">
                  <Text size="lg" fw={500} c="dimmed">
                    No grades submitted yet
                  </Text>
                  <Text size="sm" c="dimmed">
                    Grades have not been submitted for {selectedAcademicYear} -{" "}
                    {selectedSemesterType}
                  </Text>
                </Stack>
              </Center>
            </Paper>
          )}
      </Paper>
    </Card>
  );
}
