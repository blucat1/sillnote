import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';

test('creating a walkthrough, restoring a backup, and deleting a copy preserves the original', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'New walkthrough', exact: true }).click();
  await page.getByLabel('Walkthrough name').fill('Sample courtyard unit');
  await page.getByLabel('Move-in date').fill('2026-08-20');
  await page.getByRole('button', { name: 'Create walkthrough', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sample courtyard unit' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Condition for Walls & ceiling' }).selectOption('wear');
  await page.getByLabel('Condition notes').fill('Small mark beside the door.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'View report' }).click();
  await expect(page.getByText('Small mark beside the door.', { exact: true })).toBeVisible();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const file = await downloaded;
  const bytes = await readFile((await file.path())!);
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Workspace' })
    .click();
  await expect(page.getByRole('heading', { name: 'Your walkthroughs' })).toBeVisible();
  await page
    .getByLabel('Restore a walkthrough backup')
    .setInputFiles({ name: 'rental.json', mimeType: 'application/json', buffer: bytes });
  await page.getByRole('button', { name: 'Restore copy' }).click();
  await expect(page.getByLabel('Condition notes')).toHaveValue('Small mark beside the door.');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Workspace' })
    .click();
  await expect(page.locator('.record-card')).toHaveCount(2);
  await page
    .getByRole('button', { name: 'Delete Sample courtyard unit', exact: true })
    .first()
    .click();
  await page.getByRole('button', { name: 'Delete walkthrough', exact: true }).click();
  await expect(page.locator('.record-card')).toHaveCount(1);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.record-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByLabel('Condition notes')).toHaveValue('Small mark beside the door.');
  // A second device starts empty and can restore the downloaded file.
  await context.setOffline(false);
  const second = await context.browser()!.newContext();
  try {
    const fresh = await second.newPage();
    await fresh.goto(baseURL!);
    await expect(fresh.getByText('No walkthroughs yet', { exact: true })).toBeVisible();
    await fresh
      .getByLabel('Restore a walkthrough backup')
      .setInputFiles({ name: 'transfer.json', mimeType: 'application/json', buffer: bytes });
    await fresh.getByRole('button', { name: 'Restore copy' }).click();
    await expect(fresh.getByLabel('Condition notes')).toHaveValue('Small mark beside the door.');
  } finally {
    await second.close();
  }
});

test('example, range of screen sizes, privacy dialog, guide, and bad import', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./');
  await page.getByRole('button', { name: /Example walkthrough.*View report/ }).click();
  await expect(page.getByRole('heading', { name: 'Cedar Apartment' })).toBeVisible();
  await expect(page.locator('.report-item')).toHaveCount(5);
  await page.getByRole('checkbox', { name: 'Only show condition changes' }).check();
  await expect(page.locator('.report-item')).toHaveCount(1);
  await expect(page.locator('.report-item')).toContainText('Walls & ceiling');
  await page.getByRole('link', { name: 'Field guide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'At move-out' })).toBeVisible();
  await page.getByRole('button', { name: 'Privacy & storage', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('browser');
  await page.getByRole('button', { name: 'Got it' }).click();
  await page.getByRole('link', { name: 'Sillnote workspace' }).click();
  await page
    .getByLabel('Restore a walkthrough backup')
    .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(page.getByRole('alert')).toContainText('JSON');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('No walkthroughs yet', { exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  expect(errors).toEqual([]);
});
