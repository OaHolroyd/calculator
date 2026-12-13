import {
  cancelEvaluation, evaluateExpression,
  type AngleUnit, type Answer, type EvaluationRequest, type EvaluationResponse,
} from './evaluator';
import { isVariableKey, renderKeypad, type EnabledKeyLabel, type VariableKey } from './keypad';
import { configureMathDisplay, editExpression, showResult } from './math-display';
import './style.css';

/** Expression saved while CALC collects values from the keypad. */
type PendingCalculation = {
  original: string;
  position: number;
  latex: string;
  unknowns: readonly string[];
  values: Record<string, Answer['value']>;
  index: number;
};

const answerContinuations = new Set([
  '+', '−', '-', '×', '*', '÷', '/', '^', 'x²', 'x³', 'x⁻¹', 'x/y', '×10ⁿ', 'x!', '!', '%', '°', '∠',
]);

const { expression, result } = configureMathDisplay();
const angleButton = document.querySelector<HTMLButtonElement>('#angle-unit')!;
const answerStatus = document.querySelector<HTMLElement>('#answer-status')!;
const choices = document.querySelector<HTMLElement>('#evaluation-choices')!;
const storedVariables: Partial<Record<VariableKey, Answer['value']>> = {};
let angleUnit: AngleUnit = 'rad';
let previousAnswer: Answer['value'] = 0;
let displayedAnswer: Answer | undefined;
let engineeringExponent: number | undefined;
let showingDecimal = false;
let pendingStore: Answer['value'] | undefined;
let offer: { latex: string; unknowns: readonly string[] } | undefined;
let calculation: PendingCalculation | undefined;
let evaluationRequest = 0;
let submittedExpression: string | undefined;

renderKeypad(handleKey);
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
angleButton.addEventListener('click', toggleAngleUnit);
document.querySelector<HTMLButtonElement>('#choose-calc')!.addEventListener('click', startCalculation);
document.querySelector<HTMLButtonElement>('#choose-eval')!.addEventListener('click', evaluateSymbolically);
document.addEventListener('selectstart', preventNativeSelection);

/**
 * Prevent the browser from starting a native text selection on the calculator.
 * @param event Native selection event from the page.
 */
function preventNativeSelection(event: Event): void {
  event.preventDefault();
}

/**
 * Dispatch the keypad action for the current calculator mode.
 * @param key Label of the key that was pressed.
 */
function handleKey(key: EnabledKeyLabel): void {
  if (pendingStore !== undefined) {
    if (isVariableKey(key)) {
      storedVariables[key] = pendingStore;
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
    if (!storeButton.disabled) {
      pendingStore = previousAnswer;
      storeButton.setAttribute('aria-pressed', 'true');
      setAnswerStatus('Choose A–F to store');
      advancedTab.click();
    }
  } else if (key === 'FACT' || key === 'ENG' || key === '<-' || key === 'frac/decimal') {
    void formatDisplayedAnswer(key);
  } else if (key === 'AC' && calculation) {
    evaluationRequest++;
    cancelEvaluation();
    submittedExpression = undefined;
    restoreCalculation();
  } else {
    if (key !== 'AC' && key !== 'DEL') startNewExpression(answerContinuations.has(key));
    editExpression(expression, key);
    if (key === 'AC') handleExpressionInput();
  }
}

/**
 * Show a calculator message with the appropriate visual emphasis.
 * @param message Message to display, or an empty string to hide it.
 * @param error Whether this message reports an error.
 */
function setAnswerStatus(message: string, error = false): void {
  answerStatus.toggleAttribute('data-error', error);
  answerStatus.textContent = message;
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
  } else {
    setAnswerStatus('');
  }
}

/**
 * Evaluate known inputs or offer CALC and EVAL for unresolved symbols.
 * @return Completion of the variable check and its resulting action.
 */
async function submitExpression(): Promise<void> {
  const latex = expression.getValue('latex-unstyled').trim();
  if (calculation) {
    await acceptVariableValue(latex);
    return;
  }
  if (!latex) return;
  submittedExpression = expression.value;
  hideEvaluationChoices();
  clearResult();
  const response = await runComputation({ operation: 'evaluate', latex, angleUnit, previousAnswer, variables: storedVariables });
  if (response && latex === expression.getValue('latex-unstyled').trim()) publishResult(response, latex);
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
    const response = await evaluateExpression(request);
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
 * Display an expression result, its variable choices, or a calculation error.
 * @param response Current computation response.
 * @param latex Expression that produced the response.
 */
function publishResult(response: EvaluationResponse, latex: string): void {
  if (response.kind === 'answer') {
    showAnswer(response.answer);
    return;
  }
  clearResult();
  if (response.kind === 'symbolic') {
    showResult(result, response.latex);
    return;
  }
  submittedExpression = undefined;
  if (response.kind === 'variables') {
    offer = { latex, unknowns: response.names };
    choices.hidden = false;
  } else if (response.kind === 'error') {
    setAnswerStatus(response.message, true);
  }
}

/**
 * Display a calculated answer and retain its exact value for Ans.
 * @param answer Calculator value and formatted LaTeX.
 */
function showAnswer(answer: Answer): void {
  previousAnswer = answer.value;
  displayedAnswer = answer;
  engineeringExponent = undefined;
  showingDecimal = false;
  showResult(result, answer.latex);
  updateAnswerKeys();
}

/** Clear the displayed result while retaining the previous answer. */
function clearResult(): void {
  displayedAnswer = undefined;
  engineeringExponent = undefined;
  showingDecimal = false;
  if (result.value) showResult(result);
  updateAnswerKeys();
}

/** Enable answer controls according to the available value and its current display form. */
function updateAnswerKeys(): void {
  storeButton.disabled = !displayedAnswer;
  factorizeButton.disabled = !displayedAnswer?.canFactorize;
  decimalButton.disabled = !displayedAnswer?.canApproximate;
  engineeringButton.disabled = !displayedAnswer?.canUseEngineering;
  exponentButton.disabled = engineeringExponent === undefined;
}

/**
 * Switch the answer display without changing the underlying value.
 * @param key Answer formatting control that was pressed.
 * @return Completion of the display update.
 */
async function formatDisplayedAnswer(key: 'FACT' | 'ENG' | '<-' | 'frac/decimal'): Promise<void> {
  const answer = displayedAnswer;
  if (!answer) return;
  if (key === 'frac/decimal' && showingDecimal) {
    evaluationRequest++;
    cancelEvaluation();
    setAnswerStatus('');
    showingDecimal = false;
    engineeringExponent = undefined;
    showResult(result, answer.latex);
    updateAnswerKeys();
    return;
  }

  let operation: EvaluationRequest;
  if (key === 'FACT') {
    operation = { operation: 'factorize', value: answer.value };
  } else if (key === 'frac/decimal') {
    operation = { operation: 'decimal', value: answer.value };
  } else {
    const exponent = engineeringExponent === undefined ? undefined
      : engineeringExponent + (key === 'ENG' ? -3 : 3);
    operation = { operation: 'engineering', value: answer.value, exponent };
  }

  const response = await runComputation(operation);
  if (!response || answer !== displayedAnswer) return;
  if (response.kind === 'formatted') {
    engineeringExponent = response.exponent;
    showingDecimal = key === 'frac/decimal';
    showResult(result, response.latex);
    updateAnswerKeys();
  } else if (response.kind === 'error') {
    setAnswerStatus(response.message, true);
  }
}

/** Dismiss the evaluation choice when the expression changes or a mode is selected. */
function hideEvaluationChoices(): void {
  offer = undefined;
  choices.hidden = true;
}

/**
 * Simplify the offered expression while retaining its unresolved variables.
 * @return Completion of the symbolic evaluation.
 */
async function evaluateSymbolically(): Promise<void> {
  if (!offer) return;
  const { latex } = offer;
  hideEvaluationChoices();
  expression.focus();
  submittedExpression = expression.value;
  const response = await runComputation({ operation: 'symbolic', latex, angleUnit, previousAnswer, variables: storedVariables });
  if (response && latex === expression.getValue('latex-unstyled').trim()) publishResult(response, latex);
}

/** Save the original expression and switch the mathfield to the first CALC prompt. */
function startCalculation(): void {
  if (!offer) return;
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
  const response = await runComputation({
    operation: 'calculate', latex, angleUnit, previousAnswer,
    variables: { ...storedVariables, ...current.values },
    finalAssignment: last ? { name, latex: current.latex } : undefined,
  });
  if (!response || current !== calculation || latex !== expression.getValue('latex-unstyled').trim()) return;

  submittedExpression = undefined;
  if (response.kind === 'invalid-variable') {
    setAnswerStatus('Enter a number for ' + name, true);
  } else if (last) {
    restoreCalculation();
    submittedExpression = expression.value;
    publishResult(response, current.latex);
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
  const { original, position } = calculation;
  calculation = undefined;
  expression.setValue(original, { silenceNotifications: true });
  expression.position = position;
  setAnswerStatus('');
}

/** Switch the angle unit and update the indicator and its accessible name. */
function toggleAngleUnit(): void {
  evaluationRequest++;
  cancelEvaluation();
  if (calculation) promptForVariable();
  else if (answerStatus.textContent === 'Checking expression…') setAnswerStatus('');
  angleUnit = angleUnit === 'rad' ? 'deg' : 'rad';
  angleButton.textContent = angleUnit.toUpperCase();
  angleButton.setAttribute('aria-label', angleUnit === 'rad'
    ? 'Angle unit: radians. Switch to degrees'
    : 'Angle unit: degrees. Switch to radians');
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
