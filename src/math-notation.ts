export const unaryMinusLatex = '\\class{calculator-unary-minus}{-}';
export const reciprocalExponentLatex = `^{${unaryMinusLatex}1}`;

/**
 * Match the keypad's inverse notation and short unary minus in displayed LaTeX.
 * @param latex Saved or computed formula to format.
 * @return Equivalent LaTeX with the calculator's notation.
 */
export function formatMathNotation(latex: string): string {
  return latex.replace(/\\arc(sin|cos|tan)\b/g, '\\$1^{-1}')
    .replace(/\\operatorname\*?\{\\(?:mathrm|mathsf)\{ar(sinh|cosh|tanh)\}\}/g, '\\$1^{-1}')
    .replace(/\\(?:operatorname\*?|mathrm|mathsf)\{ar(sinh|cosh|tanh)\}/g, '\\$1^{-1}')
    .replace(/\^\{-1\}/g, reciprocalExponentLatex);
}
