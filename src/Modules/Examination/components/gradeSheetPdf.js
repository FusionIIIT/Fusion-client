import JsPDF from "jspdf";
import html2canvas from "html2canvas";

const PDF_MARGIN = { top: 75, left: 23, right: 23, bottom: 25 };
const PAGE_W_MM = 210;
const PAGE_H_MM = 297;
const CONTENT_W_MM = PAGE_W_MM - PDF_MARGIN.left - PDF_MARGIN.right;
const CONTENT_H_MM = PAGE_H_MM - PDF_MARGIN.top - PDF_MARGIN.bottom;
const CONTENT_W_PX = Math.round(CONTENT_W_MM * (96 / 25.4));
const CONTENT_H_PX = Math.round(CONTENT_H_MM * (96 / 25.4));

export async function saveGradeSheetPDF(html, filename) {
  const pdf = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  let firstPage = true;

  const cleanHTML = html
    .replace(/@page\b[^{]*\{[^}]*\}/g, "")
    .replace(/@media\s+print\s*\{[\s\S]*?\}/g, "")
    .replace(/(:\s*)hidden\b/g, "$1none")
    .replace(
      /border-collapse\s*:\s*collapse/g,
      "border-collapse:separate;border-spacing:0",
    )
    .replace(
      /<\/style>/i,
      `
  body { background: #fff !important; }
</style>`,
    );

  const iframe = document.createElement("iframe");
  iframe.style.cssText =
    `position:fixed;top:-99999px;left:-99999px;` +
    `width:${CONTENT_W_PX}px;height:10px;border:none;visibility:hidden;`;
  document.body.appendChild(iframe);

  try {
    const iDoc = iframe.contentDocument;
    iDoc.open();
    iDoc.write(cleanHTML);
    iDoc.close();

    await new Promise((r) => {
      setTimeout(r, 250);
    });
    iDoc.body.style.cssText = `margin:0;padding:0;width:${CONTENT_W_PX}px;background:#fff;`;
    iframe.style.height = `${iDoc.body.scrollHeight}px`;
    await new Promise((r) => {
      setTimeout(r, 100);
    });

    const shedOverflowingPages = (pageDivs) => {
      for (let i = 0; i < pageDivs.length; i += 1) {
        const pageDiv = pageDivs[i];
        let nextPage = null;

        while (pageDiv.scrollHeight > CONTENT_H_PX) {
          const semBlocks = Array.from(
            pageDiv.querySelectorAll(":scope > .sem-block"),
          );
          if (semBlocks.length < 2) break;

          if (!nextPage) {
            const legendBlock = pageDiv.querySelector(":scope > .legend-block");
            const footerBlock = pageDiv.querySelector(":scope > .footer-block");
            nextPage = iDoc.createElement("div");
            nextPage.className = "gs-page";
            pageDiv.parentNode.insertBefore(nextPage, pageDiv.nextSibling);
            pageDivs.splice(i + 1, 0, nextPage);
            // Every page carries its own copy of the legend.
            if (legendBlock) nextPage.appendChild(legendBlock.cloneNode(true));
            if (footerBlock) nextPage.appendChild(footerBlock.cloneNode(true));
          }

          const lastBlock = semBlocks[semBlocks.length - 1];
          const gapBox = lastBlock.previousElementSibling;
          const isGap = gapBox && gapBox.classList.contains("sem-gap");
          const hadSemBlock = !!nextPage.querySelector(":scope > .sem-block");

          nextPage.insertBefore(lastBlock, nextPage.firstChild);
          if (isGap) {
            if (hadSemBlock)
              nextPage.insertBefore(gapBox, lastBlock.nextSibling);
            else gapBox.remove();
          }
        }
      }
      return pageDivs;
    };

    const hideHeaderRows = (block) => {
      const ir1 = block.querySelector(".ir1");
      const ir2 = block.querySelector(".ir2");
      if (ir1) ir1.style.display = "none";
      if (ir2) ir2.style.display = "none";
    };
    const showHeaderRows = (block) => {
      const ir1 = block.querySelector(".ir1");
      const ir2 = block.querySelector(".ir2");
      if (ir1) ir1.style.display = "";
      if (ir2) ir2.style.display = "";
    };

    // Roll No. and name head the first semester of every page only.
    const headFirstBlockOfEachPage = (pageDivs) => {
      pageDivs.forEach((pageDiv) => {
        Array.from(pageDiv.querySelectorAll(":scope > .sem-block")).forEach(
          (block, idx) => (idx === 0 ? showHeaderRows : hideHeaderRows)(block),
        );
      });
    };

    // Moving a semester to a new page puts the header rows back on it, which
    // can make that page overflow in turn, so repeat until nothing moves.
    let pageDivs = Array.from(iDoc.querySelectorAll(".gs-page"));
    for (let pass = 0; pass < 10; pass += 1) {
      const before = pageDivs.length;
      headFirstBlockOfEachPage(pageDivs);
      pageDivs = shedOverflowingPages(pageDivs);
      if (pageDivs.length === before) break;
    }
    headFirstBlockOfEachPage(pageDivs);

    pageDivs = Array.from(iDoc.querySelectorAll(".gs-page"));

    pageDivs.forEach((p, idx) => {
      const pnDiv = p.querySelector(".page-number");
      if (pnDiv) pnDiv.textContent = `Page ${idx + 1} of ${pageDivs.length}`;
    });

    // A semester moved off the last page takes a copy of its legend, with the
    // completion statement, to a new last page: keep that statement only there.
    pageDivs.slice(0, -1).forEach((p) => {
      p.querySelectorAll(".completion-row").forEach((row) => row.remove());
    });

    // The signatures follow the legend at a fixed gap; any spare height goes
    // below them, so only the page number sits at the foot of the page.
    pageDivs.forEach((p) => {
      const pageNumber = p.querySelector(":scope > .footer-block .page-number");
      if (!pageNumber) return;
      const remaining = CONTENT_H_PX - p.scrollHeight;
      if (remaining > 0) {
        const spacer = iDoc.createElement("div");
        spacer.style.height = `${remaining}px`;
        pageNumber.parentNode.insertBefore(spacer, pageNumber);
      }
    });

    iframe.style.height = `${iDoc.body.scrollHeight}px`;
    await new Promise((r) => {
      setTimeout(r, 100);
    });

    const BORDER = "1px solid #000";
    const NONE = "none";
    const tables = [
      { sel: "#info-table", type: "box" },
      { sel: "#course-table", type: "box+header" },
      { sel: "#spi-table", type: "grid" },
      { sel: "#gp-table", type: "box+col" },
      { sel: "#abbr-table", type: "box+col" },
      { sel: "#ss-table", type: "box+col" },
      { sel: "#legend-table", type: "box+rows" },
    ];

    tables.forEach(({ sel, type }) => {
      const tbls = Array.from(iDoc.querySelectorAll(sel));
      tbls.forEach((tbl) => {
        const rows = Array.from(tbl.rows);
        const lastRowIdx = rows.length - 1;

        rows.forEach((row, rIdx) => {
          const isFirstRow = rIdx === 0;
          const isLastRow = rIdx === lastRowIdx;
          const cells = Array.from(row.cells);
          const lastColIdx = cells.length - 1;

          cells.forEach((cell, cIdx) => {
            const normStyle = (cell.getAttribute("style") || "").replace(
              /\s/g,
              "",
            );
            if (normStyle.includes("border:none")) {
              cell.style.border = "none";
              return;
            }
            const origHideLeft = normStyle.includes("border-left:none");
            const isFirstCol = cIdx === 0;
            const isLastCol = cIdx === lastColIdx;

            let bottomDivider = NONE;
            let leftDivider = NONE;
            if (type === "grid") {
              bottomDivider = isLastRow ? NONE : BORDER;
              leftDivider = isFirstCol || origHideLeft ? NONE : BORDER;
            } else if (type === "box+header") {
              bottomDivider = isFirstRow && !isLastRow ? BORDER : NONE;
            } else if (type === "box+rows") {
              bottomDivider = isLastRow ? NONE : BORDER;
            } else if (type === "box+col") {
              leftDivider = isFirstCol ? NONE : BORDER;
            }

            cell.style.borderTop = isFirstRow ? BORDER : NONE;
            cell.style.borderBottom = isLastRow ? BORDER : bottomDivider;
            cell.style.borderLeft = isFirstCol ? BORDER : leftDivider;
            cell.style.borderRight = isLastCol ? BORDER : NONE;
          });
        });
      });
    });

    const pageNodes = Array.from(iDoc.querySelectorAll(".gs-page"));
    const nodesToRender = pageNodes.length > 0 ? pageNodes : [iDoc.body];

    for (let i = 0; i < nodesToRender.length; i += 1) {
      const node = nodesToRender[i];
      // eslint-disable-next-line no-await-in-loop
      const canvas = await html2canvas(node, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        width: CONTENT_W_PX,
        windowWidth: CONTENT_W_PX,
      });
      const imgData = canvas.toDataURL("image/png");
      const imgH = (canvas.height / canvas.width) * CONTENT_W_MM;
      if (!firstPage) pdf.addPage();
      pdf.addImage(
        imgData,
        "PNG",
        PDF_MARGIN.left,
        PDF_MARGIN.top,
        CONTENT_W_MM,
        imgH,
      );
      firstPage = false;
    }
  } finally {
    if (document.body.contains(iframe)) document.body.removeChild(iframe);
  }

  pdf.save(filename);
}
