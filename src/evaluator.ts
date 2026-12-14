import type { MathJsonExpression } from '@cortex-js/compute-engine/math-json';
import { defaultSettings, type CalculatorSettings, type DisplayOptions } from './settings.ts';

/** Angle unit used for trigonometric and polar expressions. */
export type AngleUnit = CalculatorSettings['angleUnit'];

/** Exact or full-precision values available to the calculator. */
export type VariableValues = Readonly<Partial<Record<string, MathJsonExpression>>>;

/** Input and bindings for a calculation submitted to the worker. */
export type EvaluationRequest = { display?: DisplayOptions } & (({
  latex: string;
  angleUnit: AngleUnit;
  previousAnswer: MathJsonExpression;
  variables: VariableValues;
} & (
  { operation: 'evaluate' | 'symbolic' | 'solve' }
  | { operation: 'calculate'; finalAssignment?: { name: string; latex: string } }
  | { operation: 'solve-numeric'; guess: string }
)) | {
  operation: 'display' | 'decimal' | 'mixed' | 'factorize' | 'engineering';
  value: MathJsonExpression;
  angleUnit?: AngleUnit;
  exponent?: number;
  approximate?: boolean;
  exactPresentation?: string;
});

/** A reusable value and its default display form. */
export type Answer = {
  value: MathJsonExpression;
  latex: string;
  exactLatex: string;
  exponent?: number;
  approximate: boolean;
  exactPresentation?: string;
  canApproximate: boolean;
  canUseMixedFraction: boolean;
  canFactorize: boolean;
  canUseEngineering: boolean;
};

/** A calculation result, a request for variable values, or a displayable error. */
export type EvaluationResponse =
  | { kind: 'answer'; answer: Answer }
  | { kind: 'symbolic'; latex: string }
  | { kind: 'variables'; names: readonly string[] }
  | { kind: 'equation' }
  | { kind: 'solve-guess' }
  | { kind: 'invalid-variable' }
  | { kind: 'formatted'; latex: string; exponent?: number }
  | { kind: 'error'; message: string };

let worker: Worker | undefined;
let cancelPending: (() => void) | undefined;

/** Stop any pending calculation so obsolete work releases the worker. */
export function cancelEvaluation(): void {
  cancelPending?.();
}

/**
 * Run a calculation off the UI thread and enforce its deadline, including startup.
 * @param request Input to evaluate.
 * @param timeoutMs Deadline in milliseconds, or null to run until completion or cancellation.
 * @return The worker response or a displayable failure.
 */
export function evaluateExpression(
  request: EvaluationRequest, timeoutMs = defaultSettings.timeoutMs,
): Promise<EvaluationResponse> {
  const started = performance.now();
  cancelEvaluation();
  return new Promise(run);

  /**
   * Start one worker request and watch its deadline.
   * @param resolve Callback that delivers the request outcome.
   */
  function run(resolve: (response: EvaluationResponse) => void): void {
    let active: Worker;
    try {
      active = worker ??= new Worker(new URL('./compute-worker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve({ kind: 'error', message: 'Could not start the calculator' });
      return;
    }

    const timer = timeoutMs === null ? undefined
      : setTimeout(timeout, Math.max(timeoutMs - (performance.now() - started), 0));
    cancelPending = cancel;
    active.addEventListener('message', receive);
    active.addEventListener('error', fail);
    try {
      active.postMessage(request);
    } catch {
      fail();
    }

    /**
     * Release the listeners and resolve the active request.
     * @param response Outcome to deliver.
     * @param terminate Whether to stop the worker before it can handle another request.
     */
    function finish(response: EvaluationResponse, terminate = false): void {
      if (timer !== undefined) clearTimeout(timer);
      active.removeEventListener('message', receive);
      active.removeEventListener('error', fail);
      cancelPending = undefined;
      if (terminate) {
        active.terminate();
        worker = undefined;
      }
      resolve(response);
    }

    /** Terminate a worker that ran past the calculation deadline. */
    function timeout(): void {
      finish({ kind: 'error', message: 'Calculation timed out' }, true);
    }

    /** Stop a request superseded by an edit or a new calculation. */
    function cancel(): void {
      finish({ kind: 'error', message: 'Calculation canceled' }, true);
    }

    /** Replace a worker that could not complete its request. */
    function fail(): void {
      finish({ kind: 'error', message: 'Could not complete the calculation' }, true);
    }

    /**
     * Resolve a worker response that arrived within the deadline.
     * @param event Worker message carrying the result.
     */
    function receive(event: MessageEvent<EvaluationResponse>): void {
      if (timeoutMs !== null && performance.now() - started >= timeoutMs) timeout();
      else finish(event.data);
    }
  }
}
