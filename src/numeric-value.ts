import type { MathJsonExpression } from '@cortex-js/compute-engine/math-json';

const displayOperations = new Set(['Add', 'Subtract', 'Negate', 'Multiply', 'Divide',
  'Rational', 'Power', 'Root', 'Sqrt', 'Square', 'Complex']);
const displayConstants = new Set(['Pi', 'ExponentialE', 'ImaginaryUnit']);

/**
 * Identify closed numerical forms produced by calculator evaluations.
 * @param value Serialized expression to check.
 * @return Whether it consists of supported numbers, constants, and arithmetic.
 */
export function isDisplayNumber(value: unknown): value is MathJsonExpression {
  if (typeof value === 'string') return displayConstants.has(value);
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) {
    const [operation, ...operands] = value;
    return displayOperations.has(operation) && operands.length > 0 && operands.every(isDisplayNumber);
  }
  return typeof value === 'object' && value !== null && 'num' in value && typeof value.num === 'string' &&
    /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:\(\d+\))?(?:e[+-]?\d+)?$/i.test(value.num);
}
