import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cancelEvaluation, evaluateExpression } from '../src/evaluator.ts';

const request = { operation: 'evaluate', latex: '1+2', angleUnit: 'rad', previousAnswer: 0, variables: {} };

test('enforces the worker timeout and starts a fresh worker afterward', workerLifecycle);

/**
 * Exercise worker timeout and cancellation without waiting for wall-clock time.
 * @param {import('node:test').TestContext} context Test-local timer and cleanup controls.
 * @return {Promise<void>} Completion of the worker lifecycle assertions.
 */
async function workerLifecycle(context) {
  const previousWorker = globalThis.Worker;
  const instances = [];
  context.mock.timers.enable({ apis: ['setTimeout'] });
  context.after(restoreWorker);

  /** A worker whose test-controlled events mimic the browser message interface. */
  class TestWorker extends EventTarget {
    terminated = false;

    /** Record a new worker so the test can inspect reuse and termination. */
    constructor() {
      super();
      instances.push(this);
    }

    /** Accept a request and leave it pending until the test sends a response. */
    postMessage() {}

    /** Record termination for assertions about cancellation and deadline expiry. */
    terminate() {
      this.terminated = true;
    }

    /**
     * Send a response over the same interface as a calculator worker.
     * @param {object} response Serializable result.
     */
    respond(response) {
      this.dispatchEvent(new MessageEvent('message', { data: response }));
    }
  }

  globalThis.Worker = TestWorker;
  const stalled = evaluateExpression(request);
  context.mock.timers.tick(4900);
  assert.equal(instances[0].terminated, false);
  context.mock.timers.tick(100);
  assert.deepEqual(await stalled, { kind: 'error', message: 'Calculation timed out' });
  assert.equal(instances[0].terminated, true);

  const next = evaluateExpression(request);
  const outcome = { kind: 'answer', answer: { value: 3, latex: '3' } };
  instances[1].respond(outcome);
  assert.deepEqual(await next, outcome);

  const canceled = evaluateExpression(request);
  assert.equal(instances.length, 2, 'a healthy worker is reused');
  cancelEvaluation();
  assert.deepEqual(await canceled, { kind: 'error', message: 'Calculation canceled' });
  assert.equal(instances[1].terminated, true);

  for (const timeoutMs of [1000, 10000]) {
    const limited = evaluateExpression(request, timeoutMs);
    const active = instances.at(-1);
    context.mock.timers.tick(timeoutMs - 100);
    assert.equal(active.terminated, false);
    context.mock.timers.tick(100);
    assert.deepEqual(await limited, { kind: 'error', message: 'Calculation timed out' });
    assert.equal(active.terminated, true);
  }

  const unlimited = evaluateExpression(request, null);
  const active = instances.at(-1);
  context.mock.timers.tick(100000);
  assert.equal(active.terminated, false);
  cancelEvaluation();
  assert.deepEqual(await unlimited, { kind: 'error', message: 'Calculation canceled' });
  assert.equal(active.terminated, true);

  /** Restore globals and remove any pending worker request after the test. */
  function restoreWorker() {
    cancelEvaluation();
    globalThis.Worker = previousWorker;
  }
}
