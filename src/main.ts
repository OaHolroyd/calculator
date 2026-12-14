import { configureAnswerCopy } from './answer-copy';
import {
  getVariableBindings, isVariableKey, loadCalculatorMemory, saveCalculatorMemory, type StoredValue, type VariableKey,
} from './calculator-memory';
import {
  addHistoryEntry, loadCalculationHistory, saveCalculationHistory, type CalculationHistoryEntry,
} from './calculation-history';
import { configureConstantsPanel } from './constants-panel';
import {
  cancelEvaluation, evaluateExpression,
  type Answer, type EvaluationRequest, type EvaluationResponse,
} from './evaluator';
import { configureHistoryView } from './history-view';
import { renderKeypad, type EnabledKeyLabel } from './keypad';
import { configureMathDisplay, editExpression, insertPlainMath, observeResultOverflow, showResult } from './math-display';
import { formatMathNotation } from './math-notation';
import { restoreTemplateExpression } from './math-templates';
import { configureSettingsBar, type SettingKey } from './settings-bar';
import type { DisplayOptions, CalculatorSettings } from './settings';
import { configureVariablesPanel } from './variables-panel';
import './style.css';

/** Input saved while the editor temporarily collects a value. */
type SavedExpression = {
  original: string;
  position: number;
  latex: string;
};

/** Expression saved while CALC collects values from the keypad. */
type PendingCalculation = SavedExpression & {
  unknowns: readonly string[];
  values: Record<string, Answer['value']>;
  index: number;
};

/** Presentation currently applied to the answer on screen. */
type AnswerMode = DisplayOptions['displayMode'] | 'mixed' | 'factorize';

/** Actions available for the last submitted input. */
type EvaluationOffer = { latex: string } & (
  { kind: 'equation' } | { kind: 'variables'; unknowns: readonly string[] }
);

const answerContinuations = new Set([
  '+', '−', '-', '×', '*', '÷', '/', '^', 'x²', 'x³', 'x⁻¹', 'x/y', '×10ⁿ', 'x!', '!', '%', '°', '∠',
]);

const { expression, result } = configureMathDisplay();
const answerStatus = document.querySelector<HTMLElement>('#answer-status')!;
const choices = document.querySelector<HTMLElement>('#evaluation-choices')!;
const calcChoice = document.querySelector<HTMLButtonElement>('#choose-calc')!;
const evalChoice = document.querySelector<HTMLButtonElement>('#choose-eval')!;
const solveChoice = document.querySelector<HTMLButtonElement>('#choose-solv')!;
const memory = loadCalculatorMemory();
const history = loadCalculationHistory();
const historyView = configureHistoryView(history, recallExpression, clearHistory);
const refreshVariables = configureVariablesPanel(memory, insertVariable, saveVariableChanges);
let settings = configureSettingsBar(applySettings);
let displayedAnswer: Answer | undefined;
let currentHistoryEntry: CalculationHistoryEntry | undefined;
let engineeringExponent: number | undefined;
let answerMode: AnswerMode = settings.displayMode;
let canFallBackToEngineering = false;
let pendingStore: StoredValue | undefined;
let offer: EvaluationOffer | undefined;
let calculation: PendingCalculation | undefined;
let solveGuess: SavedExpression | undefined;
let evaluationRequest = 0;
let submittedExpression: string | undefined;
let copyFeedback: { previousMessage: string; previousError: boolean; timer: number } | undefined;

const returnToKeypad = renderKeypad(handleKey, openVariables);
configureConstantsPanel(insertConstant);
const storeButton = document.querySelector<HTMLButtonElement>('[data-key="STO"]')!;
const factorizeButton = document.querySelector<HTMLButtonElement>('[data-key="FACT"]')!;
const decimalButton = document.querySelector<HTMLButtonElement>('[data-key="frac/decimal"]')!;
const engineeringButton = document.querySelector<HTMLButtonElement>('[data-key="ENG"]')!;
const exponentButton = document.querySelector<HTMLButtonElement>('[data-key="<-"]')!;
const advancedTab = document.querySelector<HTMLButtonElement>('#tab-advanced')!;
storeButton.setAttribute('aria-pressed', 'false');
expression.addEventListener('pointerup', resumeEditingExpression, { capture: true });
expression.addEventListener('keydown', prepareKeyboardEntry, { capture: true });
expression.addEventListener('beforeinput', handleBeforeExpressionInput, { capture: true });
expression.addEventListener('input', handleExpressionInput);
calcChoice.addEventListener('click', startCalculation);
evalChoice.addEventListener('click', evaluateSymbolically);
solveChoice.addEventListener('click', solveSubmittedEquation);
document.addEventListener('selectstart', preventNativeSelection);
observeResultOverflow(result, useEngineeringForOverflow);
configureAnswerCopy(result, showCopyFeedback);

/**
 * Restrict native text selection to the constants search field.
 * @param event Native selection event from the page.
 */
function preventNativeSelection(event: Event): void {
  if (!(event.target instanceof HTMLInputElement && event.target.type === 'search')) event.preventDefault();
}

/**
 * Dispatch the keypad action for the current calculator mode.
 * @param key Label of the key that was pressed.
 */
function handleKey(key: EnabledKeyLabel): void {
  if (pendingStore !== undefined) {
    if (isVariableKey(key)) {
      memory.variables[key] = pendingStore;
      saveVariableChanges();
      finishStore();
      setAnswerStatus(`Stored in ${key}`);
      return;
    }
    finishStore();
    if (key === 'STO') return;
  }

  if (key === '=') {
    expression.focus();
    void submitExpression();
  } else if (key === 'STO') {
    if (!storeButton.disabled && memory.ans) {
      pendingStore = memory.ans;
      storeButton.setAttribute('aria-pressed', 'true');
      setAnswerStatus('Choose A–F to store');
      advancedTab.click();
    }
  } else if (key === 'FACT' || key === 'ENG' || key === '<-' || key === 'frac/decimal') {
    formatDisplayedAnswer(key);
  } else if (key === 'AC' && (calculation || solveGuess)) {
    evaluationRequest++;
    cancelEvaluation();
    submittedExpression = undefined;
    if (solveGuess) {
      restoreInput(solveGuess);
      solveGuess = undefined;
    } else {
      restoreCalculation();
    }
  } else {
    if (key !== 'AC' && key !== 'DEL') startNewExpression(answerContinuations.has(key));
    editExpression(expression, key);
    if (key === 'AC') handleExpressionInput();
  }
}

/** Show the current slots after dismissing any active STO prompt. */
function openVariables(): void {
  if (pendingStore !== undefined) finishStore();
  refreshVariables();
}

/**
 * Return to the previous keypad and insert the selected variable reference.
 * @param key Slot name to insert.
 */
function insertVariable(key: VariableKey): void {
  returnToKeypad();
  handleKey(key);
}

/**
 * Return from the picker and insert a constant at the expression's saved selection.
 * @param latex Symbol selected from the constants list.
 */
function insertConstant(latex: string): void {
  const selection = expression.selection;
  returnToKeypad();
  submittedExpression = undefined;
  expression.focus();
  expression.selection = selection;
  insertPlainMath(expression, latex);
}

/** Persist slot changes and dismiss evaluation choices based on old bindings. */
function saveVariableChanges(): void {
  saveCalculatorMemory(memory);
  hideEvaluationChoices();
}

/**
 * Show a calculator message with the appropriate visual emphasis.
 * @param message Message to display, or an empty string to hide it.
 * @param error Whether this message reports an error.
 */
function setAnswerStatus(message: string, error = false): void {
  window.clearTimeout(copyFeedback?.timer);
  copyFeedback = undefined;
  answerStatus.toggleAttribute('data-error', error);
  answerStatus.textContent = message;
}

/**
 * Show brief clipboard feedback and restore any previous calculator message after it.
 * @param copied Whether the browser accepted the clipboard write.
 */
function showCopyFeedback(copied: boolean): void {
  const previousMessage = copyFeedback?.previousMessage ?? answerStatus.textContent ?? '';
  const previousError = copyFeedback?.previousError ?? answerStatus.hasAttribute('data-error');
  setAnswerStatus(copied ? 'Copied' : 'Could not copy');
  copyFeedback = { previousMessage, previousError, timer: window.setTimeout(restoreStatus, 1200) };

  /** Restore the message that preceded the clipboard feedback. */
  function restoreStatus(): void {
    setAnswerStatus(previousMessage, previousError);
  }
}

/** Exit answer storage and clear its prompt. */
function finishStore(): void {
  pendingStore = undefined;
  storeButton.setAttribute('aria-pressed', 'false');
  setAnswerStatus('');
}

/** Keep the existing expression available for editing after a tap in the field. */
function resumeEditingExpression(): void {
  submittedExpression = undefined;
}

/**
 * Clear the submitted expression before MathLive processes a printable keystroke.
 * @param event Physical keyboard event from the expression editor.
 */
function prepareKeyboardEntry(event: KeyboardEvent): void {
  if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.isComposing) {
    startNewExpression(answerContinuations.has(event.key));
  }
}

/**
 * Submit Enter immediately and prepare the editor for insertions such as paste.
 * @param event MathLive's event before changing the expression.
 */
function handleBeforeExpressionInput(event: InputEvent): void {
  if (event.isTrusted) return;
  const type = event.inputType || event.data;
  if (type === 'insertLineBreak') {
    event.preventDefault();
    handleKey('=');
  } else if (type?.startsWith('insert')) {
    startNewExpression();
  } else if (type?.startsWith('delete')) {
    submittedExpression = undefined;
  }
}

/**
 * Begin a new expression after a submission.
 * @param useAnswer Whether an operator needs the previous answer as its first operand.
 */
function startNewExpression(useAnswer = false): void {
  const submitted = submittedExpression;
  submittedExpression = undefined;
  if (submitted === undefined || submitted !== expression.value) return;
  expression.setValue('', { silenceNotifications: true });
  handleExpressionInput();
  if (useAnswer && !calculation) editExpression(expression, 'ANS');
}

/** Clear the result when the expression changes. */
function handleExpressionInput(): void {
  // MathLive can dispatch an input notification after the expression was submitted.
  if (submittedExpression === expression.value) return;
  submittedExpression = undefined;
  evaluationRequest++;
  cancelEvaluation();
  if (pendingStore !== undefined) finishStore();
  hideEvaluationChoices();
  clearResult();
  if (calculation) {
    promptForVariable();
  } else if (solveGuess) {
    promptForSolveGuess();
  } else {
    setAnswerStatus('');
  }
}

/**
 * Replace the current input with a saved expression and resume editing at its end.
 * @param latex Editable expression LaTeX from history.
 */
function recallExpression(latex: string): void {
  calculation = undefined;
  solveGuess = undefined;
  submittedExpression = undefined;
  restoreTemplateExpression(expression, formatMathNotation(latex));
  handleExpressionInput();
  expression.focus();
  expression.position = expression.lastOffset;
}

/** Remove saved history while preserving the current calculation and memory. */
function clearHistory(): void {
  history.length = 0;
  currentHistoryEntry = undefined;
  saveCalculationHistory(history);
}

/**
 * Evaluate an expression or offer the available equation or variable actions.
 * @return Completion of the variable check and its resulting action.
 */
async function submitExpression(): Promise<void> {
  const latex = expression.getValue('latex-unstyled').trim();
  if (solveGuess) {
    await submitSolveGuess(latex, solveGuess);
    return;
  }
  if (calculation) {
    await acceptVariableValue(latex);
    return;
  }
  if (!latex) return;
  submittedExpression = expression.value;
  hideEvaluationChoices();
  clearResult();
  const display = settings;
  const response = await runComputation({
    operation: 'evaluate', latex, angleUnit: settings.angleUnit, display,
    previousAnswer: memory.ans?.value ?? 0, variables: getVariableBindings(memory),
  });
  if (response && latex === expression.getValue('latex-unstyled').trim()) publishResult(response, latex, display);
}

/**
 * Run one computation and suppress progress or results superseded by later input.
 * @param request Operation and its calculator state.
 * @return The response if it still belongs to the current computation.
 */
async function runComputation(request: EvaluationRequest): Promise<EvaluationResponse | undefined> {
  const generation = ++evaluationRequest;
  setAnswerStatus('');
  const checkingTimer = window.setTimeout(showCheckingStatus, 300);
  try {
    const response = await evaluateExpression(request, settings.timeoutMs);
    if (generation !== evaluationRequest) return undefined;
    setAnswerStatus('');
    return response;
  } finally {
    window.clearTimeout(checkingTimer);
  }

  /** Show progress only if the current computation takes long enough. */
  function showCheckingStatus(): void {
    if (generation === evaluationRequest) setAnswerStatus('Checking expression…');
  }
}

/**
 * Display a result, the available evaluation choices, or a calculation error.
 * @param response Current computation response.
 * @param latex Expression that produced the response.
 * @param display Preferences used when formatting the response.
 */
function publishResult(response: EvaluationResponse, latex: string, display: DisplayOptions): void {
  if (response.kind === 'answer') {
    currentHistoryEntry = addHistoryEntry(history, expression.value, response.answer.latex);
    showAnswer(response.answer, display);
    historyView.refresh();
    return;
  }
  clearResult();
  if (response.kind === 'symbolic') {
    addHistoryEntry(history, expression.value, response.latex);
    showResult(result, response.latex);
    historyView.refresh();
    return;
  }
  submittedExpression = undefined;
  if (response.kind === 'variables') {
    showEvaluationChoices({ kind: 'variables', latex, unknowns: response.names });
  } else if (response.kind === 'equation') {
    showEvaluationChoices({ kind: 'equation', latex });
  } else if (response.kind === 'solve-guess') {
    startSolveGuess(latex);
  } else if (response.kind === 'error') {
    setAnswerStatus(response.message, true);
  }
}

/**
 * Display a calculated answer and retain its exact value for Ans.
 * @param answer Calculator value and formatted LaTeX.
 * @param display Preferences used to format the answer.
 */
function showAnswer(answer: Answer, display: DisplayOptions): void {
  memory.ans = { value: answer.value, exactLatex: answer.exactLatex };
  saveCalculatorMemory(memory);
  displayedAnswer = answer;
  answerMode = settings.displayMode;
  updateAnswerKeys();
  if (display.displayMode !== settings.displayMode || display.precision !== settings.precision ||
    display.complexFormat !== settings.complexFormat) {
    void applyAnswerFormat(answerMode);
  } else {
    showNumericResult(answer.latex, answerMode, answer.exponent);
  }
}

/**
 * Display a numeric presentation and allow a fallback if it is too wide.
 * @param latex Formatted numeric answer.
 * @param mode Presentation used for the displayed answer.
 * @param exponent Current engineering exponent, if any.
 */
function showNumericResult(latex: string, mode: AnswerMode, exponent?: number): void {
  answerMode = mode;
  engineeringExponent = exponent;
  canFallBackToEngineering = mode !== 'eng';
  showResult(result, latex);
  if (currentHistoryEntry && currentHistoryEntry.answer !== latex) {
    currentHistoryEntry.answer = latex;
    saveCalculationHistory(history);
    historyView.refresh();
  }
}

/** Reformat a wide numeric answer in engineering notation for this result. */
function useEngineeringForOverflow(): void {
  if (canFallBackToEngineering && !answerStatus.textContent) void applyAnswerFormat('eng');
}

/** Clear the displayed result while retaining the previous answer. */
function clearResult(): void {
  displayedAnswer = undefined;
  currentHistoryEntry = undefined;
  engineeringExponent = undefined;
  canFallBackToEngineering = false;
  if (result.value) showResult(result);
  updateAnswerKeys();
}

/** Enable answer controls according to the available value and its current display form. */
function updateAnswerKeys(): void {
  storeButton.disabled = !displayedAnswer;
  factorizeButton.disabled = !displayedAnswer?.canFactorize;
  decimalButton.disabled = !displayedAnswer || (!displayedAnswer.canApproximate &&
    (settings.complexFormat === 'rect' || displayedAnswer.canUseEngineering));
  engineeringButton.disabled = !displayedAnswer?.canUseEngineering;
  exponentButton.disabled = engineeringButton.disabled;
}

/**
 * Apply a keypad override to the current answer's display mode.
 * @param key Answer formatting control that was pressed.
 */
function formatDisplayedAnswer(key: 'FACT' | 'ENG' | '<-' | 'frac/decimal'): void {
  if (key === 'FACT') {
    void applyAnswerFormat('factorize');
  } else if (key === 'frac/decimal') {
    const mode = answerMode === 'dec' ? 'frac'
      : answerMode === 'frac' && displayedAnswer?.canUseMixedFraction ? 'mixed' : 'dec';
    void applyAnswerFormat(mode);
  } else {
    const exponent = engineeringExponent === undefined ? undefined
      : engineeringExponent + (key === 'ENG' ? -3 : 3);
    void applyAnswerFormat('eng', exponent);
  }
}

/**
 * Render the stored numeric answer in a requested form without reevaluating the input.
 * @param mode Display mode, mixed fraction, or prime factorization.
 * @param exponent Engineering exponent when shifting an existing display.
 * @return Completion of the current display update.
 */
async function applyAnswerFormat(mode: AnswerMode, exponent?: number): Promise<void> {
  const answer = displayedAnswer;
  if (!answer) return;
  canFallBackToEngineering = false;
  const specialFormat = mode === 'mixed' || mode === 'factorize';
  const response = await runComputation({
    operation: specialFormat ? mode : 'display',
    value: answer.value, angleUnit: settings.angleUnit, exponent, approximate: answer.approximate,
    exactPresentation: answer.exactPresentation,
    display: { ...settings, displayMode: specialFormat ? settings.displayMode : mode },
  });
  if (!response || answer !== displayedAnswer) return;
  if (response.kind === 'formatted') {
    showNumericResult(response.latex, mode, response.exponent);
    updateAnswerKeys();
  } else if (response.kind === 'error') {
    setAnswerStatus(response.message, true);
  }
}

/**
 * Offer the actions appropriate for the current equation or unresolved variables.
 * @param next Choices and the input to use when one is selected.
 */
function showEvaluationChoices(next: EvaluationOffer): void {
  offer = next;
  calcChoice.hidden = next.kind !== 'variables';
  evalChoice.hidden = calcChoice.hidden;
  solveChoice.hidden = next.kind !== 'equation';
  choices.hidden = false;
}

/** Dismiss the evaluation choice when the expression changes or a mode is selected. */
function hideEvaluationChoices(): void {
  offer = undefined;
  choices.hidden = true;
}

/** Solve the equation offered by the last submission. */
async function solveSubmittedEquation(): Promise<void> {
  if (offer?.kind !== 'equation') return;
  const { latex } = offer;
  hideEvaluationChoices();
  expression.focus();
  submittedExpression = expression.value;
  const display = settings;
  const response = await runComputation({
    operation: 'solve', latex, angleUnit: settings.angleUnit, display,
    previousAnswer: memory.ans?.value ?? 0, variables: getVariableBindings(memory),
  });
  if (response && latex === expression.getValue('latex-unstyled').trim()) publishResult(response, latex, display);
}

/**
 * Save the equation and switch the editor to a replaceable starting guess.
 * @param latex Equation that could not be solved exactly.
 */
function startSolveGuess(latex: string): void {
  solveGuess = { original: expression.value, position: expression.position, latex };
  expression.setValue('0', { silenceNotifications: true });
  expression.focus();
  expression.select();
  promptForSolveGuess();
}

/** Show how to submit a starting guess for the numerical search. */
function promptForSolveGuess(): void {
  const prompt = 'Enter a starting guess for x, then press =';
  if (answerStatus.textContent !== prompt) setAnswerStatus(prompt);
}

/**
 * Search for one real root, restoring the equation after a successful solve.
 * @param guess LaTeX from the temporary guess editor.
 * @param current Equation captured when the prompt opened.
 * @return Completion of this numerical attempt.
 */
async function submitSolveGuess(guess: string, current: SavedExpression): Promise<void> {
  submittedExpression = expression.value;
  const display = settings;
  const response = await runComputation({
    operation: 'solve-numeric', latex: current.latex, guess, angleUnit: settings.angleUnit, display,
    previousAnswer: memory.ans?.value ?? 0, variables: getVariableBindings(memory),
  });
  if (!response || current !== solveGuess || guess !== expression.getValue('latex-unstyled').trim()) return;

  if (response.kind === 'error') {
    submittedExpression = undefined;
    setAnswerStatus(response.message, true);
  } else if (response.kind === 'answer') {
    solveGuess = undefined;
    restoreInput(current);
    submittedExpression = expression.value;
    publishResult(response, current.latex, display);
  }
}

/**
 * Simplify the offered expression while retaining its unresolved variables.
 * @return Completion of the symbolic evaluation.
 */
async function evaluateSymbolically(): Promise<void> {
  if (offer?.kind !== 'variables') return;
  const { latex } = offer;
  hideEvaluationChoices();
  expression.focus();
  submittedExpression = expression.value;
  const display = settings;
  const response = await runComputation({
    operation: 'symbolic', latex, angleUnit: settings.angleUnit, display,
    previousAnswer: memory.ans?.value ?? 0, variables: getVariableBindings(memory),
  });
  if (response && latex === expression.getValue('latex-unstyled').trim()) publishResult(response, latex, display);
}

/** Save the original expression and switch the mathfield to the first CALC prompt. */
function startCalculation(): void {
  if (offer?.kind !== 'variables') return;
  calculation = {
    original: expression.value, position: expression.position,
    latex: offer.latex, unknowns: offer.unknowns, values: {}, index: 0,
  };
  hideEvaluationChoices();
  expression.setValue('', { silenceNotifications: true });
  promptForVariable();
  expression.focus();
}

/** Show the active CALC variable and explain how to advance. */
function promptForVariable(): void {
  if (!calculation) return;
  const prompt = `Enter ${calculation.unknowns[calculation.index]}, then press =`;
  if (answerStatus.textContent !== prompt) setAnswerStatus(prompt);
}

/**
 * Record an exact CALC value or finish the expression with the last assignment.
 * @param latex Value entered into the temporary MathLive editor.
 * @return Completion of the current CALC step.
 */
async function acceptVariableValue(latex: string): Promise<void> {
  const current = calculation;
  if (!current) return;
  const name = current.unknowns[current.index];
  const last = current.index === current.unknowns.length - 1;
  submittedExpression = expression.value;
  const display = settings;
  const response = await runComputation({
    operation: 'calculate', latex, angleUnit: settings.angleUnit, display, previousAnswer: memory.ans?.value ?? 0,
    variables: { ...getVariableBindings(memory), ...current.values },
    finalAssignment: last ? { name, latex: current.latex } : undefined,
  });
  if (!response || current !== calculation || latex !== expression.getValue('latex-unstyled').trim()) return;

  submittedExpression = undefined;
  if (response.kind === 'invalid-variable') {
    setAnswerStatus('Enter a number for ' + name, true);
  } else if (last) {
    restoreCalculation();
    submittedExpression = expression.value;
    publishResult(response, current.latex, display);
  } else if (response.kind === 'answer') {
    current.values[name] = response.answer.value;
    current.index++;
    expression.setValue('', { silenceNotifications: true });
    promptForVariable();
  } else if (response.kind === 'error') {
    setAnswerStatus(response.message, true);
  }
}

/** Restore the expression after CALC finishes or the user cancels with AC. */
function restoreCalculation(): void {
  if (!calculation) return;
  const current = calculation;
  calculation = undefined;
  restoreInput(current);
}

/**
 * Restore the original input and cursor after a temporary editing prompt.
 * @param saved Expression and selection position to restore.
 */
function restoreInput({ original, position }: SavedExpression): void {
  expression.setValue(original, { silenceNotifications: true });
  expression.position = position;
  setAnswerStatus('');
}

/**
 * Apply a setting and refresh the current answer when its presentation changes.
 * @param next Updated preferences from the settings bar.
 * @param key Preference that changed.
 */
function applySettings(next: CalculatorSettings, key: SettingKey): void {
  settings = next;
  if (key === 'timeoutMs') return;
  if (key === 'angleUnit') {
    evaluationRequest++;
    cancelEvaluation();
    if (calculation) promptForVariable();
    else if (solveGuess) promptForSolveGuess();
    else if (answerStatus.textContent === 'Checking expression…') setAnswerStatus('');
    if (settings.complexFormat !== 'polar' || displayedAnswer?.canUseEngineering !== false) return;
  }
  if (!displayedAnswer) return;
  if (pendingStore !== undefined) finishStore();
  updateAnswerKeys();
  void applyAnswerFormat(key === 'angleUnit' ? answerMode : settings.displayMode);
}

/**
 * Register the offline worker for the built app and report registration failures.
 * @return A promise that resolves after the registration attempt.
 */
async function registerServiceWorker(): Promise<void> {
  try {
    const base = new URL(import.meta.env.BASE_URL, document.baseURI);
    await navigator.serviceWorker.register(new URL('service-worker.js', base), {
      type: 'module',
      updateViaCache: 'none',
    });
  } catch (error) {
    console.warn('Could not register the offline app.', error);
  }
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void registerServiceWorker();
}
