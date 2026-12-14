import assert from 'node:assert/strict';
import { test } from 'node:test';
import { variableKeys } from '../src/calculator-memory.ts';
import { compute } from '../src/compute.ts';
import { scientificConstants } from '../src/scientific-constants.ts';
import { defaultSettings } from '../src/settings.ts';

/**
 * Evaluate input with the calculator's default bindings.
 * @param {string} latex The expression to calculate.
 * @param {object} options Overrides for the angle or variable state.
 * @return {object} The calculation response.
 */
function calculate(latex, options = {}) {
  return compute({ operation: 'evaluate', latex, angleUnit: 'rad', previousAnswer: 0, variables: {}, ...options });
}

/**
 * Check the answer shown for a numeric expression.
 * @param {string} latex The expression to calculate.
 * @param {string} expected Expected display LaTeX.
 * @param {object} options Overrides for the calculation state.
 */
function expectAnswer(latex, expected, options) {
  const response = calculate(latex, options);
  assert.equal(response.kind, 'answer', JSON.stringify(response));
  assert.equal(response.answer.latex, expected);
}

test('evaluates exact numbers and formats approximations', exactNumbers);
test('applies angle units and calculator function conventions', scientificFunctions);
test('evaluates bundled scientific constant symbols and preserves exact relationships', scientificConstantBindings);
test('preserves exact bindings and reports invalid expressions', bindingsAndErrors);
test('tries exact calculus before displaying a single numerical estimate', calculus);
test('formats an answer without changing its underlying value', answerFormats);
test('formats positive and negative improper fractions as exact mixed numbers', mixedFractionFormats);
test('applies display settings to new and existing numeric answers', displaySettings);
test('substitutes exact CALC values and simplifies unresolved symbols', variableOperations);
test('solves for x with exact roots, stored values, and periodic families', exactEquations);
test('finds one real root from a guess when exact solving is unavailable', numericalEquations);

/** Verify equation detection, root formatting, and errors before numerical fallback. */
function exactEquations() {
  const solve = { operation: 'solve' };
  assert.deepEqual(calculate('x+1=2'), { kind: 'equation' });
  assert.deepEqual(calculate('x+1'), { kind: 'variables', names: ['x'] });
  assert.equal(calculate('x=1=2').kind, 'error');
  assert.equal(calculate('x+1', solve).kind, 'error');
  expectAnswer('2x=1', '\\frac{1}{2}', solve);
  expectAnswer('Ax=6', '2', { ...solve, variables: { A: 3 } });
  expectAnswer('x+\\operatorname{Ans}=7', '3', { ...solve, previousAnswer: 4 });
  assert.equal(calculate('Ax=6', solve).message, 'Set a value for A');
  assert.equal(calculate('A+1=2', solve).message, 'Equation needs x');
  assert.equal(calculate('x=x+1', solve).message, 'No solution');
  assert.equal(calculate('x=x', solve).latex, '\\text{Infinitely many solutions}');
  assert.equal(calculate('x^2=4', solve).latex, '2,\\quad -2');
  assert.equal(calculate('x^2+1=0', solve).latex, '\\imaginaryI,\\quad -\\imaginaryI');
  for (const [angleUnit, period] of [['rad', '\\pi t'], ['deg', '180t'], ['grad', '200t']]) {
    assert.equal(calculate('\\sin(x)=0', { ...solve, angleUnit }).latex,
      `x=${period}\\quad(t\\in\\mathbb{Z})`);
  }
  const logarithm = calculate('2^x=3', solve).answer;
  assert.equal(logarithm.latex, '\\log_{2}(3)');
  assert.deepEqual(compute({
    operation: 'display', value: logarithm.value, exactPresentation: logarithm.exactPresentation,
  }), { kind: 'formatted', latex: logarithm.latex });
}

/** Verify numerical roots, repeated roots, and rejection of false sign changes. */
function numericalEquations() {
  const numeric = { operation: 'solve-numeric', guess: '0' };
  assert.deepEqual(calculate('\\cos(x)=x', { operation: 'solve' }), { kind: 'solve-guess' });
  assert.deepEqual(calculate('x^5-x+1=0', { operation: 'solve' }), { kind: 'solve-guess' });
  expectAnswer('\\cos(x)=x', '\\approx 0.7390851332', numeric);
  expectAnswer('\\cos(x)=x', '\\approx 0.9998477415', { ...numeric, angleUnit: 'deg' });
  expectAnswer('(\\cos(x)-x)^2=0', '\\approx 0.7390851332', numeric);
  expectAnswer('\\sin(x^2)=0', '\\approx 1.772453851', { ...numeric, guess: '2' });
  expectAnswer('\\sin(x^2)=0', '\\approx -1.772453851', { ...numeric, guess: '-2' });
  expectAnswer('\\ln(x)+x=3', '\\approx 2.207940032', numeric);
  assert.equal(calculate('\\cos(x)=x', { ...numeric, guess: 'i' }).message, 'Enter a real starting guess');
  assert.equal(calculate('\\frac{1}{x-1}=0', numeric).message, 'No root found near guess');
  assert.equal(calculate('\\operatorname{sign}(x-0.123)=1/2', numeric).message, 'No root found near guess');
}

/** Verify exact arithmetic, decimal inputs, and bounded display precision. */
function exactNumbers() {
  expectAnswer('1+2', '3');
  expectAnswer('9\\div6', '\\frac{3}{2}');
  expectAnswer('0.5+0.25', '\\frac{3}{4}');
  expectAnswer('1.5\\times 10^{-3}', '\\frac{3}{2{,}000}');
  const large = calculate('1234567').answer;
  assert.equal(large.latex, '1{,}234{,}567');
  assert.equal(large.exactLatex, '1234567');
  assert.equal(large.value, 1234567);
  expectAnswer('\\sqrt{8}', '2\\sqrt{2}');
  expectAnswer('\\frac{\\pi}{4}', '\\frac{\\pi}{4}');
  expectAnswer('\\sqrt{-1}', '\\imaginaryI');
  expectAnswer('\\sin(1)', '0.8414709848');
}

/** Verify explicit angles, inverse trig, polar input, modulo, and random bounds. */
function scientificFunctions() {
  expectAnswer('\\sin(30)', '\\frac{1}{2}', { angleUnit: 'deg' });
  expectAnswer('\\sin(50)', '\\frac{\\sqrt{2}}{2}', { angleUnit: 'grad' });
  expectAnswer('\\sin(30^{\\circ})', '\\frac{1}{2}');
  expectAnswer('\\operatorname{atan2}(1,-1)', '\\frac{3\\pi}{4}');
  expectAnswer('2\\angle30', '\\sqrt{3}+\\imaginaryI', { angleUnit: 'deg' });
  expectAnswer('\\operatorname{sinc}(0)', '1', { angleUnit: 'deg' });
  expectAnswer('\\operatorname{sinc}(2)', '0.4546487134', { angleUnit: 'deg' });
  expectAnswer('\\operatorname{mod}(-7,-3)', '2');
  expectAnswer('\\operatorname{randInt}(4,4)', '4');
  const random = calculate('\\operatorname{\\mathrm{randInt}}\\left(1,10\\right)');
  assert.equal(random.kind, 'answer');
  assert.ok(Number.isInteger(random.answer.value) && random.answer.value >= 1 && random.answer.value <= 10);
  expectAnswer('\\operatorname{\\mathrm{atan2}}\\left(1,-1\\right)', '\\frac{3\\pi}{4}');
  expectAnswer('\\operatorname{nPr}(5,2)', '20');
  expectAnswer('\\Gamma(5)', '24');
  expectAnswer('\\operatorname{erfc}(1)', '0.1572992071');
}

/** Verify the calculator's inserted symbols, distinct meanings, and exact constant arithmetic. */
function scientificConstantBindings() {
  for (const { latex, name } of scientificConstants) {
    const response = calculate(latex);
    assert.equal(response.kind, 'answer', name);
  }
  expectAnswer('\\operatorname{\\mathrm{c}}', '299{,}792{,}458');
  expectAnswer('2\\operatorname{c}\\operatorname{c}', '179{,}751{,}035{,}747{,}363{,}528');
  expectAnswer('\\operatorname{\\mathrm{N}}_{A}\\operatorname{\\mathrm{k}}_{B}-\\operatorname{R}', '0');
  expectAnswer('2\\pi\\hbar-\\operatorname{h}', '0');
  expectAnswer('\\operatorname{\\mathrm{g}}_0', '\\frac{196{,}133}{20{,}000}');
  const sci = { display: { ...defaultSettings, displayMode: 'sci' } };
  expectAnswer('\\operatorname*{\\mathrm{G}}', '6.6743\\times 10^{-11}', sci);
  expectAnswer('\\operatorname*{\\mathrm{e}}_{el}', '1.602176634\\times 10^{-19}', sci);
  expectAnswer('\\operatorname*{\\mathrm{e}}', '1.602176634\\times 10^{-19}', sci);
  expectAnswer('\\operatorname{\\mathrm{G}}', '0.9159655942');
  expectAnswer('\\operatorname*{\\mathrm{G}}\\nolimits_0\\operatorname{R}_{K}', '2');
  expectAnswer('\\Phi_0\\operatorname*{\\mathrm{K}}\\nolimits_{J}', '1');
  expectAnswer('\\operatorname*{\\mathrm{R}}\\nolimits_{\\odot}', '695{,}700{,}000');
  expectAnswer('\\operatorname*{G}_0\\operatorname{R}_{K}', '2');
  expectAnswer('\\Phi_0\\operatorname*{K}_{J}', '1');
  expectAnswer('\\operatorname{n}_0\\operatorname{V}_{m}-\\operatorname{N}_{A}', '0');
  expectAnswer('\\pi\\operatorname{pc}/\\operatorname{au}', '648{,}000');
  const gramsPerOunce = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{oz}}^{\\mathrm{g}}';
  expectAnswer(`16\\times ${gramsPerOunce}-453.59237`, '0');
  expectAnswer(`453.59237\\div ${gramsPerOunce}`, '16');
  expectAnswer(`C+${gramsPerOunce}-28.349523125`, '7', { variables: { C: 7 } });
  const usFluidOunce = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{US\\,fl\\,oz}}^{\\mathrm{mL}}';
  const imperialFluidOunce = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{Imp\\,fl\\,oz}}^{\\mathrm{mL}}';
  expectAnswer(`128\\times ${usFluidOunce}-3785.411784`, '0');
  expectAnswer(`160\\times ${imperialFluidOunce}-4546.09`, '0');
  const usCup = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{US\\,cup}}^{\\mathrm{mL}}';
  const usTablespoon = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{US\\,tbsp}}^{\\mathrm{mL}}';
  const usTeaspoon = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{US\\,tsp}}^{\\mathrm{mL}}';
  expectAnswer(`${usCup}-8\\times ${usFluidOunce}`, '0');
  expectAnswer(`16\\times ${usTablespoon}-${usCup}`, '0');
  expectAnswer(`3\\times ${usTeaspoon}-${usTablespoon}`, '0');
  const joulesPerElectronvolt = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{eV}}^{\\mathrm{J}}';
  expectAnswer(`2\\times ${joulesPerElectronvolt}`, '3.204353268\\times 10^{-19}', sci);
  const squareMetersPerSquareFoot = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{ft}^2}^{\\mathrm{m}^2}';
  const hectaresPerAcre = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{ac}}^{\\mathrm{ha}}';
  expectAnswer(`43560\\times ${squareMetersPerSquareFoot}-10000\\times ${hectaresPerAcre}`, '0');
  const speedPerKnot = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{kn}}^{\\mathrm{km/h}}';
  expectAnswer(`18.52\\div ${speedPerKnot}`, '10');
  const kilopascalsPerPsi = '\\operatorname*{\\mathrm{C}}\\nolimits_{\\mathrm{psi}}^{\\mathrm{kPa}}';
  expectAnswer(`${kilopascalsPerPsi}\\times 1000(0.0254)^2-4.4482216152605`, '0');
  assert.equal(calculate('e').answer.value, 'ExponentialE');
}

/** Verify notation, significant digits, polar conversion, and exact answer reuse. */
function displaySettings() {
  const approximate = { ...defaultSettings, displayMode: 'dec', precision: 6 };
  const third = calculate('1/3', { display: approximate }).answer;
  assert.equal(third.latex, '0.333333');
  assert.equal(third.exactLatex, '\\frac{1}{3}');
  assert.deepEqual(third.value, ['Rational', 1, 3]);
  expectAnswer('1/3', '0.333333333333333', { display: { ...approximate, precision: 15 } });
  expectAnswer('-12345.6789', '-12{,}345.6789', { display: { ...approximate, precision: 10 } });
  expectAnswer('0.0001234', '1.234\\times 10^{-4}', { display: { ...approximate, displayMode: 'sci' } });
  expectAnswer('0.0001234', '123.4\\times 10^{-6}', { display: { ...approximate, displayMode: 'eng' } });
  expectAnswer('0', '0\\times 10^{0}', { display: { ...approximate, displayMode: 'sci' } });
  expectAnswer('999999.9', '1\\times 10^{6}', { display: { ...approximate, displayMode: 'sci' } });
  expectAnswer('1-2i', '1\\times 10^{0}-2\\times 10^{0}\\imaginaryI', {
    display: { ...approximate, displayMode: 'sci' },
  });

  const polar = { ...defaultSettings, complexFormat: 'polar' };
  const complex = calculate('1+i', { display: polar }).answer;
  assert.equal(complex.latex, '\\sqrt{2}\\angle \\frac{\\pi}{4}');
  assert.equal(complex.exactLatex, '1+\\imaginaryI');
  assert.deepEqual(complex.value, ['Complex', 1, 1]);
  const request = { operation: 'display', value: complex.value, display: polar };
  assert.deepEqual(compute({ ...request, angleUnit: 'grad' }), { kind: 'formatted', latex: '\\sqrt{2}\\angle 50' });
  assert.deepEqual(compute({ ...request, angleUnit: 'deg' }), { kind: 'formatted', latex: '\\sqrt{2}\\angle 45' });
  assert.deepEqual(compute({ ...request, display: defaultSettings }), { kind: 'formatted', latex: '1+\\imaginaryI' });
  expectAnswer('1+2i', '\\sqrt{5}\\angle 70.48327647', { angleUnit: 'grad', display: polar });
  expectAnswer('\\operatorname{Ans}-i', '1', { previousAnswer: complex.value, display: polar });
}

/** Verify exact reuse, missing variable detection, and rejection of bad inputs. */
function bindingsAndErrors() {
  expectAnswer('\\operatorname{Ans}\\times 3', '1', { previousAnswer: ['Rational', 1, 3] });
  expectAnswer('2A', '\\frac{2}{3}', { variables: { A: ['Rational', 1, 3] } });
  assert.deepEqual(calculate('A+x'), { kind: 'variables', names: ['A', 'x'] });
  for (const key of variableKeys) {
    expectAnswer(key, '\\frac{1}{3}', { variables: { [key]: ['Rational', 1, 3] } });
    assert.deepEqual(calculate(key), { kind: 'variables', names: [key] });
  }
  assert.deepEqual(calculate('(D)'), { kind: 'variables', names: ['D'] });
  assert.deepEqual(calculate('\\frac{1}{\\placeholder{}}'), { kind: 'error', message: 'Incomplete expression' });
  for (const latex of ['1\\div0', '1+', '\\operatorname{randInt}(4,3)']) {
    assert.equal(calculate(latex).kind, 'error');
  }
}

/** Verify exact calculus templates, numerical fallback, and divergent integrals. */
function calculus() {
  expectAnswer('\\int_{0}^{1}{x^2}\\,\\mathrm{d}x', '\\frac{1}{3}');
  expectAnswer('\\int_{0}^{1}{e^{-x^2}}\\,\\mathrm{d}x', '\\approx 0.7468241328');
  expectAnswer('2\\int_{0}^{1}{e^{-x^4}}\\,\\mathrm{d}x', '\\approx 1.68967719');
  expectAnswer('\\left.\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^2\\right)\\right|_{x=3}', '6');
  expectAnswer('\\sum_{x=1}^{4}{x}', '10', { variables: { x: 80 } });
  expectAnswer('\\prod_{x=1}^{4}{x}', '24');
  expectAnswer('\\lim_{x\\to0}{\\frac{\\sin(x)}{x}}', '1');
  assert.deepEqual(calculate('\\int_{0}^{1}{1/x}\\,\\mathrm{d}x'), { kind: 'error', message: 'Math error' });
}

/** Verify answer display conversions and which answers can use them. */
function answerFormats() {
  const fraction = calculate('9\\div6').answer;
  assert.equal(fraction.canApproximate, true);
  assert.deepEqual(compute({ operation: 'decimal', value: fraction.value }), { kind: 'formatted', latex: '1.5' });
  assert.deepEqual(fraction.value, ['Rational', 3, 2]);
  assert.equal(calculate('1').answer.canApproximate, false);
  assert.equal(calculate('1+i').answer.canApproximate, false);
  assert.equal(calculate('1+i').answer.canUseEngineering, false);
  assert.equal(calculate('\\sin(1)').answer.canApproximate, false);
  for (const latex of ['-1', '0', '1']) assert.equal(calculate(latex).answer.canFactorize, false);
  assert.deepEqual(compute({ operation: 'factorize', value: -12 }), { kind: 'formatted', latex: '-1\\times 2^{2}\\times 3' });
  assert.deepEqual(compute({ operation: 'factorize', value: 1009 }), { kind: 'formatted', latex: '1{,}009' });
  assert.deepEqual(compute({ operation: 'engineering', value: 1234 }),
    { kind: 'formatted', latex: '1.234\\times 10^{3}', exponent: 3 });
  assert.deepEqual(compute({ operation: 'engineering', value: 1234, exponent: 6 }),
    { kind: 'formatted', latex: '0.001234\\times 10^{6}', exponent: 6 });
  assert.deepEqual(compute({ operation: 'engineering', value: 1234, exponent: 0 }),
    { kind: 'formatted', latex: '1{,}234\\times 10^{0}', exponent: 0 });
}

/** Verify mixed fraction eligibility, signed formatting, and exact large integer arithmetic. */
function mixedFractionFormats() {
  for (const [expression, expected] of [
    ['9/6', '1\\,\\frac{1}{2}'],
    ['-7/3', '-2\\,\\frac{1}{3}'],
    ['3001/3', '1{,}000\\,\\frac{1}{3}'],
    ['100000000000000000001/100000000000000000000', '1\\,\\frac{1}{100{,}000{,}000{,}000{,}000{,}000{,}000}'],
  ]) {
    const response = calculate(expression);
    assert.equal(response.kind, 'answer');
    const { value, canUseMixedFraction } = response.answer;
    assert.equal(canUseMixedFraction, true);
    assert.deepEqual(compute({ operation: 'mixed', value }), { kind: 'formatted', latex: expected });
  }

  for (const expression of ['1/2', '-1/2', '2', '\\sqrt{2}', '3/2+i', '\\sin(1)']) {
    const { answer } = calculate(expression);
    assert.equal(answer.canUseMixedFraction, false, expression);
    assert.equal(compute({ operation: 'mixed', value: answer.value }).kind, 'error', expression);
  }
}

/** Verify CALC assignments, their lifetime, and exact symbolic evaluation. */
function variableOperations() {
  const response = calculate('1/3', {
    operation: 'calculate', finalAssignment: { name: 'x', latex: 'x/2' },
  });
  assert.equal(response.kind, 'answer');
  assert.equal(response.answer.latex, '\\frac{1}{6}');
  const complex = calculate('1+i', {
    operation: 'calculate', finalAssignment: { name: 'x', latex: 'x^2' },
  });
  assert.equal(complex.kind, 'answer');
  assert.equal(complex.answer.latex, '2\\imaginaryI');
  assert.deepEqual(calculate('x/2'), { kind: 'variables', names: ['x'] });
  assert.deepEqual(calculate('1/0', { operation: 'calculate' }), { kind: 'invalid-variable' });
  assert.deepEqual(calculate('A x + x', { operation: 'symbolic', variables: { A: ['Rational', 1, 2] } }),
    { kind: 'symbolic', latex: '\\frac{3x}{2}' });
  assert.deepEqual(calculate('D', { operation: 'symbolic' }), { kind: 'symbolic', latex: 'D' });
  assert.deepEqual(calculate('x+1000', { operation: 'symbolic' }), { kind: 'symbolic', latex: 'x+1{,}000' });
  expectAnswer('1/3', '\\frac{1}{3}', { operation: 'calculate', finalAssignment: { name: 'D', latex: 'D' } });
  expectAnswer('x-x', '0', { operation: 'symbolic' });
}
