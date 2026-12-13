import { convertLatexToMarkup } from "mathlive";
import { isVariableKey, variableKeys } from "./calculator-memory";
import { reciprocalExponentLatex, unaryMinusLatex } from "./math-notation";
import "mathlive/static.css";

const answerKeys = ["ENG", "<-", "frac/decimal", "FACT", "STO"] as const;

const fixedRows = [
  [...answerKeys, "DEL", "AC"],
  ["7", "8", "9", "(", ")"],
  ["4", "5", "6", "×", "÷"],
  ["1", "2", "3", "+", "−"],
  ["0", ".", "(-)", "ANS", "="],
] as const;

const scientificRows = {
  General: [
    ["x²", "x³", "x⁻¹", "10ˣ", "eˣ", "×10ⁿ"],
    ["√", "∛", "ⁿ√", "log", "ln", "logₐ"],
    ["x/y", "^", "x", "e", "π", "i"],
    ["sin", "cos", "tan", "sin⁻¹", "cos⁻¹", "tan⁻¹"],
  ],
  Number: [
    ["mod", "gcd", "lcm", "floor", "ceil", "round"],
    ["min", "max", "sign", "rand", "randInt", "%"],
    ["nPr", "nCr", "|x|", "x!"],
    ["Re", "Im", "arg", "conj", "∠", "°"],
  ],
  Advanced: [
    ["∫", "d/dx", "∑", "∏", "lim", "relation"],
    ["sinh", "cosh", "tanh", "sinh⁻¹", "cosh⁻¹", "tanh⁻¹"],
    ["atan2", "sinc", "Γ", "erf", "erfc"],
    variableKeys,
  ],
} as const;

/** Key identifier dispatched by the calculator keypad. */
export type EnabledKeyLabel =
  | (typeof fixedRows)[number][number]
  | (typeof scientificRows)[keyof typeof scientificRows][number][number];

const keysRequiringAnswer = new Set<EnabledKeyLabel>(answerKeys);
const textKeyLabels = new Set<EnabledKeyLabel>([
  "ENG",
  "FACT",
  "STO",
  "AC",
  "DEL",
  "ANS",
]);

const keyLabelLatex: Partial<Record<EnabledKeyLabel, string>> = {
  relation: "=",
  "<-": "\\leftarrow",
  "×": "\\times",
  "÷": "\\div",
  "−": "-",
  "(-)": `(${unaryMinusLatex})`,
  "x/y": "\\frac{\\mathit{x}}{\\mathit{y}}",
  "^": "\\mathit{x}^{\\mathit{y}}",
  x: "\\mathit{x}",
  "x²": "\\mathit{x}^2",
  "x³": "\\mathit{x}^3",
  "x⁻¹": `\\mathit{x}${reciprocalExponentLatex}`,
  "10ˣ": "10^{\\mathit{x}}",
  eˣ: "e^{\\mathit{x}}",
  "×10ⁿ": "\\times 10^{\\mathit{n}}",
  "√": "\\sqrt{\\mathit{x}}",
  "∛": "\\sqrt[3]{\\mathit{x}}",
  "ⁿ√": "\\sqrt[\\mathit{n}]{\\mathit{x}}",
  log: "\\log",
  ln: "\\ln",
  logₐ: "\\log_{\\mathit{a}}",
  "|x|": "\\lvert\\mathit{x}\\rvert",
  "x!": "\\mathit{x}!",
  "∫": "\\int",
  "d/dx": "\\frac{d}{d\\mathit{x}}",
  "∑": "\\sum",
  "∏": "\\prod",
  lim: "\\lim",
  sin: "\\sin",
  cos: "\\cos",
  tan: "\\tan",
  "sin⁻¹": `\\sin${reciprocalExponentLatex}`,
  "cos⁻¹": `\\cos${reciprocalExponentLatex}`,
  "tan⁻¹": `\\tan${reciprocalExponentLatex}`,
  sinh: "\\sinh",
  cosh: "\\cosh",
  tanh: "\\tanh",
  "sinh⁻¹": `\\sinh${reciprocalExponentLatex}`,
  "cosh⁻¹": `\\cosh${reciprocalExponentLatex}`,
  "tanh⁻¹": `\\tanh${reciprocalExponentLatex}`,
  "°": "{}^{\\circ}",
  atan2: "\\operatorname{atan2}",
  sinc: "\\operatorname{sinc}",
  mod: "\\bmod",
  gcd: "\\gcd",
  lcm: "\\operatorname{lcm}",
  floor: "\\lfloor\\mathit{x}\\rfloor",
  ceil: "\\lceil\\mathit{x}\\rceil",
  round: "\\operatorname{round}",
  min: "\\min",
  max: "\\max",
  sign: "\\operatorname{sign}",
  rand: "\\operatorname{rand}",
  randInt: "\\operatorname{randInt}",
  π: "\\pi",
  "∠": "\\angle",
  Re: "\\operatorname{Re}",
  Im: "\\operatorname{Im}",
  arg: "\\arg",
  conj: "\\overline{\\mathit{x}}",
  nPr: "{}_{\\mathit{n}}P_{\\mathit{r}}",
  nCr: "{}_{\\mathit{n}}C_{\\mathit{r}}",
  "%": "\\%",
  Γ: "\\Gamma",
  erf: "\\operatorname{erf}",
  erfc: "\\operatorname{erfc}",
};

const keyNames: Partial<Record<EnabledKeyLabel, string>> = {
  relation: "Insert equals sign",
  "x/y": "Fraction",
  "^": "Power",
  i: "Imaginary unit",
  ENG: "Engineering notation",
  "<-": "Shift answer display left",
  "frac/decimal": "Toggle fraction or decimal answer",
  FACT: "Factorize the integer answer",
  STO: "Store the answer in a variable",
  AC: "All clear",
  DEL: "Delete backward",
  "(": "Open parenthesis",
  ")": "Close parenthesis",
  "×": "Multiply",
  "÷": "Divide",
  "−": "Subtract",
  "(-)": "Negation",
  ANS: "Previous answer",
  "=": "Equals",
  "x²": "Square",
  "x³": "Cube",
  "x⁻¹": "Reciprocal",
  "10ˣ": "Power of ten",
  eˣ: "Power of e",
  "×10ⁿ": "Scientific notation",
  "√": "Square root",
  "∛": "Cube root",
  "ⁿ√": "Nth root",
  logₐ: "Logarithm with custom base",
  "|x|": "Absolute value",
  "x!": "Factorial",
  "∫": "Definite integral",
  "d/dx": "Derivative at a point",
  "∑": "Summation",
  "∏": "Product",
  lim: "Limit",
  x: "Variable x",
  "sin⁻¹": "Inverse sine",
  "cos⁻¹": "Inverse cosine",
  "tan⁻¹": "Inverse tangent",
  "sinh⁻¹": "Inverse hyperbolic sine",
  "cosh⁻¹": "Inverse hyperbolic cosine",
  "tanh⁻¹": "Inverse hyperbolic tangent",
  "°": "Degrees",
  atan2: "Two-argument inverse tangent of y and x",
  sinc: "Sinc",
  mod: "Modulo",
  gcd: "Greatest common divisor",
  lcm: "Least common multiple",
  floor: "Floor",
  ceil: "Ceiling",
  round: "Round",
  min: "Minimum",
  max: "Maximum",
  sign: "Sign",
  rand: "Random number",
  randInt: "Random integer",
  "∠": "Polar angle",
  Re: "Real part",
  Im: "Imaginary part",
  arg: "Argument",
  conj: "Complex conjugate",
  nPr: "Permutations",
  nCr: "Combinations",
  Γ: "Gamma",
  erf: "Error function",
  erfc: "Complementary error function",
};

/**
 * Build a labeled calculator key and disable actions that need an answer.
 * @param label Key to render.
 * @param onKey Callback to run when the key is pressed.
 * @return Button ready to add to a keypad.
 */
function createKey(
  label: EnabledKeyLabel,
  onKey: (key: EnabledKeyLabel) => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "key";
  button.dataset.key = label;
  button.setAttribute("aria-label", keyNames[label] ?? label);
  if (label === "frac/decimal") {
    button.append("frac/", document.createElement("wbr"), "dec");
  } else if (textKeyLabels.has(label)) {
    button.textContent = label;
  } else {
    const math = document.createElement("span");
    math.className = "key-math";
    math.setAttribute("aria-hidden", "true");
    const latex = keyLabelLatex[label] ?? (isVariableKey(label) ? `\\mathit{${label}}` : label);
    math.innerHTML = convertLatexToMarkup(
      `\\mathsf{${latex}}`,
      {
        defaultMode: "inline-math",
        letterShapeStyle: "upright",
      },
    );
    button.append(math);
  }
  button.disabled = keysRequiringAnswer.has(label);
  button.addEventListener("click", handleKeyClick);
  return button;

  /** Dispatch this calculator key. */
  function handleKeyClick(): void {
    onKey(label);
  }
}

/**
 * Render each configured row into the keypad in order.
 * @param container Grid that will contain the keys.
 * @param rows Button labels grouped into rows.
 * @param onKey Callback to run when a key is pressed.
 */
function renderRows(
  container: HTMLElement,
  rows: readonly (readonly EnabledKeyLabel[])[],
  onKey: (key: EnabledKeyLabel) => void,
): void {
  for (const row of rows) {
    const rowElement = document.createElement("div");
    rowElement.className = "key-row";
    for (const label of row) rowElement.append(createKey(label, onKey));
    container.append(rowElement);
  }
}

/**
 * Render the keypads and connect the scientific and variable tabs.
 * @param onKey Callback to run when a calculator key is pressed.
 * @param onVariablesOpen Callback when the variable panel becomes visible.
 * @return Callback that restores the most recently selected scientific panel.
 */
export function renderKeypad(onKey: (key: EnabledKeyLabel) => void, onVariablesOpen: () => void): () => void {
  const tabs = document.getElementById("scientific-tabs")!;
  const keypads = document.getElementById("keypads")!;
  const panels = document.getElementById("scientific-panels")!;
  const fixed = document.getElementById("fixed-keypad")!;
  const symbols = document.getElementById("panel-symbols")!;
  const tabButtons: HTMLButtonElement[] = [];
  const panelElements: HTMLElement[] = [];
  let maxRows = 0;
  let selectedIndex = 0;
  let scientificIndex = 0;
  let swipeStart: Touch | undefined;

  for (const [title, rows] of Object.entries(scientificRows)) {
    const panel = document.createElement("div");
    panel.className = "keypad";
    renderRows(panel, rows, onKey);
    maxRows = Math.max(maxRows, rows.length);
    panels.append(panel);
    addTab(title, panel);
  }
  const variablesIndex = tabButtons.length;
  addTab("Symbols", symbols);

  /**
   * Create a tab linked to its accessible panel.
   * @param title Label displayed in the tab row.
   * @param panel Content shown when the tab is selected.
   */
  function addTab(title: string, panel: HTMLElement): void {
    const id = title.toLowerCase();
    const tab = document.createElement("button");
    tab.type = "button";
    tab.id = `tab-${id}`;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", `panel-${id}`);
    tab.textContent = title;
    panel.id = `panel-${id}`;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    tabs.append(tab);
    tabButtons.push(tab);
    panelElements.push(panel);
  }

  /**
   * Select one tab and expose only its panel to interaction.
   * @param activeIndex Index of the tab to activate.
   */
  function selectTab(activeIndex: number): void {
    const showVariables = activeIndex === variablesIndex;
    const openedVariables = showVariables && selectedIndex !== activeIndex;
    selectedIndex = activeIndex;
    if (!showVariables) scientificIndex = activeIndex;
    for (const [index, tab] of tabButtons.entries()) {
      const isActive = index === activeIndex;
      tab.setAttribute("aria-selected", String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
      panelElements[index].hidden = !isActive;
    }
    panels.hidden = showVariables;
    fixed.hidden = showVariables;
    if (openedVariables) onVariablesOpen();
  }

  /** Restore the scientific and fixed keys after inserting a variable. */
  function restoreKeypad(): void {
    selectTab(scientificIndex);
  }

  /**
   * Activate the selected tab when its button is clicked.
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
      case "ArrowLeft":
        next = (index + count - 1) % count;
        break;
      case "ArrowRight":
        next = (index + 1) % count;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    selectTab(next);
    tabButtons[next].focus();
  }

  /**
   * Track the start of a single-finger gesture over the scientific panel.
   * @param event Touch beginning in the panel.
   */
  function startPanelSwipe(event: TouchEvent): void {
    swipeStart = event.touches.length === 1 ? event.touches[0] : undefined;
  }

  /**
   * Switch panels on a horizontal swipe and suppress the associated key click.
   * @param event Completed touch gesture in the panel.
   */
  function endPanelSwipe(event: TouchEvent): void {
    const start = swipeStart;
    clearPanelSwipe();
    const end = event.changedTouches[0];
    if (
      !start ||
      event.touches.length > 0 ||
      end?.identifier !== start.identifier
    )
      return;
    const distanceX = end.clientX - start.clientX;
    const distanceY = end.clientY - start.clientY;
    if (
      Math.abs(distanceX) < 40 ||
      Math.abs(distanceX) <= 1.25 * Math.abs(distanceY)
    )
      return;

    if (event.cancelable) event.preventDefault();
    const next = selectedIndex + (distanceX < 0 ? 1 : -1);
    if (next >= 0 && next < variablesIndex) selectTab(next);
  }

  /** Discard an ended or canceled panel gesture. */
  function clearPanelSwipe(): void {
    swipeStart = undefined;
  }

  tabs.addEventListener("click", handleTabClick);
  tabs.addEventListener("keydown", handleTabKey);
  panels.addEventListener("touchstart", startPanelSwipe, { passive: true });
  panels.addEventListener("touchend", endPanelSwipe, { passive: false });
  panels.addEventListener("touchcancel", clearPanelSwipe);
  panels.addEventListener("mousedown", preserveExpressionFocus);
  fixed.addEventListener("mousedown", preserveExpressionFocus);
  keypads.style.setProperty("--panel-rows", String(maxRows));
  keypads.style.setProperty("--fixed-rows", String(fixedRows.length));
  selectTab(0);
  renderRows(fixed, fixedRows, onKey);
  return restoreKeypad;
}

/**
 * Keep a pointer press on a key from dropping the current math selection.
 * @param event Pointer-generated mouse press in a keypad.
 */
function preserveExpressionFocus(event: MouseEvent): void {
  if (event.target instanceof HTMLButtonElement) event.preventDefault();
}
