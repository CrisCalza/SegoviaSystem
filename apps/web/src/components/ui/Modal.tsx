import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { CloseIcon } from './icons';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  /** Action buttons; they wrap onto several lines on narrow screens. */
  footer?: ReactNode;
  size?: 'md' | 'lg';
  role?: 'dialog' | 'alertdialog';
}

/**
 * Native <dialog> (focus trap, Esc to close, inert background).
 * Full screen on mobile; centered glass card from 640 px up.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  role = 'dialog',
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      role={role}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Backdrop click (the dialog element itself, outside its content box)
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        'm-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-fg backdrop:bg-overlay backdrop:backdrop-blur-sm',
        'sm:m-auto sm:h-auto sm:max-h-[85dvh] sm:rounded-panel sm:border sm:border-glass-border',
        size === 'md' ? 'sm:max-w-lg' : 'sm:max-w-2xl',
      )}
    >
      {open && (
        <div className="flex h-full max-h-[inherit] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-glass-border p-5 sm:p-6">
            <div className="min-w-0">
              <h2 id={titleId} className="text-xl">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-1 text-sm text-muted">
                  {description}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="Cerrar"
              className="-m-2 w-touch px-0"
              icon={<CloseIcon />}
            />
          </header>
          {children && <div className="flex-1 overflow-y-auto p-5 sm:p-6">{children}</div>}
          {footer && (
            <footer className="mt-auto flex flex-wrap justify-end gap-3 border-t border-glass-border p-5 sm:p-6 max-sm:[&>*]:flex-1">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
