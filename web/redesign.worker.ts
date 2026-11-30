/// <reference lib="webworker" />
import { evaluateRedesignRequest, type RedesignRequest, type RedesignResponse } from "./redesignWorkerProtocol.ts";

const worker = self as unknown as DedicatedWorkerGlobalScope;

worker.onmessage = ({ data }: MessageEvent<RedesignRequest>) => {
  try {
    const response: RedesignResponse = { id: data.id, result: evaluateRedesignRequest(data) };
    worker.postMessage(response);
  } catch (error) {
    const response: RedesignResponse = { id: data.id, error: error instanceof Error ? error.message : String(error) };
    worker.postMessage(response);
  }
};
