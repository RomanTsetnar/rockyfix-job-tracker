// End-to-end tests for the Dealer invoices feature.
// The app reads invoices from Square through a connector that only exists on claude.ai,
// so these tests stand in a fake `claude` runtime (empty database + a mocked Square API)
// before the page loads. That lets us control exactly what Square "returns".
const { test, expect } = require('@playwright/test');

const daysFromToday = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const cents = d => d * 100;
const invoice = (id, num, recipient, status, amount, paid, due, service) => ({
  id, invoice_number: num, status, title: `Windshield repairs ${num}`,
  primary_recipient: recipient, sale_or_service_date: service, created_at: `${service}T12:00:00Z`, updated_at: `${service}T12:00:00Z`,
  public_url: 'https://squareup.com/pay-invoice/' + id,
  payment_requests: [{ computed_amount_money: { amount: cents(amount) }, total_completed_amount_money: { amount: cents(paid) }, due_date: due }],
});

// Default dealers in the app are "DAS Trucks" and "Perkins Motors".
const INVOICES = [
  invoice('a', '000101', { company_name: 'Perkins Motors' }, 'UNPAID', 240, 0, daysFromToday(-10), daysFromToday(-40)),
  invoice('b', '000102', { company_name: 'DAS Trucks' }, 'PAID', 300, 300, daysFromToday(-20), daysFromToday(-35)),
  invoice('c', '000103', { given_name: 'Dana', family_name: 'Ruiz' }, 'UNPAID', 85, 0, daysFromToday(14), daysFromToday(-2)),
  invoice('d', '000104', { company_name: 'Perkins Motors' }, 'DRAFT', 999, 0, daysFromToday(30), daysFromToday(-1)),
];

async function fakeClaude(page, { invoices = INVOICES, squareError = null } = {}) {
  await page.addInitScript(({ invoices, squareError }) => {
    const none = { exists: false, data: () => ({}) };
    const db = {
      doc: () => ({ onSnapshot: cb => { cb(none); return () => {}; }, set: async () => {}, update: async () => {}, delete: async () => {} }),
      collection: () => ({ onSnapshot: cb => { cb({ docs: [], metadata: { fromCache: false } }); return () => {}; }, doc: () => ({ id: 'x', set: async () => {} }) }),
    };
    const mcp = {
      callTool: async (server, tool, args) => {
        window.__squareCalls = (window.__squareCalls || []).concat([`${server}.${tool}:${args.service}.${args.method}`]);
        if (squareError) throw { code: squareError };
        if (args.service === 'locations') return { payload: { locations: [{ id: 'L1', status: 'ACTIVE' }] } };
        if (args.service === 'invoices') return { payload: JSON.stringify({ invoices }) };
        return { payload: {} };
      },
    };
    window.claude = { use: async n => { if (n === 'db') return db; if (n === 'mcp') return mcp; throw { code: 'not_granted' }; } };
  }, { invoices, squareError });
}

test.describe('Dealer invoices', () => {
  test('home shows what dealers owe, with overdue invoices flagged', async ({ page }) => {
    await fakeClaude(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Dealer invoices to collect' })).toBeVisible();
    const row = page.locator('.card.item', { hasText: 'Perkins Motors' });
    await expect(row).toContainText('#000101');
    await expect(row).toContainText('Overdue 10 days');
    // Only the overdue Perkins invoice is owed: the DAS one is paid, Dana is not a dealer, the draft is not counted.
    await expect(page.locator('.sec', { hasText: 'Dealer invoices to collect' })).toContainText('$240');
    await expect(page.locator('.stat', { hasText: 'Waiting on payment' }).locator('b')).toHaveText('1');
  });

  test('only reads from Square, never writes', async ({ page }) => {
    await fakeClaude(page);
    await page.goto('/');
    await expect(page.locator('.card.item', { hasText: 'Perkins Motors' })).toBeVisible(); // sync has finished
    const calls = await page.evaluate(() => window.__squareCalls);
    expect(calls).toContain('Square.make_api_request_read:invoices.list');
    expect(calls.every(c => c.startsWith('Square.make_api_request_read:'))).toBe(true);
  });

  test('invoice screen filters unpaid, paid and all', async ({ page }) => {
    await fakeClaude(page);
    await page.goto('/');
    await page.getByRole('button', { name: /All dealer invoices/ }).click();
    await expect(page.getByRole('heading', { name: 'Dealer invoices', level: 1 })).toBeVisible();
    await expect(page.locator('.stat', { hasText: 'Perkins Motors owes' })).toContainText('$240');
    await expect(page.locator('.stat', { hasText: 'DAS Trucks owes' })).toContainText('$0');

    const rows = page.locator('main .card.item');
    await expect(page.getByRole('button', { name: 'Unpaid (1)' })).toBeVisible();
    await expect(rows).toHaveCount(1);
    await page.getByRole('button', { name: 'Paid', exact: true }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('DAS Trucks');
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await expect(rows).toHaveCount(2);
    await expect(page.locator('main')).not.toContainText('#000104'); // drafts are never counted
  });

  test('marking a Square customer as a dealer adds their invoices', async ({ page }) => {
    await fakeClaude(page);
    await page.goto('/');
    await page.getByRole('button', { name: /All dealer invoices/ }).click();
    await expect(page.getByRole('button', { name: 'Unpaid (1)' })).toBeVisible();
    await page.getByRole('checkbox', { name: /Dana Ruiz/ }).check();
    await page.getByRole('button', { name: 'Save dealer list' }).click();
    await expect(page.locator('#toast')).toHaveText('Dealer list saved');
    await expect(page.getByRole('button', { name: 'Unpaid (2)' })).toBeVisible();
  });

  test('a Square sign-in problem tells the user how to fix it', async ({ page }) => {
    await fakeClaude(page, { squareError: 'needs_reauth' });
    await page.goto('/');
    await page.getByRole('button', { name: /All dealer invoices/ }).click();
    await expect(page.getByText('Square needs reconnecting')).toBeVisible();
  });

  test('section is hidden when the app is opened outside claude.ai', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Job tracker/);
    await expect(page.getByText('Dealer invoices to collect')).toHaveCount(0);
  });
});
