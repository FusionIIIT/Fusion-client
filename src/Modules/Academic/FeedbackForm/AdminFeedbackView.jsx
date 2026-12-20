import React, { useState, useEffect } from "react";
import axios from "axios";
import {
  Select,
  Loader,
  Center,
  Card,
  Text,
  TextInput,
  Table,
  Modal,
  Title,
  Button,
  Alert,
  Grid,
  Paper,
} from "@mantine/core";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { showNotification } from "@mantine/notifications";
import {
  adminCoursesRoute,
  adminAllStatsRoute,
  adminTermReportRoute,
  feedbackTermsRoute,
} from "../../../routes/academicRoutes";
import { buildSessionOptions } from "../../../lib/academicYear";
import { downloadFeedbackPdf } from "./feedbackPdf";

// The server's reason for a refused request, or `fallback`.
const reason = (error, fallback) =>
  error?.response?.data?.error || error?.response?.data?.detail || fallback;

const authHeaders = () => ({
  headers: { Authorization: `Token ${localStorage.getItem("authToken")}` },
});

const pdfName = (parts) =>
  `${parts.filter(Boolean).join("_")}.pdf`.replace(/[^\w.-]+/g, "_");

// Section display labels (order enforced by the API).
const SECTION_META = {
  contents: { label: "Course Contents", order: 0 },
  instructor: { label: "Course Instructor", order: 1 },
  attendance: { label: "Attendance", order: 2 },
  tutorial: { label: "Tutorial", order: 3 },
  lab: { label: "Lab Instructor", order: 4 },
};

const sectionLabel = (key) =>
  SECTION_META[key]?.label ||
  key.replace(/_/g, " ").replace(/^\w/, (ch) => ch.toUpperCase());

export default function AdminFeedbackView() {
  const [session, setSession] = useState("");
  const [semesterType, setSemesterType] = useState("");
  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [modalOpened, setModalOpened] = useState(false);
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const [autoLoad, setAutoLoad] = useState(false);

  // Open on the latest term that has feedback, and load its courses.
  useEffect(() => {
    axios
      .get(feedbackTermsRoute, authHeaders())
      .then((res) => {
        const latest = res.data?.terms?.[0];
        if (latest) {
          setSession(latest.session);
          setSemesterType(latest.semester_type);
          setAutoLoad(true);
        }
      })
      .catch(() => {});
  }, []);

  // Term changed -> clear the loaded list/selection; user re-runs "Load Courses".
  useEffect(() => {
    setCourses([]);
    setSelectedCourse(null);
    setSelectedInstructor(null);
    setData(null);
    setSearch("");
  }, [session, semesterType]);

  const filteredCourses = courses.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.code || "").toLowerCase().includes(q) ||
      (c.name || "").toLowerCase().includes(q) ||
      (c.instructor || "").toLowerCase().includes(q) ||
      (c.section || "").toLowerCase().includes(q)
    );
  });

  const fetchCourses = () => {
    setCoursesLoading(true);
    setCourses([]);
    axios
      .get(adminCoursesRoute, {
        params: { session, semester_type: semesterType },
        ...authHeaders(),
      })
      .then((res) => setCourses(res.data))
      .catch((error) => {
        setCourses([]);
        showNotification({
          title: "Could not load courses",
          message: reason(error, "Failed to load the course list."),
          color: "red",
        });
      })
      .finally(() => setCoursesLoading(false));
  };

  useEffect(() => {
    if (autoLoad && session && semesterType) {
      setAutoLoad(false);
      fetchCourses();
    }
  }, [autoLoad, session, semesterType]);

  const term = { session, semester_type: semesterType };
  const shownCourse = courses.find(
    (c) =>
      c.course_id === selectedCourse &&
      (c.course_instructor_id ?? null) === selectedInstructor,
  );

  const downloadCourse = () => {
    if (!shownCourse || !data?.sections) return;
    downloadFeedbackPdf(
      [{ ...shownCourse, stats: data }],
      { title: "Course Feedback", term },
      pdfName([
        "feedback",
        shownCourse.code,
        shownCourse.section,
        session,
        semesterType,
      ]),
    );
  };

  const downloadAll = () => {
    setExporting(true);
    axios
      .get(adminTermReportRoute, {
        params: { session, semester_type: semesterType },
        ...authHeaders(),
      })
      .then((res) =>
        downloadFeedbackPdf(
          res.data.courses,
          { title: "Course Feedback", term },
          pdfName(["feedback_all_courses", session, semesterType]),
        ),
      )
      .catch((error) =>
        showNotification({
          title: "PDF not made",
          message: reason(error, "Could not load every course's feedback."),
          color: "red",
        }),
      )
      .finally(() => setExporting(false));
  };

  useEffect(() => {
    if (!selectedCourse) return;
    setLoading(true);
    setData(null);
    const params = {
      session,
      semester_type: semesterType,
      course_id: selectedCourse,
    };
    if (selectedInstructor) params.course_instructor = selectedInstructor;
    axios
      .get(adminAllStatsRoute, { params, ...authHeaders() })
      .then((res) => setData(res.data))
      .catch((error) =>
        setData({
          error: reason(error, "Could not load this course's feedback."),
        }),
      )
      .finally(() => setLoading(false));
  }, [selectedCourse, selectedInstructor, session, semesterType]);

  return (
    <>
      <Card mb="md">
        <Select
          label="Session"
          placeholder="Select academic year / session"
          data={buildSessionOptions(new Date().getFullYear())}
          value={session}
          onChange={setSession}
          clearable
          mb="md"
        />

        <Select
          label="Semester"
          placeholder="Select semester"
          data={["Odd Semester", "Even Semester", "Summer Semester"].map(
            (s) => ({ value: s, label: s }),
          )}
          value={semesterType}
          onChange={setSemesterType}
          clearable
          mb="md"
        />

        <Button
          mb="md"
          onClick={fetchCourses}
          disabled={coursesLoading || !session || !semesterType}
          size="sm"
        >
          {coursesLoading ? <Loader size="xs" /> : "Load Courses"}
        </Button>

        {courses.length > 0 && (
          <Button
            mb="md"
            ml="sm"
            size="sm"
            variant="light"
            loading={exporting}
            onClick={downloadAll}
          >
            Download all courses (PDF)
          </Button>
        )}

        {courses.length > 0 && (
          <TextInput
            placeholder="Search by code, name, instructor or section..."
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            mb="md"
          />
        )}

        <Table verticalSpacing="md" highlightOnHover>
          <thead>
            <tr>
              <th>S.No.</th>
              <th>Code</th>
              <th>Name</th>
              <th>Instructor</th>
              <th>Section</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredCourses.map((c, idx) => (
              <tr key={`${c.course_id}-${c.course_instructor_id ?? "all"}`}>
                <td>{idx + 1}</td>
                <td>{c.code}</td>
                <td>{c.name}</td>
                <td>{c.instructor || "—"}</td>
                <td>{c.section || "—"}</td>
                <td>
                  <Button
                    size="xs"
                    onClick={() => {
                      setSelectedCourse(c.course_id);
                      setSelectedInstructor(c.course_instructor_id ?? null);
                      setModalOpened(true);
                    }}
                  >
                    View Analysis
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Modal
        opened={modalOpened}
        onClose={() => setModalOpened(false)}
        size="80%"
        title={
          <Title order={3} fw={700}>
            Feedback Analysis
          </Title>
        }
      >
        {loading ? (
          <Center style={{ height: 200 }}>
            <Loader />
          </Center>
        ) : data ? (
          data.error ? (
            <Alert color="red">{data.error}</Alert>
          ) : data.detail ? (
            <Alert color="yellow">{data.detail}</Alert>
          ) : (
            <>
              <Grid mb="md" align="center">
                <Grid.Col span="auto">
                  <Text fw={600}>
                    {shownCourse
                      ? `${shownCourse.code} — ${shownCourse.name}${shownCourse.section ? ` (Section ${shownCourse.section})` : ""}`
                      : ""}
                  </Text>
                  <Text size="sm" c="dimmed">
                    Respondents: {data.respondents ?? 0}
                  </Text>
                </Grid.Col>
                <Grid.Col span="content">
                  <Button size="xs" onClick={downloadCourse}>
                    Download PDF
                  </Button>
                </Grid.Col>
              </Grid>
              {data.sections?.map((sec) => (
                <Card key={sec.section} withBorder mb="lg">
                  <Title order={4} fw={700} mb="sm">
                    {sectionLabel(sec.section)}
                  </Title>
                  <Grid gutter="lg">
                    {sec.questions.map((q) => {
                      const chartData = Object.entries(q.counts).map(
                        ([name, val]) => ({ name, val }),
                      );
                      return (
                        <Grid.Col key={q.question_id} span={6}>
                          <Paper p="md" shadow="xs">
                            <Text fw={500}>{q.text}</Text>
                            {chartData.length > 0 ? (
                              <BarChart
                                width={400}
                                height={350}
                                data={chartData}
                                margin={{
                                  top: 20,
                                  right: 30,
                                  left: 20,
                                  bottom: 50,
                                }}
                              >
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis
                                  dataKey="name"
                                  interval={0}
                                  angle={-45}
                                  textAnchor="end"
                                  height={80}
                                />
                                <YAxis allowDecimals={false} />
                                <Tooltip />
                                <Bar dataKey="val" fill="#4C6EF5" />
                              </BarChart>
                            ) : (
                              <Paper p="sm" mt="md" withBorder>
                                {q.comments.length > 0 ? (
                                  q.comments.map((cmt, i) => (
                                    <Text key={i} size="sm" mb="xs">
                                      – {cmt}
                                    </Text>
                                  ))
                                ) : (
                                  <Text c="dimmed" size="sm">
                                    No comments
                                  </Text>
                                )}
                              </Paper>
                            )}
                          </Paper>
                        </Grid.Col>
                      );
                    })}
                  </Grid>
                </Card>
              ))}
            </>
          )
        ) : (
          <Text c="dimmed">Select a course to view feedback.</Text>
        )}
      </Modal>
    </>
  );
}
