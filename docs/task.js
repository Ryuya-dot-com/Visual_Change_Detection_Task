'use strict';

const sizes = [1, 2, 3, 4, 8, 12];
const colors = {
  red: '#e60000', green: '#00d136', blue: '#0037ff', yellow: '#ffeb00',
  violet: '#ad00cc', black: '#000000', white: '#ffffff'
};
const field = {width: 12.8, height: 9.6, side: 0.65, spacing: 2, centerGap: 1};
const timing = {blank: 300, fixation: 500, sample: 100, delay: 900};

const pick = list => list[Math.floor(Math.random() * list.length)];

function shuffled(list) {
  for (let i = list.length - 1; i > 0; --i) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function schedule(phase) {
  if (phase === 'demo') {
    return [shuffled([...sizes]).map((size, i) => ({size, change: i % 2 === 0}))];
  }
  const main = phase === 'main';
  return Array.from({length: main ? 4 : 1}, () => shuffled(sizes.flatMap(size =>
    Array.from({length: main ? 6 : 2}, (_, i) => ({size, change: i % 2 === 0}))
  )));
}

function makeArray({size, change}) {
  const {width, height, side, spacing, centerGap} = field;
  const items = [];
  // If a partial layout has no room left, start over without relaxing spacing.
  while (items.length < size) {
    items.length = 0;
    for (let attempt = 0; attempt < 500 && items.length < size; attempt++) {
      const x = side / 2 + Math.random() * (width - side);
      const y = side / 2 + Math.random() * (height - side);
      if (Math.hypot(x - width / 2, y - height / 2) < centerGap) continue;
      if (items.some(p => Math.hypot(x - p.x, y - p.y) < spacing)) continue;
      items.push({x, y});
    }
  }

  const available = Object.keys(colors);
  for (const item of items) {
    const value = pick(available);
    if (items.some(p => p.sample === value)) available.splice(available.indexOf(value), 1);
    item.sample = item.test = value;
  }
  if (change) {
    const target = pick(items);
    target.test = pick(available.filter(value => value !== target.sample));
  }
  return items;
}

function statistics(rows) {
  const n = rows.length;
  let hits = 0, misses = 0, falseAlarms = 0, correctRejections = 0, rtSum = 0;
  for (const {change, response, rt} of rows) {
    if (change && response) hits++;
    if (change && !response) misses++;
    if (!change && response) falseAlarms++;
    if (!change && !response) correctRejections++;
    if (change === response) rtSum += rt;
  }
  const correct = hits + correctRejections;
  const ratio = (num, den) => den ? num / den : null;
  return {
    n, correct, accuracy: ratio(correct, n), hits, misses, falseAlarms, correctRejections,
    hitRate: ratio(hits, hits + misses), falseAlarmRate: ratio(falseAlarms, falseAlarms + correctRejections),
    meanCorrectRT: ratio(rtSum, correct)
  };
}

if (typeof module !== 'undefined') module.exports = {schedule, makeArray, statistics, colors, sizes, field, timing};
