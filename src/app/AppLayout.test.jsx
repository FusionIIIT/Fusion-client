import { render, waitFor } from "@testing-library/react";
import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Layout } from "./AppLayout";
import { profileCompletionRoute } from "../routes/globalRoutes";
import { setProfilePhoto } from "../redux/userslice";

vi.mock("axios", () => ({ default: { get: vi.fn(), patch: vi.fn() } }));
vi.mock("@mantine/notifications", () => ({ notifications: { show: vi.fn() } }));
vi.mock("react-router-dom", () => ({
  Outlet: () => null,
  useLocation: () => ({ pathname: "/dashboard" }),
  useNavigate: () => vi.fn(),
}));
vi.mock("../ui/layout/AppShellLayout", () => ({
  // eslint-disable-next-line react/prop-types
  AppShellLayout: ({ children }) => <div>{children}</div>,
}));
vi.mock("../Modules/Dashboard/usePendingCounts", () => ({
  usePendingCounts: () => ({ queues: [], counts: {} }),
}));
vi.mock("../helper/useLogout", () => ({
  default: () => ({ handleLogout: vi.fn() }),
}));

const dispatch = vi.fn();
let user = {};
vi.mock("react-redux", () => ({
  useDispatch: () => dispatch,
  useSelector: (pick) => pick({ user, notification: { unreadCount: 0 } }),
}));

const signedIn = (fields) => {
  user = {
    username: "VIKRANT KUMAR",
    roles: [],
    programmeType: "UG",
    currentAccessibleModules: {},
    currentPluggedNavigation: [],
    profilePhoto: "",
    ...fields,
  };
};

describe("Sidebar photo", () => {
  beforeEach(() => {
    dispatch.mockReset();
    axios.get.mockReset();
    axios.get.mockImplementation(async (url) =>
      url === profileCompletionRoute
        ? { data: { success: true, data: { photo: "/api/img/1" } } }
        : { data: { count: 0 } },
    );
    localStorage.setItem("authToken", "test-token");
    window.scrollTo = vi.fn();
  });

  it("is fetched for a student acting in another role", async () => {
    signedIn({ role: "acadadmin", studentStatus: "PRESENT" });
    render(<Layout />);
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith(setProfilePhoto("/api/img/1")),
    );
  });

  it("is not fetched for faculty or staff", async () => {
    signedIn({ role: "Professor", studentStatus: null });
    render(<Layout />);
    await waitFor(() => expect(axios.get).toHaveBeenCalled());
    expect(axios.get).not.toHaveBeenCalledWith(
      profileCompletionRoute,
      expect.anything(),
    );
  });
});
