// End-to-end UI tests for the Rockyfix Job Tracker.
// Page objects are kept inline because the app is a single page.
const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test.describe('Home screen', () => {
  test('shows the tracker heading, scan button and search box', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Job tracker/);
    await expect(page.getByRole('button', { name: /Scan plate or VIN/ })).toBeVisible();
    await expect(page.getByPlaceholder('Search plate, VIN, name or phone')).toBeVisible();
  });

  test('tells the user when it is opened outside claude.ai', async ({ page }) => {
    await expect(page.getByText('Open this page on claude.ai to save records.')).toBeVisible();
  });

  test('shows an empty state with zero sales when there are no records', async ({ page }) => {
    await expect(page.getByText('No repairs yet.')).toBeVisible();
    await expect(page.getByText('Waiting on payment')).toBeVisible();
  });

  test('search with no match offers to add a new car', async ({ page }) => {
    await page.getByPlaceholder('Search plate, VIN, name or phone').fill('ABC123');
    await expect(page.getByText('No car matches “ABC123”.')).toBeVisible();
    await page.getByRole('button', { name: 'Add a new car' }).click();
    await expect(page.getByRole('heading', { name: 'New car' })).toBeVisible();
    await expect(page.getByLabel('License plate')).toHaveValue('ABC123');
  });

  test('searching a full VIN pre-fills the VIN and model year', async ({ page }) => {
    await page.getByPlaceholder('Search plate, VIN, name or phone').fill('1HGCM82633A004352');
    await page.getByRole('button', { name: 'Add a new car' }).click();
    await expect(page.getByLabel('VIN')).toHaveValue('1HGCM82633A004352');
    await expect(page.getByLabel('Year')).toHaveValue('2003');
  });
});

test.describe('New car form: VIN validation', () => {
  test.beforeEach(async ({ page }) => {
    await page.getByRole('button', { name: '+ New car' }).click();
  });

  test('a valid VIN shows no warning and fills in the year', async ({ page }) => {
    await page.getByLabel('VIN').fill('1HGCM82633A004352');
    await expect(page.locator('#vinw .note')).toHaveCount(0);
    await expect(page.getByLabel('Year')).toHaveValue('2003');
  });

  test('lowercase input is converted to uppercase as you type', async ({ page }) => {
    await page.getByLabel('VIN').pressSequentially('1hgcm');
    await expect(page.getByLabel('VIN')).toHaveValue('1HGCM');
  });

  test('a short VIN shows a length warning', async ({ page }) => {
    await page.getByLabel('VIN').fill('1HGCM82633A');
    await expect(page.locator('#vinw')).toContainText('this one has 11');
  });

  test('a mistyped character fails the check digit', async ({ page }) => {
    await page.getByLabel('VIN').fill('1HGCM82633A004353');
    await expect(page.locator('#vinw')).toContainText('Check digit');
  });

  test('the letter O is rejected', async ({ page }) => {
    await page.getByLabel('VIN').fill('1HGCM82633A00435O');
    await expect(page.locator('#vinw')).toContainText('never use I, O or Q');
  });

  test('saving without a database explains why it cannot save', async ({ page }) => {
    await page.getByLabel('License plate').fill('TEST01');
    await page.getByRole('button', { name: 'Save car' }).click();
    await expect(page.locator('#toast')).toHaveText('Not signed in, so this can’t be saved.');
  });

  test('Cancel returns to the home screen', async ({ page }) => {
    await page.getByRole('button', { name: /Cancel/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Job tracker/);
  });
});

test.describe('Sales report', () => {
  test('opens by week and switches to month', async ({ page }) => {
    await page.getByRole('button', { name: /See sales by week and month/ }).click();
    await expect(page.getByRole('heading', { name: 'Sales' })).toBeVisible();
    await expect(page.getByText('This week')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'By day' })).toBeVisible();
    await page.getByRole('button', { name: 'Month' }).click();
    await expect(page.getByText('This month')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'By week' })).toBeVisible();
  });

  test('cannot page into the future, but can go back and forward', async ({ page }) => {
    await page.getByRole('button', { name: /See sales by week and month/ }).click();
    await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(page.getByText('Last week')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('This week')).toBeVisible();
  });
});

test.describe('Layout', () => {
  test('nothing overflows the screen horizontally', async ({ page }) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
