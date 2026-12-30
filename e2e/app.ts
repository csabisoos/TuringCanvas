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

  /** from === to makes a self-loop. */
  async connect(from: string, to: string, label: string): Promise<void> {
    const tool = this.page.locator('#sidebar-add-transition-btn');
    await this.canvas()
      .locator('.react-flow__pane')
      .click({ position: { x: 5, y: 5 } });
    await tool.click();
    const target = await centre(this.handle(to, 'target'));
    await this.drag(this.handle(from, 'source'), target);
    await tool.click();
    await this.transition(from, to).click();
    const field = this.canvas().getByRole('textbox');
    await field.fill(label);
    await field.press('Enter');
    await expect(field).toHaveCount(0);
  }

  /** Starts a run at step 0. An earlier run is ended first. */
  async stepThrough(input: string): Promise<void> {
    const start = this.page.getByRole('button', { name: 'Switch to Simulate' });
    if (await start.isVisible()) await start.click();
    const reset = this.page.locator('#simulate-reset-btn');
    if (await reset.isEnabled()) await reset.click();
    await this.page.locator('#simulate-input').fill(input);
    await this.page.locator('#simulate-start-btn').click();
  }

  async nextStep(): Promise<void> {
    await this.page.locator('#simulate-step-btn').click();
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
