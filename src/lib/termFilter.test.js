import { describe, expect, it } from "vitest";

import {
  ALL,
  dashboardLink,
  dashboardStart,
  isSingleTerm,
  termParams,
  withAll,
} from "./termFilter";

describe("withAll", () => {
  it("puts an All choice first and accepts plain strings", () => {
    expect(withAll(["2025-26", "2026-27"], "All years")).toEqual([
      { value: ALL, label: "All years" },
      { value: "2025-26", label: "2025-26" },
      { value: "2026-27", label: "2026-27" },
    ]);
  });

  it("keeps option objects as they are", () => {
    const odd = { value: "Odd Semester", label: "Odd Semester" };
    expect(withAll([odd], "All semesters")[1]).toBe(odd);
  });
});

describe("termParams", () => {
  it("leaves out filters set to All or empty, so the list covers every term", () => {
    expect(
      termParams({
        academic_year: ALL,
        semester_type: "Odd Semester",
        status: "",
      }),
    ).toEqual({ semester_type: "Odd Semester" });
  });

  it("passes chosen values through", () => {
    expect(termParams({ academic_year: "2026-27", semester: "3" })).toEqual({
      academic_year: "2026-27",
      semester: "3",
    });
  });
});

describe("isSingleTerm", () => {
  it("is true only when one year and one semester type are chosen", () => {
    expect(isSingleTerm("2026-27", "Odd Semester")).toBe(true);
    expect(isSingleTerm(ALL, "Odd Semester")).toBe(false);
    expect(isSingleTerm("2026-27", ALL)).toBe(false);
    expect(isSingleTerm("", "Odd Semester")).toBe(false);
  });
});

describe("dashboard links", () => {
  it("builds a link that opens the page on all pending items", () => {
    expect(dashboardLink("/academics/swayam")).toBe(
      "/academics/swayam?view=pending",
    );
    expect(dashboardLink("/academics/swayam", { type: "extra" })).toBe(
      "/academics/swayam?view=pending&type=extra",
    );
  });

  it("reads the link back on the page", () => {
    const start = dashboardStart(
      new URLSearchParams("view=pending&type=thesis"),
    );
    expect(start).toEqual({ fromDashboard: true, type: "thesis" });
  });

  it("starts normally without the link", () => {
    expect(dashboardStart(new URLSearchParams(""))).toEqual({
      fromDashboard: false,
      type: null,
    });
  });
});
