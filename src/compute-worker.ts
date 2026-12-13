import { compute } from './compute';
import type { EvaluationRequest } from './evaluator';

self.addEventListener('message', handleRequest);

/**
 * Execute a calculator submission and return its serializable result.
 * @param event Message from the calculator UI.
 */
function handleRequest(event: MessageEvent<EvaluationRequest>): void {
  self.postMessage(compute(event.data));
}
