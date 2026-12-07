import { MantineProvider } from "@mantine/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Profile from "./profilePage";
import { getProfileDataRoute } from "../../../routes/dashboardRoutes";
import { profileCompletionRoute } from "../../../routes/globalRoutes";
import { theme } from "../../../ui/theme/theme";

vi.mock("axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));
vi.mock("@mantine/notifications", () => ({ notifications: { show: vi.fn() } }));
vi.mock("react-redux", () => ({
  useDispatch: () => vi.fn(),
  useSelector: (pick) => pick({ user: { studentStatus: "PRESENT" } }),
}));
// The form itself is tested on its own; here only that the page opens it.
vi.mock("../../../components/ProfileCompletionModal", () => ({
  // eslint-disable-next-line react/prop-types
  default: ({ mode, onSubmitted }) => (
    <button type="button" onClick={onSubmitted}>
      profile form ({mode})
    </button>
  ),
  chancesLeftText: (n) =>
    `You have ${n} ${n === 1 ? "chance" : "chances"} left to update your details.`,
}));

const PROFILE = {
  profile: { user_type: "student", about_me: "", address: "Jabalpur" },
  current: [{ user: { first_name: "Asha", email: "s@example.invalid" } }],
};

const RECORD = {
  roll_number: "23BCS265",
  name: "ASHA RAO",
  photo: "",
  signature: "",
  wants_bank_details: false,
  editable: ["resume_link"],
};

const LOCKED =
  "No chances left — contact the academic office to correct your details.";

const showPage = async (record) => {
  axios.get.mockImplementation(async (url) => {
    if (url === getProfileDataRoute) return { data: PROFILE };
    if (url === profileCompletionRoute)
      return { data: { success: true, data: record } };
    return { data: {} };
  });
  render(
    <MantineProvider theme={theme}>
      <Profile />
    </MantineProvider>,
  );
  await waitFor(() =>
    expect(axios.get).toHaveBeenCalledWith(
      profileCompletionRoute,
      expect.anything(),
    ),
  );
  await act(async () => {});
};

describe("Profile page for a profile update request", () => {
  beforeEach(() => {
    axios.get.mockReset();
    localStorage.setItem("authToken", "test-token");
  });

  it("offers the remaining chance", async () => {
    await showPage({ ...RECORD, request: true, chances_left: 1 });
    expect(
      screen.getByText("You have 1 chance left to update your details."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update details" }));
    expect(screen.getByText("profile form (update)")).toBeInTheDocument();
  });

  it("reloads the record after the update is submitted", async () => {
    await showPage({ ...RECORD, request: true, chances_left: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Update details" }));
    const loads = () =>
      axios.get.mock.calls.filter(([url]) => url === profileCompletionRoute)
        .length;
    const before = loads();
    fireEvent.click(screen.getByText("profile form (update)"));
    await waitFor(() => expect(loads()).toBe(before + 1));
  });

  it("says the details are locked when no chance is left", async () => {
    await showPage({ ...RECORD, request: true, chances_left: 0 });
    expect(screen.getByText(LOCKED)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Update details" }),
    ).not.toBeInTheDocument();
  });

  it("shows no chances for a student without a request", async () => {
    await showPage({ ...RECORD, request: false, editable: ["phone_number"] });
    expect(screen.queryByText(/chances? left/)).not.toBeInTheDocument();
    expect(screen.queryByText(LOCKED)).not.toBeInTheDocument();
  });
});
