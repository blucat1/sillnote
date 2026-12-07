import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('exports room and item names and starts a separate, blank walkthrough from selected rooms', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'New walkthrough', exact: true }).click();
  const newWalkthrough = page.getByRole('dialog', { name: 'New walkthrough' });
  await newWalkthrough.getByLabel('Walkthrough name').fill('Original private address');
  await newWalkthrough.getByLabel(/Address/).fill('101 Private Test Lane');
  await newWalkthrough.getByRole('button', { name: 'Create walkthrough' }).click();
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  await page.getByLabel('Item name', { exact: true }).fill('Custom window latch');
  await page.getByLabel('Item name', { exact: true }).press('Enter');
  await page.getByLabel('Condition for Custom window latch').selectOption('attention');
  await page.getByLabel('Condition notes').fill('Personal repair note');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible();
  const sourceUrl = page.url();

  await page.getByRole('button', { name: 'Property details', exact: true }).click();
  await page.getByRole('button', { name: 'Download blank checklist' }).click();
  await expect(page.getByText(/contains only room names and item labels/i)).toBeVisible();
  const downloading = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'Download template' }).click();
  const download = await downloading;
  const file = await readFile((await download.path())!);
  const raw = file.toString('utf8');
  expect(raw).toContain('Custom window latch');
  for (const privateValue of [
    'Original private address',
    '101 Private Test Lane',
    'Personal repair note',
    'attention',
  ]) {
    expect(raw).not.toContain(privateValue);
  }
  await page.getByRole('link', { name: 'Workspace', exact: true }).click();
  await page.getByRole('button', { name: 'New walkthrough', exact: true }).click();
  await newWalkthrough.getByLabel('Walkthrough name').fill('Next property');
  const choosing = page.waitForEvent('filechooser');
  await newWalkthrough.getByRole('button', { name: 'Use checklist template' }).click();
  await (
    await choosing
  ).setFiles({ name: download.suggestedFilename(), mimeType: 'application/json', buffer: file });
  await expect(newWalkthrough.getByText(/observations start blank/i)).toBeVisible();
  await newWalkthrough.getByText('Review template items').click();
  await expect(
    newWalkthrough.getByText(
      /Walls & ceiling, Flooring, Doors & windows, Lighting & outlets, Custom window latch/,
    ),
  ).toBeVisible();
  for (const name of ['Kitchen', 'Bedroom', 'Bathroom']) {
    await newWalkthrough.getByRole('checkbox', { name: new RegExp(name) }).uncheck();
  }
  await newWalkthrough.getByRole('button', { name: 'Create walkthrough' }).click();
  await expect(page.getByRole('heading', { name: 'Next property', exact: true })).toBeVisible();
  expect(page.url()).not.toBe(sourceUrl);
  await expect(
    page.getByRole('navigation', { name: 'Walkthrough rooms' }).getByRole('button'),
  ).toHaveCount(1);
  const condition = page.getByLabel('Condition for Custom window latch');
  await expect(condition).toHaveValue('unchecked');
  await page.getByRole('button', { name: 'Custom window latch', exact: true }).click();
  await expect(page.getByLabel('Condition notes')).toHaveValue('');
  await page.getByRole('button', { name: 'Move-out', exact: true }).click();
  await expect(condition).toHaveValue('unchecked');
  await expect(page.getByLabel('Condition notes')).toHaveValue('');
  await page.goto(sourceUrl);
  await expect(page.getByLabel('Condition for Custom window latch')).toHaveValue('attention');
});

test('can recover from an invalid template and retain the entered property name', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'New walkthrough', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New walkthrough' });
  await dialog.getByLabel('Walkthrough name').fill('Garden apartment');
  await dialog.getByLabel('Choose a checklist template file').setInputFiles({
    name: 'unrelated.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"unrelated":true}'),
  });
  await expect(dialog.getByRole('alert')).toContainText('not a supported Sillnote checklist');
  await expect(dialog.getByRole('button', { name: 'Create walkthrough' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Use standard checklist' }).click();
  await expect(dialog.getByLabel('Walkthrough name')).toHaveValue('Garden apartment');
  await dialog.getByRole('button', { name: 'Create walkthrough' }).click();
  await expect(page.getByRole('heading', { name: 'Garden apartment' })).toBeVisible();
});
