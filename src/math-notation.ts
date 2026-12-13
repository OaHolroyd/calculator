import { scientificConstants } from './scientific-constants.ts';

export const unaryMinusLatex = '\\class{calculator-unary-minus}{-}';
export const reciprocalExponentLatex = `^{${unaryMinusLatex}1}`;

const italicSymbol = '\\class{calculator-italic-symbol}';
const elementaryCharge = '\\operatorname*{e}';
const catalanConstant = '\\operatorname{G}';
const constantNotation = new Map<string, string>();
addConstantNotation('\\operatorname*{G}_{Cat}', catalanConstant);
addConstantNotation('\\operatorname*{G}\\nolimits_{Cat}', catalanConstant);
addConstantNotation(`${italicSymbol}{${catalanConstant}}`, catalanConstant);

for (const { latex, upright } of scientificConstants) {
  if (upright) continue;
  const symbol = latex === '\\operatorname*{e}_{el}' ? elementaryCharge : latex;
  const withSideScripts = symbol.replace(/^(\\operatorname\*\{[A-Za-z]+\})(?=_)/, '$1\\nolimits');
  const formatted = `${italicSymbol}{${withSideScripts}}`;
  for (const source of [latex, symbol, withSideScripts, formatted]) {
    addConstantNotation(source, formatted);
  }
}

const constantPattern = new RegExp(
  [...constantNotation.keys()]
    .sort((left, right) => right.length - left.length)
    .map(source => source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
      (/\\[A-Za-z]+$/.test(source) ? '(?![A-Za-z])' : ''))
    .join('|'),
  'g',
);

/**
 * Register a display form for both the catalog spelling and MathLive's serialized forms.
 * @param source LaTeX to recognize in an expression.
 * @param formatted LaTeX to use for display.
 */
function addConstantNotation(source: string, formatted: string): void {
  const serialized = source.replace(/(\\operatorname\*?\{)([A-Za-z]+)\}/, '$1\\mathrm{$2}}');
  for (const spelling of [source, serialized]) {
    constantNotation.set(spelling, formatted);
    constantNotation.set(spelling.replace(/_\{([A-Za-z0-9]|\\[A-Za-z]+)\}/, '_$1'), formatted);
  }
}

/**
 * Apply calculator notation to LaTeX before displaying or recalling it.
 * @param latex Saved or computed formula to format.
 * @return Equivalent LaTeX with the calculator's notation.
 */
export function formatMathNotation(latex: string): string {
  return latex.replace(/\\arc(sin|cos|tan)\b/g, '\\$1^{-1}')
    .replace(/\\operatorname\*?\{\\(?:mathrm|mathsf)\{ar(sinh|cosh|tanh)\}\}/g, '\\$1^{-1}')
    .replace(/\\(?:operatorname\*?|mathrm|mathsf)\{ar(sinh|cosh|tanh)\}/g, '\\$1^{-1}')
    .replace(/\^\{-1\}/g, reciprocalExponentLatex)
    .replace(constantPattern, symbol => constantNotation.get(symbol)!);
}

/**
 * Italicize the variable x in MathLive markup while preserving other lettering.
 * @param root Container of an interactive or static rendered formula.
 */
export function styleVariableX(root: ParentNode): void {
  for (const glyph of root.querySelectorAll('.ML__latex :is(.ML__cmr, .ML__sans)')) {
    const text = glyph.textContent;
    if (glyph.childElementCount || !text?.includes('x')) continue;
    const operator = glyph.closest('.ML__op-group');
    const script = glyph.closest('.ML__vlist-t');
    if (operator && !operator.contains(script)) continue;
    if (text === 'x') {
      glyph.classList.add('calculator-italic-symbol');
    } else if (!glyph.hasAttribute('data-atom-id')) {
      // Static formulas can merge neighboring glyphs into one span.
      const parts = text.split('x');
      glyph.replaceChildren(parts[0]);
      for (const part of parts.slice(1)) {
        const variable = document.createElement('span');
        variable.className = 'calculator-italic-symbol';
        variable.textContent = 'x';
        glyph.append(variable, part);
      }
    }
  }
}
