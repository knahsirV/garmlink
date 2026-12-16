import test from 'node:test';
import assert from 'node:assert/strict';
import { installDOM, serialize } from './dom-shim.js';

installDOM();
const { tokenize } = await import('../markdown.js');
const plan = await import('../plan.js');
const { buildNowPanel } = await import('../render/now.js');

const doc = tokenize(`# Plan

## Current Block

| Date | Session |
|---|---|
| Dec 16 | Strength: Posterior Chain |
| Dec 19 – Jan 1 | Off: no gym or running |

| Day | Session |
|---|---|
| Monday | Rest |
| Tuesday | Run: Easy |
| Wednesday | Strength: Anterior Chain |

| Week | Date | Distance | Note |
|---|---|---|---|
| 1 | Jan 10 | 3 | Restart |
| 2 | Feb 20 | 3.1 | Race: 5K |

## Session Library

**Run: Easy** — slow
- EASY-DETAIL

**Strength: Anterior Chain** — heavy
- ANTERIOR-DETAIL

**Strength: Posterior Chain** — heavy
- POSTERIOR-DETAIL
`);
const on = (y, m, d) => serialize(buildNowPanel(doc, new Map(), new Date(y, m, d, 12)));

test('a dated session replaces the template and its details', () => {
  const html = on(2026, 11, 16);
  assert.match(html, /POSTERIOR-DETAIL/);
  assert.ok(!html.includes('ANTERIOR-DETAIL'));
});

test('a range covers both ends and crosses the new year', () => {
  for (const day of [[2026, 11, 19], [2026, 11, 22], [2027, 0, 1]]) {
    const html = on(...day);
    assert.match(html, /Off: no gym or running/);
    assert.ok(!html.includes('EASY-DETAIL'));
  }
  assert.equal(plan.datedSession(doc, new Date(2026, 11, 18)), null);
  assert.equal(plan.datedSession(doc, new Date(2027, 0, 2)), null);
});

test('the template returns once the dated rows are past', () => {
  assert.match(on(2027, 0, 5), /EASY-DETAIL/);
});

test('a January block read in December is next year, and has not started', () => {
  const html = on(2026, 11, 16);
  assert.match(html, /To race/);
  assert.ok(!html.includes('Block week'));
  assert.match(on(2027, 0, 5), /Block week/);
});
