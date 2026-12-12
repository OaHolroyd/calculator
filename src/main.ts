import { evaluateExpression, type AngleUnit } from './evaluator';
import { renderKeypad, type EnabledKeyLabel } from './keypad';
import { configureMathDisplay, editExpression, showResult } from './math-display';
import './style.css';

const { expression, result } = configureMathDisplay();
const angleButton = document.querySelector<HTMLButtonElement>('#angle-unit')!;
let angleUnit: AngleUnit = 'rad';
let previousAnswer = 0;

renderKeypad(handleKey);
expression.addEventListener('input', handleExpressionInput);
angleButton.addEventListener('click', toggleAngleUnit);
document.addEventListener('selectstart', preventNativeSelection);

/**
 * Prevent the browser from starting a native text selection on the calculator.
 * @param event Native selection event from the page.
 */
function preventNativeSelection(event: Event): void {
  event.preventDefault();
}

/**
 * Evaluate on equals and send the other keypad actions to the editor.
 * @param key Label of the key that was pressed.
 */
function handleKey(key: EnabledKeyLabel): void {
  if (key === '=') {
    submitExpression();
    return;
  }
  editExpression(expression, key);
  if (key === 'AC') clearResult();
}

/**
 * Treat Enter as equals and clear the result when the expression changes.
 * @param event Input event from the MathLive editor.
 */
function handleExpressionInput(event: Event): void {
  if (event instanceof InputEvent &&
      (event.inputType === 'insertLineBreak' || event.data === 'insertLineBreak')) {
    submitExpression();
  } else {
    clearResult();
  }
}

/** Evaluate the current expression, show its result, and remember it for Ans. */
function submitExpression(): void {
  const latex = expression.getValue('latex-unstyled').trim();
  if (!latex) return;
  previousAnswer = evaluateExpression({ latex, angleUnit, previousAnswer });
  showResult(result, previousAnswer);
}

/** Clear the displayed result while retaining the previous answer. */
function clearResult(): void {
  if (result.value) showResult(result);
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
