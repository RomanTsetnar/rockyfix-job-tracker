// Unit tests for the Rockyfix Job Tracker business rules.
// Run with: npm test   (uses Node's built-in test runner, no dependencies)
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../src/logic.js');

describe('norm: plate and VIN normalization', () => {
  test('uppercases and strips spaces, dashes and symbols', () => {
    assert.equal(L.norm(' abc-123 '), 'ABC123');
    assert.equal(L.norm('1hg cm8-2633a'), '1HGCM82633A');
  });
  test('handles empty, null and undefined', () => {
    assert.equal(L.norm(''), '');
    assert.equal(L.norm(null), '');
    assert.equal(L.norm(undefined), '');
  });
});

describe('vinCheck: VIN validation', () => {
  test('accepts a valid VIN (check digit matches)', () => {
    assert.equal(L.vinCheck('1HGCM82633A004352'), '');
  });
  test('accepts lowercase and spaced input of a valid VIN', () => {
    assert.equal(L.vinCheck('1hgcm8 2633a0 04352'), '');
  });
  test('accepts a VIN whose check digit is X', () => {
    assert.equal(L.vinCheck('1M8GDM9AXKP042788'), '');
  });
  test('blank VIN is not an error (field is optional)', () => {
    assert.equal(L.vinCheck(''), '');
  });
  test('rejects wrong length and says how many characters were entered', () => {
    assert.match(L.vinCheck('1HGCM82633A00435'), /17 characters \(this one has 16\)/);
    assert.match(L.vinCheck('1HGCM82633A0043521'), /this one has 18/);
  });
  test('rejects the letters I, O and Q', () => {
    assert.match(L.vinCheck('1HGCM82633A00435O'), /never use I, O or Q/);
    assert.match(L.vinCheck('IHGCM82633A004352'), /never use I, O or Q/);
    assert.match(L.vinCheck('1HGCM82633A00435Q'), /never use I, O or Q/);
  });
  test('rejects a single mistyped character (check digit mismatch)', () => {
    assert.match(L.vinCheck('1HGCM82633A004353'), /Check digit/);
  });
});

describe('vinYear: model year from the 10th VIN character', () => {
  test('decodes 2003 from "3"', () => {
    assert.equal(L.vinYear('1HGCM82633A004352'), '2003');
  });
  test('decodes the 2010+ cycle for letters (A = 2010, not 1980)', () => {
    assert.equal(L.vinYear('1HGCM8263AA004352'), '2010');
  });
  test('decodes R as 2024', () => {
    assert.equal(L.vinYear('1HGCM8263RA004352'), '2024');
  });
  test('returns blank for a short VIN or an invalid year character', () => {
    assert.equal(L.vinYear('1HGCM8263'), '');
    assert.equal(L.vinYear('1HGCM8263UA004352'), '');
  });
});

describe('money and num formatting', () => {
  test('money drops .00 but keeps cents', () => {
    assert.equal(L.money(85), '$85');
    assert.equal(L.money(85.5), '$85.50');
    assert.equal(L.money('abc'), '$0');
  });
  test('num reads dollar strings and junk safely', () => {
    assert.equal(L.num('$1,250.75'), 1250.75);
    assert.equal(L.num(''), 0);
    assert.equal(L.num(null), 0);
  });
});

describe('summary: repair description', () => {
  test('single chip', () => {
    assert.equal(L.summary({ items: [{ type: 'Rock chip' }] }), 'Rock chip');
  });
  test('single crack shows its length', () => {
    assert.equal(L.summary({ items: [{ type: 'Crack', length: '12' }] }), 'Crack · 12 in');
  });
  test('multiple repairs are counted and pluralized', () => {
    const j = { items: [{ type: 'Rock chip' }, { type: 'Rock chip' }, { type: 'Crack' }] };
    assert.equal(L.summary(j), '3 repairs: 2 rock chips, crack');
  });
  test('old records without an items list still work', () => {
    assert.equal(L.summary({ type: 'Star break' }), 'Star break');
  });
});

describe('payments: totals, insurance and unpaid jobs', () => {
  test('total falls back to customer + insurance when no total is entered', () => {
    assert.equal(L.jTotal({ charge: 50, insAmt: 35, total: '' }), 85);
    assert.equal(L.jTotal({ charge: 50, insAmt: 35, total: 90 }), 90);
  });
  test('"Insurance covers all" means insurance owes the full total', () => {
    const j = { paid: 'Insurance covers all', total: 120, charge: 0 };
    assert.equal(L.insOwed(j), 120);
    assert.equal(L.insPending(j), true);
  });
  test('insurance stops being pending once the check is received', () => {
    assert.equal(L.insPending({ insAmt: 60, insStatus: 'Check received' }), false);
  });
  test('paySum confirms when the parts add up', () => {
    assert.match(L.paySum({ total: 85, charge: 50, insAmt: 35 }), /= \$85 total ✓/);
  });
  test('paySum flags money not accounted for', () => {
    assert.match(L.paySum({ total: 100, charge: 50, insAmt: 35 }), /\$15 not accounted for/);
  });
  test('paySum flags overpayment', () => {
    assert.match(L.paySum({ total: 80, charge: 50, insAmt: 35 }), /\$5 too much/);
  });
  test('paySum is empty when nothing is entered', () => {
    assert.equal(L.paySum({}), '');
  });
});

describe('tally: sales report numbers', () => {
  const jobs = [
    { items: [{ type: 'Rock chip' }], total: 60, charge: 60, paid: 'Square (card)' },
    { items: [{ type: 'Crack' }, { type: 'Rock chip' }], total: 150, charge: 40, paid: 'Cash', insAmt: 110, insStatus: 'Waiting for check' },
    { items: [{ type: 'Star break' }], total: 75, paid: 'Not paid yet' },
  ];
  const t = L.tally(jobs);
  test('billed is the sum of job totals', () => assert.equal(t.billed, 285));
  test('collected counts card, cash and received insurance only', () => assert.equal(t.coll, 100));
  test('still owed counts unpaid customers and pending insurance', () => assert.equal(t.owed, 185));
  test('splits card and cash', () => { assert.equal(t.card, 60); assert.equal(t.cash, 40); });
  test('counts visits and individual repairs', () => { assert.equal(t.visits, 3); assert.equal(t.reps, 4); });
  test('empty list gives zeros', () => assert.equal(L.tally([]).billed, 0));
});

describe('esc: HTML escaping of customer input (XSS guard)', () => {
  test('escapes tags, quotes and ampersands', () => {
    assert.equal(L.esc('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    assert.equal(L.esc("O'Brien & Sons"), 'O&#39;Brien &amp; Sons');
  });
});
