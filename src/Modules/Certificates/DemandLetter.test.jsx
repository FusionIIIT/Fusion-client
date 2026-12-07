import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import DemandLetter from "./DemandLetter";
import { theme } from "../../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const lookup = (withMess) => ({
  data: {
    student: {
      student_id: "23BCS265",
      roll_number: "23BCS265",
      name: "VIKRANT KUMAR",
      salutation: "MR.",
      is_ready: true,
      validation_errors: [],
    },
    semesters: [{ value: 7, label: "7th Semester" }],
    selected_semester: 7,
    academic_year_label: "2026-27",
    demand: {
      with_mess: withMess,
      academic_fee_display: "90,250.00",
      mess_fee_display: "15,000.00",
      total_display: withMess ? "1,05,250.00" : "90,250.00",
    },
    bank: {},
    certificate: { signatory_name: "PRITI PATEL" },
  },
});

describe("Demand letter mess fee choice", () => {
  beforeEach(() => {
    axios.get.mockReset();
  });

  it("asks for the letter with mess first, then without when chosen", async () => {
    axios.get
      .mockResolvedValueOnce(lookup(true))
      .mockResolvedValueOnce(lookup(false));
    render(
      <MantineProvider theme={theme}>
        <DemandLetter />
      </MantineProvider>,
    );
    fireEvent.change(screen.getByLabelText("Roll number"), {
      target: { value: "23bcs265" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /fetch student details/i }),
    );

    fireEvent.click(await screen.findByText("Without mess fee"));

    await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(2));
    expect(axios.get.mock.calls[0][1].params.with_mess).toBe("true");
    expect(axios.get.mock.calls[1][1].params).toMatchObject({
      roll_number: "23BCS265",
      semester: 7,
      with_mess: "false",
    });
  });
});
