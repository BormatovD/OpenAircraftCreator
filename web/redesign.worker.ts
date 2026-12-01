/// <reference lib="webworker" />
import { evaluateEvolutionComparison } from "./evolutionCalculation.ts";
import {
  evaluateRedesignRequest, type EvolutionComparisonProgress, type EvolutionComparisonRequest,
  type EvolutionComparisonResponse, type RedesignRequest, type RedesignResponse,
} from "./redesignWorkerProtocol.ts";

const worker = self as unknown as DedicatedWorkerGlobalScope;

worker.onmessage = ({ data }: MessageEvent<RedesignRequest | EvolutionComparisonRequest>) => {
  if ("kind" in data) {
    try {
      const results = evaluateEvolutionComparison(data.cases, data.mission, (completed, total) => {
        const progress: EvolutionComparisonProgress = { kind: "evolution-progress", id: data.id, completed, total };
        worker.postMessage(progress);
      });
      const response: EvolutionComparisonResponse = { kind: data.kind, id: data.id, results };
      worker.postMessage(response);
    } catch (error) {
      const response: EvolutionComparisonResponse = {
        kind: data.kind, id: data.id, error: error instanceof Error ? error.message : String(error),
      };
      worker.postMessage(response);
    }
    return;
  }
  try {
    const response: RedesignResponse = { id: data.id, result: evaluateRedesignRequest(data) };
    worker.postMessage(response);
  } catch (error) {
    const response: RedesignResponse = { id: data.id, error: error instanceof Error ? error.message : String(error) };
    worker.postMessage(response);
  }
};
