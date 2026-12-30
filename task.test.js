'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {schedule, makeArray, statistics, colors} = require('./docs/task.js');

const sizes = [1, 2, 3, 4, 8, 12];

for (const [phase, count, length] of [['main', 4, 36], ['practice', 1, 12], ['demo', 1, 6]]) {
  test(`${phase}: each block balances set sizes and change trials`, () => {
    const blocks = schedule(phase);
    assert.equal(blocks.length, count);
    for (const block of blocks) {
      assert.equal(block.length, length);
      for (const trial of block) assert.equal(typeof trial.change, 'boolean');
      assert.equal(block.filter(t => t.change).length, length / 2);
      for (const size of sizes) {
        const trials = block.filter(t => t.size === size);
        assert.equal(trials.length, length / sizes.length);
        if (phase !== 'demo') assert.equal(trials.filter(t => t.change).length, trials.length / 2);
      }
    }
  });
}

for (const size of sizes) {
  test(`set size ${size}: positions, color counts and sample-to-test differences`, () => {
    for (const change of [false, true]) {
      // One full session has 12 trials per size and change condition.
      for (let trial = 0; trial < 12; trial++) {
        const items = makeArray({size, change});
        assert.equal(items.length, size);
        for (const [i, {x, y}] of items.entries()) {
          assert.ok(Number.isFinite(x) && x >= 0.325 && x <= 12.475);
          assert.ok(Number.isFinite(y) && y >= 0.325 && y <= 9.275);
          assert.ok(Math.hypot(x - 6.4, y - 4.8) >= 1);
          for (const other of items.slice(0, i)) {
            assert.ok(Math.hypot(x - other.x, y - other.y) >= 2);
          }
        }
        for (const field of ['sample', 'test']) {
          const counts = new Map();
          for (const item of items) {
            const color = item[field];
            assert.ok(Object.keys(colors).includes(color));
            counts.set(color, (counts.get(color) || 0) + 1);
            assert.ok(counts.get(color) <= 2, `${field}: more than two ${color} squares`);
          }
        }
        assert.equal(items.filter(item => item.sample !== item.test).length, change ? 1 : 0);
      }
    }
  });
}

test('rates use the correct denominators and only correct responses contribute to mean RT', () => {
  const rows = [
    {change: true,  response: true,  rt: 125},
    {change: false, response: true,  rt: 910},
    {change: true,  response: false, rt: 850},
    {change: false, response: false, rt: 202},
    {change: true,  response: true,  rt: 355},
    {change: false, response: false, rt: 480},
    {change: false, response: false, rt: 540}
  ];
  assert.deepEqual(statistics(rows), {
    n: 7, correct: 5, accuracy: 5 / 7,
    hits: 2, misses: 1, falseAlarms: 1, correctRejections: 3,
    hitRate: 2 / 3, falseAlarmRate: 1 / 4, meanCorrectRT: 1702 / 5
  });
});

test('undefined rates and mean RT are distinct from observed zeros', () => {
  assert.deepEqual(statistics([]), {
    n: 0, correct: 0, accuracy: null,
    hits: 0, misses: 0, falseAlarms: 0, correctRejections: 0,
    hitRate: null, falseAlarmRate: null, meanCorrectRT: null
  });
  const miss = statistics([{change: true, response: false, rt: 300}]);
  assert.equal(miss.accuracy, 0);
  assert.equal(miss.hitRate, 0);
  assert.equal(miss.falseAlarmRate, null);
  assert.equal(miss.meanCorrectRT, null);
  const rejection = statistics([{change: false, response: false, rt: 275}]);
  assert.equal(rejection.hitRate, null);
  assert.equal(rejection.falseAlarmRate, 0);
  assert.equal(rejection.meanCorrectRT, 275);
});
