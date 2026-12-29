import { useState } from "react";
import { MantineProvider } from "@mantine/core";
import { configureStore } from "@reduxjs/toolkit";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AudienceSelector from "./AudienceSelector";
import { audienceError, defaultAudienceValue } from "./audience";
import {
  announcementAudienceOptionsRoute,
  announcementSearchUsersRoute,
} from "../routes/dashboardRoutes";
import { theme } from "../ui/theme/theme";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));

const USERS = [
  { id: 11, label: "Asha Rao (23BCS001)" },
  { id: 12, label: "Ravi Rao (23BCS002)" },
];
const DEPARTMENTS = ["CSE", "ECE", "ME"].map((name, i) => ({
  id: i + 1,
  name,
}));

let latest;
function Host() {
  const [value, setValue] = useState(defaultAudienceValue());
  latest = value;
  return <AudienceSelector value={value} onChange={setValue} />;
}
const renderAs = async (role, type) => {
  render(
    <Provider store={configureStore({ reducer: { user: () => ({ role }) } })}>
      <MantineProvider theme={theme}>
        <Host />
      </MantineProvider>
    </Provider>,
  );
  fireEvent.click(await screen.findByRole("radio", { name: type }));
};
const type = (label, value) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), {
    target: { value },
  });

describe("AudienceSelector", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    axios.get.mockImplementation((url, { params } = {}) => {
      if (url === announcementAudienceOptionsRoute)
        return Promise.resolve({ data: { departments: DEPARTMENTS } });
      if (url === announcementSearchUsersRoute)
        return Promise.resolve({
          data: USERS.filter((u) =>
            u.label.toLowerCase().includes(params.q.toLowerCase()),
          ),
        });
      return Promise.resolve({ data: [] });
    });
  });

  it("picks several from the list", async () => {
    await renderAs("acadadmin", "Department");
    fireEvent.click(screen.getByRole("textbox", { name: "Departments" }));
    fireEvent.click(await screen.findByRole("option", { name: "CSE" }));
    fireEvent.click(await screen.findByRole("option", { name: "ME" }));
    expect(latest).toEqual({
      audienceType: "department",
      targets: ["1", "3"],
      summaryLabel: "CSE, ME",
    });
  });

  it("picks names typed with commas, and says which are unknown", async () => {
    await renderAs("acadadmin", "Department");
    type("Departments", "cse, ECE, XYZ");
    expect(await screen.findByText("Not found: XYZ")).toBeInTheDocument();
    expect(latest.targets).toEqual(["1", "2"]);
    expect(screen.getByRole("textbox", { name: "Departments" })).toHaveValue(
      "XYZ",
    );
  });

  it("finds a pasted list of roll numbers", async () => {
    await renderAs("acadadmin", "Individuals");
    type("Individuals", "23bcs001,23BCS002");
    await waitFor(() => expect(latest.targets).toEqual(["11", "12"]));
    expect(latest.summaryLabel).toBe(
      "Asha Rao (23BCS001), Ravi Rao (23BCS002)",
    );
  });

  it("does not guess when a name fits two people", async () => {
    await renderAs("acadadmin", "Individuals");
    type("Individuals", "Rao,");
    expect(await screen.findByText("Not found: Rao")).toBeInTheDocument();
    expect(latest.targets).toEqual([]);
  });

  it("starts empty when the kind of audience changes", async () => {
    await renderAs("acadadmin", "Programme");
    type("Programmes", "UG, PG,");
    await waitFor(() => expect(latest.targets).toEqual(["UG", "PG"]));
    fireEvent.click(screen.getByRole("radio", { name: "Batch" }));
    expect(latest.targets).toEqual([]);
    expect(audienceError(latest)).toBe("Please select at least one batch");
  });

  it("offers a programme admin only their own programme", async () => {
    await renderAs("Acad UG", "Programme");
    fireEvent.click(screen.getByRole("textbox", { name: "Programmes" }));
    expect(
      (await screen.findAllByRole("option")).map((o) => o.textContent),
    ).toEqual(["UG"]);
  });
});
