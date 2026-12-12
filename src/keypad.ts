import { convertLatexToMarkup } from 'mathlive';
import 'mathlive/static.css';

const answerFormatKeys = ['ENG', '<-', 'frac/decimal'] as const;

const fixedRows = [
  [...answerFormatKeys, 'AC', 'DEL'],
  ['7', '8', '9', '(', ')'],
  ['4', '5', '6', '×', '÷'],
  ['1', '2', '3', '+', '−'],
  ['0', '.', '(-)', 'ANS', '='],
] as const;

const scientificRows = {
  Math: [
    ['x²', 'x³', 'x⁻¹', '10ˣ', 'eˣ', '×10ⁿ'],
    ['√', '∛', 'ⁿ√', 'log', 'ln', 'logₐ'],
    ['|x|', 'x!', '∫', 'd/dx', 'x'],
    ['x/y', '^'],
  ],
  Trig: [
    ['sin', 'cos', 'tan', 'sin⁻¹', 'cos⁻¹', 'tan⁻¹'],
    ['sinh', 'cosh', 'tanh', 'sinh⁻¹', 'cosh⁻¹', 'tanh⁻¹'],
    ['°'],
  ],
  More: [
    ['π', 'e', 'i', '∠', 'Re', 'Im'],
    ['arg', 'conj', 'nPr', 'nCr', '%'],
  ],
} as const;

/** Identifier for a key in the calculator layout. */
type KeyLabel = typeof fixedRows[number][number] |
  typeof scientificRows[keyof typeof scientificRows][number][number];

/** Key identifier with an implemented calculator action. */
export type EnabledKeyLabel = Exclude<KeyLabel, typeof answerFormatKeys[number]>;

const disabledKeys = new Set<KeyLabel>(answerFormatKeys);
const textKeyLabels = new Set<KeyLabel>(['ENG', 'AC', 'DEL', 'ANS']);

const keyLabelLatex: Partial<Record<KeyLabel, string>> = {
  '<-': '\\leftarrow',
  '×': '\\times',
  '÷': '\\div',
  '−': '-',
  'x/y': '\\frac{x}{y}',
  '^': 'x^y',
  'x²': 'x^2',
  'x³': 'x^3',
  'x⁻¹': 'x^{-1}',
  '10ˣ': '10^x',
  'eˣ': 'e^x',
  '×10ⁿ': '\\times 10^n',
  '√': '\\sqrt{x}',
  '∛': '\\sqrt[3]{x}',
  'ⁿ√': '\\sqrt[n]{x}',
  log: '\\log',
  ln: '\\ln',
  'logₐ': '\\log_a',
  '|x|': '\\lvert x\\rvert',
  '∫': '\\int',
  'd/dx': '\\frac{d}{dx}',
  sin: '\\sin',
  cos: '\\cos',
  tan: '\\tan',
  'sin⁻¹': '\\sin^{-1}',
  'cos⁻¹': '\\cos^{-1}',
  'tan⁻¹': '\\tan^{-1}',
  sinh: '\\sinh',
  cosh: '\\cosh',
  tanh: '\\tanh',
  'sinh⁻¹': '\\sinh^{-1}',
  'cosh⁻¹': '\\cosh^{-1}',
  'tanh⁻¹': '\\tanh^{-1}',
  '°': '{}^{\\circ}',
  'π': '\\pi',
  '∠': '\\angle',
  Re: '\\operatorname{Re}',
  Im: '\\operatorname{Im}',
  arg: '\\arg',
  conj: '\\overline{x}',
  nPr: '{}_nP_r',
  nCr: '{}_nC_r',
  '%': '\\%',
};

const keyNames: Partial<Record<KeyLabel, string>> = {
  'x/y': 'Fraction',
  '^': 'Power',
  i: 'Imaginary unit',
  ENG: 'Engineering notation',
  '<-': 'Shift answer display left',
  'frac/decimal': 'Toggle fraction or decimal answer',
  AC: 'All clear',
  DEL: 'Delete backward',
  '(': 'Open parenthesis',
  ')': 'Close parenthesis',
  '×': 'Multiply',
  '÷': 'Divide',
  '−': 'Subtract',
  '(-)': 'Negation',
  ANS: 'Previous answer',
  '=': 'Equals',
  'x²': 'Square',
  'x³': 'Cube',
  'x⁻¹': 'Reciprocal',
  '10ˣ': 'Power of ten',
  'eˣ': 'Power of e',
  '×10ⁿ': 'Scientific notation',
  '√': 'Square root',
  '∛': 'Cube root',
  'ⁿ√': 'Nth root',
  'logₐ': 'Logarithm with custom base',
  '|x|': 'Absolute value',
  'x!': 'Factorial',
  '∫': 'Definite integral',
  'd/dx': 'Derivative at a point',
  x: 'Variable x',
  'sin⁻¹': 'Inverse sine',
  'cos⁻¹': 'Inverse cosine',
  'tan⁻¹': 'Inverse tangent',
  'sinh⁻¹': 'Inverse hyperbolic sine',
  'cosh⁻¹': 'Inverse hyperbolic cosine',
  'tanh⁻¹': 'Inverse hyperbolic tangent',
  '°': 'Degrees',
  '∠': 'Polar angle',
  Re: 'Real part',
  Im: 'Imaginary part',
  arg: 'Argument',
  conj: 'Complex conjugate',
  nPr: 'Permutations',
  nCr: 'Combinations',
};

/**
 * Check whether a keypad label has an action in the current calculator.
 * @param label Label to check.
 * @return Whether the key can dispatch an action.
 */
function isEnabledKey(label: KeyLabel): label is EnabledKeyLabel {
  return !disabledKeys.has(label);
}

/**
 * Build a labeled calculator key and disable it when its action is pending.
 * @param label Key to render.
 * @param onKey Callback to run when the key is pressed.
 * @return Button ready to add to a keypad.
 */
function createKey(label: KeyLabel, onKey: (key: EnabledKeyLabel) => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'key';
  button.dataset.key = label;
  button.setAttribute('aria-label', keyNames[label] ?? label);
  if (label === 'frac/decimal') {
    button.append('frac/', document.createElement('wbr'), 'decimal');
  } else if (textKeyLabels.has(label)) {
    button.textContent = label;
  } else {
    const math = document.createElement('span');
    math.className = 'key-math';
    math.setAttribute('aria-hidden', 'true');
    math.innerHTML = convertLatexToMarkup(`\\mathsf{${keyLabelLatex[label] ?? label}}`, {
      defaultMode: 'inline-math',
      letterShapeStyle: 'upright',
    });
    button.append(math);
  }
  if (isEnabledKey(label)) {
    const enabledLabel = label;
    /** Dispatch this calculator key. */
    function handleKeyClick(): void {
      onKey(enabledLabel);
    }
    button.addEventListener('click', handleKeyClick);
  } else {
    button.disabled = true;
  }
  return button;
}

/**
 * Render each configured row into the keypad in order.
 * @param container Grid that will contain the keys.
 * @param rows Button labels grouped into rows.
 * @param onKey Callback to run when a key is pressed.
 */
function renderRows(
  container: HTMLElement,
  rows: readonly (readonly KeyLabel[])[],
  onKey: (key: EnabledKeyLabel) => void,
): void {
  for (const row of rows) {
    const rowElement = document.createElement('div');
    rowElement.className = 'key-row';
    for (const label of row) rowElement.append(createKey(label, onKey));
    container.append(rowElement);
  }
}

/**
 * Render the fixed keypad and switchable scientific panels.
 * @param onKey Callback to run when a calculator key is pressed.
 */
export function renderKeypad(onKey: (key: EnabledKeyLabel) => void): void {
  const tabs = document.getElementById('scientific-tabs')!;
  const keypads = document.getElementById('keypads')!;
  const panels = document.getElementById('scientific-panels')!;
  const fixed = document.getElementById('fixed-keypad')!;
  const tabButtons: HTMLButtonElement[] = [];
  const panelElements: HTMLElement[] = [];
  let maxRows = 0;

  for (const [title, rows] of Object.entries(scientificRows)) {
    const id = title.toLowerCase();
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = `tab-${id}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `panel-${id}`);
    tab.textContent = title;
    const panel = document.createElement('div');
    panel.id = `panel-${id}`;
    panel.className = 'keypad';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    renderRows(panel, rows, onKey);
    maxRows = Math.max(maxRows, rows.length);
    tabs.append(tab);
    panels.append(panel);
    tabButtons.push(tab);
    panelElements.push(panel);
  }

  /**
   * Select one tab and expose only its panel to interaction.
   * @param activeIndex Index of the tab to activate.
   */
  function selectTab(activeIndex: number): void {
    for (const [index, tab] of tabButtons.entries()) {
      const isActive = index === activeIndex;
      tab.setAttribute('aria-selected', String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
      panelElements[index].hidden = !isActive;
    }
  }

  /**
   * Activate the selected scientific tab when its button is clicked.
   * @param event Click on the tab list.
   */
  function handleTabClick(event: MouseEvent): void {
    if (!(event.target instanceof HTMLButtonElement)) return;
    selectTab(tabButtons.indexOf(event.target));
  }

  /**
   * Move between and activate tabs with the standard keyboard shortcuts.
   * @param event Keyboard input on the tab list.
   */
  function handleTabKey(event: KeyboardEvent): void {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const count = tabButtons.length;
    const index = tabButtons.indexOf(event.target);
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + count - 1) % count; break;
      case 'ArrowRight': next = (index + 1) % count; break;
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    selectTab(next);
    tabButtons[next].focus();
  }

  tabs.addEventListener('click', handleTabClick);
  tabs.addEventListener('keydown', handleTabKey);
  panels.addEventListener('mousedown', preserveExpressionFocus);
  fixed.addEventListener('mousedown', preserveExpressionFocus);
  keypads.style.setProperty('--panel-rows', String(maxRows));
  keypads.style.setProperty('--fixed-rows', String(fixedRows.length));
  selectTab(0);
  renderRows(fixed, fixedRows, onKey);
}

/**
 * Keep a pointer press on a key from dropping the current math selection.
 * @param event Pointer-generated mouse press in a keypad.
 */
function preserveExpressionFocus(event: MouseEvent): void {
  if (event.target instanceof HTMLButtonElement) event.preventDefault();
}
