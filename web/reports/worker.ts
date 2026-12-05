import { buildDocx } from "./docx.ts";
import { reportDocument } from "./document.ts";
import regular from "./fonts/ReportSans-Regular.ttf?inline";
import bold from "./fonts/ReportSans-Semibold.ttf?inline";
import { buildPdf } from "./pdf.ts";
import type { ReportSnapshotV1 } from "./snapshot.ts";

export type ReportFormat = "pdf" | "docx";
export type ExportMessage = { snapshot: ReportSnapshotV1; format: ReportFormat };
export type ExportReply = { bytes: ArrayBuffer } | { error: string };

self.onmessage = async ({ data }: MessageEvent<ExportMessage>) => {
  try {
    const report = reportDocument(data.snapshot, data.format);
    const bytes = data.format === "pdf"
      ? buildPdf(report, { regular: regular.split(",")[1], bold: bold.split(",")[1] })
      : await buildDocx(report);
    self.postMessage({ bytes } satisfies ExportReply, { transfer: [bytes] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies ExportReply);
  }
};
