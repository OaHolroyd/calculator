/** Editable input and the final displayed answer for a completed calculation. */
export type CalculationHistoryEntry = { expression: string; answer: string };

const historyLimit = 50;
const storageKey = 'calculator.history';

/**
 * Restore recent valid entries in chronological order.
 * @return Session history, empty when saved history is unavailable.
 */
export function loadCalculationHistory(): CalculationHistoryEntry[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    return Array.isArray(saved) ? saved.filter(isHistoryEntry).slice(-historyLimit) : [];
  } catch {
    return [];
  }
}

/**
 * Save the current history, leaving the in-memory list usable if storage fails.
 * @param history Entries ordered from oldest to newest.
 */
export function saveCalculationHistory(history: readonly CalculationHistoryEntry[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(history));
  } catch {
    // History remains available in this session.
  }
}

/**
 * Append a completed calculation, trimming the oldest entries as needed.
 * @param history Current session history, updated and persisted in place.
 * @param expression Editable LaTeX as it appeared in the calculator.
 * @param answer Formatted answer LaTeX.
 * @return The added entry so its display format can be updated later.
 */
export function addHistoryEntry(
  history: CalculationHistoryEntry[], expression: string, answer: string,
): CalculationHistoryEntry {
  const entry = { expression, answer };
  history.push(entry);
  if (history.length > historyLimit) history.splice(0, history.length - historyLimit);
  saveCalculationHistory(history);
  return entry;
}

/**
 * Check whether a saved entry has both LaTeX strings needed for display and recall.
 * @param entry Item read from local storage.
 * @return Whether the item is a usable history entry.
 */
function isHistoryEntry(entry: unknown): entry is CalculationHistoryEntry {
  return typeof entry === 'object' && entry !== null &&
    'expression' in entry && typeof entry.expression === 'string' && entry.expression.trim() !== '' &&
    'answer' in entry && typeof entry.answer === 'string' && entry.answer.trim() !== '';
}
