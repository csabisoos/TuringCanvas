import { App } from './app';
import { expect, test } from './fixtures';

for (const card of ['Regular Pumping Lemma', 'CF Pumping Lemma']) {
  test(`${card}: one split is not a proof`, async ({ page }) => {
    await new App(page).open();
    await page.getByRole('button', { name: card, exact: true }).click();
    await page.getByRole('button', { name: '0', exact: true }).click();
    const main = page.getByRole('main');
    await expect(main).toContainText('You found a contradiction for this split.');
    await expect(main).toContainText('The lemma needs one for every split.');
    await expect(main).not.toContainText(/prove[ns]?\b/i);
  });
}
