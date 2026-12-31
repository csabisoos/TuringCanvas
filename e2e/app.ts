import { expect, type Locator, type Page } from '@playwright/test';

export type FileKind =
  | 'Finite automaton'
  | 'Pushdown automaton'
  | 'Turing machine'
  | 'Multi-tape Turing machine'
  | 'Mealy machine'
  | 'Moore machine'
  | 'Regular expression'
  | 'Regular grammar'
  | 'Context-free grammar';

/** Page object: the only place that knows how the interface is operated. */
export class App {
  constructor(readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto('./');
  }

  async newFile(kind: FileKind): Promise<void> {
    await this.page.getByRole('button', { name: kind, exact: true }).click();
  }

  canvas(): Locator {
    return this.page.locator('.react-flow');
  }

  tool(name: 'Select' | 'State' | 'Transition' | 'Note'): Locator {
    return this.page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name });
  }

  /** x and y are canvas pixels; the state's centre ends up there. */
  async addState(x: number, y: number): Promise<void> {
    // The editor may still be loading.
    await this.tool('State').waitFor();
    const count = await this.states().count();
    await this.tool('State').click();
    await this.canvas().click({ position: { x, y } });
    await expect(this.states()).toHaveCount(count + 1);
    await this.tool('Select').click();
  }

  states(): Locator {
    return this.canvas().locator('[data-state-id]');
  }

  state(name: string): Locator {
    return this.item(new RegExp(`^${name}(,|$)`));
  }

  /** A part of the drawing: a button, or a picture during a run. */
  private item(name: RegExp): Locator {
    return this.canvas().getByRole('button', { name }).or(this.canvas().getByRole('img', { name }));
  }

  /** The picture of the state; the button lies on top of it. */
  stateDrawing(name: string): Locator {
    return this.canvas()
      .locator('.react-flow__node')
      .filter({ has: this.page.locator(`[data-state-id][aria-label^="${name}"]`) });
  }

  transition(from: string, to: string): Locator {
    return this.item(new RegExp(`^Transition ${from} to ${to} on `));
  }

  notes(): Locator {
    return this.item(/^Note: /);
  }

  async addNote(x: number, y: number, text: string): Promise<void> {
    await this.tool('Note').click();
    await this.canvas().click({ position: { x, y } });
    const field = this.canvas().getByRole('textbox', { name: 'Note' });
    await field.fill(text);
    await field.press('Escape');
  }

  /** The buttons at a selected state. */
  stateBar(name: string): Locator {
    return this.page.getByRole('toolbar', { name: `State ${name}` });
  }

  async toggleAccepting(name: string): Promise<void> {
    await this.state(name).click();
    await this.stateBar(name).getByRole('button', { name: 'Accepting' }).click();
  }

  async renameState(from: string, to: string): Promise<void> {
    await this.state(from).dblclick();
    const field = this.canvas().getByRole('textbox');
    await field.fill(to);
    await field.press('Enter');
    await expect(this.state(to)).toBeVisible();
  }

  /** Draws the arrow only; its label field opens. from === to makes a self-loop. */
  async drawTransition(from: string, to: string): Promise<void> {
    await this.tool('Transition').click();
    if (from === to) {
      await this.state(from).click();
      await this.state(from).click();
    } else {
      await this.drag(this.state(from), await centre(this.state(to)));
    }
    await expect(this.labelField()).toBeFocused();
  }

  labelField(): Locator {
    return this.canvas().getByRole('textbox', { name: / on .* to / });
  }

  async connect(from: string, to: string, label: string): Promise<void> {
    await this.drawTransition(from, to);
    await this.labelField().fill(label);
    await this.labelField().press('Enter');
    await expect(this.labelField()).toHaveCount(0);
    await this.tool('Select').click();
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

  fileMenu(item: string): Promise<void> {
    return this.menu('File', item);
  }

  /** On a narrow screen all menus are one. */
  async menu(name: 'File' | 'Convert' | 'Check' | 'Help', item: string): Promise<void> {
    const stop = this.page.getByRole('button', { name: 'Stop and edit' });
    const menu = this.page
      .getByRole('button', { name: new RegExp(`^(${name}|Menu)$`) })
      .filter({ visible: true });
    // A run hides the menus.
    await stop.or(menu).waitFor();
    if (await stop.isVisible()) await stop.click();
    await menu.click();
    await this.page.getByRole('menuitem', { name: item }).click();
  }

  saveState(): Locator {
    return this.page.getByRole('banner').getByRole('status');
  }

  /** Opens a file from the start screen's list. */
  /** From the start screen. */
  async openExample(name: string): Promise<void> {
    await this.page.getByRole('button', { name: 'Examples' }).click();
    await this.page.getByRole('dialog').getByRole('button', { name }).click();
    await this.states().first().waitFor();
  }

  async openRecent(name: string): Promise<void> {
    await this.page
      .getByRole('region', { name: 'Recent' })
      .getByRole('link', { name: new RegExp(`^${name}`) })
      .click();
  }

  /** Starts a run at step 0. An earlier run is ended first. */
  async stepThrough(input: string): Promise<void> {
    await this.edit();
    await this.page.getByRole('textbox', { name: 'Input' }).fill(input);
    await this.page.getByRole('button', { name: 'Step through' }).click();
  }

  async nextStep(): Promise<void> {
    await this.page.getByRole('button', { name: 'Next step' }).click();
  }

  /** Steps to the last step, whatever it is. */
  async stepToEnd(): Promise<void> {
    const next = this.page.getByRole('button', { name: 'Next step' });
    while (await next.isEnabled()) await next.click();
  }

  /** Shows the result at once and returns the element that says it. */
  async run(input: string): Promise<Locator> {
    await this.edit();
    await this.page.getByRole('textbox', { name: 'Input' }).fill(input);
    await this.page.getByRole('button', { name: 'Run', exact: true }).click();
    return this.result();
  }

  /** The element that says Accepted or Rejected. */
  result(): Locator {
    return this.page.getByRole('status', { name: 'Result' });
  }

  /** The configuration of the step on screen, as in the margin. */
  configuration(): Locator {
    return this.page.locator('[aria-current=step]').getByRole('button');
  }

  definition(): Locator {
    return this.page.getByRole('complementary', { name: 'Definition' });
  }

  async drag(from: Locator, to: { x: number; y: number }): Promise<void> {
    const start = await centre(from);
    await this.page.mouse.move(start.x, start.y);
    await this.page.mouse.down();
    await this.page.mouse.move((start.x + to.x) / 2, (start.y + to.y) / 2, { steps: 4 });
    await this.page.mouse.move(to.x, to.y, { steps: 4 });
    await this.page.mouse.up();
  }

  /** Ends a run if there is one. */
  private async edit(): Promise<void> {
    const stop = this.page.getByRole('button', { name: 'Stop and edit' });
    // The editor may still be opening.
    await stop.or(this.page.getByRole('button', { name: 'Step through' })).waitFor();
    if (await stop.isVisible()) await stop.click();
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
