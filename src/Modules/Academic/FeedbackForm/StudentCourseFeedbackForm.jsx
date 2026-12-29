import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import {
  Button,
  Card,
  Center,
  Divider,
  Group,
  Loader,
  Progress,
  Switch,
  Text,
  Title,
} from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import {
  studentQuestionsRoute,
  studentSaveRoute,
  studentSubmitRoute,
} from "../../../routes/academicRoutes";
import CourseQuestion from "../components/CourseQuestion";
import { courseLabel } from "../../../lib/course";

const SECTIONS = [
  { key: "attendance", label: "Attendance", required: true },
  { key: "contents", label: "Course Contents", required: true },
  { key: "instructor", label: "Course Instructor", required: true },
  { key: "tutorial", label: "Tutorials", required: false },
  { key: "lab", label: "Lab Instructor", required: true },
];

const LAB_NOTE =
  "If this course has no lab, switch this off to skip. If it has a lab, you must answer.";

const authHeaders = () => ({
  headers: { Authorization: `Token ${localStorage.getItem("authToken")}` },
});

const blankAnswers = (questions, saved = []) => {
  const byId = Object.fromEntries(saved.map((a) => [a.question_id, a]));
  return Object.fromEntries(
    questions.map((q) => [
      q.id,
      {
        option_id: byId[q.id]?.option_id ?? null,
        text_answer: byId[q.id]?.text_answer ?? "",
      },
    ]),
  );
};

export default function StudentFeedback() {
  const [loading, setLoading] = useState(true);
  const [filled, setFilled] = useState(false);
  const [closedMessage, setClosedMessage] = useState(null);
  const [semesterNo, setSemesterNo] = useState(null);
  const [courses, setCourses] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({}); // course_id -> question_id -> answer
  const [hasLab, setHasLab] = useState({}); // course_id -> bool
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(new Set()); // course_ids saved on the server
  // After a blocked save, mark the unanswered required questions.
  const [showErrors, setShowErrors] = useState(false);
  const topRef = useRef(null);

  // (Re)load the form from the server: on open, and when the server says the
  // course list changed since (a course added or dropped).
  const load = async () => {
    try {
      const { data } = await axios.get(studentQuestionsRoute, authHeaders());
      if (data.filled) {
        setFilled(true);
        return;
      }
      if (data.open === false) {
        setClosedMessage(data.message);
        return;
      }
      const list = data.courses || [];
      const drafts = data.drafts || {};
      setSemesterNo(data.semester_no);
      setCourses(list);
      setQuestions(data.questions || []);
      setAnswers(
        Object.fromEntries(
          list.map((c) => [
            c.course_id,
            blankAnswers(data.questions || [], drafts[c.course_id]?.answers),
          ]),
        ),
      );
      setHasLab(
        Object.fromEntries(
          list.map((c) => [c.course_id, drafts[c.course_id]?.has_lab ?? true]),
        ),
      );
      setSaved(
        new Set(
          list.filter((c) => drafts[c.course_id]).map((c) => c.course_id),
        ),
      );
      setShowErrors(false);
      const firstUnsaved = list.findIndex((c) => !drafts[c.course_id]);
      setIndex(
        firstUnsaved === -1 ? Math.max(list.length - 1, 0) : firstUnsaved,
      );
    } catch (error) {
      showNotification({
        title: "Load Error",
        message: "Failed to load feedback form.",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading)
    return (
      <Center>
        <Loader />
      </Center>
    );

  if (filled)
    return (
      <Card>
        <Text size="lg" ta="center" c="green">
          You&apos;ve already submitted feedback.
        </Text>
      </Card>
    );

  if (closedMessage)
    return (
      <Card>
        <Text size="lg" ta="center">
          {closedMessage}
        </Text>
      </Card>
    );

  if (courses.length === 0)
    return (
      <Card>
        <Text size="lg" ta="center">
          You have no courses to give feedback on this semester.
        </Text>
      </Card>
    );

  const course = courses[index];
  const courseAnswers = answers[course.course_id];
  const labOn = hasLab[course.course_id];
  const isLast = index === courses.length - 1;

  const setOption = (qid, oid) =>
    setAnswers((prev) => ({
      ...prev,
      [course.course_id]: {
        ...prev[course.course_id],
        [qid]: { ...prev[course.course_id][qid], option_id: oid },
      },
    }));

  const setText = (qid, text) =>
    setAnswers((prev) => ({
      ...prev,
      [course.course_id]: {
        ...prev[course.course_id],
        [qid]: { ...prev[course.course_id][qid], text_answer: text },
      },
    }));

  const missingSections = () =>
    SECTIONS.filter((s) => s.required && (s.key !== "lab" || labOn))
      .filter((s) =>
        questions.some(
          (q) =>
            q.section === s.key &&
            q.options.length > 0 &&
            courseAnswers[q.id].option_id === null,
        ),
      )
      .map((s) => s.label);

  const responses = () =>
    questions
      .filter((q) => labOn || q.section !== "lab")
      .map((q) => ({ question_id: q.id, ...courseAnswers[q.id] }))
      .filter((a) => a.option_id !== null || a.text_answer.trim() !== "");

  // A refused save or submit. 409: the form was already submitted (another
  // tab, or a reply that never arrived), so it is done. 400 on an unknown or
  // missing course: the course list changed on the server, so reload it.
  const fail = async (error, title, fallback) => {
    const status = error?.response?.status;
    const detail = error?.response?.data?.detail || "";
    if (status === 409) {
      setFilled(true);
      return;
    }
    showNotification({ title, message: detail || fallback, color: "red" });
    if (
      status === 400 &&
      (detail.includes("not on your feedback form") ||
        detail.startsWith("Please save your feedback for"))
    ) {
      await load();
    }
  };

  const saveAndContinue = async () => {
    const missing = missingSections();
    if (missing.length) {
      setShowErrors(true);
      setTimeout(() => {
        topRef.current
          ?.querySelector?.("[data-unanswered='true']")
          ?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      }, 0);
      showNotification({
        title: "Incomplete",
        message: `Please answer every required question in: ${missing.join(", ")}.`,
        color: "red",
      });
      return;
    }
    setBusy(true);
    try {
      await axios.post(
        studentSaveRoute,
        { course_id: course.course_id, has_lab: labOn, responses: responses() },
        authHeaders(),
      );
    } catch (error) {
      setBusy(false);
      await fail(error, "Not saved", "Failed to save. Please try again.");
      return;
    }
    setSaved((prev) => new Set(prev).add(course.course_id));
    if (!isLast) {
      setIndex((i) => i + 1);
      setShowErrors(false);
      setBusy(false);
      topRef.current?.scrollIntoView?.({ behavior: "smooth" });
      return;
    }
    try {
      await axios.post(studentSubmitRoute, {}, authHeaders());
      showNotification({
        title: "Success",
        message: "Thank you for your feedback!",
        color: "green",
      });
      setFilled(true);
    } catch (error) {
      await fail(error, "Not submitted", "Failed to submit. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card ref={topRef}>
      {/* May be the semester before the student's current one. */}
      {semesterNo && <Text fw={600}>Feedback for semester {semesterNo}</Text>}
      <Text size="sm" c="dimmed">
        Course {index + 1} of {courses.length}
      </Text>
      <Title order={3} mt={4}>
        {courseLabel(course)}
        {course.instructor_name ? ` · ${course.instructor_name}` : ""}
      </Title>
      <Progress
        value={(saved.size / courses.length) * 100}
        aria-label="Courses saved"
        mt="md"
        mb="lg"
      />

      {SECTIONS.map((section) => {
        const sectionQuestions = questions.filter(
          (q) => q.section === section.key,
        );
        if (sectionQuestions.length === 0) return null;
        const isLab = section.key === "lab";
        const required = section.required && (!isLab || labOn);
        return (
          <div key={section.key} style={{ marginBottom: 24 }}>
            <Divider
              mb="sm"
              labelPosition="left"
              label={
                <Text fw={700} size="md">
                  {section.label}
                  {required && (
                    <Text component="span" c="red">
                      {" "}
                      *
                    </Text>
                  )}
                </Text>
              }
            />
            {isLab && (
              <div style={{ marginBottom: 12 }}>
                <Switch
                  label="This course has a lab"
                  checked={labOn}
                  onChange={(e) => {
                    const { checked } = e.currentTarget;
                    setHasLab((prev) => ({
                      ...prev,
                      [course.course_id]: checked,
                    }));
                  }}
                />
                <Text size="sm" c="dimmed" mt={4}>
                  {LAB_NOTE}
                </Text>
              </div>
            )}
            {(!isLab || labOn) &&
              sectionQuestions.map((q) => (
                <CourseQuestion
                  key={q.id}
                  question={q}
                  answer={courseAnswers[q.id]}
                  required={required}
                  error={
                    showErrors &&
                    required &&
                    q.options.length > 0 &&
                    courseAnswers[q.id].option_id === null
                  }
                  onOption={setOption}
                  onText={setText}
                />
              ))}
          </div>
        );
      })}

      <Group justify="space-between" mt="xl">
        <Button
          variant="default"
          disabled={index === 0 || busy}
          onClick={() => {
            setIndex((i) => i - 1);
            setShowErrors(false);
          }}
        >
          Previous
        </Button>
        <Button loading={busy} onClick={saveAndContinue}>
          {isLast ? "Submit Feedback" : "Save & Next"}
        </Button>
      </Group>
    </Card>
  );
}
