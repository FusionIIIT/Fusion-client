import { describe, expect, it } from "vitest";
import { canAllowResubmission, formatSubmittedAt } from "./gradeStatusUtils";

describe("formatSubmittedAt", () => {
  it("shows the date and the 12-hour time as sent (IST)", () => {
    expect(formatSubmittedAt("2026-12-09T14:33:00")).toBe(
      "09 Dec 2026, 02:33 PM",
    );
  });

  it("drops seconds and microseconds", () => {
    expect(formatSubmittedAt("2026-01-05T09:07:41.123456")).toBe(
      "05 Jan 2026, 09:07 AM",
    );
  });

  it("handles midnight and noon", () => {
    expect(formatSubmittedAt("2026-03-01T00:15:00")).toBe(
      "01 Mar 2026, 12:15 AM",
    );
    expect(formatSubmittedAt("2026-03-01T12:00:00")).toBe(
      "01 Mar 2026, 12:00 PM",
    );
  });

  it("gives an empty string when there is no time", () => {
    expect(formatSubmittedAt(null)).toBe("");
    expect(formatSubmittedAt(undefined)).toBe("");
    expect(formatSubmittedAt("not a date")).toBe("");
  });
});

describe("canAllowResubmission", () => {
  it("is for the Dean Academic and acadadmin roles only", () => {
    expect(canAllowResubmission("Dean Academic")).toBe(true);
    expect(canAllowResubmission("acadadmin")).toBe(true);
    [
      "studentacadadmin",
      "Acad UG",
      "Acad PG",
      "Acad Ph.D.",
      "",
      undefined,
      null,
    ].forEach((role) => expect(canAllowResubmission(role)).toBe(false));
  });
});
