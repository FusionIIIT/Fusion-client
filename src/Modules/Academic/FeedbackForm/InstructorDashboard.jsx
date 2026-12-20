import React, { useState, useEffect } from "react";
import axios from "axios";
import {
  Select,
  Loader,
  Center,
  Card,
  Text,
  Grid,
  Button,
  Paper,
  Space,
  Alert,
  Group,
} from "@mantine/core";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  instCoursesRoute,
  instAllStatsRoute,
  instFeedbackTermsRoute,
} from "../../../routes/academicRoutes";
import { buildSessionOptions } from "../../../lib/academicYear";
import { downloadFeedbackPdf } from "./feedbackPdf";

const authHeaders = () => ({
  headers: { Authorization: `Token ${localStorage.getItem("authToken")}` },
});

// The Course Instructor answers of the instructor's own sections.
export default function InstructorDashboard() {
  const [session, setSession] = useState(null);
  const [semesterType, setSemesterType] = useState(null);
  const [courses, setCourses] = useState([]);
  const [selected, setSelected] = useState(null); // an offering from inst/courses
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);

  // Open on the latest term with feedback (or the current term).
  useEffect(() => {
    axios
      .get(instFeedbackTermsRoute, authHeaders())
      .then((res) => {
        const latest = res.data?.terms?.[0];
        if (latest) {
          setSession(latest.session);
          setSemesterType(latest.semester_type);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setSelected(null);
    setStats(null);
    if (!session || !semesterType) return;
    axios
      .get(instCoursesRoute, {
        params: { session, semester_type: semesterType },
        ...authHeaders(),
      })
      .then((res) => setCourses(res.data))
      .catch(() => setCourses([]));
  }, [session, semesterType]);

  useEffect(() => {
    if (!selected) return;
    setLoading(true);
    setStats(null);
    axios
      .get(instAllStatsRoute, {
        params: {
          session,
          semester_type: semesterType,
          course_id: selected.course_id,
          course_instructor: selected.course_instructor_id,
        },
        ...authHeaders(),
      })
      .then((res) => setStats(res.data))
      .catch(() => setStats({ detail: "No responses found till now." }))
      .finally(() => setLoading(false));
  }, [selected, session, semesterType]);

  const questions = stats?.sections?.[0]?.questions ?? [];

  const downloadPdf = () =>
    downloadFeedbackPdf(
      [{ ...selected, instructor: "", stats }],
      {
        title: "Course Feedback - Course Instructor",
        term: { session, semester_type: semesterType },
      },
      `feedback_${selected.code}${selected.section ? `_${selected.section}` : ""}_${session}_${semesterType}.pdf`.replace(
        /[^\w.-]+/g,
        "_",
      ),
    );

  return (
    <Card>
      <Select
        label="Session"
        data={buildSessionOptions(new Date().getFullYear())}
        value={session}
        onChange={setSession}
        mb="md"
      />
      <Select
        label="Semester"
        data={["Odd Semester", "Even Semester", "Summer Semester"].map((s) => ({
          value: s,
          label: s,
        }))}
        value={semesterType}
        onChange={setSemesterType}
        mb="md"
      />

      <Space h="md" />
      <Text fw={500}>Your Courses:</Text>
      {courses.length === 0 && (
        <Text c="dimmed" size="sm">
          You teach no course in this term.
        </Text>
      )}
      <Grid>
        {courses.map((c) => (
          <Grid.Col
            key={c.course_instructor_id}
            span={{ base: 12, xs: 6, sm: 4 }}
          >
            <Card shadow="xs" p="sm">
              <Text fw={600}>{c.code}</Text>
              <Text size="sm" c="dimmed">
                {c.name}
              </Text>
              {c.section && <Text size="sm">Section {c.section}</Text>}
              <Button
                size="xs"
                mt="sm"
                fullWidth
                onClick={() => setSelected(c)}
              >
                View Analysis
              </Button>
            </Card>
          </Grid.Col>
        ))}
      </Grid>

      {selected && (
        <>
          <Space h="lg" />
          {loading && (
            <Center style={{ height: 200 }}>
              <Loader />
            </Center>
          )}
          {!loading && stats?.detail && (
            <Alert color="yellow">{stats.detail}</Alert>
          )}
          {!loading && stats?.sections && (
            <>
              <Group justify="space-between" mb="md">
                <div>
                  <Text fw={600}>
                    {selected.code} — {selected.name}
                    {selected.section ? ` (Section ${selected.section})` : ""}
                  </Text>
                  <Text size="sm" c="dimmed">
                    Respondents: {stats.respondents ?? 0}
                  </Text>
                </div>
                <Button size="xs" onClick={downloadPdf}>
                  Download PDF
                </Button>
              </Group>
              <Grid gutter="lg">
                {questions.map((q) => {
                  const chartData = Object.entries(q.counts).map(
                    ([name, val]) => ({ name, val }),
                  );
                  return (
                    <Grid.Col key={q.question_id} span={{ base: 12, md: 6 }}>
                      <Paper p="md" shadow="xs">
                        <Text fw={500}>{q.text}</Text>
                        {chartData.length > 0 ? (
                          <ResponsiveContainer width="100%" height={250}>
                            <BarChart
                              data={chartData}
                              margin={{
                                top: 20,
                                right: 12,
                                left: 0,
                                bottom: 5,
                              }}
                            >
                              <CartesianGrid strokeDasharray="3 3" />
                              <XAxis
                                dataKey="name"
                                interval={0}
                                angle={-90}
                                textAnchor="end"
                                height={60}
                              />
                              <YAxis allowDecimals={false} />
                              <Tooltip />
                              <Bar dataKey="val" fill="#4C6EF5" />
                            </BarChart>
                          </ResponsiveContainer>
                        ) : (
                          <Paper p="sm" mt="md" withBorder>
                            <Text size="sm" fw={500}>
                              Comments
                            </Text>
                            {q.comments.length > 0 ? (
                              q.comments.map((cmt, i) => (
                                // eslint-disable-next-line react/no-array-index-key
                                <Text key={i} size="sm" mb="xs">
                                  - {cmt}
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
            </>
          )}
        </>
      )}
    </Card>
  );
}
