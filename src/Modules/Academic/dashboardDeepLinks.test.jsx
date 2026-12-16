import { MantineProvider } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AdminAddDashboard from "./AdminAddDashboard";
import AdminDropDashboard from "./AdminDropDashboard";
import AdminPhDCourseRequests from "./AdminPhDCourseRequests";
import AdminReplacementDashboard from "./AdminReplacementDashboard";
import AdminSwayamDashboard from "./AdminSwayamDashboard";
import { Faculty_TA_Dashboard } from "./Faculty_TA_Dashboard";
import DeanPGThesisExaminerPanel from "../ThesisResearch/DeanPGThesisExaminerPanel";
import {
  adminListAddRequestsRoute,
  adminListDropRequestsRoute,
  adminListRequestsRoute,
  adminThesisEnrollmentListRoute,
  phdAdminListCourseRequestsRoute,
} from "../../routes/academicRoutes";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const PENDING = [
  {
    id: 1,
    status: "Pending",
    semester: 5,
    academic_year: "2025-26",
    semester_type: "Even Semester",
    student: "23BCS001",
    roll_no: "23BCS001",
    course_code: "CS301",
    course_name: "Compilers",
  },
];

const store = configureStore({
  reducer: { user: () => ({ role: "acadadmin" }) },
});

const renderAt = (Page, url) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <MemoryRouter initialEntries={[url]}>
          <Page />
        </MemoryRouter>
      </MantineProvider>
    </Provider>,
  );

describe.each([
  [
    "Add",
    AdminAddDashboard,
    adminListAddRequestsRoute,
    "/academics/add-bl-courses",
  ],
  [
    "Drop",
    AdminDropDashboard,
    adminListDropRequestsRoute,
    adminListRequestsRoute,
    "/academics/drop-courses",
  ],
  [
    "Replacement",
    AdminReplacementDashboard,
    adminListRequestsRoute,
    "/academics/replacement-allocation",
  ],
])("%s requests opened from a dashboard card", (_, Page, route, path) => {
  beforeEach(() => {
    localStorage.setItem("authToken", "t");
    axios.get.mockReset();
    axios.get.mockResolvedValue({ data: PENDING });
  });

  it("loads every term without the user choosing filters", async () => {
    renderAt(Page, `${path}?view=pending`);

    await waitFor(() => expect(axios.get).toHaveBeenCalled());
    const [url, config] = axios.get.mock.calls[0];
    expect(url).toBe(route);
    expect(config.params).toEqual({});
    expect(screen.getAllByDisplayValue("All years").length).toBe(1);
    expect(screen.getAllByDisplayValue("All semester types").length).toBe(1);
    expect(await screen.findByText("23BCS001")).toBeTruthy();
  });

  it("still waits for filters when opened from the sidebar", async () => {
    renderAt(Page, path);

    await screen.findByText(/Select academic year and semester/);
    expect(axios.get).not.toHaveBeenCalled();
  });
});

describe("Replacement allotment", () => {
  beforeEach(() => {
    localStorage.setItem("authToken", "t");
    axios.get.mockReset();
    axios.get.mockResolvedValue({ data: PENDING });
  });

  it("runs for one term only, so it stays off while All is chosen", async () => {
    renderAt(
      AdminReplacementDashboard,
      "/academics/replacement-allocation?view=pending",
    );

    await screen.findByText("23BCS001");
    const button = screen.getByRole("button", { name: /Start Allotment/ });
    expect(button.disabled).toBe(true);
    expect(
      screen.getByText("Choose one academic year and semester type to allot."),
    ).toBeTruthy();
  });
});

describe("Swayam requests opened from a dashboard card", () => {
  beforeEach(() => {
    localStorage.setItem("authToken", "t");
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        requests: [],
        counts: { pending: 0, approved: 0, rejected: 0, total: 0 },
      }),
    });
  });

  it("opens the extra-credit tab on pending requests of every term", async () => {
    renderAt(AdminSwayamDashboard, "/academics/swayam?view=pending&type=extra");

    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    const url = new URL(global.fetch.mock.calls[0][0], "https://x");
    expect(url.searchParams.get("request_type")).toBe("Extra_Credits");
    expect(url.searchParams.get("status")).toBe("Pending");
    expect(url.searchParams.has("academic_year")).toBe(false);
    expect(url.searchParams.has("semester_type")).toBe(false);
  });

  it("opens the replacement tab for the replacement card", async () => {
    renderAt(
      AdminSwayamDashboard,
      "/academics/swayam?view=pending&type=replace",
    );

    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    const url = new URL(global.fetch.mock.calls[0][0], "https://x");
    expect(url.searchParams.get("request_type")).toBe("Swayam_Replace");
  });
});

describe("PG/Ph.D. requests opened from a dashboard card", () => {
  const COURSE = {
    id: 2,
    status: "Pending",
    student: "25PCS002",
    student_name: "Ravi Course",
    course: "CS601",
    course_name: "Advanced Topics",
  };
  const THESIS = {
    id: 1,
    status: "pending",
    student: { name: "Asha Thesis", roll_no: "24PCSO01" },
    thesis_slot: { name: "TH" },
  };

  beforeEach(() => {
    localStorage.setItem("authToken", "t");
    axios.get.mockReset();
    axios.get.mockImplementation((url) =>
      Promise.resolve({
        data:
          url === phdAdminListCourseRequestsRoute
            ? { requests: [COURSE] }
            : url === adminThesisEnrollmentListRoute
              ? { registrations: [THESIS] }
              : { registrations: [] },
      }),
    );
  });

  it("loads every semester and shows only the kind the card counts", async () => {
    renderAt(
      AdminPhDCourseRequests,
      "/academics/thesis-course-requests?view=pending&type=thesis",
    );

    expect(await screen.findByText("Asha Thesis")).toBeTruthy();
    expect(screen.queryByText("Ravi Course")).toBeNull();
    expect(axios.get).toHaveBeenCalledTimes(4);
    axios.get.mock.calls.forEach(([, config]) =>
      expect(config.params).toEqual({}),
    );
    expect(screen.getByDisplayValue("All semesters")).toBeTruthy();
    expect(screen.getByDisplayValue("Thesis")).toBeTruthy();
  });

  it("still asks for a semester when opened from the sidebar", async () => {
    renderAt(AdminPhDCourseRequests, "/academics/thesis-course-requests");

    await screen.findByText(/Select a semester/);
    expect(axios.get).not.toHaveBeenCalled();
  });
});

describe("Examiner panels opened from the dashboard card", () => {
  const panel = (id, status, batch) => ({
    id,
    status,
    batch_name: batch,
    group_name: "CSE 2025",
    candidates: [],
  });

  beforeEach(() => {
    localStorage.setItem("authToken", "t");
    axios.get.mockReset();
    axios.get.mockResolvedValue({
      data: {
        panels: [
          panel(1, "dean_pending", "M.Tech AI"),
          panel(2, "finalized", "M.Tech VLSI"),
        ],
      },
    });
  });

  it("shows only the panels awaiting the dean's ranking", async () => {
    renderAt(
      DeanPGThesisExaminerPanel,
      "/thesis-research/pg-examiner-panel?view=pending",
    );

    expect(await screen.findByText(/M.Tech AI/)).toBeTruthy();
    expect(screen.queryByText(/M.Tech VLSI/)).toBeNull();
  });

  it("shows every panel when opened from the sidebar", async () => {
    renderAt(DeanPGThesisExaminerPanel, "/thesis-research/pg-examiner-panel");

    expect(await screen.findByText(/M.Tech AI/)).toBeTruthy();
    expect(screen.getByText(/M.Tech VLSI/)).toBeTruthy();
  });
});

describe("TA stipends opened from the dashboard card", () => {
  beforeEach(() => {
    localStorage.setItem("authToken", "t");
    axios.get.mockReset();
    axios.get.mockResolvedValue({ data: { assignments: [], stipends: [] } });
  });

  it("opens on the Pending tab", async () => {
    renderAt(Faculty_TA_Dashboard, "/academics/ta-management?view=pending");

    const tab = await screen.findByRole("tab", { name: "Pending" });
    expect(tab.getAttribute("aria-selected")).toBe("true");
  });

  it("opens on Assignments from the sidebar", async () => {
    renderAt(Faculty_TA_Dashboard, "/academics/ta-management");

    const tab = await screen.findByRole("tab", { name: "Assignments" });
    expect(tab.getAttribute("aria-selected")).toBe("true");
  });
});
