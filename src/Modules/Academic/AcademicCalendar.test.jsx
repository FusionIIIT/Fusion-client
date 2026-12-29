import { MantineProvider } from "@mantine/core";
import { Notifications, notifications } from "@mantine/notifications";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AcademicCalendar from "./AcademicCalendar";
import { calendarRoute } from "../../routes/academicRoutes";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const EVENT = {
  id: 1,
  description: "UG Feedback 1 2026",
  from_date: "2026-12-29",
  to_date: "2026-12-31",
};

const renderPage = async () => {
  render(
    <MantineProvider theme={theme}>
      <Notifications />
      <AcademicCalendar />
    </MantineProvider>,
  );
  await screen.findAllByText("UG Feedback 1 2026");
};

const openDialog = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Add New Event" }));
  await screen.findByRole("button", { name: "Add Event" });
};
const fillNewEvent = async () => {
  await openDialog();
  fireEvent.change(screen.getByLabelText(/Description/), {
    target: { value: "UG Feedback 3 2026" },
  });
  fireEvent.change(screen.getByLabelText(/Start Date/), {
    target: { value: "2026-12-29" },
  });
  fireEvent.change(screen.getByLabelText(/End Date/), {
    target: { value: "2026-12-31" },
  });
};
const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));

describe("AcademicCalendar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    notifications.clean();
    localStorage.setItem("authToken", "t");
    axios.get.mockImplementation((url) =>
      Promise.resolve({ data: url === calendarRoute ? [EVENT] : {} }),
    );
  });

  it("says the event was added, closes the dialog and reloads", async () => {
    axios.post.mockResolvedValue({ data: {} });
    await renderPage();
    await fillNewEvent();
    submit();
    expect(
      await screen.findByText('"UG Feedback 3 2026" added to the calendar'),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      axios.get.mock.calls.filter(([url]) => url === calendarRoute),
    ).toHaveLength(2);
  });

  it("says when adding failed, and keeps what was typed", async () => {
    axios.post.mockRejectedValue(new Error("down"));
    await renderPage();
    await fillNewEvent();
    submit();
    expect(
      await screen.findByText("Failed to create event"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Description/)).toHaveValue(
      "UG Feedback 3 2026",
    );
  });

  it("says what is missing before sending", async () => {
    await renderPage();
    await openDialog();
    submit();
    expect(
      await screen.findByText("Please fill all fields"),
    ).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("confirms a deleted event", async () => {
    axios.delete.mockResolvedValue({ data: {} });
    await renderPage();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Delete UG Feedback 1 2026" })[0],
    );
    expect(
      await screen.findByText('"UG Feedback 1 2026" deleted'),
    ).toBeInTheDocument();
  });
});
