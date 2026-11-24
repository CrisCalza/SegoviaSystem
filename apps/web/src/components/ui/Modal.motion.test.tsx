import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockReducedMotion } from '@/test/motion';
import { ConfirmDialog } from './ConfirmDialog';
import { DIALOG_CLOSE_MS } from './useAnimatedDialog';

/** Parent that clears its state as soon as the dialog asks to close (like the real pages). */
function Harness() {
  const [item, setItem] = useState<string | null>(null);
  return (
    <>
      <button type="button" onClick={() => setItem('Flota 1')}>
        Eliminar flota
      </button>
      <ConfirmDialog
        open={item !== null}
        title="¿Eliminar flota?"
        message={item ? `Se eliminará ${item}.` : ''}
        onConfirm={() => setItem(null)}
        onCancel={() => setItem(null)}
      />
    </>
  );
}

function openDialog() {
  const opener = screen.getByRole('button', { name: 'Eliminar flota' });
  opener.focus();
  fireEvent.click(opener);
  const dialog = document.querySelector('dialog');
  if (!dialog) throw new Error('no dialog');
  return { opener, dialog };
}

const closePaths: Array<[string, (dialog: HTMLDialogElement) => void]> = [
  ['the Cancel button', () => fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))],
  ['Escape', (dialog) => fireEvent(dialog, new Event('cancel', { cancelable: true }))],
  ['a backdrop click', (dialog) => fireEvent.click(dialog)],
];

describe('Modal closing (one path for every way of closing)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(closePaths)(
    'with %s: plays 140 ms with its last content, then closes and refocuses the opener',
    (_name, close) => {
      mockReducedMotion(false);
      render(<Harness />);
      const { opener, dialog } = openDialog();
      expect(dialog).toHaveAttribute('open');
      expect(screen.getByText('Se eliminará Flota 1.')).toBeInTheDocument();

      close(dialog);
      // Closing: still open, marked for the animation, showing the last message.
      expect(dialog).toHaveAttribute('data-closing');
      expect(dialog).toHaveAttribute('open');
      expect(screen.getByText('Se eliminará Flota 1.')).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(DIALOG_CLOSE_MS - 1));
      expect(dialog).toHaveAttribute('open');

      act(() => vi.advanceTimersByTime(1));
      expect(dialog).not.toHaveAttribute('open');
      expect(dialog).not.toHaveAttribute('data-closing');
      expect(screen.queryByText('Se eliminará Flota 1.')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    },
  );

  it.each(closePaths)('with reduced motion and %s: closes at once', (_name, close) => {
    mockReducedMotion(true);
    render(<Harness />);
    const { opener, dialog } = openDialog();
    close(dialog);
    expect(dialog).not.toHaveAttribute('open');
    expect(dialog).not.toHaveAttribute('data-closing');
    expect(opener).toHaveFocus();
  });

  it('reopening while it closes cancels the closing', () => {
    mockReducedMotion(false);
    render(<Harness />);
    const { opener, dialog } = openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(opener);
    act(() => vi.advanceTimersByTime(DIALOG_CLOSE_MS * 2));
    expect(dialog).toHaveAttribute('open');
    expect(dialog).not.toHaveAttribute('data-closing');
  });
});
