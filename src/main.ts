import { renderKeypad, type KeyLabel } from './keypad';
import { configureMathDisplay, editExpression } from './math-display';
import './style.css';

const { expression } = configureMathDisplay();
renderKeypad(handleKey);

/**
 * Apply a calculator key to the editable expression.
 * @param key Label of the key that was pressed.
 */
function handleKey(key: KeyLabel): void {
  editExpression(expression, key);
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
