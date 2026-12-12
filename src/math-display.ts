import { MathfieldElement } from 'mathlive';
import type { EnabledKeyLabel } from './keypad';
import { configureTemplateEditing, insertTemplate } from './math-templates';

const sansSerif = { fontFamily: 'sans-serif' } as const;

const keyLatex: Record<Exclude<EnabledKeyLabel, 'AC' | 'DEL' | '='>, string> = {
  '0': '0',
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  'x/y': '\\frac{#@}{#?}',
  '^': '#@^{#?}',
  i: 'i',
  '(': '(',
  ')': ')',
  '×': '\\times',
  '÷': '\\div',
  '+': '+',
  '−': '-',
  '.': '.',
  '(-)': '-',
  ANS: '\\operatorname{Ans}',
  'x²': '#@^2',
  'x³': '#@^3',
  'x⁻¹': '#@^{-1}',
  '10ˣ': '10^{#0}',
  'eˣ': 'e^{#0}',
  '×10ⁿ': '\\times 10^{#?}',
  '√': '\\sqrt{#0}',
  '∛': '\\sqrt[3]{#0}',
  'ⁿ√': '\\sqrt[#?]{#0}',
  log: '\\log\\left(#0\\right)',
  ln: '\\ln\\left(#0\\right)',
  'logₐ': '\\log_{#?}\\left(#0\\right)',
  '|x|': '\\left|#0\\right|',
  'x!': '#@!',
  '∫': '\\int_{#?}^{#?}{#0}\\,\\mathrm{d}x',
  'd/dx': '\\left.\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(#0\\right)\\right|_{x=#?}',
  x: 'x',
  sin: '\\sin\\left(#0\\right)',
  cos: '\\cos\\left(#0\\right)',
  tan: '\\tan\\left(#0\\right)',
  'sin⁻¹': '\\arcsin\\left(#0\\right)',
  'cos⁻¹': '\\arccos\\left(#0\\right)',
  'tan⁻¹': '\\arctan\\left(#0\\right)',
  sinh: '\\sinh\\left(#0\\right)',
  cosh: '\\cosh\\left(#0\\right)',
  tanh: '\\tanh\\left(#0\\right)',
  'sinh⁻¹': '\\operatorname{arsinh}\\left(#0\\right)',
  'cosh⁻¹': '\\operatorname{arcosh}\\left(#0\\right)',
  'tanh⁻¹': '\\operatorname{artanh}\\left(#0\\right)',
  '°': '#@^{\\circ}',
  'π': '\\pi',
  e: 'e',
  '∠': '\\angle',
  Re: '\\operatorname{Re}\\left(#0\\right)',
  Im: '\\operatorname{Im}\\left(#0\\right)',
  arg: '\\arg\\left(#0\\right)',
  conj: '\\overline{#0}',
  nPr: '\\operatorname{nPr}\\left(#?,#?\\right)',
  nCr: '\\operatorname{nCr}\\left(#?,#?\\right)',
  '%': '\\%',
};

/**
 * Configure MathLive for local assets and the calculator's own keypad.
 * @return Editable expression field and read-only result field.
 */
export function configureMathDisplay(): { expression: MathfieldElement; result: MathfieldElement } {
  MathfieldElement.fontsDirectory = null;
  MathfieldElement.soundsDirectory = null;
  MathfieldElement.computeEngine = null;

  const expression = document.querySelector<MathfieldElement>('#expression')!;
  const result = document.querySelector<MathfieldElement>('#result')!;
  expression.smartFence = false;
  expression.letterShapeStyle = 'upright';
  expression.menuItems = [];
  expression.onInsertStyle = mathFont;
  expression.onScrollIntoView = preservePageScroll;
  configureTemplateEditing(expression);
  return { expression, result };
}

/**
 * Use the same sans-serif face for entries made with the physical keyboard.
 * @return MathLive insertion style.
 */
function mathFont(): typeof sansSerif {
  return sansSerif;
}

/** Leave page scrolling to the user so the keypad stays in view during entry. */
function preservePageScroll(): void {
  // MathLive still scrolls horizontally within the field to show the caret.
}

/**
 * Edit the active math selection using a key's LaTeX or a MathLive command.
 * @param expression Mathfield to edit.
 * @param key Label of the calculator key that was pressed.
 */
export function editExpression(expression: MathfieldElement, key: Exclude<EnabledKeyLabel, '='>): void {
  expression.focus();
  if (key === 'AC') {
    expression.executeCommand('deleteAll');
  } else if (key === 'DEL') {
    expression.executeCommand('deleteBackward');
  } else {
    const latex = keyLatex[key];
    if (/#[0@?]/.test(latex)) {
      insertTemplate(expression, latex, sansSerif);
    } else {
      expression.insert(latex, { format: 'latex', style: sansSerif, selectionMode: 'placeholder' });
    }
  }
}

/**
 * Show a numeric result in the read-only mathfield, or empty it if omitted.
 * @param result Mathfield that displays the result.
 * @param value Evaluation result to display.
 */
export function showResult(result: MathfieldElement, value?: number): void {
  result.setValue(value === undefined ? '' : `\\mathsf{${value}}`, { silenceNotifications: true });
}
