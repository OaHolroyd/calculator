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
  engine.angularUnit = request.angleUnit;
  engine.pushScope();
  try {
    const bindings = { ...request.variables, Ans: request.previousAnswer };
    for (const [name, value] of Object.entries(bindings)) {
      if (value !== undefined) engine.assign(name, engine.expr(value));
    }

    if (!request.latex || request.latex.includes('\\placeholder')) {
      return { kind: 'error', message: 'Incomplete expression' };
    }

    const expression = engine.parse(request.latex, { speculative: true });
    if (!expression.isValid) return { kind: 'error', message: 'Invalid expression' };
    if (expression.freeVariables.length > 0) {
      return { kind: 'variables', names: expression.freeVariables };
    }

    let exact = expression.evaluate();
    if (expression.has(calculusOperations) && !isDisplayNumber(exact.json)) {
      exact = exact.simplify();
    }
    const useExact = exact.isNumber && isDisplayNumber(exact.json);
    const evaluated = useExact ? exact : exact.N();
    const estimated = isFunction(evaluated, 'Measurement');
    const value = estimated ? evaluated.op1 : evaluated;
    if (!value.isValid || !value.isNumber || value.isFinite !== true || !isDisplayNumber(value.json)) {
      return { kind: 'error', message: 'Math error' };
    }

    const approximation = estimated || (!useExact && expression.has('Integrate'));
    const formatted = value.toLatex({
      digitGroupSeparator: '',
      digits: useExact && (!isNumber(value) || value.isExact)
        ? 'max' : { significant: displaySignificantDigits },
    });
    const latex = approximation ? `\\approx ${formatted}` : formatted;
    return { kind: 'answer', answer: { value: value.json, latex } };
  } catch {
    return { kind: 'error', message: 'Could not complete the calculation' };
  } finally {
    engine.popScope();
  }
}
