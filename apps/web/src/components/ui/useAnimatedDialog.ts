import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '@/lib/reduced-motion';

/** Time the closing animation of modals and the mobile menu lasts (matches --dur-close). */
export const DIALOG_CLOSE_MS = 140;

function isOpen(dialog: HTMLDialogElement) {
  return dialog.open || dialog.hasAttribute('open');
}

function show(dialog: HTMLDialogElement) {
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function hide(dialog: HTMLDialogElement) {
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

/**
 * Opens and closes a native <dialog> from a controlled `open` prop, with one closing path.
 *
 * Every way of closing (a Cancel button, Escape, a backdrop click, a route change) only asks the
 * parent to set `open` to false. When that happens the dialog gets `data-closing`, plays the
 * 140 ms closing animation and is then closed; focus goes back to the element that opened it.
 * With reduced motion it closes at once. `rendered` stays true until the dialog is really
 * closed, so the content can keep showing its last state while it fades out.
 */
export function useAnimatedDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const [rendered, setRendered] = useState(open);
  if (open && !rendered) setRendered(true);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      dialog.removeAttribute('data-closing');
      if (!isOpen(dialog)) {
        opener.current = document.activeElement;
        show(dialog);
      }
      return;
    }

    if (!isOpen(dialog)) return;

    const finish = () => {
      dialog.removeAttribute('data-closing');
      hide(dialog);
      const target = opener.current;
      opener.current = null;
      if (target instanceof HTMLElement && target.isConnected) target.focus();
      setRendered(false);
    };

    if (prefersReducedMotion()) {
      finish();
      return;
    }
    dialog.setAttribute('data-closing', '');
    const timer = window.setTimeout(finish, DIALOG_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  return { ref, rendered };
}
