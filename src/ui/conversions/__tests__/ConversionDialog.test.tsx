import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { step, type Conversion, type ConversionStep } from '../../../core/conversions/steps';
import { createDocument } from '../../../core/model/edit';
import { useDocumentStore } from '../../../store/documentStore';
import type { RegexDocument } from '../../../types/document';
import { ConversionDialog } from '../ConversionDialog';

const source = createDocument('regex', { name: 'Mine' }) as RegexDocument;
const result: RegexDocument = { ...source, id: 'new', name: 'Mine as test', expression: 'ab' };
const conversion: Conversion = {
  ok: true,
  source,
  result,
  steps: [
    (): ConversionStep => step('First sentence.', { text: 'q0 to q1: a' }),
    (): ConversionStep => step('Last sentence.', { result }),
  ],
};

it('goes through the steps and opens the result only after the last one', async () => {
  render(<ConversionDialog title="Convert" conversion={conversion} onClose={vi.fn()} />);
  const button = (name: string): HTMLElement => screen.getByRole('button', { name });
  expect(screen.getByText('First sentence.')).toBeVisible();
  expect(screen.getByText('q0 to q1: a')).toBeVisible();
  expect(button('Back')).toBeDisabled();
  expect(button('Open result as new file')).toBeDisabled();

  await userEvent.click(button('Next step'));
  expect(screen.getByText('Last sentence.')).toBeVisible();
  expect(screen.getByText('Step 2 of 2')).toBeVisible();
  expect(button('Next step')).toBeDisabled();
  expect(button('Finish all steps')).toBeDisabled();
  // The button that was pressed is off now.
  expect(button('Open result as new file')).toHaveFocus();

  await userEvent.click(button('Back'));
  expect(screen.getByText('First sentence.')).toBeVisible();
  await userEvent.click(button('Finish all steps'));
  await userEvent.click(button('Open result as new file'));
  expect(useDocumentStore.getState().doc).toMatchObject({ name: 'Mine as test', expression: 'ab' });
});

it('says why something cannot be converted', () => {
  const failed: Conversion = { ok: false, reason: 'Draw a state first.' };
  render(<ConversionDialog title="Convert" conversion={failed} onClose={vi.fn()} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Draw a state first.');
  expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull();
});
