import { MantineProvider } from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import StudentFeedback from "./StudentCourseFeedbackForm";
import {
  studentSaveRoute,
  studentSubmitRoute,
} from "../../../routes/academicRoutes";
import { theme } from "../../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("@mantine/notifications", () => ({ showNotification: vi.fn() }));

const renderWith = (data) => {
  axios.get.mockResolvedValueOnce({ data });
  render(
    <MantineProvider theme={theme}>
      <StudentFeedback />
    </MantineProvider>,
  );
};

const ATTENDANCE = {
  id: 1,
  section: "attendance",
  text: "Attendance",
  options: [{ id: 11, text: "Above 75%" }],
};
const LAB = {
  id: 5,
  section: "lab",
  text: "Lab support",
  options: [{ id: 51, text: "Good" }],
};
const COURSES = [
  {
    course_id: 7,
    code: "CS2003",
    name: "Data Structures",
    instructor_name: "A B",
  },
  { course_id: 8, code: "CS2004", name: "Algorithms", instructor_name: "C D" },
];
const OPEN = { filled: false, open: true, drafts: {} };

const LAB_NOTE =
  "If this course has no lab, switch this off to skip. If it has a lab, you must answer.";

describe("StudentCourseFeedbackForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows why feedback is closed instead of the form", async () => {
    renderWith({
      filled: false,
      open: false,
      message:
        "Course feedback will open on 2026-12-15 and close on 2026-12-22.",
      courses: [],
      questions: [],
    });
    expect(
      await screen.findByText(
        "Course feedback will open on 2026-12-15 and close on 2026-12-22.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save|submit/i })).toBeNull();
  });

  it("says so when there are no courses to review", async () => {
    renderWith({ ...OPEN, courses: [], questions: [ATTENDANCE] });
    expect(
      await screen.findByText(/no courses to give feedback on/i),
    ).toBeInTheDocument();
  });

  it("still reports a completed submission", async () => {
    renderWith({ filled: true, open: false, message: "closed" });
    expect(
      await screen.findByText(/already submitted feedback/i),
    ).toBeInTheDocument();
  });

  it("starts directly on the first course", async () => {
    renderWith({ ...OPEN, courses: COURSES, questions: [ATTENDANCE] });
    expect(await screen.findByText("Course 1 of 2")).toBeInTheDocument();
    expect(screen.getByText(/CS2003 — Data Structures/)).toBeInTheDocument();
  });

  it("starts on the first unsaved course", async () => {
    renderWith({
      ...OPEN,
      courses: COURSES,
      questions: [ATTENDANCE],
      drafts: {
        7: {
          has_lab: true,
          answers: [{ question_id: 1, option_id: 11, text_answer: "" }],
        },
      },
    });
    expect(await screen.findByText("Course 2 of 2")).toBeInTheDocument();
    expect(screen.getByText(/CS2004 — Algorithms/)).toBeInTheDocument();
  });

  it("lab switch hides lab questions and shows the note", async () => {
    renderWith({ ...OPEN, courses: COURSES, questions: [ATTENDANCE, LAB] });
    expect(await screen.findByText(LAB_NOTE)).toBeInTheDocument();
    expect(screen.getByText("Lab support")).toBeInTheDocument();
    const toggle = screen.getByRole("switch", {
      name: /this course has a lab/i,
    });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(screen.queryByText("Lab support")).toBeNull();
  });

  it("blocks save when a required question is unanswered", async () => {
    renderWith({ ...OPEN, courses: COURSES, questions: [ATTENDANCE, LAB] });
    fireEvent.click(await screen.findByRole("button", { name: "Save & Next" }));
    expect(axios.post).not.toHaveBeenCalled();
    expect(showNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        message:
          "Please answer every required question in: Attendance, Lab Instructor.",
      }),
    );
  });

  it("marks each unanswered required question after a blocked save", async () => {
    renderWith({ ...OPEN, courses: COURSES, questions: [ATTENDANCE, LAB] });
    fireEvent.click(await screen.findByRole("radio", { name: /Above 75%/ }));
    expect(screen.queryByText("Please choose an answer")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save & Next" }));
    expect(screen.getAllByText("Please choose an answer")).toHaveLength(1);
  });

  it("save posts one course with has_lab and moves on", async () => {
    axios.post.mockResolvedValue({ data: { detail: "Saved" } });
    renderWith({ ...OPEN, courses: COURSES, questions: [ATTENDANCE, LAB] });
    fireEvent.click(await screen.findByRole("radio", { name: /Above 75%/ }));
    fireEvent.click(
      screen.getByRole("switch", { name: /this course has a lab/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save & Next" }));
    await screen.findByText("Course 2 of 2");
    expect(axios.post).toHaveBeenCalledWith(
      studentSaveRoute,
      {
        course_id: 7,
        has_lab: false,
        responses: [{ question_id: 1, option_id: 11, text_answer: "" }],
      },
      expect.anything(),
    );
  });

  it("last course saves, then submits the whole form", async () => {
    axios.post.mockResolvedValue({ data: {} });
    renderWith({
      ...OPEN,
      courses: COURSES,
      questions: [ATTENDANCE],
      drafts: {
        7: {
          has_lab: false,
          answers: [{ question_id: 1, option_id: 11, text_answer: "" }],
        },
      },
    });
    fireEvent.click(await screen.findByRole("radio", { name: /Above 75%/ }));
    fireEvent.click(screen.getByRole("button", { name: "Submit Feedback" }));
    expect(
      await screen.findByText(/already submitted feedback/i),
    ).toBeInTheDocument();
    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(2));
    expect(axios.post.mock.calls[0][0]).toBe(studentSaveRoute);
    expect(axios.post.mock.calls[1][0]).toBe(studentSubmitRoute);
  });

  it("shows the server's reason when a save is refused", async () => {
    axios.post.mockRejectedValueOnce({
      response: { data: { detail: "Course feedback has closed." } },
    });
    renderWith({ ...OPEN, courses: COURSES, questions: [ATTENDANCE] });
    fireEvent.click(await screen.findByRole("radio", { name: /Above 75%/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save & Next" }));
    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith(
        expect.objectContaining({ message: "Course feedback has closed." }),
      ),
    );
    expect(screen.getByText("Course 1 of 2")).toBeInTheDocument();
  });
});
