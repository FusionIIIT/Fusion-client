import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import StudentFeedback from "./StudentCourseFeedbackForm";
import { theme } from "../../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const renderWith = (data) => {
  axios.get.mockResolvedValueOnce({ data });
  render(
    <MantineProvider theme={theme}>
      <StudentFeedback />
    </MantineProvider>,
  );
};

const QUESTION = {
  id: 1,
  section: "attendance",
  text: "Attendance",
  options: [{ id: 1, text: "Above 75%" }],
};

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
    expect(screen.queryByRole("button", { name: /next|submit/i })).toBeNull();
  });

  it("says so when there are no courses to review", async () => {
    renderWith({
      filled: false,
      open: true,
      courses: [],
      questions: [QUESTION],
    });
    expect(
      await screen.findByText(/no courses to give feedback on/i),
    ).toBeInTheDocument();
  });

  it("shows the form while the window is open", async () => {
    renderWith({
      filled: false,
      open: true,
      courses: [{ course_id: 7, code: "CS2003", name: "Data Structures" }],
      questions: [QUESTION],
    });
    expect(await screen.findAllByRole("radio")).not.toHaveLength(0);
  });

  it("still reports a completed submission", async () => {
    renderWith({ filled: true, open: false, message: "closed" });
    expect(
      await screen.findByText(/already submitted feedback/i),
    ).toBeInTheDocument();
  });
});
