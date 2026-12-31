import process from 'node:process';
import { App, centre } from './app';
import { expect, test } from './fixtures';

// Its own Playwright project, so that nothing else runs meanwhile.
test('AC20 dragging stays smooth with 200 states and 400 transitions', async ({ page }) => {
  test.skip(process.env.CI !== undefined, 'shared runners are too uneven');
  const app = new App(page);
  await app.open();
  await app.openFile('tests/fixtures/json/large.json');
  await expect(app.states()).toHaveCount(200);
  const state = app.state('q105');
  const { x, y } = await centre(state);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.evaluate(() => {
    const times: number[] = [];
    Object.assign(window, { frameTimes: times });
    const frame = (now: number): void => {
      times.push(now);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  for (let i = 1; i <= 60; i++) {
    await page.mouse.move(x + i * 3, y + Math.sin(i / 5) * 60);
  }
  const times = await page.evaluate(
    () => (window as unknown as { frameTimes: number[] }).frameTimes,
  );
  await page.mouse.up();
  expect((await centre(state)).x).toBeGreaterThan(x + 100);
  const frames = times.slice(1).map((t, i) => t - times[i]);
  expect(frames.length).toBeGreaterThan(20);
  frames.sort((a, b) => a - b);
  const slow = frames[Math.floor(frames.length * 0.95)];
  console.log(`95th percentile of ${String(frames.length)} frames: ${slow.toFixed(1)} ms`);
  expect(slow).toBeLessThanOrEqual(50);
});
