import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getVariableBindings, loadCalculatorMemory, saveCalculatorMemory } from '../src/calculator-memory.ts';

test('restores exact answers and set slots from local storage', memoryRoundTrip);

/**
 * Verify durable numeric bindings, selective clearing, and invalid-entry recovery.
 * @param {import('node:test').TestContext} context Test hooks for restoring local storage.
 */
function memoryRoundTrip(context) {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const entries = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem, setItem },
  });
  context.after(restoreStorage);

  const third = { value: ['Rational', 1, 3], exactLatex: '\\frac{1}{3}' };
  const zero = { value: 0, exactLatex: '0' };
  const large = { value: { num: '12345678901234567890' }, exactLatex: '12345678901234567890' };
  const memory = { ans: third, variables: { A: third, B: zero, C: large } };
  assert.deepEqual(loadCalculatorMemory(), { variables: {} });
  saveCalculatorMemory(memory);
  const restored = loadCalculatorMemory();
  assert.deepEqual(restored, memory);
  assert.deepEqual(getVariableBindings(restored), { A: third.value, B: 0, C: large.value });

  delete restored.variables.A;
  saveCalculatorMemory(restored);
  assert.deepEqual(loadCalculatorMemory(), { ans: third, variables: { B: zero, C: large } });
  restored.variables = {};
  saveCalculatorMemory(restored);
  assert.deepEqual(loadCalculatorMemory(), { ans: third, variables: {} });

  const key = entries.keys().next().value;
  setItem(key, JSON.stringify({ ans: { value: null, exactLatex: '0' }, variables: { A: zero, B: {}, G: zero } }));
  assert.deepEqual(loadCalculatorMemory(), { variables: { A: zero } });
  setItem(key, '{');
  assert.deepEqual(loadCalculatorMemory(), { variables: {} });

  /**
   * Read from the test's in-memory storage.
   * @param {string} key Storage entry to read.
   * @return {string | null} Stored string or null for an empty key.
   */
  function getItem(key) {
    return entries.get(key) ?? null;
  }

  /**
   * Save a value in the test's in-memory storage.
   * @param {string} key Storage entry to write.
   * @param {string} value Serialized entry contents.
   */
  function setItem(key, value) {
    entries.set(key, value);
  }

  /** Restore the localStorage property after the test. */
  function restoreStorage() {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
}
