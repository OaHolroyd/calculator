import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addHistoryEntry, loadCalculationHistory, saveCalculationHistory } from '../src/calculation-history.ts';

test('keeps the newest 50 results and restores their final answer formatting', historyRoundTrip);

/**
 * Check history size, duplicate entries, edits to an answer, and storage recovery.
 * @param {import('node:test').TestContext} context Test hooks for restoring local storage.
 */
function historyRoundTrip(context) {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
  });
  context.after(restoreStorage);

  const history = loadCalculationHistory();
  assert.deepEqual(history, []);
  for (let number = 1; number <= 50; number++) {
    addHistoryEntry(history, `${number}+1`, String(number + 1));
  }
  addHistoryEntry(history, '1/2', '\\frac{1}{2}');
  const repeated = addHistoryEntry(history, '1/2', '\\frac{1}{2}');
  repeated.answer = '0.5';
  saveCalculationHistory(history);

  const restored = loadCalculationHistory();
  assert.equal(restored.length, 50);
  assert.deepEqual(restored[0], { expression: '3+1', answer: '4' });
  assert.deepEqual(restored.slice(-2), [
    { expression: '1/2', answer: '\\frac{1}{2}' }, { expression: '1/2', answer: '0.5' },
  ]);

  const key = storage.keys().next().value;
  storage.set(key, JSON.stringify([null, { expression: '2', answer: '' }, ...restored]));
  assert.deepEqual(loadCalculationHistory(), restored);
  storage.set(key, '{');
  assert.deepEqual(loadCalculationHistory(), []);

  /** Restore the previous local storage implementation. */
  function restoreStorage() {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
}
