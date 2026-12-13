import {
  cancelEvaluation, evaluateExpression,
  type AngleUnit, type Answer, type EvaluationRequest,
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
      answerStatus.textContent = `Stored in ${key}`;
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
      answerStatus.textContent = 'Choose A–F to store';
      advancedTab.click();
    }
  } else if (key === 'FACT' || key === 'ENG' || key === '<-' || key === 'frac/decimal') {
    void formatDisplayedAnswer(key);
  } else if (key === 'AC' && calculation) {
    restoreCalculation();
  } else {
    if (key !== 'AC' && key !== 'DEL') startNewExpression();
    editExpression(expression, key);
    if (key === 'AC') clearResult();
  }
}

/** Exit answer storage and clear its prompt. */
function finishStore(): void {
  pendingStore = undefined;
  storeButton.setAttribute('aria-pressed', 'false');
  answerStatus.textContent = '';
}

/**
 * Clear the submitted expression before MathLive processes a printable keystroke.
 * @param event Physical keyboard event from the expression editor.
 */
function prepareKeyboardEntry(event: KeyboardEvent): void {
  if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.isComposing) {
    startNewExpression();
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

/** Replace an evaluated or pending expression before inserting the next one. */
function startNewExpression(): void {
  const submitted = submittedExpression;
  submittedExpression = undefined;
  if (submitted === undefined || submitted !== expression.value) return;
  expression.setValue('', { silenceNotifications: true });
  handleExpressionInput();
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
    answerStatus.textContent = '';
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
  const request = ++evaluationRequest;
  submittedExpression = expression.value;
  hideEvaluationChoices();
  clearResult();
  answerStatus.textContent = '';
  const checkingTimer = window.setTimeout(showCheckingStatus, 300);
  try {
    const response = await evaluateExpression({ operation: 'evaluate', latex, angleUnit, previousAnswer, variables: storedVariables });
    if (request !== evaluationRequest || latex !== expression.getValue('latex-unstyled').trim()) return;
    answerStatus.textContent = '';
    if (response.kind === 'answer') {
      showAnswer(response.answer);
    } else {
      submittedExpression = undefined;
      clearResult();
      if (response.kind === 'variables') {
        offer = { latex, unknowns: response.names };
        choices.hidden = false;
      } else if (response.kind === 'error') {
        answerStatus.textContent = response.message;
      }
    }
  } finally {
    window.clearTimeout(checkingTimer);
  }

  /** Show progress only if the current computation takes long enough. */
  function showCheckingStatus(): void {
    if (request === evaluationRequest) answerStatus.textContent = 'Checking expression…';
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
  submittedExpression = expression.value;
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
 */
async function formatDisplayedAnswer(key: 'FACT' | 'ENG' | '<-' | 'frac/decimal'): Promise<void> {
  const answer = displayedAnswer;
  if (!answer) return;
  const request = ++evaluationRequest;
  answerStatus.textContent = '';
  if (key === 'frac/decimal' && showingDecimal) {
    cancelEvaluation();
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

  const response = await evaluateExpression(operation);
  if (request !== evaluationRequest || answer !== displayedAnswer) return;
  if (response.kind === 'formatted') {
    engineeringExponent = response.exponent;
    showingDecimal = key === 'frac/decimal';
    showResult(result, response.latex);
    updateAnswerKeys();
  } else if (response.kind === 'error') {
    answerStatus.textContent = response.message;
  }
}

/** Dismiss the evaluation choice when the expression changes or a mode is selected. */
function hideEvaluationChoices(): void {
  offer = undefined;
  choices.hidden = true;
}

/** Report that symbolic evaluation is still pending implementation. */
function evaluateSymbolically(): void {
  if (offer) answerStatus.textContent = 'Symbolic evaluation is unavailable';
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
  if (answerStatus.textContent !== prompt) answerStatus.textContent = prompt;
}

/**
 * Record a CALC value, advance to the next symbol, or evaluate the completed assignment.
 * @param latex Value entered into the temporary MathLive editor.
 */
async function acceptVariableValue(latex: string): Promise<void> {
  const current = calculation;
  if (!current) return;
  const name = current.unknowns[current.index];
  const request = ++evaluationRequest;
  const response = await evaluateExpression({
    operation: 'evaluate', latex, angleUnit, previousAnswer, variables: { ...storedVariables, ...current.values },
  });
  if (request !== evaluationRequest || current !== calculation ||
      latex !== expression.getValue('latex-unstyled').trim()) return;
  if (response.kind !== 'answer') {
    answerStatus.textContent = 'Enter a number for ' + name;
    return;
  }
  current.values[name] = response.answer.value;
  current.index++;
  if (current.index < current.unknowns.length) {
    expression.setValue('', { silenceNotifications: true });
    promptForVariable();
    return;
  }
  restoreCalculation();
  const outcome = await evaluateExpression({
    operation: 'evaluate', latex: current.latex, angleUnit, previousAnswer, variables: { ...storedVariables, ...current.values },
  });
  if (request !== evaluationRequest) return;
  if (outcome.kind === 'answer') showAnswer(outcome.answer);
  else answerStatus.textContent = outcome.kind === 'error' ? outcome.message : 'Unresolved variables';
}

/** Restore the expression after CALC finishes or the user cancels with AC. */
function restoreCalculation(): void {
  if (!calculation) return;
  const { original, position } = calculation;
  calculation = undefined;
  expression.setValue(original, { silenceNotifications: true });
  expression.position = position;
  answerStatus.textContent = '';
}

/** Switch the angle unit and update the indicator and its accessible name. */
function toggleAngleUnit(): void {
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
