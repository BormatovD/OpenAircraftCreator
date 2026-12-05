import ExportWorker from "./worker.ts?worker";
import type { ExportMessage, ExportReply, ReportFormat } from "./worker.ts";
import type { ReportSnapshotV1 } from "./snapshot.ts";

const MIME: Record<ReportFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

async function exportBytes(snapshot: ReportSnapshotV1, format: ReportFormat): Promise<ArrayBuffer> {
  const worker = new ExportWorker();
  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<ExportReply>) => {
        if ("bytes" in data) resolve(data.bytes);
        else reject(new Error(data.error));
      };
      worker.onerror = (error) => reject(new Error(error.message));
      worker.onmessageerror = () => reject(new Error("Не удалось прочитать файл из обработчика экспорта."));
      worker.postMessage({ snapshot, format } satisfies ExportMessage);
    });
  } finally {
    worker.terminate();
  }
}

export function setupReportExport(capture: () => Promise<ReportSnapshotV1>): void {
  const open = document.querySelector<HTMLButtonElement>("#report-open")!;
  const dialog = document.querySelector<HTMLDialogElement>("#report-dialog")!;
  const context = dialog.querySelector<HTMLElement>("#report-context")!;
  const status = dialog.querySelector<HTMLElement>("#report-status")!;
  const download = dialog.querySelector<HTMLAnchorElement>("#report-download")!;
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>("[data-report-format]")];
  let snapshot: ReportSnapshotV1 | undefined;
  let attempt = 0;

  const resetDownload = () => {
    const previousUrl = download.getAttribute("href");
    if (previousUrl) window.setTimeout(() => URL.revokeObjectURL(previousUrl), 30_000);
    download.removeAttribute("href");
    download.hidden = true;
  };

  open.addEventListener("click", async () => {
    const opening = ++attempt;
    snapshot = undefined;
    context.textContent = "";
    status.textContent = "Подготавливаем снимок расчёта…";
    buttons.forEach((button) => { button.disabled = true; });
    dialog.showModal();
    try {
      const captured = await capture();
      if (opening !== attempt || !dialog.open) return;
      snapshot = captured;
      context.textContent = `${captured.aircraftLabel} · снимок ${captured.id}`;
      status.textContent = "";
      buttons.forEach((button) => { button.disabled = false; });
    } catch (error) {
      console.error("Ошибка подготовки снимка расчёта", error);
      if (opening === attempt && dialog.open) status.textContent = "Не удалось получить расчёт. Закройте окно и повторите изменение.";
    }
  });
  dialog.addEventListener("close", () => {
    attempt++;
    resetDownload();
  });

  for (const button of buttons) button.addEventListener("click", async () => {
    const format = button.dataset.reportFormat as ReportFormat;
    const captured = snapshot;
    if (!captured) return;
    const currentAttempt = ++attempt;
    resetDownload();
    buttons.forEach((item) => { item.disabled = true; });
    status.textContent = `Готовим ${format === "pdf" ? "отчёт PDF" : "ТЗ DOCX"}…`;
    try {
      const bytes = await exportBytes(captured, format);
      if (currentAttempt !== attempt || !dialog.open) return;
      download.href = URL.createObjectURL(new Blob([bytes], { type: MIME[format] }));
      const name = `${captured.aircraftId}-${captured.id.slice(0, 8)}-${format === "pdf" ? "report" : "tz"}.${format}`;
      download.download = name;
      download.textContent = `Скачать ${format.toUpperCase()} повторно`;
      download.hidden = false;
      status.textContent = "Файл готов.";
      download.click();
    } catch (error) {
      console.error("Ошибка экспорта расчёта", error);
      if (currentAttempt === attempt && dialog.open) status.textContent = "Не удалось подготовить файл. Повторите экспорт.";
    } finally {
      if (currentAttempt === attempt && dialog.open) buttons.forEach((item) => { item.disabled = false; });
    }
  });
}
