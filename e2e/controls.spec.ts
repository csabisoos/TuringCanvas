import type { Locator, Page } from '@playwright/test';
import { App } from './app';
import { expect, test } from './fixtures';
import { SCREENS } from './screens';

/**
 * Screens that together show every control once. The header of a file is the same for every
 * kind, so only the first of them presses it.
 */
const WITH_HEADER = ['start with a file', 'state selected', 'run rejected', 'help'];
const PLAIN = [
  'examples',
  'file menu',
  'convert menu',
  'check menu',
  'help menu',
  'label popover',
  'presentation',
  'test many',
  'conversion',
  'compare',
  'latex',
  'delete a file',
  'shortcuts',
  'regex',
  'grammar rules',
  'grammar as text',
  'grammar simplify',
  'grammar parse',
  'grammar convert',
  'pumping word',
  'pumping split',
  'pumping result',
  'settings with files',
];

/** Why a control may be off on these screens. Any other one that is off fails the test. */
const OFF: Record<string, string> = {
  Redo: 'nothing was undone',
  'Next step': 'the run is over',
  'Skip to result': 'the run is over',
  Play: 'the run is over',
  'Open result as new file': 'the conversion is not finished',
  'Add to the list': 'nothing is typed',
  'Replace all rules': 'nothing is typed',
};

const ROLES = 'a[href], button, [role=button], [role=menuitem], [role=tab], summary';

/** What can be clicked now: a window or a menu covers the rest. */
async function controls(page: Page, withHeader: boolean): Promise<Locator> {
  let area = page.locator(withHeader ? 'body' : 'main');
  for (const cover of [page.locator('dialog[open]'), page.getByRole('menu')]) {
    if (await cover.isVisible()) area = cover;
  }
  return area.locator(ROLES).filter({ visible: true });
}

/** On, or asked again with the same answer. The zoom is 100 % already. */
const SAME = ['Check', 'Run all', '100%'];

/** Everything a click can change that the user can see. */
const look = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const fields = [...document.querySelectorAll('input, textarea, select')].map((el) => {
      const { value, checked } = el as HTMLInputElement;
      return `${value} ${String(checked)}`;
    });
    const scrolled = [...document.querySelectorAll('main, main *')].map((el) => el.scrollTop);
    const page = document.documentElement.outerHTML;
    return [location.href, page, ...fields, scrolled.join()].join('\n');
  });

/** The screen once nothing on it changes by itself any more. */
async function settled(page: Page): Promise<string> {
  await expect(page.getByText('Loading…')).toHaveCount(0);
  await expect(page.getByText('Saving…')).toHaveCount(0);
  let before = '';
  await expect
    .poll(
      async () => {
        const last = before;
        before = await look(page);
        return before === last;
      },
      { intervals: [60] },
    )
    .toBe(true);
  return before;
}

/** Every control needs the screen anew, so a screen with many of them is shared by several tests. */
const PARTS = 4;
const TESTS = [...WITH_HEADER, 'label popover'].flatMap((name) =>
  Array.from({ length: PARTS }, (_, part) => ({ name, part, parts: PARTS })),
);
for (const name of PLAIN) {
  if (name !== 'label popover') TESTS.push({ name, part: 0, parts: 1 });
}

for (const { name, part, parts } of TESTS) {
  const title = parts === 1 ? name : `${name}, part ${String(part + 1)} of ${String(parts)}`;
  test(`AC21 every control works: ${title}`, async ({ page }) => {
    test.setTimeout(90_000);
    const app = new App(page);
    const open = async (): Promise<Locator> => {
      await page.goto('./');
      await page.evaluate(() => {
        localStorage.clear();
      });
      await page.reload();
      await SCREENS[name](app);
      await settled(page);
      return controls(page, WITH_HEADER.includes(name));
    };
    const count = await (await open()).count();
    expect(count).toBeGreaterThan(0);
    const dead: string[] = [];
    for (let i = part; i < count; i += parts) {
      const control = (await open()).nth(i);
      await expect(control).toHaveAccessibleName(/\S/);
      const label = ((await control.getAttribute('aria-label')) ?? (await control.innerText()))
        .replace(/\s+/g, ' ')
        .trim();
      // The page of React Flow is not ours to open.
      if ((await control.getAttribute('target')) === '_blank') continue;
      if (await control.isDisabled()) {
        const reason = OFF[label] ?? (await control.locator('.text-sm').allInnerTexts()).join('');
        if (!reason) dead.push(`${label} is off without a reason`);
        continue;
      }
      const isOn = await control.evaluate((el) =>
        ['aria-pressed', 'aria-selected', 'aria-current'].some((a) =>
          /true|step|page/.test(el.closest(`[${a}]`)?.getAttribute(a) ?? ''),
        ),
      );
      // That the menu closes does not count, so compare with the closed menu.
      const isInMenu = (await control.getAttribute('role')) === 'menuitem';
      if (isInMenu) await page.keyboard.press('Escape');
      const before = await settled(page);
      if (isInMenu) await page.keyboard.press('Enter');
      let hasEvent = false;
      const note = (): void => {
        hasEvent = true;
      };
      page.once('download', note);
      page.once('filechooser', note);
      await control.click();
      const works = await expect
        .poll(async () => hasEvent || (await look(page)) !== before, { timeout: 1500 })
        .toBe(true)
        .then(
          () => true,
          () => false,
        );
      if (!works && !isOn && !SAME.includes(label)) dead.push(`${label} does nothing`);
      page.removeListener('download', note);
      page.removeListener('filechooser', note);
    }
    expect(dead).toEqual([]);
  });
}
