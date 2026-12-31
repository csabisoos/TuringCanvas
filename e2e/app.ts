import { expect, type Locator, type Page } from '@playwright/test';

export type FileKind =
  | 'Finite automaton'
  | 'Pushdown automaton'
  | 'Turing machine'
  | 'Multi-tape Turing machine'
  | 'Mealy machine'
  | 'Moore machine';

const CARD: Record<FileKind, string> = {
  'Finite automaton': 'Finite Automaton',
  'Pushdown automaton': 'Pushdown Automaton',
  'Turing machine': 'Turing Machine',
  'Multi-tape Turing machine': 'Multi-tape Turing Machine',
  'Mealy machine': 'Mealy Machine',
  'Moore machine': 'Moore Machine',
};

/** Page object: the only place that knows how the interface is operated. */
export class App {
  constructor(readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto('./');
  }

  async newFile(kind: FileKind): Promise<void> {
    await this.page.getByRole('button', { name: CARD[kind], exact: true }).click();
  }

  canvas(): Locator {
    return this.page.locator('.react-flow');
  }

  /** x and y are canvas pixels; the state's centre ends up there. */
  async addState(x: number, y: number): Promise<void> {
    const states = this.canvas().getByRole('img', { name: /^\S+: .*state/ });
    const count = await states.count();
    await this.page.getByRole('button', { name: 'Add State', exact: true }).click();
    await expect(states).toHaveCount(count + 1);
    const canvas = await box(this.canvas());
    await this.drag(this.state(`q${String(count)}`), { x: canvas.x + x, y: canvas.y + y });
  }

  state(name: string): Locator {
    return this.canvas().getByRole('img', { name: new RegExp(`^${name}: `) });
  }

  transition(from: string, to: string): Locator {
    return this.canvas().getByRole('button', {
      name: new RegExp(`^Transition ${from} to ${to} on `),
    });
  }

  async toggleAccepting(name: string): Promise<void> {
    await this.state(name).click();
    await this.page.locator('#sidebar-mark-accepting-btn').click();
  }

  /** Draws the arrow only. from === to makes a self-loop. */
  async drawTransition(from: string, to: string): Promise<void> {
    const tool = this.page.locator('#sidebar-add-transition-btn');
    await this.canvas()
      .locator('.react-flow__pane')
      .click({ position: { x: 5, y: 5 } });
    if (!(await this.page.getByText(/^Connect mode —/).isVisible())) await tool.click();
    const target = await centre(this.handle(to, 'target'));
    await this.drag(this.handle(from, 'source'), target);
  }

  async connect(from: string, to: string, label: string): Promise<void> {
    await this.drawTransition(from, to);
    const field = this.canvas().getByRole('textbox');
    // A finite automaton starts with ε; other machines ask for the label at once.
    await expect(field.or(this.transition(from, to))).toBeVisible();
    if (!(await field.isVisible())) await this.transition(from, to).click();
    await field.fill(label);
    await field.press('Enter');
    await expect(field).toHaveCount(0);
    await this.page.locator('#sidebar-add-transition-btn').click();
  }

  /** Chooses a file in the browser's own dialog. */
  async openFile(path: string): Promise<void> {
    const chooser = this.page.waitForEvent('filechooser');
    const direct = this.page.getByRole('button', { name: 'Open file', exact: true });
    // On the start screen it is a button of its own.
    await direct
      .or(this.page.getByRole('link', { name: 'TuringCanvas' }))
      .first()
      .waitFor();
    if (await direct.isVisible()) await direct.click();
    else await this.fileMenu('Open');
    await (await chooser).setFiles(path);
  }

  /** On a narrow screen all menus are one. */
  async fileMenu(item: string): Promise<void> {
    const stop = this.page.getByRole('button', { name: 'Stop and edit' });
    const menu = this.page.getByRole('button', { name: /^(File|Menu)$/ });
    // A run hides the menus.
    await stop.or(menu.filter({ visible: true })).waitFor();
    if (await stop.isVisible()) await stop.click();
    await menu.filter({ visible: true }).click();
    await this.page.getByRole('menuitem', { name: item }).click();
  }

  saveState(): Locator {
    return this.page.getByRole('banner').getByRole('status');
  }

  /** Opens a file from the start screen's list. */
  async openRecent(name: string): Promise<void> {
    await this.page
      .getByRole('region', { name: 'Recent files' })
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .click();
  }

  /** Starts a run at step 0. An earlier run is ended first. */
  async stepThrough(input: string): Promise<void> {
    await this.simulate();
    const reset = this.page.locator('#simulate-reset-btn');
    if (await reset.isEnabled()) await reset.click();
    await this.page.locator('#simulate-input').fill(input);
    await this.page.locator('#simulate-start-btn').click();
  }

  async nextStep(): Promise<void> {
    await this.page.locator('#simulate-step-btn').click();
  }

  /** Steps to the last step, whatever it is. */
  async stepToEnd(): Promise<void> {
    const next = this.page.locator('#simulate-step-btn');
    while (await next.isEnabled()) await next.click();
  }

  /** Runs without stepping and returns the window with the result. */
  async runFast(input: string): Promise<Locator> {
    await this.simulate();
    const result = this.page.getByRole('dialog');
    if (await result.isVisible()) {
      await result.getByRole('button', { name: 'Close', exact: true }).click();
    }
    const reset = this.page.locator('#simulate-reset-btn');
    if (await reset.isEnabled()) await reset.click();
    await this.page.locator('#simulate-input').fill(input);
    await this.page.getByRole('button', { name: 'Fast run trace' }).click();
    return result;
  }

  /** The element that says Accepted or Rejected. */
  result(): Locator {
    return this.page.getByLabel('Editor panel').getByRole('status');
  }

  async drag(from: Locator, to: { x: number; y: number }): Promise<void> {
    const start = await centre(from);
    await this.page.mouse.move(start.x, start.y);
    await this.page.mouse.down();
    await this.page.mouse.move((start.x + to.x) / 2, (start.y + to.y) / 2, { steps: 4 });
    await this.page.mouse.move(to.x, to.y, { steps: 4 });
    await this.page.mouse.up();
  }

  private async simulate(): Promise<void> {
    const start = this.page.getByRole('button', { name: 'Switch to Simulate' });
    // The editor may still be opening, so wait for one of the two buttons.
    await start.or(this.page.getByRole('button', { name: 'Switch to Edit' })).waitFor();
    if (await start.isVisible()) await start.click();
  }

  private handle(name: string, type: 'source' | 'target'): Locator {
    return this.canvas()
      .locator('.react-flow__node')
      .filter({ has: this.page.getByRole('img', { name: new RegExp(`^${name}: `) }) })
      .locator(`.react-flow__handle.${type}`);
  }
}

export async function box(
  locator: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const result = await locator.boundingBox();
  if (!result) throw new Error('The element is not visible.');
  return result;
}

export async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const { x, y, width, height } = await box(locator);
  return { x: x + width / 2, y: y + height / 2 };
}
