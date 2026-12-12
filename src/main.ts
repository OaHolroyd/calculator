import {
  evaluateExpression, parseVariableValue, unresolvedVariables,
  type AngleUnit, type ExpressionOperation, type VariableValues,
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
  values: Record<string, number>;
  index: number;
};

const { expression, result } = configureMathDisplay();
const angleButton = document.querySelector<HTMLButtonElement>('#angle-unit')!;
const answerStatus = document.querySelector<HTMLElement>('#answer-status')!;
const choices = document.querySelector<HTMLElement>('#evaluation-choices')!;
const storedVariables: Partial<Record<VariableKey, number>> = {};
let angleUnit: AngleUnit = 'rad';
let previousAnswer = 0;
let pendingStore: number | undefined;
let offer: { latex: string; unknowns: readonly string[] } | undefined;
let calculation: PendingCalculation | undefined;
let evaluationRequest = 0;
let submittedExpression: string | undefined;

renderKeypad(handleKey);
const storeButton = document.querySelector<HTMLButtonElement>('[data-key="STO"]')!;
const factorizeButton = document.querySelector<HTMLButtonElement>('[data-key="FACT"]')!;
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
  } else if (key === 'FACT') {
    if (!factorizeButton.disabled) {
      showResult(result, evaluateExpression({ operation: 'factorize', answer: previousAnswer }));
    }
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
    acceptVariableValue(latex);
    return;
  }
  if (!latex) return;
  const request = ++evaluationRequest;
  submittedExpression = expression.value;
  hideEvaluationChoices();
  answerStatus.textContent = '';
  const checkingTimer = window.setTimeout(showCheckingStatus, 300);
  try {
    const unknowns = await unresolvedVariables(latex, storedVariables);
    if (request !== evaluationRequest || latex !== expression.getValue('latex-unstyled').trim()) return;
    answerStatus.textContent = '';
    if (unknowns.length > 0) {
      submittedExpression = undefined;
      clearResult();
      offer = { latex, unknowns };
      choices.hidden = false;
    } else {
      showEvaluation('evaluate', latex, storedVariables);
    }
  } catch (error) {
    if (request !== evaluationRequest) return;
    submittedExpression = undefined;
    answerStatus.textContent = 'Could not check the expression';
    console.warn('Could not check the expression for unresolved variables.', error);
  } finally {
    window.clearTimeout(checkingTimer);
  }

  /** Show progress only if the current expression check takes long enough. */
  function showCheckingStatus(): void {
    if (request === evaluationRequest) answerStatus.textContent = 'Checking expression…';
  }
}

/**
 * Show an operation's result and remember it for Ans and STO.
 * @param operation Action to run on the expression.
 * @param latex Expression to evaluate.
 * @param variables Values known for the evaluation.
 */
function showEvaluation(operation: ExpressionOperation, latex: string, variables: VariableValues): void {
  hideEvaluationChoices();
  previousAnswer = evaluateExpression({ operation, latex, angleUnit, previousAnswer, variables });
  submittedExpression = expression.value;
  showResult(result, previousAnswer);
  updateAnswerKeys(previousAnswer);
}

/** Clear the displayed result while retaining the previous answer. */
function clearResult(): void {
  if (result.value) showResult(result);
  updateAnswerKeys();
}

/**
 * Enable STO for a displayed answer and FACT for a displayed integer.
 * @param answer Current answer, or undefined when the result is empty.
 */
function updateAnswerKeys(answer?: number): void {
  storeButton.disabled = answer === undefined;
  factorizeButton.disabled = !Number.isInteger(answer);
}

/** Dismiss the evaluation choice when the expression changes or a mode is selected. */
function hideEvaluationChoices(): void {
  offer = undefined;
  choices.hidden = true;
}

/** Run the symbolic EVAL path for the original expression and its stored values. */
function evaluateSymbolically(): void {
  if (offer) showEvaluation('eval', offer.latex, storedVariables);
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
function acceptVariableValue(latex: string): void {
  const current = calculation;
  if (!current) return;
  const name = current.unknowns[current.index];
  const value = parseVariableValue(latex, { ...storedVariables, ...current.values }, previousAnswer);
  if (value === undefined) {
    answerStatus.textContent = `Enter a real number for ${name}`;
    return;
  }
  current.values = { ...current.values, [name]: value };
  current.index++;
  if (current.index < current.unknowns.length) {
    expression.setValue('', { silenceNotifications: true });
    promptForVariable();
    return;
  }
  restoreCalculation();
  showEvaluation('calc', current.latex, { ...storedVariables, ...current.values });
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
