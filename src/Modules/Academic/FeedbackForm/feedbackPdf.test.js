import { describe, expect, it, vi } from "vitest";
import autoTable from "jspdf-autotable";

import { buildFeedbackPdf } from "./feedbackPdf";

// Record the tables while still drawing them with the real plugin.
vi.mock("jspdf-autotable", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, default: vi.fn((...args) => real.default(...args)) };
});

const report = (code, comments = []) => ({
  code,
  name: `Course ${code}`,
  instructor: "A B",
  section: "",
  stats: {
    respondents: 3,
    sections: [
      {
        section: "instructor",
        questions: [
          {
            question_id: 1,
            text: "Clarity",
            counts: { Good: 2, Average: 1, Poor: 0 },
            comments,
          },
        ],
      },
    ],
  },
});

const TERM = { session: "2026-27", semester_type: "Odd Semester" };

const pageTexts = (doc) => {
  const out = [];
  for (let p = 1; p <= doc.getNumberOfPages(); p += 1) {
    doc.setPage(p);
    out.push(doc.internal.pages[p].join("\n"));
  }
  return out;
};

describe("buildFeedbackPdf", () => {
  it("puts each course on its own page", () => {
    const doc = buildFeedbackPdf([report("CS2003"), report("CS2004")], {
      title: "Course Feedback",
      term: TERM,
    });
    expect(doc.getNumberOfPages()).toBe(2);
    const [first, second] = pageTexts(doc);
    expect(first).toContain("CS2003");
    expect(second).toContain("CS2004");
    expect(first).toContain("Respondents: 3");
  });

  it("lists the options and a total for each question", () => {
    autoTable.mockClear();
    buildFeedbackPdf([report("CS2003")], {
      title: "Course Feedback",
      term: TERM,
    });
    const options = autoTable.mock.calls[0][1];
    expect(options.head[0]).toEqual([
      "Question",
      "Good",
      "Average",
      "Poor",
      "Total",
    ]);
    expect(options.body[0]).toEqual(["Clarity", 2, 1, 0, 3]);
  });

  it("starts a new table when a question has other options", () => {
    autoTable.mockClear();
    const mixed = report("CS2003");
    mixed.stats.sections[0].questions.push({
      question_id: 2,
      text: "Punctual",
      counts: { "< 80%": 0, "95% - 100%": 3 },
      comments: [],
    });
    buildFeedbackPdf([mixed], { title: "Course Feedback", term: TERM });
    expect(autoTable).toHaveBeenCalledTimes(2);
    expect(autoTable.mock.calls[1][1].head[0]).toEqual([
      "Question",
      "< 80%",
      "95% - 100%",
      "Total",
    ]);
    expect(autoTable.mock.calls[1][1].body[0]).toEqual(["Punctual", 0, 3, 3]);
  });

  it("writes the comments", () => {
    const doc = buildFeedbackPdf([report("CS2003", ["Very clear"])], {
      title: "Course Feedback",
      term: TERM,
    });
    expect(pageTexts(doc).join("\n")).toContain("Very clear");
  });

  it("says when a course has no responses", () => {
    const empty = {
      ...report("CS2003"),
      stats: { respondents: 0, sections: [] },
    };
    const doc = buildFeedbackPdf([empty], {
      title: "Course Feedback",
      term: TERM,
    });
    expect(pageTexts(doc).join("\n")).toContain("No responses");
  });

  it("draws a Hindi comment as an image the browser shaped", () => {
    // 1x1 transparent PNG standing in for the canvas drawing.
    const PNG =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const renderText = vi.fn(() => ({ dataUrl: PNG, width: 100, height: 5 }));
    const doc = buildFeedbackPdf(
      [report("CS2003", ["बहुत अच्छा पढ़ाया", "Clear lectures"])],
      { title: "Course Feedback", term: TERM, renderText },
    );
    expect(renderText).toHaveBeenCalledTimes(1);
    expect(renderText.mock.calls[0][0]).toContain("बहुत अच्छा पढ़ाया");
    const [page] = pageTexts(doc);
    expect(page).toMatch(/\/I\d+ Do/);
    expect(page).toContain("Clear lectures");
  });
});
