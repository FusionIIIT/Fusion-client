import { MantineProvider } from "@mantine/core";
import { configureStore } from "@reduxjs/toolkit";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axios from "axios";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ScholarList, { filterChoices, filterScholars } from "./ScholarList";
import { THESIS_PAGES } from "./pages";
import { pagesForRole } from "../../ui/nav/roles";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const scholar = (roll, extra = {}) => ({
  roll_no: roll,
  name: `Scholar ${roll}`,
  programme: "PhD",
  discipline: "CSE",
  admission_year: 2023,
  semester: 7,
  supervisor: "Asha Rao",
  co_supervisor: null,
  external_co_supervisor: null,
  my_role: null,
  research_theme: "Theme",
  proposal_status: "Approved",
  status: "Ongoing",
  defence_date: null,
  defence_year: null,
  locked: false,
  ...extra,
});

const SCHOLARS = [
  scholar("23PCSO01", {
    co_supervisor: "Vijay Nair",
    external_co_supervisor: "R. Iyer",
  }),
  scholar("20PECO02", {
    discipline: "ECE",
    admission_year: 2020,
    status: "Defended",
    defence_date: "2026-05-20",
    defence_year: "2025-26",
  }),
  scholar("25MCSA01", {
    programme: "M.Tech",
    admission_year: 2025,
    supervisor: null,
    proposal_status: null,
  }),
];

function show(role, scope, scholars = SCHOLARS) {
  axios.get.mockResolvedValue({ data: { scope, scholars } });
  render(
    <Provider store={configureStore({ reducer: () => ({ user: { role } }) })}>
      <MantineProvider theme={theme}>
        <ScholarList />
      </MantineProvider>
    </Provider>,
  );
}

const rowOf = async (roll) => (await screen.findByText(roll)).closest("tr");
const headers = () =>
  screen.getAllByRole("columnheader").map((th) => th.textContent);

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  localStorage.setItem("authToken", "t");
});

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe("ScholarList", () => {
  it("shows the supervisor, co-supervisors, status and date of defence", async () => {
    show("Dean Academic", "all");

    const first = await rowOf("23PCSO01");
    expect(first).toHaveTextContent("Asha Rao");
    expect(first).toHaveTextContent("Vijay Nair, R. Iyer (external)");
    expect(await rowOf("20PECO02")).toHaveTextContent("Defended20/05/2026");
    expect(await rowOf("25MCSA01")).toHaveTextContent("Not recorded");
    expect(screen.getByText("1 without a supervisor")).toBeInTheDocument();
  });

  it("filters by discipline for the Dean, and clears", async () => {
    show("Dean Academic", "all");
    await rowOf("23PCSO01");

    fireEvent.click(screen.getByRole("textbox", { name: "Discipline" }));
    fireEvent.click(await screen.findByRole("option", { name: "ECE" }));
    expect(screen.queryByText("23PCSO01")).not.toBeInTheDocument();
    expect(screen.getByText("20PECO02")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("23PCSO01")).toBeInTheDocument();
  });

  it("gives an HOD no discipline filter, and nobody but the office a date to edit", async () => {
    show("HOD (CSE)", "discipline");
    await rowOf("23PCSO01");

    expect(
      screen.queryByRole("textbox", { name: "Discipline" }),
    ).not.toBeInTheDocument();
    expect(headers()).not.toContain("My role");
    expect(
      screen.queryByRole("button", { name: /date of defence/ }),
    ).not.toBeInTheDocument();
  });

  it("tells faculty which scholars they supervise and co-supervise", async () => {
    show("Professor", "own", [
      scholar("23PCSO01", { my_role: "Co-supervisor" }),
    ]);
    expect(await rowOf("23PCSO01")).toHaveTextContent("Co-supervisor");
    expect(headers()).toContain("My role");
  });

  it("says so when nobody has registered the faculty member", async () => {
    show("Professor", "own", []);
    expect(
      await screen.findByText(/No scholar has registered you/),
    ).toBeInTheDocument();
  });

  it("lets the office record a date and shows it in the row", async () => {
    show("acadadmin", "all");
    const row = await rowOf("23PCSO01");
    axios.post.mockResolvedValue({
      data: scholar("23PCSO01", {
        status: "Defended",
        defence_date: "2026-06-01",
        defence_year: "2025-26",
      }),
    });

    fireEvent.click(within(row).getByRole("button", { name: /Add date/ }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Date of defence"), {
      target: { value: "2026-06-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(async () =>
      expect(await rowOf("23PCSO01")).toHaveTextContent("01/06/2026"),
    );
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining("/acadadmin/scholars/23PCSO01/defence-date/"),
      { defence_date: "2026-06-01" },
      expect.anything(),
    );
  });

  it("keeps the form open with the server's reason when a date is refused", async () => {
    show("acadadmin", "all");
    const row = await rowOf("20PECO02");
    axios.post.mockRejectedValue({
      response: { status: 400, data: { error: "Cannot be before that." } },
    });

    fireEvent.click(within(row).getByRole("button", { name: /Edit date/ }));
    fireEvent.change(screen.getByLabelText("Date of defence"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove date" }));

    expect(
      await screen.findByText("Cannot be before that."),
    ).toBeInTheDocument();
    expect(await rowOf("20PECO02")).toHaveTextContent("20/05/2026");
  });

  it("does not offer a date for a stopped scholar", async () => {
    show("acadadmin", "all", [
      scholar("20PECO02", { status: "Alumni", locked: true }),
    ]);
    const row = await rowOf("20PECO02");
    expect(
      within(row).getByRole("button", { name: /Add date/ }),
    ).toBeDisabled();
    expect(within(row).getByRole("button", { name: /View/ })).toBeEnabled();
  });

  it("offers to try again when the list does not load", async () => {
    show("Dean Academic", "all");
    axios.get.mockReset();
    axios.get.mockRejectedValueOnce(new Error("Network Error"));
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
    const retry = await screen.findByRole("button", { name: "Try again" });
    axios.get.mockResolvedValue({
      data: { scope: "all", scholars: [scholar("22PCSO09")] },
    });
    fireEvent.click(retry);
    expect(await screen.findByText("22PCSO09")).toBeInTheDocument();
  });
});

describe("scholar filters", () => {
  it("offers only values in the list, years newest first", () => {
    expect(
      filterChoices(SCHOLARS, { key: "admission_year", newestFirst: true }),
    ).toEqual(["2025", "2023", "2020"]);
    expect(filterChoices(SCHOLARS, { key: "defence_year" })).toEqual([
      "2025-26",
    ]);
  });

  it("needs every chosen filter to match", () => {
    const found = filterScholars(SCHOLARS, {
      programme: "PhD",
      admission_year: "2020",
      status: null,
    });
    expect(found.map((row) => row.roll_no)).toEqual(["20PECO02"]);
  });
});

describe("who gets the Scholar List page", () => {
  const has = (role) =>
    pagesForRole(THESIS_PAGES, role, { programmeType: "PHD" }).filter(
      (page) => page.slug === "scholar-list",
    ).length;

  it("is faculty, HODs, the Dean and the academic office, once each", () => {
    ["Professor", "HOD (CSE)", "Dean Academic", "acadadmin"].forEach((role) =>
      expect(has(role), role).toBe(1),
    );
    ["student", "Director", "studentacadadmin"].forEach((role) =>
      expect(has(role), role).toBe(0),
    );
  });
});
