import { languagesOf, winningExponent, type Family } from '../src/core/pumping/game';
import type { Page } from '@playwright/test';
import { App } from './app';
import { expect, test } from './fixtures';

const open = async (page: Page, family: Family, index = 0): Promise<void> => {
  await new App(page).open();
  await page
    .getByRole('link', { name: `Pumping lemma for ${family} languages`, exact: true })
    .click();
  await page.getByRole('button', { name: 'Choose another language' }).click();
  await page.getByRole('dialog').getByRole('listitem').nth(index).getByRole('button').click();
};
const step = (page: Page, n: number): ReturnType<Page['locator']> =>
  page
    .getByRole('complementary')
    .getByRole('listitem')
    .nth(n - 1)
    .locator('[data-value]');
const result = (page: Page): ReturnType<Page['locator']> =>
  page.getByRole('status', { name: 'Result' });

for (const family of ['regular', 'context-free'] as const) {
  languagesOf(family).forEach((language, index) => {
    test(`AC15 ${family}: ${language.id} is played to the end`, async ({ page }) => {
      await open(page, family, index);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        /^Pick a word in L with at least \d letters$/,
      );
      await page.getByRole('button', { name: 'Suggest a word' }).click();
      await page.getByRole('button', { name: 'Use this word' }).click();
      const m = Number(await step(page, 1).textContent());
      const texts = ((await step(page, 3).textContent()) ?? '').split(', ');
      const names = family === 'regular' ? 'xyz' : 'uvxyz';
      const parts = texts.map((text, i) => ({
        name: names[i] as 'x',
        text: text === 'ε' ? '' : text,
      }));
      const i = winningExponent({ family, languageId: language.id, m, split: { parts } });
      await page.getByRole('spinbutton', { name: 'i' }).fill(String(i));
      await page.getByRole('button', { name: 'Check', exact: true }).click();
      await expect(result(page)).toContainText('You win');
      await expect(result(page)).toContainText('so the word is not in L.');
      await expect(result(page)).toContainText(
        'You found an i for this split. A proof needs one for every split.',
      );
      await expect(page.locator('body')).not.toContainText(/prove[ns]\b/i);
      await page.getByRole('button', { name: 'See the full proof' }).click();
      await expect(page.getByRole('dialog', { name: 'Full proof' })).toContainText('proven');
      await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
      await page.getByRole('button', { name: 'Play again' }).click();
      await expect(page.getByRole('textbox', { name: 'Your word' })).toBeFocused();
    });
  });
}

test('a word that does not fit is refused with the reason', async ({ page }) => {
  await open(page, 'regular');
  const field = page.getByRole('textbox', { name: 'Your word' });
  await field.fill('ab');
  await field.press('Enter');
  await expect(page.getByText(/^The word must have at least \d letters\.$/)).toBeVisible();
  await field.fill('ababab');
  await field.press('Enter');
  await expect(page.getByText('This word is not in L.')).toBeVisible();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
});

test('a split that cannot be beaten is a lost round, not the end', async ({ page }) => {
  await open(page, 'regular', 2);
  await page.getByRole('textbox', { name: 'Your word' }).fill('a'.repeat(20));
  await page.getByRole('button', { name: 'Use this word' }).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(result(page)).toContainText('This split has no such i');
  await page.getByRole('button', { name: 'Try another word' }).click();
  await expect(page.getByRole('textbox', { name: 'Your word' })).toBeVisible();
});

for (const width of [1440, 768, 390]) {
  test(`at ${String(width)} px a long pumped word wraps`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await new App(page).open();
    await page.getByRole('link', { name: 'Pumping lemma for regular languages' }).click();
    await page.getByRole('button', { name: 'Suggest a word' }).click();
    await page.getByRole('button', { name: 'Use this word' }).click();
    await page.getByRole('spinbutton', { name: 'i' }).fill('20');
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(result(page)).toContainText('You win');
    const main = page.getByRole('main');
    expect(
      await main.evaluate((el) =>
        [el, ...el.querySelectorAll('*')].some(
          (e) =>
            e.scrollWidth > e.clientWidth + 1 &&
            getComputedStyle(e).overflowX !== 'visible' &&
            !e.closest('.sr-only'),
        ),
      ),
    ).toBe(false);
  });
}

test('at 820 px the panel closes when a language is chosen', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await new App(page).open();
  await page.getByRole('link', { name: 'Pumping lemma for regular languages' }).click();
  await page.getByRole('button', { name: 'The four steps' }).click();
  await page.getByRole('button', { name: 'Choose another language' }).click();
  await page.getByRole('dialog').getByRole('listitem').nth(1).getByRole('button').click();
  await expect(page.getByRole('complementary')).toHaveCount(0);
  await page.getByRole('button', { name: 'Suggest a word' }).click();
  await page.getByRole('button', { name: 'Use this word' }).click();
  await expect(page.getByRole('spinbutton', { name: 'i' })).toBeFocused();
});

test('i is typed over, and what is no number up to 20 is refused', async ({ page }) => {
  await open(page, 'regular');
  await page.getByRole('button', { name: 'Suggest a word' }).click();
  await page.getByRole('button', { name: 'Use this word' }).click();
  const i = page.getByRole('spinbutton', { name: 'i' });
  await expect(i).toBeFocused();
  await page.keyboard.type('20');
  await expect(i).toHaveValue('20');
  for (const wrong of ['21', '2.5', '-1', '']) {
    await i.fill(wrong);
    await i.press('Enter');
    await expect(page.getByRole('alert')).toHaveText('Type a whole number from 0 to 20.');
    await expect(result(page)).toBeEmpty();
  }
  await i.fill('1');
  await expect(page.getByRole('alert')).toHaveCount(0);
  // The button switches itself off, so the focus must go elsewhere.
  await page.getByRole('button', { name: 'One less' }).click();
  await expect(i).toHaveValue('0');
  await expect(i).toBeFocused();
});

test('a refused word gets the focus back, with its reason', async ({ page }) => {
  await open(page, 'regular');
  const field = page.getByRole('textbox', { name: 'Your word' });
  await field.fill('b');
  await page.getByRole('button', { name: 'Use this word' }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription(/at least/);
  await expect(page.getByRole('banner')).toContainText('Regular languages');
});
