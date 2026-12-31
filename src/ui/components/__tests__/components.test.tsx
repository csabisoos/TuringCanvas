import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../Button';
import { Dialog } from '../Dialog';
import { Field } from '../Field';
import { StateName } from '../MathText';
import { Menu } from '../Menu';
import { NoticeArea } from '../Notice';
import { clearNotices, notify } from '../notices';
import { Tabs } from '../Tabs';

describe('Button', () => {
  it('has a name when it only shows an icon', () => {
    render(<Button icon="undo" label="Undo" />);
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveAttribute('type', 'button');
  });

  it('says whether a tool is chosen', () => {
    render(
      <Button variant="tool" pressed>
        Select
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Select', pressed: true })).toBeVisible();
  });
});

describe('Field', () => {
  it('links the error and the hint to the input', () => {
    const { rerender } = render(
      <Field label="Label" value="a, Z" onChange={vi.fn()} hint="Read, pop; push" error="Add ;" />,
    );
    const field = screen.getByRole('textbox', { name: 'Label' });
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription('Add ; Read, pop; push');
    rerender(<Field label="Label" value="a, Z; Z" onChange={vi.fn()} error={null} />);
    expect(field).toBeValid();
    expect(field).not.toHaveAttribute('aria-describedby');
  });

  it('reports what is typed, on one line or several', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<Field label="Word" hideLabel value="" onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('Word'), 'a');
    rerender(<Field label="Rules" multiline value="" onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('Rules'), 'b');
    expect(onChange.mock.calls).toEqual([['a'], ['b']]);
  });
});

describe('Menu', () => {
  const open = vi.fn();
  const items = [
    { label: 'New', onSelect: vi.fn() },
    { label: 'Export image', disabled: 'Draw a state first', onSelect: vi.fn() },
    { label: 'Open', shortcut: 'Ctrl+O', onSelect: open },
  ];
  const menu = (): ReactElement => (
    <>
      <Menu label="File" items={items} />
      <p>elsewhere</p>
    </>
  );
  beforeEach(() => {
    vi.clearAllMocks();
    render(menu());
  });
  const button = (): HTMLElement => screen.getByRole('button', { name: 'File' });
  const item = (name: RegExp): HTMLElement => screen.getByRole('menuitem', { name });

  it('works with the keyboard alone', async () => {
    const user = userEvent.setup();
    await user.tab();
    expect(button()).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{Enter}');
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    expect(item(/New/)).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item(/Export/)).toHaveFocus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(item(/New/)).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(item(/Open/)).toHaveFocus();
    await user.keyboard('{Home}');
    expect(item(/New/)).toHaveFocus();
    await user.keyboard('{End}{Enter}');
    expect(open).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(button()).toHaveFocus();
  });

  it('closes with Escape and gives the focus back', async () => {
    const user = userEvent.setup();
    await user.click(button());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(button()).toHaveFocus();
  });

  it('opens at its last item with the up arrow', async () => {
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('{ArrowUp}');
    expect(item(/Open/)).toHaveFocus();
  });

  it('closes on a click elsewhere and on Tab', async () => {
    const user = userEvent.setup();
    await user.click(button());
    await user.click(screen.getByText('elsewhere'));
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(button());
    await user.tab();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('keeps an item that cannot be used, with the reason', async () => {
    const user = userEvent.setup();
    await user.click(button());
    const disabled = item(/Export image.*Draw a state first/);
    expect(disabled).toHaveAttribute('aria-disabled', 'true');
    await user.click(disabled);
    expect(items[1].onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeVisible();
  });
});

describe('Dialog', () => {
  it('has a title and closes with its button and with Escape', async () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Delete file" onClose={onClose} footer={<Button>Keep file</Button>}>
        This cannot be undone.
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Delete file' });
    expect(dialog).toHaveTextContent('This cannot be undone.');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('Tabs', () => {
  it('move with the arrow keys, Home and End', async () => {
    const user = userEvent.setup();
    function Example(): ReactElement {
      const [selected, select] = useState('rules');
      const tabs = ['Rules', 'Simplify', 'Parse'].map((t) => ({ id: t.toLowerCase(), label: t }));
      return <Tabs label="Grammar tools" tabs={tabs} selected={selected} onSelect={select} />;
    }
    render(<Example />);
    expect(screen.getByRole('tablist', { name: 'Grammar tools' })).toBeVisible();
    await user.tab();
    const chosen = async (keys: string, name: string): Promise<void> => {
      await user.keyboard(keys);
      const tab = screen.getByRole('tab', { name, selected: true });
      expect(tab).toHaveFocus();
      expect(tab).toHaveAttribute('tabindex', '0');
      expect(screen.getAllByRole('tab', { selected: false })).toHaveLength(2);
    };
    await chosen('{ArrowRight}', 'Simplify');
    await chosen('{End}', 'Parse');
    await chosen('{ArrowRight}', 'Rules');
    await chosen('{ArrowLeft}', 'Parse');
    await chosen('{Home}', 'Rules');
  });
});

describe('Notices', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    render(<NoticeArea />);
  });
  afterEach(() => {
    act(clearNotices);
    vi.useRealTimers();
  });
  const pass = (ms: number): void => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  it('announce an error at once and keep it until it is dismissed', () => {
    act(() => {
      notify({ kind: 'error', title: 'a.jff could not be opened', text: 'It is empty.' });
    });
    expect(screen.getByRole('alert')).toHaveTextContent('a.jff could not be openedIt is empty.');
    pass(60_000);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('take a success away after 6 seconds, but not while it has the pointer or the focus', () => {
    act(() => {
      notify({ kind: 'success', title: 'Saved' });
    });
    const notice = screen.getByRole('status');
    pass(5000);
    fireEvent.mouseEnter(notice);
    pass(10_000);
    act(() => {
      screen.getByRole('button', { name: 'Dismiss' }).focus();
    });
    fireEvent.mouseLeave(notice);
    pass(10_000);
    expect(screen.getByRole('status')).toBeVisible();
    act(() => {
      screen.getByRole('button', { name: 'Dismiss' }).blur();
    });
    pass(5900);
    expect(screen.getByRole('status')).toBeVisible();
    pass(200);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('do what their button says, then go away', () => {
    const onSelect = vi.fn();
    act(() => {
      notify({ kind: 'info', title: 'Deleted', action: { label: 'Undo', onSelect } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('StateName', () => {
  it.each([
    ['q12', '<i>q</i><sub>12</sub>'],
    ['halt', 'halt'],
    ['q', 'q'],
    ['12', '12'],
    ['{q0, q1}', '{q0, q1}'],
  ])('shows %s as notation', (name, html) => {
    const { container } = render(<StateName name={name} />);
    expect(container.textContent).toBe(name);
    expect(container.innerHTML.replace(/<\/?span[^>]*>| class="[^"]*"/g, '')).toBe(html);
  });
});
