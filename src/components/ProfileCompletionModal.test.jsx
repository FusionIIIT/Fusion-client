import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ProfileCompletionModal from "./ProfileCompletionModal";
import { theme } from "../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("react-redux", () => ({ useDispatch: () => vi.fn() }));

const NOTE =
  "Make sure every detail matches your official documents, especially your Class X / XII marksheet or grade sheet (or another official document).";

const record = (overrides = {}) => ({
  roll_number: "23BCS265",
  name: "VIKRANT KUMAR",
  programme_type: "ug",
  photo: "",
  signature: "",
  wants_bank_details: false,
  request: false,
  editable: [],
  ...overrides,
});

// everything the form requires, as a student who filled it in has it
const FILLED = {
  aadhar_number: "123456789012",
  apaar_id: "123456789012",
  hindi_name: "आशा राव",
  phone_number: "9876543210",
  father_mobile: "9123456789",
  blood_group: "O+",
  country: "India",
  nationality: "Indian",
  income_group: "General",
  income: "100000",
  state: "Madhya Pradesh",
  address: "Jabalpur",
  photo: "/photo",
  signature: "/signature",
  category: "OBC",
  date_of_birth: "2005-01-01",
};

const renderWith = async (data) => {
  axios.get.mockResolvedValueOnce({ data: { success: true, data } });
  render(
    <MantineProvider theme={theme}>
      <ProfileCompletionModal />
    </MantineProvider>,
  );
  await screen.findByText("Complete your profile");
};

describe("ProfileCompletionModal", () => {
  beforeEach(() => {
    axios.get.mockReset();
    axios.post.mockReset();
  });

  it("shows the official documents note", async () => {
    await renderWith(record());
    expect(screen.getByText(NOTE)).toBeTruthy();
  });

  it("asks PG/PhD for bank details", async () => {
    await renderWith(
      record({ programme_type: "pg", wants_bank_details: true }),
    );
    expect(screen.getByLabelText(/Bank name/)).toBeTruthy();
    expect(screen.getByLabelText(/Account number/)).toBeTruthy();
    expect(screen.getByLabelText(/IFSC/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));
    expect(await screen.findByText("Bank name is required")).toBeTruthy();
    expect(screen.getByText("Account number is required")).toBeTruthy();
    expect(screen.getByText("IFSC is required")).toBeTruthy();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("does not ask UG students for bank details", async () => {
    await renderWith(record());
    expect(screen.queryByLabelText(/Bank name/)).toBeNull();
  });

  it("shows chances left for request students", async () => {
    await renderWith(record({ request: true, chances_left: 2 }));
    expect(
      screen.getByText("You have 2 chances left to update your details."),
    ).toBeTruthy();
  });

  it("says chance in the singular when one is left", async () => {
    await renderWith(record({ request: true, chances_left: 1 }));
    expect(
      screen.getByText("You have 1 chance left to update your details."),
    ).toBeTruthy();
  });

  it("sends the submission count the form was loaded with", async () => {
    await renderWith(
      record({ ...FILLED, request: true, chances_left: 1, submissions: 1 }),
    );
    axios.post.mockResolvedValueOnce({ data: { success: true } });
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));
    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
    expect(axios.post.mock.calls[0][1].submissions).toBe(1);
  });

  it("lets request students change category and date of birth", async () => {
    await renderWith(
      record({
        ...FILLED,
        request: true,
        chances_left: 2,
        submissions: 0,
        category: "OBC",
        date_of_birth: "2005-01-01",
      }),
    );
    expect(
      screen.getByDisplayValue("Other Backward Class (Non-Creamy Layer)"),
    ).toBeTruthy();
    const dob = screen.getByLabelText(/Date of Birth/);
    expect(dob.readOnly).toBe(false);
    fireEvent.change(dob, { target: { value: "2004-03-15" } });
    axios.post.mockResolvedValueOnce({ data: { success: true } });
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));
    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
    expect(axios.post.mock.calls[0][1]).toMatchObject({
      category: "OBC",
      date_of_birth: "2004-03-15",
    });
  });

  it("asks request students for a past date of birth", async () => {
    await renderWith(
      record({ ...FILLED, request: true, chances_left: 2, date_of_birth: "" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));
    expect(await screen.findByText("Date of birth is required")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Date of Birth/), {
      target: { value: "2099-01-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));
    expect(await screen.findByText("Enter a valid date of birth")).toBeTruthy();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("keeps category and date of birth read-only without a request", async () => {
    await renderWith(
      record({ ...FILLED, category: "OBC", date_of_birth: "2005-01-01" }),
    );
    expect(screen.getByLabelText("Category").readOnly).toBe(true);
    expect(screen.getByLabelText("Category").value).toBe("OBC");
    expect(screen.getByLabelText("Date of Birth").readOnly).toBe(true);
  });
});
