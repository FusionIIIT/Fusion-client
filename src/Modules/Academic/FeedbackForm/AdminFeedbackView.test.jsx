import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { showNotification } from "@mantine/notifications";
import AdminFeedbackView from "./AdminFeedbackView";
import { downloadFeedbackPdf } from "./feedbackPdf";
import {
  adminAllStatsRoute,
  adminCoursesRoute,
  adminTermReportRoute,
  feedbackTermsRoute,
} from "../../../routes/academicRoutes";
import { theme } from "../../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));
vi.mock("./feedbackPdf", () => ({ downloadFeedbackPdf: vi.fn() }));
vi.mock("@mantine/notifications", () => ({ showNotification: vi.fn() }));
vi.mock("recharts", () => ({
  BarChart: () => null,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
}));

const TERM = { session: "2026-27", semester_type: "Odd Semester" };
const COURSE = {
  course_id: 7,
  code: "CS2003",
  name: "Data Structures",
  instructor: "A B",
  section: "",
  course_instructor_id: null,
};
const STATS = {
  respondents: 2,
  sections: [
    {
      section: "instructor",
      questions: [
        {
          question_id: 1,
          text: "Clarity",
          counts: { Good: 2, Poor: 0 },
          comments: [],
        },
      ],
    },
  ],
};

const respond = (routes) =>
  axios.get.mockImplementation((url) =>
    routes[url]
      ? Promise.resolve({ data: routes[url] })
      : Promise.reject(new Error(url)),
  );

const renderView = () =>
  render(
    <MantineProvider theme={theme}>
      <AdminFeedbackView />
    </MantineProvider>,
  );

describe("AdminFeedbackView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("opens on the latest term and loads its courses", async () => {
    respond({
      [feedbackTermsRoute]: { terms: [TERM] },
      [adminCoursesRoute]: [COURSE],
    });
    renderView();
    expect(await screen.findByText("Data Structures")).toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith(
      adminCoursesRoute,
      expect.objectContaining({ params: TERM }),
    );
  });

  it("downloads the shown course as a PDF", async () => {
    respond({
      [feedbackTermsRoute]: { terms: [TERM] },
      [adminCoursesRoute]: [COURSE],
      [adminAllStatsRoute]: STATS,
    });
    renderView();
    fireEvent.click(
      await screen.findByRole("button", { name: "View Analysis" }),
    );
    expect(await screen.findByText("Respondents: 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(downloadFeedbackPdf).toHaveBeenCalledTimes(1);
    const [reports, opts] = downloadFeedbackPdf.mock.calls[0];
    expect(reports).toEqual([{ ...COURSE, stats: STATS }]);
    expect(opts.term).toEqual(TERM);
  });

  it("downloads every course of the term as one PDF", async () => {
    const all = [
      { ...COURSE, stats: STATS },
      { ...COURSE, course_id: 8, code: "CS2004", stats: STATS },
    ];
    respond({
      [feedbackTermsRoute]: { terms: [TERM] },
      [adminCoursesRoute]: [COURSE],
      [adminTermReportRoute]: { courses: all },
    });
    renderView();
    fireEvent.click(
      await screen.findByRole("button", { name: "Download all courses (PDF)" }),
    );
    await waitFor(() => expect(downloadFeedbackPdf).toHaveBeenCalledTimes(1));
    expect(axios.get).toHaveBeenCalledWith(
      adminTermReportRoute,
      expect.objectContaining({ params: TERM }),
    );
    expect(downloadFeedbackPdf.mock.calls[0][0]).toEqual(all);
  });

  const refuse = (routes, refused) =>
    axios.get.mockImplementation((url) => {
      if (refused[url]) return Promise.reject(refused[url]);
      return routes[url]
        ? Promise.resolve({ data: routes[url] })
        : Promise.reject(new Error(url));
    });

  it("shows the server's reason when a course's answers are refused", async () => {
    refuse(
      {
        [feedbackTermsRoute]: { terms: [TERM] },
        [adminCoursesRoute]: [COURSE],
      },
      {
        [adminAllStatsRoute]: {
          response: {
            status: 403,
            data: { error: "You cannot view course feedback in this role." },
          },
        },
      },
    );
    renderView();
    fireEvent.click(
      await screen.findByRole("button", { name: "View Analysis" }),
    );
    expect(
      await screen.findByText("You cannot view course feedback in this role."),
    ).toBeInTheDocument();
    expect(screen.queryByText("No responses found till now.")).toBeNull();
  });

  it("says so when the all-courses PDF cannot be made", async () => {
    refuse(
      {
        [feedbackTermsRoute]: { terms: [TERM] },
        [adminCoursesRoute]: [COURSE],
      },
      { [adminTermReportRoute]: { response: { status: 500, data: {} } } },
    );
    renderView();
    fireEvent.click(
      await screen.findByRole("button", { name: "Download all courses (PDF)" }),
    );
    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith(
        expect.objectContaining({ color: "red" }),
      ),
    );
    expect(downloadFeedbackPdf).not.toHaveBeenCalled();
  });

  it("says so when the course list is refused", async () => {
    refuse(
      { [feedbackTermsRoute]: { terms: [TERM] } },
      {
        [adminCoursesRoute]: {
          response: {
            status: 403,
            data: { error: "You cannot view course feedback in this role." },
          },
        },
      },
    );
    renderView();
    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "You cannot view course feedback in this role.",
        }),
      ),
    );
  });
});
