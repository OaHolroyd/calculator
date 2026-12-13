import type { Answer, VariableValues } from './evaluator.ts';
import { isDisplayNumber } from './numeric-value.ts';

export const variableKeys = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

/** Name of a calculator variable that can hold a stored answer. */
export type VariableKey = (typeof variableKeys)[number];

/** Numeric answer and its exact-form label, independent of the display mode. */
export type StoredValue = Pick<Answer, 'value' | 'exactLatex'>;

/** Last successful numeric answer and the six user-managed variables. */
export type CalculatorMemory = {
  ans?: StoredValue;
  variables: Partial<Record<VariableKey, StoredValue>>;
};

const storageKey = 'calculator.memory';

/**
 * Determine whether a calculator key names a storage slot.
 * @param key Key label to check.
 * @return Whether the label belongs to a slot from A through F.
 */
export function isVariableKey(key: string): key is VariableKey {
  return variableKeys.some(variable => variable === key);
}

/**
 * Restore the answer and each valid slot from local storage.
 * @return Calculator memory with missing or invalid entries left unset.
 */
export function loadCalculatorMemory(): CalculatorMemory {
  const memory: CalculatorMemory = { variables: {} };
  try {
    const saved: { ans?: unknown; variables?: Partial<Record<VariableKey, unknown>> } | null =
      JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (isStoredValue(saved?.ans)) memory.ans = saved.ans;
    for (const key of variableKeys) {
      const value = saved?.variables?.[key];
      if (isStoredValue(value)) memory.variables[key] = value;
    }
  } catch {
    // Keep working with session-only memory when local storage is inaccessible.
  }
  return memory;
}

/**
 * Save the current memory, leaving it usable for the session if storage fails.
 * @param memory Values to save together.
 */
export function saveCalculatorMemory(memory: CalculatorMemory): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(memory));
  } catch {
    // The in-memory values are still available to the calculator.
  }
}

/**
 * Collect the raw numeric values to bind on the next worker submission.
 * @param memory Current calculator memory.
 * @return Set variable names and their full-precision MathJSON values.
 */
export function getVariableBindings(memory: CalculatorMemory): VariableValues {
  return Object.fromEntries(Object.entries(memory.variables).map(([key, entry]) => [key, entry.value]));
}

/**
 * Check that a saved entry contains a supported number and a display label.
 * @param entry Value read from local storage.
 * @return Whether the entry can be restored into calculator memory.
 */
function isStoredValue(entry: unknown): entry is StoredValue {
  return typeof entry === 'object' && entry !== null && 'value' in entry && isDisplayNumber(entry.value) &&
    'exactLatex' in entry && typeof entry.exactLatex === 'string' && entry.exactLatex.length > 0;
}
