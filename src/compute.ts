import { ComputeEngine, isFunction, isNumber, type Expression } from '@cortex-js/compute-engine';
import type { MathJsonExpression } from '@cortex-js/compute-engine/math-json';
import type { EvaluationRequest, EvaluationResponse } from './evaluator.ts';

const displaySignificantDigits = 10;
const engine = new ComputeEngine({ latexOptions: { parseNumbers: 'rational' } });
const displayOperations = new Set(['Add', 'Subtract', 'Negate', 'Multiply', 'Divide',
  'Rational', 'Power', 'Root', 'Sqrt', 'Square', 'Complex']);
const displayConstants = new Set(['Pi', 'ExponentialE', 'ImaginaryUnit']);
const calculusOperations = ['Integrate', 'EvaluateAt', 'D', 'Derivative', 'Sum', 'Product', 'Limit'];

engine.latexSyntax?.addEntries?.([
  { kind: 'infix', latexTrigger: '\\angle', name: 'CalculatorPolar', precedence: 390, associativity: 'none' },
  { kind: 'function', latexTrigger: '\\operatorname{atan2}', parse: 'Arctan2' },
  { kind: 'function', latexTrigger: '\\operatorname{mod}', parse: 'CalculatorMod' },
  { kind: 'function', latexTrigger: '\\operatorname{rand}', parse: 'Random' },
  { kind: 'function', latexTrigger: '\\operatorname{randInt}', parse: 'CalculatorRandomInteger' },
]);
engine.declare('CalculatorPolar', { signature: '(real, real) -> number', evaluate: polar });
engine.declare('CalculatorMod', { signature: '(real, real) -> number', evaluate: modulo });
engine.declare('CalculatorRandomInteger', {
  signature: '(integer, integer) -> integer', pure: false, evaluate: randomInteger,
});

/**
 * Evaluate a magnitude and angle as a rectangular complex number.
 * @param operands Magnitude and angle in the active angle unit.
 * @return The corresponding rectangular value.
 */
function polar([magnitude, angle]: readonly Expression[]): Expression {
  const real = engine.expr(['Multiply', magnitude, ['Cos', angle]]).evaluate();
  const imaginary = engine.expr(['Multiply', magnitude, ['Sin', angle]]).evaluate();
  return engine.expr(['Add', real, ['Multiply', 'ImaginaryUnit', imaginary]]);
}

/**
 * Compute a remainder using the absolute value of the divisor.
 * @param operands Dividend and divisor.
 * @return A nonnegative remainder.
 */
function modulo([dividend, divisor]: readonly Expression[]): Expression {
  return engine.expr(['Mod', dividend, ['Abs', divisor]]).evaluate();
}

/**
 * Choose a uniformly distributed integer within two inclusive bounds.
 * @param operands Integer lower and upper bounds.
 * @return An exact integer, or NaN for reversed bounds.
 */
function randomInteger([lower, upper]: readonly Expression[]): Expression {
  const min = integerValue(lower);
  const range = integerValue(upper) - min;
  if (range < 0n) return engine.NaN;
  if (range === 0n) return lower;

  const bits = range.toString(2).length;
  const bytes = new Uint8Array(Math.ceil(bits / 8));
  const mask = (1n << BigInt(bits)) - 1n;
  let sample: bigint;
  do {
    sample = 0n;
    crypto.getRandomValues(bytes);
    for (const byte of bytes) sample = (sample << 8n) | BigInt(byte);
    sample &= mask;
  } while (sample > range);
  return engine.number(min + sample);
}

/**
 * Read an engine integer without converting it to floating point.
 * @param value A boxed exact integer.
 * @return The full integer value.
 */
function integerValue(value: Expression): bigint {
  const serialized = value.json;
  if (typeof serialized === 'object' && 'num' in serialized) {
    return engine.bignum(serialized.num).toBigInt();
  }
  return BigInt(value.re);
}

/**
 * Identify closed numerical forms suitable for direct display.
 * @param value Serialized expression.
 * @return Whether it contains only numeric literals, supported constants, and arithmetic.
 */
function isDisplayNumber(value: MathJsonExpression): boolean {
  if (typeof value === 'string') return displayConstants.has(value);
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' && displayOperations.has(value[0]) &&
      value.slice(1).every(isDisplayNumber);
  }
  return 'num' in value;
}

/**
 * Evaluate a calculator expression in a scope containing only its current bindings.
 * @param request Submitted expression, angle unit, and answer bindings.
 * @return Exact or approximate answer, unresolved variables, or an error.
 */
export function compute(request: EvaluationRequest): EvaluationResponse {
  if ('value' in request) return formatAnswer(request);
  engine.angularUnit = request.angleUnit;
  engine.pushScope();
  try {
    const bindings = { ...request.variables, Ans: request.previousAnswer };
    for (const [name, value] of Object.entries(bindings)) {
      if (value !== undefined) engine.assign(name, engine.expr(value));
    }

    const response = evaluate(request.latex, request.operation === 'symbolic');
    if (request.operation !== 'calculate') return response;
    if (response.kind !== 'answer') return { kind: 'invalid-variable' };
    if (!request.finalAssignment) return response;
    engine.assign(request.finalAssignment.name, engine.expr(response.answer.value));
    return evaluate(request.finalAssignment.latex, false);
  } catch {
    return { kind: 'error', message: 'Could not complete the calculation' };
  } finally {
    engine.popScope();
  }
}

/**
 * Evaluate within the active expression scope.
 * @param latex Expression to evaluate.
 * @param symbolic Whether unresolved variables may remain in the result.
 * @return Numeric or symbolic result, missing variables, or an error.
 */
function evaluate(latex: string, symbolic: boolean): EvaluationResponse {
  if (!latex || latex.includes('\\placeholder')) {
    return { kind: 'error', message: 'Incomplete expression' };
  }

  // MathLive can preserve an upright-font wrapper inside the operator name.
  const unstyled = latex.replace(/\\operatorname(\*?)\{\\(?:mathrm|mathsf)\{([a-z][a-z0-9]*)\}\}/gi,
    '\\operatorname$1{$2}');
  const expression = engine.parse(unstyled, { speculative: true });
  if (!expression.isValid) return { kind: 'error', message: 'Invalid expression' };
  if (!symbolic && expression.freeVariables.length > 0) {
    return { kind: 'variables', names: expression.freeVariables };
  }

  let exact = expression.evaluate();
  if (symbolic || (expression.has(calculusOperations) && !isDisplayNumber(exact.json))) {
    exact = exact.simplify();
  }
  if (!exact.isValid) return { kind: 'error', message: 'Math error' };
  if (symbolic && exact.freeVariables.length > 0) {
    return { kind: 'symbolic', latex: exact.toLatex({ digitGroupSeparator: '', digits: 'max' }) };
  }
  const useExact = exact.isNumber === true && isDisplayNumber(exact.json);
  const evaluated = useExact ? exact : exact.N();
  const estimated = isFunction(evaluated, 'Measurement');
  const value = estimated ? evaluated.op1 : evaluated;
  if (!value.isValid || !value.isNumber || value.isFinite !== true || !isDisplayNumber(value.json)) {
    return { kind: 'error', message: 'Math error' };
  }

  const approximation = estimated || (!useExact && expression.has('Integrate'));
  const exactDisplay = useExact && (!isNumber(value) || value.isExact);
  const serialized = value.json;
  const integer = exactDisplay && value.isInteger === true;
  const wholeComplex = Array.isArray(serialized) && serialized[0] === 'Complex' &&
    engine.expr(serialized[1]).isInteger === true && engine.expr(serialized[2]).isInteger === true;
  const formatted = value.toLatex({
    digitGroupSeparator: '',
    digits: exactDisplay ? 'max' : { significant: displaySignificantDigits },
  });
  const display = approximation ? `\\approx ${formatted}` : formatted;
  return { kind: 'answer', answer: {
    value: serialized, latex: display,
    canApproximate: exactDisplay && !integer && !wholeComplex,
    canFactorize: integer && (value.re > 1 || value.re < -1),
    canUseEngineering: value.type.matches('real'),
  } };
}

/**
 * Format an existing numeric answer without altering its stored value.
 * @param request Display operation and original answer value.
 * @return Formatted LaTeX or an error when the operation does not apply.
 */
function formatAnswer(request: Extract<EvaluationRequest, { value: MathJsonExpression }>): EvaluationResponse {
  try {
    const value = engine.expr(request.value);
    if (request.operation === 'factorize') return factorize(value);

    const numeric = value.N();
    if (!numeric.isNumber || numeric.isFinite !== true) return { kind: 'error', message: 'Math error' };
    if (request.operation === 'decimal') {
      return { kind: 'formatted', latex: numeric.toLatex({
        digitGroupSeparator: '', digits: { significant: displaySignificantDigits },
      }) };
    }
    if (!numeric.type.matches('real')) return { kind: 'error', message: 'Engineering notation needs a real answer' };

    const serialized = numeric.json;
    const decimal = (typeof serialized === 'object' && 'num' in serialized
      ? engine.bignum(serialized.num) : engine.bignum(numeric.re)).toPrecision(displaySignificantDigits);
    const digits = decimal.significand.toString().replace('-', '').length;
    const standardExponent = decimal.isZero() ? 0 : 3 * Math.floor((decimal.exponent + digits - 1) / 3);
    const exponent = (request.exponent ?? standardExponent) + (request.exponentShift ?? 0);
    const coefficient = engine.bignum(`${decimal.significand}e${decimal.exponent - exponent}`);
    const latex = `${coefficient.toFixed(Math.max(0, -coefficient.exponent))}\\times 10^{${exponent}}`;
    return { kind: 'formatted', latex, exponent };
  } catch {
    return { kind: 'error', message: 'Could not format the answer' };
  }
}

/**
 * Write an integer as a product of prime powers with its sign retained.
 * @param value Original integer answer.
 * @return Prime factorization or a displayable error.
 */
function factorize(value: Expression): EvaluationResponse {
  if (value.isInteger !== true || (!isNumber(value) || !value.isExact)) {
    return { kind: 'error', message: 'Factorization needs an exact integer' };
  }
  const integer = integerValue(value);
  const magnitude = integer < 0n ? -integer : integer;
  if (magnitude <= 1n) return { kind: 'error', message: 'Factorization needs an integer greater than 1 in magnitude' };

  const factors = engine.expr(['PrimeFactors', engine.number(magnitude)]).evaluate();
  if (!isFunction(factors, 'List') || !factors.isValid || factors.ops.length === 0) {
    return { kind: 'error', message: 'Could not factor the answer' };
  }
  const terms = integer < 0n ? ['-1'] : [];
  let remainder = magnitude;
  for (const factor of factors.ops) {
    const divisor = integerValue(factor);
    if (divisor <= 1n) return { kind: 'error', message: 'Could not factor the answer' };
    let count = 0;
    while (remainder % divisor === 0n) {
      remainder /= divisor;
      count++;
    }
    const prime = factor.toLatex({ digitGroupSeparator: '', digits: 'max' });
    if (count > 0) terms.push(count === 1 ? prime : `${prime}^{${count}}`);
  }
  if (remainder !== 1n) return { kind: 'error', message: 'Could not factor the answer' };
  return { kind: 'formatted', latex: terms.join('\\times ') };
}
