import { jsPDF as JsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

const SECTION_LABELS = {
  contents: "Course Contents",
  instructor: "Course Instructor",
  attendance: "Attendance",
  tutorial: "Tutorials",
  lab: "Lab Instructor",
};

const MARGIN = 14;

const sectionLabel = (key) => SECTION_LABELS[key] || key;

function drawCourse(doc, report, { title, term }) {
  const width = doc.internal.pageSize.getWidth();
  const bottom = doc.internal.pageSize.getHeight() - MARGIN;
  let y = 16;

  doc.setFont("helvetica", "bold").setFontSize(13);
  doc.text(title, width / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text(`${term.session} ${term.semester_type}`, width / 2, y, {
    align: "center",
  });
  y += 10;

  doc.setFont("helvetica", "bold").setFontSize(12);
  doc.text(`${report.code} - ${report.name}`, MARGIN, y);
  y += 6;
  doc.setFont("helvetica", "normal").setFontSize(10);
  const details = [
    report.instructor && `Instructor: ${report.instructor}`,
    report.section && `Section: ${report.section}`,
    `Respondents: ${report.stats?.respondents ?? 0}`,
  ].filter(Boolean);
  doc.text(details.join("   |   "), MARGIN, y);
  y += 8;

  const sections = report.stats?.sections || [];
  if (sections.length === 0) {
    doc.text("No responses for this course.", MARGIN, y);
    return;
  }

  const comments = [];
  sections.forEach((section) => {
    const scaled = section.questions.filter(
      (q) => Object.keys(q.counts).length,
    );
    section.questions.forEach((q) => {
      q.comments.forEach((c) => comments.push({ question: q.text, text: c }));
    });
    if (scaled.length === 0) return;
    // Consecutive questions with the same options share one table.
    const tables = [];
    scaled.forEach((q) => {
      const options = Object.keys(q.counts);
      const last = tables[tables.length - 1];
      if (last && last.options.join("\u0000") === options.join("\u0000")) {
        last.questions.push(q);
      } else {
        tables.push({ options, questions: [q] });
      }
    });
    if (y > bottom - 30) {
      doc.addPage();
      y = 16;
    }
    doc.setFont("helvetica", "bold").setFontSize(10);
    doc.text(sectionLabel(section.section), MARGIN, y);
    doc.setFont("helvetica", "normal");
    y += 2;
    tables.forEach(({ options, questions }) => {
      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN, right: MARGIN },
        head: [["Question", ...options, "Total"]],
        body: questions.map((q) => {
          const values = options.map((o) => q.counts[o] ?? 0);
          return [q.text, ...values, values.reduce((a, b) => a + b, 0)];
        }),
        theme: "grid",
        styles: { fontSize: 9, cellPadding: 1.8 },
        headStyles: { fillColor: [235, 240, 250], textColor: 20 },
        columnStyles: { 0: { cellWidth: 80 } },
      });
      y = doc.lastAutoTable.finalY + 3;
    });
    y += 6;
  });

  if (comments.length) {
    if (y > bottom - 12) {
      doc.addPage();
      y = 16;
    }
    doc.setFont("helvetica", "bold").setFontSize(10);
    doc.text("Comments", MARGIN, y);
    y += 5;
    doc.setFont("helvetica", "normal").setFontSize(9);
    comments.forEach(({ question, text }) => {
      const lines = doc.splitTextToSize(
        `- ${text}  (${question})`,
        width - 2 * MARGIN,
      );
      if (y + lines.length * 4.5 > bottom) {
        doc.addPage();
        y = 16;
      }
      doc.text(lines, MARGIN, y);
      y += lines.length * 4.5 + 1;
    });
  }
}

function numberPages(doc) {
  const pages = doc.getNumberOfPages();
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal").setFontSize(8);
    doc.text(`Page ${p} of ${pages}`, width - MARGIN, height - 6, {
      align: "right",
    });
  }
}

/**
 * One A4 page (or more) per course: header, a table per section with the
 * count of each option and the total, then the comments.
 * reports: [{ code, name, instructor, section, stats: { respondents, sections } }]
 */
export function buildFeedbackPdf(reports, { title, term }) {
  const doc = new JsPDF({ unit: "mm", format: "a4" });
  reports.forEach((report, i) => {
    if (i > 0) doc.addPage();
    drawCourse(doc, report, { title, term });
  });
  numberPages(doc);
  return doc;
}

export function downloadFeedbackPdf(reports, opts, filename) {
  buildFeedbackPdf(reports, opts).save(filename);
}
