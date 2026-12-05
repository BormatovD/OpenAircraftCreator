import {
  AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph,
  ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType,
} from "docx";
import type { ReportBlock, ReportDocument } from "./document.ts";

const pageWidth = 11906;
const pageHeight = 16838;
const sideMargin = 1134;
const contentWidth = pageWidth - 2 * sideMargin;

function textRuns(text: string): TextRun[] {
  return text.split(/\r\n|\r|\n/).map((line, i) => new TextRun({ text: line, break: i ? 1 : undefined }));
}

function columnWidths(columns: readonly string[], rows: readonly (readonly string[])[]): number[] {
  const weights = columns.map((name, index) => {
    const typicalLength = rows.reduce((total, row) => total + Math.min(row[index]?.length ?? 0, 80), 0)
      / Math.max(1, rows.length);
    return Math.sqrt(Math.max(10, Math.min(80, name.length), typicalLength));
  });
  const maximumMinimum = Math.floor(contentWidth / columns.length);
  const minimums = columns.map((name, index) => {
    const text = [name, ...rows.map(row => row[index] ?? "")].join(" ");
    const longestWord = text.split(/\s+/u).reduce((max, word) => Math.max(max, word.length), 0);
    // Estimate a 10 pt word with cell padding. Long values can still wrap.
    return Math.min(maximumMinimum, 200 + 120 * longestWord);
  });
  const available = contentWidth - minimums.reduce((sum, width) => sum + width, 0);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const extra = weights.map((weight, i) => Math.max(1, contentWidth * weight / totalWeight - minimums[i]));
  const totalExtra = extra.reduce((sum, weight) => sum + weight, 0);
  const widths = minimums.map((width, i) => width + Math.floor(available * extra[i] / totalExtra));
  widths[widths.length - 1] += contentWidth - widths.reduce((sum, width) => sum + width, 0);
  return widths;
}

function makeTable(columns: readonly string[], rows: readonly (readonly string[])[]): Table {
  const widths = columnWidths(columns, rows);
  const border = { style: BorderStyle.SINGLE, size: 4, color: "D9D9D9" };
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: contentWidth, type: WidthType.DXA },
    columnWidths: widths,
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    rows: [columns, ...rows].map((row, index) => new TableRow({
      tableHeader: index === 0,
      cantSplit: index === 0 || row.every(cell => cell.length <= 160),
      children: widths.map((width, column) => new TableCell({
        width: { size: width, type: WidthType.DXA },
        verticalAlign: VerticalAlign.CENTER,
        shading: { type: ShadingType.CLEAR, fill: index === 0 ? "E5EDF5" : "FFFFFF" },
        children: [new Paragraph({
          style: index === 0 ? "ReportTableHeader" : "ReportTableBody",
          children: textRuns(row[column] ?? ""),
        })],
      })),
    })),
  });
}

function renderBlock(block: ReportBlock): (Paragraph | Table)[] {
  if (block.kind === "paragraph") return [new Paragraph({ children: textRuns(block.text) })];
  if (block.columns.length === 0) return [];
  return [
    makeTable(block.columns, block.rows),
    new Paragraph({ spacing: { before: 0, after: 0, line: 100, lineRule: "exact" } }),
  ];
}

export function buildDocx(report: ReportDocument): Promise<ArrayBuffer> {
  const word = new Document({
    title: report.title,
    subject: report.subtitle,
    creator: "OpenAircraftCreator",
    styles: {
      default: {
        document: {
          run: { font: "Arial", color: "000000", size: 22 },
          paragraph: { spacing: { after: 140, line: 280 } },
        },
        title: {
          run: { font: "Arial", color: "000000", size: 40, bold: true },
          paragraph: { spacing: { before: 0, after: 160, line: 265 }, keepNext: true, keepLines: true },
        },
        heading1: {
          run: { font: "Arial", color: "000000", size: 28, bold: true },
          paragraph: { spacing: { before: 240, after: 110 }, keepNext: true, keepLines: true, outlineLevel: 0 },
        },
      },
      paragraphStyles: [
        {
          id: "ReportSubtitle",
          name: "Report Subtitle",
          basedOn: "Normal",
          run: { color: "000000", size: 24 },
          paragraph: { keepNext: true, keepLines: true, spacing: { after: 240 } },
        },
        {
          id: "ReportTableBody",
          name: "Report Table Body",
          basedOn: "Normal",
          run: { size: 20 },
          paragraph: { spacing: { before: 0, after: 0, line: 255 } },
        },
        {
          id: "ReportTableHeader",
          name: "Report Table Header",
          basedOn: "ReportTableBody",
          run: { color: "000000", bold: true },
        },
      ],
    },
    sections: [{
      properties: {
        page: {
          size: { width: pageWidth, height: pageHeight },
          margin: { top: 1134, bottom: 1134, left: sideMargin, right: sideMargin, footer: 567 },
        },
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 0 },
            children: [new TextRun({ size: 18, color: "475569", children: [PageNumber.CURRENT] })],
          })],
        }),
      },
      children: [
        new Paragraph({ heading: HeadingLevel.TITLE, children: textRuns(report.title) }),
        ...(report.subtitle
          ? [new Paragraph({ style: "ReportSubtitle", children: textRuns(report.subtitle) })]
          : []),
        ...report.sections.flatMap(section => [
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: textRuns(section.title) }),
          ...section.blocks.flatMap(renderBlock),
        ]),
      ],
    }],
  });
  return Packer.toArrayBuffer(word);
}
