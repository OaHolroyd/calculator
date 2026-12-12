/** Angle unit used for trigonometric and polar expressions. */
export type AngleUnit = 'rad' | 'deg';

/** Unstyled LaTeX expression and calculator state at the time of submission. */
export type EvaluationRequest = {
  latex: string;
  angleUnit: AngleUnit;
  previousAnswer: number;
};

/**
 * Return the placeholder value for an expression submitted for evaluation.
 * @param _request Expression and settings reserved for the real evaluator.
 * @return The fixed result of 42.
 */
export function evaluateExpression(_request: EvaluationRequest): number {
  return 42;
}
