import test from 'node:test';
import assert from 'node:assert/strict';
import { runAllSelfTests } from './selfTests';

test('UNO Arena Pro 17-group engine self-test suite + 50-game fuzz simulation', () => {
  const summary = runAllSelfTests();
  for (const r of summary.results) {
    assert.equal(r.passed, true, `Test #${r.id} (${r.name}) failed: ${r.details}`);
  }
  assert.equal(summary.passedCount, 17);
  assert.equal(summary.failedCount, 0);
  assert.equal(summary.fuzzGamesRun, 50);
});
