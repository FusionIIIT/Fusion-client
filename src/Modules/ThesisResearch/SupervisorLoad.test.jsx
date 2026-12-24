import { MantineProvider } from "@mantine/core";
import { configureStore } from "@reduxjs/toolkit";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ScholarList from "./ScholarList";
import SupervisorReviewModal from "./SupervisorReviewModal";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const supervisor = (id, extra = {}) => ({
  id,
  name: `Prof ${id}`,
  discipline: "CSE",
  pg_single: 0,
  pg_shared: 0,
  phd_single: 0,
  phd_shared: 0,
  total: 0,
  awaiting: 0,
  ...extra,
});

const LOAD = {
  scope: "all",
  discipline: null,
  unrecorded: 0,
  supervisors: [
    supervisor("rao", { pg_single: 4, phd_shared: 2, total: 6, awaiting: 1 }),
    supervisor("nair", { discipline: "ECE" }),
  ],
};

async function openLoad(load) {
  axios.get.mockImplementation((url) =>
    Promise.resolve({
      data: url.includes("supervisor-load")
        ? { ...LOAD, ...load }
        : { scope: "all", scholars: [] },
    }),
  );
  render(
    <Provider
      store={configureStore({
        reducer: () => ({ user: { role: "Dean Academic" } }),
      })}
    >
      <MantineProvider theme={theme}>
        <ScholarList />
      </MantineProvider>
    </Provider>,
  );
  fireEvent.click(screen.getByRole("tab", { name: "Supervisor Load" }));
  await screen.findByText("Prof rao");
}

const cells = (name) =>
  [...screen.getByText(name).closest("tr").cells].map((td) => td.textContent);

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  localStorage.setItem("authToken", "t");
});

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe("Supervisor Load tab", () => {
  it("shows single and shared PG and PhD counts for each supervisor", async () => {
    await openLoad();
    expect(cells("Prof rao")).toEqual([
      "1",
      "Prof rao",
      "CSE",
      "4",
      "0",
      "0",
      "2",
      "6",
      "1",
    ]);
    expect(cells("Prof nair")).toEqual([
      "2",
      "Prof nair",
      "ECE",
      "0",
      "0",
      "0",
      "0",
      "0",
      "0",
    ]);
  });

  it("warns when scholars have no supervisor recorded, and only then", async () => {
    await openLoad({ unrecorded: 171 });
    expect(
      screen.getByText(/171 current scholars have no supervisor recorded/),
    ).toBeInTheDocument();
  });

  it("says nothing when every scholar has a supervisor", async () => {
    await openLoad();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lets the Dean pick a discipline", async () => {
    await openLoad();
    fireEvent.click(screen.getByRole("textbox", { name: "Discipline" }));
    fireEvent.click(await screen.findByRole("option", { name: "ECE" }));
    expect(screen.queryByText("Prof rao")).not.toBeInTheDocument();
    expect(screen.getByText("Prof nair")).toBeInTheDocument();
  });

  it("gives an HOD no discipline to pick", async () => {
    await openLoad({ scope: "discipline", discipline: "CSE" });
    expect(
      screen.queryByRole("textbox", { name: "Discipline" }),
    ).not.toBeInTheDocument();
  });
});

describe("the supervisor's consent form", () => {
  const review = {
    id: 7,
    student_roll: "25MCSA01",
    student_name: "Test Student",
    student_discipline: "CSE",
    category: "Regular",
    broad_area: "Area",
    research_theme: "Theme",
    supervisor: { id: "rao", name: "Prof Rao", discipline: "CSE" },
    co_supervisor: null,
    supervisor_consented: true,
    co_supervisor_consented: false,
    is_supervisor: true,
    is_co_supervisor: false,
    committee: [
      { id: "f1", name: "F1", discipline: "CSE" },
      { id: "f2", name: "F2", discipline: "CSE" },
    ],
    status: "supervisor_pending",
    hod_remarks: "",
    load: { pg_single: 2, pg_shared: 0, phd_single: 1, phd_shared: 0 },
    load_filled: true,
  };

  const openForm = async (extra) => {
    axios.get.mockImplementation((url) =>
      Promise.resolve({
        data: url.includes("/review/") ? { ...review, ...extra } : [],
      }),
    );
    axios.post.mockResolvedValue({ data: { message: "ok" } });
    render(
      <MantineProvider theme={theme}>
        <SupervisorReviewModal
          thesis={{ id: 7 }}
          onClose={vi.fn()}
          refresh={vi.fn()}
        />
      </MantineProvider>,
    );
    await screen.findByText("Supervisor Load");
  };

  it("sends the numbers Fusion filled in, as corrected by the supervisor", async () => {
    await openForm();
    expect(
      screen.getByText(/Counted from your approved scholars/),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByDisplayValue("1"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Forward to HOD" }));

    await waitFor(() => expect(axios.post).toHaveBeenCalled());
    expect(axios.post.mock.calls[0][1]).toMatchObject({
      pg_single: 2,
      pg_shared: 0,
      phd_single: 3,
      phd_shared: 0,
    });
  });

  it("does not claim to have counted numbers the supervisor entered", async () => {
    await openForm({ load_filled: false });
    expect(
      screen.queryByText(/Counted from your approved scholars/),
    ).not.toBeInTheDocument();
  });
});
