import assert from 'node:assert/strict';
import test from 'node:test';
import { BLANK_MS, createDecisionStream, DECISION_PRESETS, sanitizeSeconds } from '../decision.js';

function makeRng(seed = 109) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

test('sanitizeSeconds and presets keep clean timing bounds', () => {
  assert.equal(BLANK_MS, 200);
  assert.equal(sanitizeSeconds(1.5, 2), 1.5);
  assert.equal(sanitizeSeconds('0.5', 2), 0.5);
  assert.equal(sanitizeSeconds(60, 2), 60);
  assert.equal(sanitizeSeconds(0.2, 1.5), 1.5);
  assert.equal(sanitizeSeconds(61, 1.5), 1.5);
  assert.equal(sanitizeSeconds('bad', 1.0), 1.0);
  assert.equal(sanitizeSeconds(1.256, 2), 1.26);
  assert.deepEqual(Object.keys(DECISION_PRESETS), ['calm', 'standard', 'fast']);
});

test('shuffles all 25 word and ink pairs, avoids immediate duplicates and shows the right answer', () => {
  const next = createDecisionStream(makeRng(2026));
  let previous;
  for (let group = 0; group < 20; group++) {
    const pairs = new Set();
    for (let i = 0; i < 25; i++) {
      const trial = next();
      const pair = trial.word + trial.inkName;
      assert.notEqual(pair, previous);
      assert.equal(trial.question, trial.rule === 'word' ? '只看字' : '只看颜色');
      assert.equal(trial.answer, trial.rule === 'word' ? trial.word : trial.inkName + '色');
      pairs.add(pair);
      previous = pair;
    }
    assert.equal(pairs.size, 25);
  }
});

test('each two consecutive trials from a fresh rule shuffle use different rules', () => {
  const next = createDecisionStream(makeRng(77));
  for (let i = 0; i < 100; i++) {
    assert.deepEqual(new Set([next().rule, next().rule]), new Set(['word', 'ink']));
  }
});
