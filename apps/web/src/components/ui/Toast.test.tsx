import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockReducedMotion } from '@/test/motion';
import { TOAST_DURATION_MS, TOAST_EXIT_MS, ToastProvider, useToast } from './Toast';

function Trigger() {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast.show('Cambios guardados', 'success')}>
      Guardar
    </button>
  );
}

function renderAndShow() {
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  return screen.getByRole('status');
}

describe('Toast timing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('slides in, leaves after 4 s with a 160 ms fade', () => {
    const toast = renderAndShow();
    expect(toast).toHaveClass('animate-toast-in');
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS - 1));
    expect(toast).toHaveAttribute('data-leaving', 'false');
    act(() => vi.advanceTimersByTime(1));
    expect(toast).toHaveClass('animate-toast-out');
    act(() => vi.advanceTimersByTime(TOAST_EXIT_MS - 1));
    expect(screen.getByText('Cambios guardados')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText('Cambios guardados')).not.toBeInTheDocument();
  });

  it('pauses while the pointer is over it and resumes with the time left', () => {
    const toast = renderAndShow();
    act(() => vi.advanceTimersByTime(1000));
    fireEvent.pointerEnter(toast);
    act(() => vi.advanceTimersByTime(10_000));
    expect(toast).toHaveAttribute('data-leaving', 'false');
    fireEvent.pointerLeave(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS - 1000 - 1));
    expect(toast).toHaveAttribute('data-leaving', 'false');
    act(() => vi.advanceTimersByTime(1));
    expect(toast).toHaveAttribute('data-leaving', 'true');
  });

  it('pauses while the focus is inside it', () => {
    const toast = renderAndShow();
    act(() => screen.getByRole('button', { name: 'Cerrar notificación' }).focus());
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS * 3));
    expect(toast).toHaveAttribute('data-leaving', 'false');
    act(() => screen.getByRole('button', { name: 'Cerrar notificación' }).blur());
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(toast).toHaveAttribute('data-leaving', 'true');
  });

  it('closing by hand also fades out; with reduced motion it goes at once', () => {
    renderAndShow();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar notificación' }));
    expect(screen.getByRole('status')).toHaveClass('animate-toast-out');
    act(() => vi.advanceTimersByTime(TOAST_EXIT_MS));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    mockReducedMotion(true);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar notificación' }));
    act(() => vi.advanceTimersByTime(0));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
