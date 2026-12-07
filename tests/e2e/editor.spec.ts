import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function startWalkthrough(page: Page, title: string) {
  await page.goto('./');
  await page.getByRole('button', { name: 'New walkthrough', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New walkthrough' });
  await dialog.getByRole('textbox').first().fill(title);
  await dialog.getByRole('button', { name: 'Create walkthrough' }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

test('room and phase changes retain unsaved notes and photos until saved', async ({ page }) => {
  await startWalkthrough(page, 'Inspection test');
  const rooms = page.getByRole('navigation', { name: 'Walkthrough rooms' });
  const condition = page.getByLabel('Condition for Walls & ceiling');
  const note = page.getByLabel('Condition notes');
  await condition.selectOption('wear');
  await note.fill('Scuff below the living room window.');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 12;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'navy';
    ctx.fillRect(0, 0, 12, 12);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Photo upload for Walls & ceiling').setInputFiles({
    name: 'wall.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  await expect(page.getByRole('button', { name: /enlarge move-in photo/i })).toBeEnabled();
  await rooms.getByRole('button', { name: /Kitchen/ }).click();
  await rooms.getByRole('button', { name: /Living room/ }).click();
  await expect(note).toHaveValue('Scuff below the living room window.');
  await page.getByRole('button', { name: 'Move-out', exact: true }).click();
  await expect(note).toHaveValue('');
  await expect(
    page.getByText('Scuff below the living room window.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: /enlarge move-in photo/i }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await condition.selectOption('good');
  await page.getByRole('button', { name: 'View report' }).click();
  await expect(page).toHaveURL(/#report\//);
  await page.reload();
  await expect(
    page.getByText('Scuff below the living room window.', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('img[alt*="move-in photo" i]')).toBeVisible();
});

test('concurrent edits preserve the losing draft and export a separate recovery copy', async ({
  page,
  context,
}) => {
  await startWalkthrough(page, 'Shared inspection');
  const second = await context.newPage();
  await second.goto(page.url());
  await page.getByLabel('Condition notes').fill('First tab draft');
  await second.getByLabel('Condition notes').fill('Second tab saved');
  await second.getByRole('button', { name: 'Save changes' }).click();
  await expect(second.getByText('Changes saved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('changed in another tab');
  await expect(page.getByLabel('Condition notes')).toHaveValue('First tab draft');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up unsaved edits' }).click();
  const path = await (await downloaded).path();
  const backup = JSON.parse(await readFile(path!, 'utf8'));
  expect(backup.walkthrough.rooms[0].items[0].moveIn.note).toBe('First tab draft');
  await second.reload();
  await expect(second.getByLabel('Condition notes')).toHaveValue('Second tab saved');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('link', { name: 'Field guide' }).click();
  await expect(page).toHaveURL(/#edit\//);
  await expect(page.getByLabel('Condition notes')).toHaveValue('First tab draft');
});

test('customizes a room checklist and reopens an active move-out in the correct phase', async ({
  page,
}) => {
  await startWalkthrough(page, 'Renovated unit');
  await page.getByRole('button', { name: 'Add room', exact: true }).click();
  const newRoom = page.getByRole('dialog', { name: 'Add a room' });
  await newRoom.getByLabel('Room name').fill('Downstairs bathroom');
  await newRoom.getByRole('button', { name: 'Add room' }).click();
  await expect(page.getByLabel('Condition for Shower or tub')).toBeVisible();
  await page.getByRole('button', { name: 'Rename room', exact: true }).click();
  await page.getByLabel('Room name', { exact: true }).fill('Guest bathroom');
  await page.getByLabel('Room name', { exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  const label = page.getByLabel('Item name', { exact: true });
  await label.fill('Towel rail');
  await label.press('Enter');
  await page.getByRole('button', { name: 'Move-out', exact: true }).click();
  await page.getByLabel('Condition for Towel rail').selectOption('attention');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Move-out', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page
    .getByRole('navigation', { name: 'Walkthrough rooms' })
    .getByRole('button', { name: /Guest bathroom/ })
    .click();
  await expect(page.getByLabel('Condition for Towel rail')).toHaveValue('attention');
  await page.getByRole('button', { name: 'Towel rail', exact: true }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove item', exact: true }).click();
  await expect(page.getByLabel('Condition for Towel rail')).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove room', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole('navigation', { name: 'Walkthrough rooms' })
      .getByRole('button', { name: /Guest bathroom/ }),
  ).toHaveCount(0);
});
