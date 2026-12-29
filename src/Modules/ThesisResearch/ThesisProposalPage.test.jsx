import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ThesisProposalPage from "./ThesisProposalPage";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const submitted = (status, extra = {}) => ({
  id: 7,
  category: "Regular",
  broad_area: "Area",
  research_theme: "Theme",
  supervisor: { id: "sup1", name: "Asha Rao" },
  co_supervisor: null,
  external: {
    ext_name: "",
    ext_email: "",
    ext_discipline: "",
    ext_institution: "",
  },
  status,
  ...extra,
});

async function show(proposal) {
  axios.get.mockImplementation((url) =>
    Promise.resolve({
      data: url.includes("faculty")
        ? [{ id: "sup1", name: "Asha Rao", active: true }]
        : proposal,
    }),
  );
  render(
    <MantineProvider theme={theme}>
      <ThesisProposalPage />
    </MantineProvider>,
  );
  await screen.findByLabelText(/Broad Area/);
}

const review = () =>
  fireEvent.click(screen.getByRole("button", { name: "Review & Submit" }));
const type = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  localStorage.setItem("authToken", "t");
});

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe("ThesisProposalPage", () => {
  it("marks what is missing instead of opening the review", async () => {
    await show({});
    expect(screen.queryByText("Enter the broad area.")).not.toBeInTheDocument();
    review();
    expect(screen.getByText("Enter the broad area.")).toBeInTheDocument();
    expect(screen.getByText("Choose the supervisor.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("stays closed after it is submitted", async () => {
    await show(submitted("supervisor_pending"));
    expect(screen.getByLabelText(/Broad Area/)).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Review & Submit" }),
    ).not.toBeInTheDocument();
  });

  it("opens with the old details and the reason when it was returned", async () => {
    await show(
      submitted("returned_to_student", { return_reason: "Wrong supervisor" }),
    );
    expect(screen.getByText(/Reason: Wrong supervisor/)).toBeInTheDocument();
    expect(
      screen.queryByText(/cannot be edited any further/),
    ).not.toBeInTheDocument();
    type(/Broad Area/, "Vision");
    review();
    axios.post.mockResolvedValue({ data: {} });
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Confirm & Submit",
      }),
    );
    expect(axios.post.mock.calls[0][1]).toMatchObject({
      broad_area: "Vision",
      supervisor_id: "sup1",
      research_theme: "Theme",
    });
  });

  it("wants all four details of an external co-supervisor and a real email", async () => {
    await show(submitted("returned_to_student"));
    type(/^Name/, "R. Iyer");
    type(/^Email/, "iyer");
    review();
    expect(
      screen.getByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(screen.getByText("Enter the institution.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
