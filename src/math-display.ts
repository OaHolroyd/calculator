import { MathfieldElement } from 'mathlive';
import type { EnabledKeyLabel } from './keypad';
import { formatMathNotation, reciprocalExponentLatex, styleVariableX, unaryMinusLatex } from './math-notation';
import './math-font.css';
import mathTypography from './math-font.css?inline';
import { configureTemplateEditing, insertTemplate } from './math-templates';

const sansSerif = { fontFamily: 'sans-serif' } as const;

/** Keypad actions handled by the MathLive editor. */
export type ExpressionKey = Exclude<EnabledKeyLabel, '=' | 'FACT' | 'STO' | 'ENG' | '<-' | 'frac/decimal'>;

const keyLatex: Record<Exclude<ExpressionKey, 'AC' | 'DEL' | '(' | ')'>, string> = {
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
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
  E: 'E',
  F: 'F',
  'x/y': '\\frac{#@}{#?}',
  '^': '#@^{#?}',
  i: 'i',
  '×': '\\times',
  '÷': '\\div',
  '+': '+',
  '−': '-',
  '.': '.',
  '(-)': unaryMinusLatex,
  ANS: '\\operatorname{Ans}',
  relation: '=',
  'x²': '#@^2',
  'x³': '#@^3',
  'x⁻¹': `#@${reciprocalExponentLatex}`,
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
  '∑': '\\sum_{x=#?}^{#?}{#0}',
  '∏': '\\prod_{x=#?}^{#?}{#0}',
  lim: '\\lim_{x\\to #?}{#0}',
  x: 'x',
  sin: '\\sin\\left(#0\\right)',
  cos: '\\cos\\left(#0\\right)',
  tan: '\\tan\\left(#0\\right)',
  'sin⁻¹': `\\sin${reciprocalExponentLatex}\\left(#0\\right)`,
  'cos⁻¹': `\\cos${reciprocalExponentLatex}\\left(#0\\right)`,
  'tan⁻¹': `\\tan${reciprocalExponentLatex}\\left(#0\\right)`,
  sinh: '\\sinh\\left(#0\\right)',
  cosh: '\\cosh\\left(#0\\right)',
  tanh: '\\tanh\\left(#0\\right)',
  'sinh⁻¹': `\\sinh${reciprocalExponentLatex}\\left(#0\\right)`,
  'cosh⁻¹': `\\cosh${reciprocalExponentLatex}\\left(#0\\right)`,
  'tanh⁻¹': `\\tanh${reciprocalExponentLatex}\\left(#0\\right)`,
  '°': '#@^{\\circ}',
  atan2: '\\operatorname{atan2}\\left(#0,#?\\right)',
  sinc: '\\operatorname{sinc}\\left(#0\\right)',
  mod: '\\operatorname{mod}\\left(#0,#?\\right)',
  gcd: '\\gcd\\left(#0,#?\\right)',
  lcm: '\\operatorname{lcm}\\left(#0,#?\\right)',
  floor: '\\left\\lfloor #0\\right\\rfloor',
  ceil: '\\left\\lceil #0\\right\\rceil',
  round: '\\operatorname{round}\\left(#0\\right)',
  min: '\\min\\left(#0,#?\\right)',
  max: '\\max\\left(#0,#?\\right)',
  sign: '\\operatorname{sign}\\left(#0\\right)',
  rand: '\\operatorname{rand}\\left(\\right)',
  randInt: '\\operatorname{randInt}\\left(#0,#?\\right)',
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
  'Γ': '\\Gamma\\left(#0\\right)',
  erf: '\\operatorname{erf}\\left(#0\\right)',
  erfc: '\\operatorname{erfc}\\left(#0\\right)',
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
  for (const field of [expression, result]) {
    const style = document.createElement('style');
    style.textContent = `
      ${mathTypography}
      .calculator-unary-minus { display: inline-block; transform: scaleX(0.65); }

      :host([data-placeholder-selected]) .ML__selection { visibility: hidden; }

      :host .calculator-placeholder[data-atom-id] {
        position: relative;
        color: transparent;
      }

      .calculator-placeholder::after {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: 0.7em;
        height: 0.7em;
        box-sizing: border-box;
        border: max(1px, 0.055em) solid var(--placeholder-color);
        border-radius: 0.08em;
        transform: translate(-50%, -50%);
        pointer-events: none;
      }

      :host([data-placeholder-selected]:focus) .calculator-placeholder.ML__selected::after {
        border: 0;
        border-radius: 0;
        background: var(--selection-color);
      }
    `;
    field.shadowRoot?.append(style);
    const content = field.shadowRoot?.querySelector('[part="content"]');
    if (content) {
      new MutationObserver(updateGlyphStyles).observe(content, { childList: true });
      updateGlyphStyles();
    }

    /** Style variables on each render and mark placeholders in the editable field. */
    function updateGlyphStyles(): void {
      if (!content) return;
      styleVariableX(content);
      if (field !== expression) return;
      for (const atom of content.querySelectorAll('[data-atom-id]')) {
        if (!atom.childElementCount && atom.textContent === expression.placeholderSymbol) {
          atom.classList.add('calculator-placeholder');
        }
      }
    }
  }
  expression.smartFence = true;
  expression.letterShapeStyle = 'upright';
  expression.menuItems = [];
  result.menuItems = [];
  expression.onInsertStyle = mathFont;
  expression.onScrollIntoView = preservePageScroll;
  configureTemplateEditing(expression);
  expression.addEventListener('selection-change', updatePlaceholderSelection);
  expression.addEventListener('input', updatePlaceholderSelection);
  return { expression, result };

  /** Show a solid square when the entire selection is a single placeholder. */
  function updatePlaceholderSelection(): void {
    const { ranges } = expression.selection;
    const [range] = ranges;
    expression.toggleAttribute('data-placeholder-selected', ranges.length === 1 &&
      range[1] - range[0] === 1 && expression.getValue(range, 'latex-unstyled') === '\\placeholder{}');
  }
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
  // MathLive still scrolls the expression in both axes to show the caret.
}

/**
 * Edit the active math selection using a key's LaTeX or a MathLive command.
 * @param expression Mathfield to edit.
 * @param key Label of the calculator key that was pressed.
 */
export function editExpression(expression: MathfieldElement, key: ExpressionKey): void {
  expression.focus();
  if (key === 'AC') {
    expression.executeCommand('deleteAll');
  } else if (key === 'DEL') {
    expression.executeCommand('deleteBackward');
  } else if (key === '(' || key === ')') {
    expression.executeCommand(['typedText', key, { focus: false, feedback: false, simulateKeystroke: true }]);
  } else {
    const latex = keyLatex[key];
    if (key === 'rand' || /#[0@?]/.test(latex)) {
      insertTemplate(expression, latex, sansSerif);
    } else {
      insertPlainMath(expression, latex);
    }
  }
}

/**
 * Insert styled LaTeX at the mathfield's current selection.
 * @param expression Mathfield to edit.
 * @param latex LaTeX to insert without linked template slots.
 */
export function insertPlainMath(expression: MathfieldElement, latex: string): void {
  expression.insert(latex, {
    format: 'latex', style: sansSerif, selectionMode: 'placeholder', scrollIntoView: true,
  });
}

/**
 * Show formatted LaTeX in the read-only mathfield, or clear it if omitted.
 * @param result Mathfield that displays the result.
 * @param latex Evaluation result to display.
 */
export function showResult(result: MathfieldElement, latex?: string): void {
  if (latex === undefined) delete result.dataset.answerLatex;
  else result.dataset.answerLatex = latex;
  result.tabIndex = latex === undefined ? -1 : 0;
  result.setValue(latex === undefined ? '' : `\\mathsf{${formatMathNotation(latex)}}`, {
    silenceNotifications: true,
  });
}

/**
 * Detect when a rendered answer is wider than the result viewport.
 * @param result Read-only mathfield containing the answer.
 * @param onOverflow Callback when the formula exceeds the available width.
 */
export function observeResultOverflow(result: MathfieldElement, onOverflow: () => void): void {
  const content = result.shadowRoot?.querySelector<HTMLElement>('[part="content"]');
  if (!content) return;

  const resize = new ResizeObserver(checkWidth);
  let formula: Element | null = null;
  resize.observe(content);
  new MutationObserver(observeFormula).observe(content, { childList: true });
  observeFormula();

  /** Observe the new formula after MathLive replaces its rendered content. */
  function observeFormula(): void {
    const next = content?.querySelector('.ML__latex') ?? null;
    if (next === formula) return;
    if (formula) resize.unobserve(formula);
    formula = next;
    if (formula) resize.observe(formula);
  }

  /** Compare intrinsic formula width with the available width after layout. */
  function checkWidth(): void {
    if (!content?.clientWidth || !formula) return;
    const style = getComputedStyle(content);
    const available = content.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (formula.getBoundingClientRect().width > available + 1) onOverflow();
  }
}
