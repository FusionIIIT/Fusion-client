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

import AdminThesisProposals from "./AdminThesisProposals";
import { THESIS_PAGES } from "./pages";
import { pagesForRole } from "../../ui/nav/roles";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const proposal = (id, roll, extra = {}) => ({
  id,
  roll_no: roll,
  name: `Scholar ${roll}`,
  programme: "PhD",
  discipline: "CSE",
  admission_year: 2025,
  category: "Regular",
  broad_area: "Area",
  research_theme: "Theme",
  supervisor_id: "sup1",
  supervisor: "Asha Rao",
  co_supervisor_id: "",
  co_supervisor: "",
  external_name: "",
  external_email: "",
  external_discipline: "",
  external_institution: "",
  status: "supervisor_pending",
  status_label: "Awaiting supervisor",
  submitted_on: "2026-12-01",
  updated_on: "2026-12-02",
  locked: false,
  resubmission_refusal: null,
  deletion_refusal: null,
  ...extra,
});

const PROPOSALS = [
  proposal(1, "25PCSO01"),
  proposal(2, "25MCSA01", { programme: "M.Tech" }),
  proposal(3, "24PECO01", {
    status: "dean_approved",
    status_label: "Approved",
    resubmission_refusal:
      "Already has a thesis registration. Use Edit instead.",
    deletion_refusal: "Approved by the Dean. Use Edit instead.",
  }),
];
const FACULTY = [
  { id: "sup1", name: "Asha Rao", active: true },
  { id: "sup2", name: "Vijay Nair", active: true },
  { id: "old", name: "Retired Person", active: false },
];
const HISTORY = [
  {
    id: 1,
    done_at: "2026-12-29T14:05:09.1",
    roll_no: "25PCSO01",
    name: "Scholar 25PCSO01",
    action: "Edited",
    changes: [
      { field: "Supervisor", old: "Asha Rao", new: "Vijay Nair" },
      { field: "External Email", old: "a@b.in", new: "" },
    ],
    reason: "Wrong name",
    done_by: "Office",
  },
];

async function show() {
  axios.get.mockImplementation((url) => {
    if (url.includes("history"))
      return Promise.resolve({ data: { history: HISTORY } });
    if (url.includes("faculty")) return Promise.resolve({ data: FACULTY });
    return Promise.resolve({ data: { proposals: PROPOSALS } });
  });
  render(
    <Provider
      store={configureStore({
        reducer: () => ({ user: { role: "acadadmin" } }),
      })}
    >
      <MantineProvider theme={theme}>
        <AdminThesisProposals />
      </MantineProvider>
    </Provider>,
  );
  await screen.findByText("25PCSO01");
}

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const dialog = () => screen.findByRole("dialog");
const type = (box, value) => fireEvent.change(box, { target: { value } });
const reason = (box) => within(box).getByLabelText(/^Reason/);

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  localStorage.setItem("authToken", "t");
});

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe("AdminThesisProposals", () => {
  it("is a page of the main academic office only", () => {
    const has = (role) =>
      pagesForRole(THESIS_PAGES, role, {}).some(
        (page) => page.key === "adminThesisProposals",
      );
    expect(has("acadadmin")).toBe(true);
    expect(has("acadadmin_pg")).toBe(false);
    expect(has("Dean Academic")).toBe(false);
  });

  it("sends only what was changed, with the reason", async () => {
    await show();
    click("Edit 25PCSO01");
    const box = await dialog();
    const save = within(box).getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    type(within(box).getByLabelText(/Broad Area/), "Vision");
    expect(save).toBeDisabled();
    type(reason(box), "Spelling");
    axios.patch.mockResolvedValue({
      data: {
        message: "Saved.",
        proposal: { ...PROPOSALS[0], broad_area: "Vision" },
      },
    });
    fireEvent.click(save);

    expect(await screen.findByText("Vision")).toBeInTheDocument();
    expect(axios.patch).toHaveBeenCalledWith(
      expect.stringContaining("/acadadmin/thesis-proposals/1/"),
      { broad_area: "Vision", reason: "Spelling" },
      expect.anything(),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("says that an approved proposal stays approved with a new supervisor", async () => {
    await show();
    click("Edit 24PECO01");
    const box = await dialog();
    fireEvent.click(within(box).getByRole("textbox", { name: /^Supervisor/ }));
    fireEvent.click(await screen.findByRole("option", { name: "Vijay Nair" }));
    expect(screen.queryByText("Retired Person")).not.toBeInTheDocument();
    expect(within(box).getByText(/stays approved/)).toBeInTheDocument();
  });

  it("asks for all four external details once one is given", async () => {
    await show();
    click("Edit 25PCSO01");
    const box = await dialog();
    type(within(box).getByLabelText(/^Name/), "R. Iyer");
    type(reason(box), "Add");
    expect(within(box).getByText("Enter the institution.")).toBeInTheDocument();
    expect(within(box).getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("keeps the dialog and what was typed when saving fails", async () => {
    await show();
    click("Edit 25PCSO01");
    const box = await dialog();
    type(within(box).getByLabelText(/Broad Area/), "Vision");
    type(reason(box), "Spelling");
    axios.patch.mockRejectedValue({
      response: { status: 400, data: { error: "Invalid supervisor" } },
    });
    fireEvent.click(within(box).getByRole("button", { name: "Save" }));
    expect(
      await within(box).findByText(/Invalid supervisor/),
    ).toBeInTheDocument();
    expect(within(box).getByLabelText(/Broad Area/)).toHaveValue("Vision");
  });

  it("allows resubmission for all the students that can have it", async () => {
    await show();
    expect(screen.getByLabelText("Select 24PECO01")).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Select all"));
    click("Allow resubmission (2)");
    const box = await dialog();
    expect(box).toHaveTextContent("25PCSO01");
    expect(box).toHaveTextContent("25MCSA01");
    expect(box).not.toHaveTextContent("24PECO01");
    type(reason(box), "Wrong supervisor");
    axios.post.mockResolvedValue({
      data: {
        allowed: [{ ...PROPOSALS[0], status_label: "With student to correct" }],
        refused: [{ roll_no: "25MCSA01", reason: "Already open." }],
      },
    });
    fireEvent.click(
      within(box).getByRole("button", { name: "Allow resubmission" }),
    );
    expect(
      await screen.findByRole("cell", { name: "With student to correct" }),
    ).toBeInTheDocument();
    expect(axios.post.mock.calls[0][1]).toEqual({
      ids: [1, 2],
      reason: "Wrong supervisor",
    });
    expect(
      screen.getByRole("button", { name: "Allow resubmission" }),
    ).toBeDisabled();
  });

  it("clears the ticks when a filter changes", async () => {
    await show();
    fireEvent.click(screen.getByLabelText("Select 25PCSO01"));
    fireEvent.click(screen.getByRole("textbox", { name: "Programme" }));
    fireEvent.click(await screen.findByRole("option", { name: "M.Tech" }));
    await waitFor(() =>
      expect(screen.queryByText("25PCSO01")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Allow resubmission" }),
    ).toBeDisabled();
  });

  it("deletes with a reason, but not an approved one", async () => {
    await show();
    expect(
      screen.getByRole("button", { name: "Delete 24PECO01" }),
    ).toBeDisabled();
    click("Delete 25MCSA01");
    const box = await dialog();
    type(reason(box), "By mistake");
    axios.delete.mockResolvedValue({ data: { message: "Deleted." } });
    fireEvent.click(
      within(box).getByRole("button", { name: "Delete proposal" }),
    );
    await waitFor(() =>
      expect(screen.queryByText("25MCSA01")).not.toBeInTheDocument(),
    );
    expect(axios.delete.mock.calls[0][1].data).toEqual({
      reason: "By mistake",
    });
  });

  it("shows the history in words", async () => {
    await show();
    fireEvent.click(screen.getByRole("tab", { name: "History" }));
    expect(
      await screen.findByText(
        "Supervisor: Asha Rao → Vijay Nair; External Email: a@b.in removed",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("2026-12-29 14:05")).toBeInTheDocument();
  });
});
