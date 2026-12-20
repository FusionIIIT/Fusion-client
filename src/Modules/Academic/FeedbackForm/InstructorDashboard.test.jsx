import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import InstructorDashboard from "./InstructorDashboard";
import { downloadFeedbackPdf } from "./feedbackPdf";
import {
  instAllStatsRoute,
  instCoursesRoute,
  instFeedbackTermsRoute,
} from "../../../routes/academicRoutes";
import { theme } from "../../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));
vi.mock("./feedbackPdf", () => ({ downloadFeedbackPdf: vi.fn() }));
vi.mock("recharts", () => ({
  ResponsiveContainer: () => null,
  BarChart: () => null,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
}));

const TERM = { session: "2026-27", semester_type: "Odd Semester" };
const OFFERING = {
  course_id: 7,
  code: "CS2003",
  name: "Data Structures",
  course_instructor_id: 41,
  section: "A",
};
const STATS = {
  respondents: 3,
  sections: [
    {
      section: "instructor",
      questions: [
        {
          question_id: 1,
          text: "Clarity",
          counts: { Good: 3, Poor: 0 },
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
      <InstructorDashboard />
    </MantineProvider>,
  );

describe("InstructorDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    respond({
      [instFeedbackTermsRoute]: { terms: [TERM] },
      [instCoursesRoute]: [OFFERING],
      [instAllStatsRoute]: STATS,
    });
  });

  it("opens on the first term the API gives", async () => {
    renderView();
    expect(await screen.findByText("Section A")).toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith(
      instCoursesRoute,
      expect.objectContaining({ params: TERM }),
    );
  });

  it("asks for the stats of the instructor's own section", async () => {
    renderView();
    fireEvent.click(
      await screen.findByRole("button", { name: "View Analysis" }),
    );
    expect(await screen.findByText("Respondents: 3")).toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith(
      instAllStatsRoute,
      expect.objectContaining({
        params: { ...TERM, course_id: 7, course_instructor: 41 },
      }),
    );
  });

  it("downloads the selected course as a PDF", async () => {
    renderView();
    fireEvent.click(
      await screen.findByRole("button", { name: "View Analysis" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Download PDF" }),
    );
    expect(downloadFeedbackPdf).toHaveBeenCalledTimes(1);
    const [reports, opts] = downloadFeedbackPdf.mock.calls[0];
    expect(reports[0]).toMatchObject({
      code: "CS2003",
      section: "A",
      stats: STATS,
    });
    expect(opts.term).toEqual(TERM);
  });
});
