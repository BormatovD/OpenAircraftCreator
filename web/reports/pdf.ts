import { jsPDF } from "jspdf";
import type { ReportDocument } from "./document.ts";

const ink = "#172b40";
const muted = "#50647a";
const rule = "#d2dce6";
const headerFill = "#e6eef6";
const stripe = "#f4f7fa";
const margin = 17;
const bodyTop = 26;
const bodyBottom = 274;
const cellPaddingX = 2.6;
const cellPaddingY = 1.65;
const cellFontSize = 9;
const cellLineHeight = 4.1;

export function buildPdf(document: ReportDocument, fonts: { regular: string; bold: string }): ArrayBuffer {
  const pdf = new jsPDF({ format: "a4", orientation: "portrait", unit: "mm", compress: true, putOnlyUsedFonts: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const bodyWidth = pageWidth - margin * 2;
  let cursor = bodyTop;

  pdf.addFileToVFS("report-regular.ttf", fonts.regular);
  pdf.addFileToVFS("report-bold.ttf", fonts.bold);
  pdf.addFont("report-regular.ttf", "Report", "normal");
  pdf.addFont("report-bold.ttf", "Report", "bold");
  pdf.setProperties({
    title: document.title,
    subject: document.subtitle,
    keywords: document.id,
    creator: "OpenAircraftCreator",
  });
  const date = new Date(document.createdAt);
  if (!Number.isNaN(date.getTime())) pdf.setCreationDate(date);

  function style(size: number, bold = false, color = ink) {
    pdf.setFont("Report", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(color);
  }

  function pageBreak() {
    pdf.addPage();
    cursor = bodyTop;
  }

  function reserve(height: number) {
    if (cursor + height > bodyBottom && cursor > bodyTop) pageBreak();
  }

  function wrap(value: string, width: number): string[] {
    return pdf.splitTextToSize(value, width);
  }

  function textBlock(
    value: string,
    size: number,
    lineHeight: number,
    bold = false,
    color = ink,
    startSection?: (firstBlockHeight: number) => void,
  ) {
    style(size, bold, color);
    const lines = wrap(value, bodyWidth);
    const leadingHeight = (lines.length <= 5 ? lines.length : 2) * lineHeight;
    startSection?.(leadingHeight);
    reserve(leadingHeight);
    style(size, bold, color);
    for (const line of lines) {
      reserve(lineHeight);
      pdf.text(line, margin, cursor + lineHeight * 0.79);
      cursor += lineHeight;
    }
  }

  function tableWidths(columns: readonly string[], rows: readonly (readonly string[])[]): number[] {
    const equalWidth = bodyWidth / columns.length;
    const desired = columns.map(() => 0);
    const minimums = columns.map(() => Math.min(21, equalWidth));
    const measureCell = (value: string, index: number) => {
      for (const line of value.split(/\r?\n/)) {
        desired[index] = Math.max(desired[index], pdf.getTextWidth(line) + 2 * cellPaddingX);
        for (const word of line.split(/\s+/)) {
          const wordWidth = pdf.getTextWidth(word) + 2 * cellPaddingX;
          minimums[index] = Math.max(minimums[index], Math.min(equalWidth, wordWidth));
        }
      }
    };

    style(cellFontSize, true);
    columns.forEach(measureCell);
    style(cellFontSize);
    for (const row of rows) {
      for (let index = 0; index < columns.length; index++) {
        measureCell(row[index] ?? "", index);
      }
    }

    const remaining = bodyWidth - minimums.reduce((sum, width) => sum + width, 0);
    const weights = desired.map((width, index) => Math.max(4, Math.min(95, width) - minimums[index]));
    const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
    return weights.map((weight, index) => minimums[index] + weight / weightSum * remaining);
  }

  function wrapCells(values: readonly string[], widths: readonly number[], bold: boolean): string[][] {
    style(cellFontSize, bold);
    return widths.map((width, index) => wrap(values[index] ?? "", width - 2 * cellPaddingX));
  }

  function drawRow(cells: readonly string[][], widths: readonly number[], height: number, bold: boolean, fill: string) {
    pdf.setDrawColor(rule);
    pdf.setFillColor(fill);
    pdf.setLineWidth(0.15);
    pdf.rect(margin, cursor, bodyWidth, height, "FD");
    style(cellFontSize, bold);
    let x = margin;
    for (const [index, cell] of cells.entries()) {
      if (index > 0) pdf.line(x, cursor, x, cursor + height);
      cell.forEach((line, lineIndex) => {
        pdf.text(line, x + cellPaddingX, cursor + cellPaddingY + cellLineHeight * (lineIndex + 0.77));
      });
      x += widths[index];
    }
    cursor += height;
  }

  function table(
    columns: readonly string[],
    rows: readonly (readonly string[])[],
    startSection: (firstBlockHeight: number) => void,
  ) {
    if (columns.length === 0) return;

    const widths = tableWidths(columns, rows);
    const header = wrapCells(columns, widths, true);
    const heightForLines = (lines: number) => lines * cellLineHeight + 2 * cellPaddingY;
    const headerHeight = heightForLines(Math.max(...header.map((cell) => cell.length)));
    const pageRowHeight = bodyBottom - bodyTop - headerHeight;
    const minRowHeight = heightForLines(1);
    const drawHeader = () => drawRow(header, widths, headerHeight, true, headerFill);

    if (pageRowHeight < minRowHeight) throw new RangeError("PDF table headings exceed page height");

    const wrappedRows = rows.map((row) => wrapCells(row, widths, false));
    const firstRowLines = wrappedRows.length > 0 ? Math.max(...wrappedRows[0].map((cell) => cell.length)) : 0;
    const firstRowHeight = firstRowLines > 0 ? heightForLines(firstRowLines) : 0;
    const leadingHeight = headerHeight + (firstRowHeight <= pageRowHeight ? firstRowHeight : minRowHeight);
    startSection(leadingHeight);
    reserve(leadingHeight);
    drawHeader();

    for (const [index, cells] of wrappedRows.entries()) {
      const fill = index % 2 === 0 ? "#ffffff" : stripe;
      const lines = Math.max(...cells.map((cell) => cell.length));
      const rowHeight = heightForLines(lines);

      if (rowHeight <= pageRowHeight) {
        if (cursor + rowHeight > bodyBottom) {
          pageBreak();
          drawHeader();
        }
        drawRow(cells, widths, rowHeight, false, fill);
        continue;
      }

      // A single cell can contain more text than fits on an entire page.
      let offset = 0;
      while (offset < lines) {
        if (cursor + minRowHeight > bodyBottom) {
          pageBreak();
          drawHeader();
        }
        const availableLines = Math.floor((bodyBottom - cursor - 2 * cellPaddingY) / cellLineHeight);
        const count = Math.max(1, Math.min(lines - offset, availableLines));
        drawRow(cells.map((cell) => cell.slice(offset, offset + count)), widths, heightForLines(count), false, fill);
        offset += count;
      }
    }
    cursor += 5;
  }

  textBlock(document.title, 24, 10.4, true);
  if (document.subtitle) {
    cursor += 1.5;
    textBlock(document.subtitle, 12, 5.7, false, muted);
  }
  cursor += 9;

  for (const section of document.sections) {
    style(14, true);
    const headingHeight = wrap(section.title, bodyWidth).length * 6.4 + 2.2;
    let started = false;
    const startSection = (firstBlockHeight: number) => {
      if (started) return;
      reserve(headingHeight + firstBlockHeight);
      textBlock(section.title, 14, 6.4, true);
      cursor += 2.2;
      started = true;
    };

    for (const block of section.blocks) {
      if (block.kind === "table") {
        table(block.columns, block.rows, startSection);
      } else {
        textBlock(block.text, 10.5, 5, false, ink, startSection);
        cursor += 4;
      }
    }
    startSection(0);
    cursor += 3;
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page);
    pdf.setDrawColor(rule);
    pdf.setLineWidth(0.24);
    pdf.line(margin, 18, pageWidth - margin, 18);
    pdf.line(margin, 281, pageWidth - margin, 281);
    style(9, true, muted);
    pdf.text("OpenAircraftCreator", margin, 13.5);
    style(9, false, muted);
    pdf.text(`Страница ${page} из ${pageCount}`, pageWidth - margin, 287, { align: "right" });
  }

  return pdf.output("arraybuffer");
}
