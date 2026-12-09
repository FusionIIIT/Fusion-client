import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import GradeStatusBadge from "./GradeStatusBadge";
import { theme } from "../../ui/theme/theme";

const renderBadge = (status, type) =>
  render(
    <MantineProvider theme={theme}>
      <GradeStatusBadge status={status} type={type} />
    </MantineProvider>,
  );

describe("GradeStatusBadge", () => {
  it.each([
    ["Not Submitted", "submitted"],
    ["Not Verified", "verified"],
    ["Not Validated", "validated"],
  ])("says %s, not just the positive word", (status, type) => {
    renderBadge(status, type);
    expect(screen.getByText(status)).toBeTruthy();
  });

  it.each([
    ["Submitted", "submitted"],
    ["Verified", "verified"],
    ["Validated", "validated"],
  ])("says %s when done", (status, type) => {
    renderBadge(status, type);
    expect(screen.getByText(status)).toBeTruthy();
  });
});
