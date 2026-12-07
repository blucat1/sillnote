import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('accessible home, create form, editor, report, and field guide', async ({ page }) => {
  async function scan(view: string) {
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const issues = result.violations.map((v) => ({
      rule: v.id,
      nodes: v.nodes.map((n) => n.target),
    }));
    expect(issues, view).toEqual([]);
  }
  await page.goto('./');
  await expect(page.getByText('No walkthroughs yet', { exact: true })).toBeVisible();
  await scan('workspace');
  await page.getByRole('button', { name: 'New walkthrough', exact: true }).click();
  await scan('new walkthrough');
  await page.getByLabel('Walkthrough name').fill('Garden unit');
  await page.getByRole('button', { name: 'Create walkthrough', exact: true }).click();
  await expect(page.getByLabel('Condition notes')).toBeVisible();
  await scan('editor');
  await page.getByRole('button', { name: 'View report' }).click();
  await expect(page.getByRole('button', { name: 'Print / Save PDF' })).toBeVisible();
  await scan('report');
  await page.getByRole('link', { name: 'Field guide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'At move-in' })).toBeVisible();
  await scan('field guide');
});
