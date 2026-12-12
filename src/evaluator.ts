import type { ComputeEngine } from '@cortex-js/compute-engine';

/** Angle unit used for trigonometric and polar expressions. */
export type AngleUnit = 'rad' | 'deg';

/** Operations that take the current expression as input. */
export type ExpressionOperation = 'evaluate' | 'calc' | 'eval';

/** Numeric values available for free symbols in an expression. */
export type VariableValues = Readonly<Partial<Record<string, number>>>;

/** Expression operation with its calculator state, or prime factorization of an answer. */
export type EvaluationRequest = {
  operation: ExpressionOperation;
  latex: string;
  angleUnit: AngleUnit;
  previousAnswer: number;
  variables: VariableValues;
} | {
  operation: 'factorize';
  answer: number;
};

let engine: ComputeEngine | undefined;
let engineLoad: Promise<ComputeEngine> | undefined;

/**
 * Load the parser on the first evaluation request.
 * @return The calculator's Compute Engine instance.
 */
function loadEngine(): Promise<ComputeEngine> {
  if (engine) return Promise.resolve(engine);
  engineLoad ??= import('@cortex-js/compute-engine').then(createEngine);
  return engineLoad;
}

/**
 * Initialize the parser once its module is available.
 * @param module Loaded Compute Engine module.
 * @return The engine shared by later CALC prompts.
 */
function createEngine(module: typeof import('@cortex-js/compute-engine')): ComputeEngine {
  engine = new module.ComputeEngine();
  return engine;
}

/**
 * Find free symbols that need a value before numeric evaluation.
 * @param latex Expression coming from the calculator's editor.
 * @param variables Stored calculator variables.
 * @return Names of free symbols with no stored value.
 */
export async function unresolvedVariables(latex: string, variables: VariableValues): Promise<readonly string[]> {
  const parser = await loadEngine();
  const expression = parser.parse(latex, { speculative: true });
  if (!expression.isValid) return [];
  return expression.freeVariables.filter((name) => name !== 'Ans' && !Object.hasOwn(variables, name));
}

/**
 * Read a finite, real value entered in a CALC prompt.
 * @param latex LaTeX entered for the current variable.
 * @param variables Stored or already entered variable values.
 * @param previousAnswer Value of Ans when CALC started.
 * @return The entered number, or undefined if it cannot be resolved to one.
 */
export function parseVariableValue(latex: string, variables: VariableValues, previousAnswer: number): number | undefined {
  if (!engine) return undefined;
  const expression = engine.parse(latex, { speculative: true });
  if (!expression.isValid) return undefined;
  const values = { ...variables, Ans: previousAnswer };
  if (expression.freeVariables.some((name) => !Object.hasOwn(values, name))) return undefined;
  const value = expression.subs(values).N();
  if (value.isNumber && value.im === 0 && Number.isFinite(value.re)) return value.re;
  return undefined;
}

/**
 * Return the placeholder value for a calculation action.
 * @param _request Expression or answer reserved for the real evaluator.
 * @return The fixed result of 42.
 */
export function evaluateExpression(_request: EvaluationRequest): number {
  return 42;
}
