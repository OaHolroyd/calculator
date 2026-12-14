import { ComputeEngine, isFunction, isNumber, isSymbol, type Expression, type FunctionInterface } from '@cortex-js/compute-engine';
import type { MathJsonExpression } from '@cortex-js/compute-engine/math-json';
import type { EvaluationRequest, EvaluationResponse } from './evaluator.ts';
import { isDisplayNumber } from './numeric-value.ts';
import { findRealRoot } from './real-root.ts';
import { scientificConstants } from './scientific-constants.ts';
import { defaultSettings, type DisplayOptions } from './settings.ts';

const engine = new ComputeEngine({ latexOptions: { parseNumbers: 'rational' } });
const calculusOperations = ['Integrate', 'EvaluateAt', 'D', 'Derivative', 'Sum', 'Product', 'Limit'];
const thousandsSeparator = '{,}';
const answerDigitGroupSeparator: [string, string] = [thousandsSeparator, ''];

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
for (const { latex, binding } of scientificConstants) {
  if (!binding) continue;
  const { name, value, latexAliases = [] } = binding;
  engine.latexSyntax?.addEntries?.([{ kind: 'symbol', latexTrigger: latex, name, parse: name }]);
  for (const trigger of latexAliases) {
    engine.latexSyntax?.addEntries?.([{ kind: 'symbol', latexTrigger: trigger, parse: name }]);
  }
  engine.declare(name, {
    type: 'real', isConstant: true, value: typeof value === 'string' ? engine.parse(value) : engine.number(value),
  });
}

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
 * Evaluate a calculator expression in a scope containing only its current bindings.
 * @param request Submitted expression, angle unit, and answer bindings.
 * @return Exact or approximate answer, unresolved variables, or an error.
 */
export function compute(request: EvaluationRequest): EvaluationResponse {
  engine.angularUnit = request.angleUnit ?? defaultSettings.angleUnit;
  if ('value' in request) return formatAnswer(request);
  const display = request.display ?? defaultSettings;
  engine.pushScope();
  try {
    const bindings = { ...request.variables, Ans: request.previousAnswer };
    for (const [name, value] of Object.entries(bindings)) {
      if (value !== undefined) engine.assign(name, engine.expr(value));
    }

    const guess = request.operation === 'solve-numeric' ? request.guess : undefined;
    const response = evaluate(request.latex, request.operation, display, guess);
    if (request.operation !== 'calculate') return response;
    if (response.kind !== 'answer') return { kind: 'invalid-variable' };
    if (!request.finalAssignment) return response;
    engine.assign(request.finalAssignment.name, engine.expr(response.answer.value));
    return evaluate(request.finalAssignment.latex, 'calculate', display);
  } catch {
    return { kind: 'error', message: 'Could not complete the calculation' };
  } finally {
    engine.popScope();
  }
}

/**
 * Evaluate within the active expression scope.
 * @param latex Expression to evaluate.
 * @param operation How to interpret the parsed input.
 * @param display Presentation options for a numeric result.
 * @param guess Starting point text for numerical solving.
 * @return Numeric or symbolic result, missing variables, or an error.
 */
function evaluate(
  latex: string, operation: Extract<EvaluationRequest, { latex: string }>['operation'], display: DisplayOptions,
  guess?: string,
): EvaluationResponse {
  if (!latex || latex.includes('\\placeholder')) {
    return { kind: 'error', message: 'Incomplete expression' };
  }

  const expression = parseInput(latex);
  if (!expression.isValid) return { kind: 'error', message: 'Invalid expression' };
  if (operation === 'solve' || operation === 'solve-numeric') return solveEquation(expression, display, guess);
  if (operation === 'evaluate' && isFunction(expression, 'Equal')) {
    return isSingleEquation(expression) ? { kind: 'equation' } : { kind: 'error', message: 'Enter one equation' };
  }
  const symbolic = operation === 'symbolic';
  if (!symbolic) {
    const names = getFreeVariables(expression);
    if (names.length > 0) return { kind: 'variables', names };
  }

  let exact = expression.evaluate();
  if (symbolic || (expression.has(calculusOperations) && !isDisplayNumber(exact.json))) {
    exact = exact.simplify();
  }
  if (!exact.isValid) return { kind: 'error', message: 'Math error' };
  if (symbolic && getFreeVariables(exact).length > 0) {
    return { kind: 'symbolic', latex: exact.toLatex({ digitGroupSeparator: answerDigitGroupSeparator, digits: 'max' }) };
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
  return numericAnswer(value, display, exactDisplay, approximation);
}

/**
 * Parse calculator input and normalize font styling embedded in operator names.
 * @param latex LaTeX from the MathLive editor.
 * @return The parsed Compute Engine expression.
 */
function parseInput(latex: string): Expression {
  const unstyled = latex
    .replace(/\\operatorname(\*?)\{\\(?:mathrm|mathsf)\{([a-z][a-z0-9]*)\}\}/gi, '\\operatorname$1{$2}')
    .replace(/\\nolimits(?![A-Za-z])/g, '');
  return engine.parse(unstyled, { speculative: true });
}

/**
 * Check for a single equality between two expressions.
 * @param expression Parsed calculator input.
 * @return Whether the input has two sides without nested equalities.
 */
function isSingleEquation(expression: Expression): expression is Expression & FunctionInterface {
  return isFunction(expression, 'Equal') && expression.ops.length === 2 &&
    !expression.ops.some(side => side.has('Equal') || side.type.matches('boolean'));
}

/**
 * Solve an explicit equation for x using the active answer and variable bindings.
 * @param equation Parsed calculator input.
 * @param display Answer presentation preferences.
 * @param guess Starting point when numerical solving was requested.
 * @return Roots, a solution family, a request for a guess, or a failure.
 */
function solveEquation(equation: Expression, display: DisplayOptions, guess?: string): EvaluationResponse {
  if (!isSingleEquation(equation)) return { kind: 'error', message: 'Enter one equation' };
  const names = getFreeVariables(equation);
  if (!names.includes('x')) return { kind: 'error', message: 'Equation needs x' };
  const missing = names.filter(name => name !== 'x');
  if (missing.length) return { kind: 'error', message: `Set a value for ${missing.join(', ')}` };
  if (!equation.isPure) return { kind: 'error', message: 'Equation must give consistent values' };
  if (guess !== undefined) return solveNumerically(equation.op1, equation.op2, guess, display);

  const solved = engine.expr(['Solve', equation, 'x']).evaluate();
  if (!isFunction(solved, 'List') || !solved.ops.every(isExactRoot)) {
    return { kind: 'solve-guess' };
  }
  if (!solved.ops.length) return { kind: 'error', message: 'No solution' };

  const roots = solved.ops;
  const first = roots[0];
  if (roots.some(root => root.freeVariables.includes('t'))) {
    if (roots.length === 1 && isSymbol(first, 't') && equation.op1.sub(equation.op2).simplify().isSame(0)) {
      return { kind: 'symbolic', latex: '\\text{Infinitely many solutions}' };
    }
    const families = roots.map(exactRootLatex).join(',\\quad ');
    const solutions = roots.length === 1 ? `x=${families}` : `x\\in\\left\\{${families}\\right\\}`;
    return { kind: 'symbolic', latex: `${solutions}\\quad(t\\in\\mathbb{Z})` };
  }
  if (roots.length === 1) return singleRootAnswer(first, display);
  return { kind: 'symbolic', latex: roots.map(root => singleRootLatex(root, display)).join(',\\quad ') };
}

/**
 * Search for one real solution without altering the equation's bindings.
 * @param left Left side of the submitted equation.
 * @param right Right side of the submitted equation.
 * @param guess Editable numerical starting point.
 * @param display Answer presentation preferences.
 * @return A marked approximation or an error the user can retry with another guess.
 */
function solveNumerically(left: Expression, right: Expression, guess: string, display: DisplayOptions): EvaluationResponse {
  const start = parseInput(guess);
  if (!start.isValid || getFreeVariables(start).length) {
    return { kind: 'error', message: 'Enter a real starting guess' };
  }
  const approximation = start.N();
  if (!isFiniteReal(approximation) || !Number.isFinite(approximation.re)) {
    return { kind: 'error', message: 'Enter a real starting guess' };
  }
  const root = findRealRoot(residualAt, approximation.re);
  return root === undefined ? { kind: 'error', message: 'No root found near guess' }
    : numericAnswer(engine.number(root), display, false, true);

  /**
   * Evaluate both sides at x before subtracting to check their real domains.
   * @param x Trial point in the real search.
   * @return Finite signed difference, if representable without underflow to zero.
   */
  function residualAt(x: number): number | undefined {
    const bindings = { x: engine.number(x) };
    try {
      const a = left.subs(bindings).N();
      const b = right.subs(bindings).N();
      if (!isFiniteReal(a) || !isFiniteReal(b)) return undefined;
      const difference = a.sub(b);
      const residual = difference.re;
      return residual !== 0 || difference.isSame(0) ? residual : undefined;
    } catch {
      return undefined;
    }
  }
}

/**
 * Check that a numerical value is finite and belongs to the real domain.
 * @param value Evaluated expression.
 * @return Whether the value is a finite real number.
 */
function isFiniteReal(value: Expression): boolean {
  return value.isValid && value.isNumber === true && value.isFinite === true && value.im === 0;
}

/**
 * Recognize roots with no inexact numbers or unresolved symbols except the family parameter.
 * @param root Candidate returned by the symbolic solver.
 * @return Whether the candidate is an exact numeric value or family.
 */
function isExactRoot(root: Expression): boolean {
  return root.isValid && root.isFinite !== false && root.freeVariables.every(name => name === 't') &&
    (!isNumber(root) || root.isExact) && (!isFunction(root) || root.ops.every(isExactRoot));
}

/**
 * Serialize an exact root without rounding its values.
 * @param root Exact root or family from the engine.
 * @return Display LaTeX with grouped digits.
 */
function exactRootLatex(root: Expression): string {
  return root.toLatex({ digitGroupSeparator: answerDigitGroupSeparator, digits: 'max' });
}

/**
 * Present a single root as a reusable calculator answer where possible.
 * @param root Exact numeric solution.
 * @param display Answer presentation preferences.
 * @return The answer, with a separate exact presentation when needed.
 */
function singleRootAnswer(root: Expression, display: DisplayOptions): EvaluationResponse {
  if (isDisplayNumber(root.json)) return numericAnswer(root, display, true, false);

  // Angle-dependent functions must not change value when a stored root is reused.
  const value = root.N();
  const exactPresentation = exactRootLatex(root);
  if (!value.isNumber || value.isFinite !== true || !isDisplayNumber(value.json)) {
    return { kind: 'symbolic', latex: exactPresentation };
  }
  const response = numericAnswer(value, display, false, false);
  response.answer.exactPresentation = exactPresentation;
  response.answer.exactLatex = exactPresentation.replaceAll(thousandsSeparator, '');
  response.answer.canApproximate = true;
  if (display.displayMode === 'frac' && display.complexFormat === 'rect') response.answer.latex = exactPresentation;
  return response;
}

/**
 * Format one root of a result containing several numeric roots.
 * @param root Exact numeric solution.
 * @param display Answer presentation preferences.
 * @return Display LaTeX for the root.
 */
function singleRootLatex(root: Expression, display: DisplayOptions): string {
  const response = singleRootAnswer(root, display);
  return response.kind === 'answer' ? response.answer.latex : exactRootLatex(root);
}

/**
 * Build an answer from a finite numeric result and its display preferences.
 * @param value Calculator value with full available precision.
 * @param display Answer presentation preferences.
 * @param exactDisplay Whether the value supports exact answer controls.
 * @param approximation Whether the calculation returned an estimate.
 * @return Reusable answer and formatted display.
 */
function numericAnswer(
  value: Expression, display: DisplayOptions, exactDisplay: boolean, approximation: boolean,
): Extract<EvaluationResponse, { kind: 'answer' }> {
  const serialized = value.json;
  const integer = exactDisplay && value.isInteger === true;
  const wholeComplex = Array.isArray(serialized) && serialized[0] === 'Complex' &&
    engine.expr(serialized[1]).isInteger === true && engine.expr(serialized[2]).isInteger === true;
  const formatted = formatValue(value, display);
  const exactLatex = display.displayMode === 'frac' && display.complexFormat === 'rect' ? formatted.latex
    : formatValue(value, { ...display, displayMode: 'frac', complexFormat: 'rect' }).latex;
  const approximationPrefix = approximation ? '\\approx ' : '';
  return { kind: 'answer', answer: {
    ...formatted,
    value: serialized,
    latex: approximationPrefix + formatted.latex,
    exactLatex: approximationPrefix + exactLatex.replaceAll(thousandsSeparator, ''),
    approximate: approximation,
    canApproximate: exactDisplay && !integer && !wholeComplex,
    canUseMixedFraction: exactDisplay && !approximation && mixedFractionParts(value) !== undefined,
    canFactorize: integer && (value.re > 1 || value.re < -1),
    canUseEngineering: value.type.matches('real'),
  } };
}

/**
 * Find unresolved variables, including the standalone D slot.
 * @param expression Parsed or simplified calculator expression.
 * @return Names that need values to evaluate numerically.
 */
function getFreeVariables(expression: Expression): readonly string[] {
  // Compute Engine resolves an unbound, standalone D as its derivative operator.
  if (isSymbol(expression, 'D') && expression.type.matches('function')) return ['D'];
  return expression.freeVariables;
}

/** A displayed number and the current exponent when it supports engineering shifts. */
type FormattedValue = { latex: string; exponent?: number };

/**
 * Format an existing numeric answer without altering its stored value.
 * @param request Display operation and original answer value.
 * @return Formatted LaTeX or an error when the operation does not apply.
 */
function formatAnswer(request: Extract<EvaluationRequest, { value: MathJsonExpression }>): EvaluationResponse {
  try {
    const value = engine.expr(request.value);
    if (request.operation === 'factorize') return factorize(value);
    if (request.operation === 'mixed') return formatMixedFraction(value);
    const display = request.display ?? defaultSettings;
    if (request.operation === 'engineering' && !value.type.matches('real')) {
      return { kind: 'error', message: 'Engineering notation needs a real answer' };
    }
    const displayMode = request.operation === 'display' ? display.displayMode
      : request.operation === 'decimal' ? 'dec' : 'eng';
    if (request.exactPresentation !== undefined && displayMode === 'frac' && display.complexFormat === 'rect') {
      return { kind: 'formatted', latex: request.exactPresentation };
    }
    const formatted = formatValue(value, { ...display, displayMode }, request.exponent);
    return { kind: 'formatted', ...formatted, latex: request.approximate ? `\\approx ${formatted.latex}` : formatted.latex };
  } catch {
    return { kind: 'error', message: 'Could not format the answer' };
  }
}

/**
 * Split an exact improper fraction into a signed whole part and a positive remainder.
 * @param value Numeric answer before display rounding.
 * @return Exact mixed fraction parts when both a whole part and a remainder exist.
 */
function mixedFractionParts(value: Expression): [whole: bigint, remainder: bigint, denominator: bigint] | undefined {
  if (!isNumber(value) || !value.isExact || !value.type.matches('rational') || value.isInteger) return undefined;
  const [numerator, denominator] = value.numeratorDenominator.map(integerValue);
  const whole = numerator / denominator;
  if (whole === 0n) return undefined;
  const remainder = (numerator < 0n ? -numerator : numerator) % denominator;
  return [whole, remainder, denominator];
}

/**
 * Display the whole part beside its proper fraction without changing the answer's value.
 * @param value Exact rational answer to display.
 * @return Mixed fraction LaTeX or an error if the format does not apply.
 */
function formatMixedFraction(value: Expression): EvaluationResponse {
  const parts = mixedFractionParts(value);
  if (!parts) return { kind: 'error', message: 'Mixed fractions need an exact improper fraction' };
  const [whole, remainder, denominator] = parts;
  const options = { digitGroupSeparator: answerDigitGroupSeparator, digits: 'max' } as const;
  const wholeLatex = engine.number(whole).toLatex(options);
  const fraction = engine.expr(['Rational', engine.number(remainder), engine.number(denominator)]);
  return { kind: 'formatted', latex: `${wholeLatex}\\,${fraction.toLatex(options)}` };
}

/**
 * Format a numeric answer in the selected notation and complex form.
 * @param value Numeric answer before display rounding.
 * @param display Presentation options for the result.
 * @param exponent Explicit engineering exponent for a real answer shift.
 * @return Formatted LaTeX and the engineering exponent for a real answer.
 */
function formatValue(value: Expression, display: DisplayOptions, exponent?: number): FormattedValue {
  if (value.type.matches('real') ||
    (display.complexFormat === 'rect' && (display.displayMode === 'frac' || display.displayMode === 'dec'))) {
    return formatNumber(value, display, exponent);
  }
  if (display.complexFormat === 'polar') {
    const magnitude = engine.expr(['Abs', value]).evaluate();
    const angle = engine.expr(['Arg', value]).evaluate();
    return { latex: `${formatNumber(magnitude, display).latex}\\angle ${formatNumber(angle, display).latex}` };
  }

  const real = engine.expr(['Re', value]).evaluate();
  const imaginary = engine.expr(['Im', value]).evaluate();
  const realLatex = real.json === 0 ? '' : formatNumber(real, display).latex;
  const sign = imaginary.isNegative ? '-' : realLatex ? '+' : '';
  const magnitude = engine.expr(['Abs', imaginary]).evaluate();
  return { latex: `${realLatex}${sign}${formatNumber(magnitude, display).latex}\\imaginaryI` };
}

/**
 * Write an exact answer, rounded decimal, or coefficient and power of ten.
 * @param value A number or a real component of a complex number.
 * @param display Notation and significant digits for approximate values.
 * @param exponent Explicit exponent when shifting engineering notation.
 * @return Formatted LaTeX and the exponent for engineering notation.
 */
function formatNumber(value: Expression, display: DisplayOptions, exponent?: number): FormattedValue {
  const { displayMode, precision } = display;
  const exact = displayMode === 'frac' && isDisplayNumber(value.json) && (!isNumber(value) || value.isExact);
  const numeric = exact ? value : value.N();
  if (!numeric.isNumber || numeric.isFinite !== true) throw new Error('Cannot format a non-finite result');
  if (displayMode === 'frac' || displayMode === 'dec') {
    return { latex: numeric.toLatex({
      digitGroupSeparator: answerDigitGroupSeparator, digits: exact ? 'max' : { significant: precision },
    }) };
  }

  const serialized = numeric.json;
  const decimal = (typeof serialized === 'object' && 'num' in serialized
    ? engine.bignum(serialized.num) : engine.bignum(numeric.re)).toPrecision(precision);
  const digits = decimal.significand.toString().replace('-', '').length;
  const power = decimal.isZero() ? 0 : decimal.exponent + digits - 1;
  const scale = exponent ?? (displayMode === 'eng' ? 3 * Math.floor(power / 3) : power);
  const coefficient = engine.bignum(`${decimal.significand}e${decimal.exponent - scale}`);
  const fixed = coefficient.toFixed(Math.max(0, -coefficient.exponent));
  const grouped = fixed.replace(/^-?\d+/, whole => whole.replace(/\B(?=(?:\d{3})+$)/g, thousandsSeparator));
  const latex = `${grouped}\\times 10^{${scale}}`;
  return displayMode === 'eng' ? { latex, exponent: scale } : { latex };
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
    const prime = factor.toLatex({ digitGroupSeparator: answerDigitGroupSeparator, digits: 'max' });
    if (count > 0) terms.push(count === 1 ? prime : `${prime}^{${count}}`);
  }
  if (remainder !== 1n) return { kind: 'error', message: 'Could not factor the answer' };
  return { kind: 'formatted', latex: terms.join('\\times ') };
}
