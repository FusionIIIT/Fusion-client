import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import AllowResubmissionModal from "./AllowResubmissionModal";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { post: vi.fn() } }));

const row = (section, professor, extra = {}) => ({
  course_id: 335,
  course_code: "IT2002",
  course_name: "Data Structure in Python",
  course_instructor_id: { C: 1186, D: 1061, F: 1170 }[section],
  section_label: section,
  professor_name: professor,
  submitted: "Submitted",
  resubmit_open: false,
  ...extra,
});

const renderModal = (offerings, onAllowed = vi.fn(), onClose = vi.fn()) => {
  render(
    <MantineProvider theme={theme}>
      <AllowResubmissionModal
        opened
        onClose={onClose}
        offerings={offerings}
        academicYear="2026-27"
        semesterType="Odd Semester"
        onAllowed={onAllowed}
      />
    </MantineProvider>,
  );
  return { onAllowed, onClose };
};

const allowButton = () =>
  screen.getByRole("button", { name: "Allow resubmission" });

describe("AllowResubmissionModal", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  beforeEach(() => vi.clearAllMocks());

  it("reopens the only section without asking which one", async () => {
    axios.post.mockResolvedValueOnce({ data: { success: true, opened: 136 } });
    const { onAllowed, onClose } = renderModal([
      row("C", "DR. AMIT VISHWAKARMA"),
    ]);

    expect(
      screen.getByText(/DR. AMIT VISHWAKARMA will be able to upload/),
    ).toBeInTheDocument();
    fireEvent.click(allowButton());

    await waitFor(() => expect(onAllowed).toHaveBeenCalled());
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining("/examination/api/allow_grade_resubmission/"),
      {
        course_id: 335,
        academic_year: "2026-27",
        semester_type: "Odd Semester",
        course_instructor_id: 1186,
      },
      expect.any(Object),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("asks for the section when the course has several", async () => {
    axios.post.mockResolvedValueOnce({ data: { success: true, opened: 62 } });
    const { onAllowed } = renderModal([
      row("C", "DR. AMIT VISHWAKARMA"),
      row("D", "MANISH KUMAR THAKUR"),
    ]);

    expect(allowButton()).toBeDisabled();
    fireEvent.click(screen.getByRole("textbox", { name: /section/i }));
    fireEvent.click(
      await screen.findByRole("option", {
        name: "Section D — MANISH KUMAR THAKUR",
      }),
    );
    fireEvent.click(allowButton());

    await waitFor(() =>
      expect(onAllowed).toHaveBeenCalledWith(
        expect.objectContaining({ course_instructor_id: 1061 }),
        { success: true, opened: 62 },
      ),
    );
  });

  it("does not offer sections that are not submitted or already open", async () => {
    renderModal([
      row("C", "DR. AMIT VISHWAKARMA", { resubmit_open: true }),
      row("D", "MANISH KUMAR THAKUR", { submitted: "Not Submitted" }),
      row("F", "MANISH KUMAR THAKUR"),
    ]);

    // Only section F is left, so it is chosen without asking.
    expect(
      screen.getByText(/upload the grades of Section F again/),
    ).toBeInTheDocument();
    expect(allowButton()).toBeEnabled();
  });

  it("says so when no section can be reopened", () => {
    renderModal([row("C", "DR. AMIT VISHWAKARMA", { resubmit_open: true })]);

    expect(
      screen.getByText(/no submitted section of this course is waiting/i),
    ).toBeInTheDocument();
    expect(allowButton()).toBeDisabled();
  });

  it("shows the server's error and stays open", async () => {
    axios.post.mockRejectedValueOnce({
      response: {
        data: { error: "No submitted grades found for this section." },
      },
    });
    const { onAllowed, onClose } = renderModal([
      row("C", "DR. AMIT VISHWAKARMA"),
    ]);

    fireEvent.click(allowButton());

    expect(
      await screen.findByText("No submitted grades found for this section."),
    ).toBeInTheDocument();
    expect(onAllowed).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
