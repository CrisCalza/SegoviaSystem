import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import { prefersReducedMotion } from '@/lib/reduced-motion';
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from './icons';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastApi {
  show: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TONE_STYLES: Record<ToastTone, string> = {
  success: 'text-primary',
  error: 'text-danger',
  info: 'text-primary',
};

const TONE_ICONS: Record<ToastTone, ReactNode> = {
  success: <CheckIcon />,
  error: <AlertIcon />,
  info: <InfoIcon />,
};

/** How long a toast stays (paused while the pointer or the focus is on it). */
export const TOAST_DURATION_MS = 4000;
/** Fade-out when it leaves (matches --dur-toast-out). */
export const TOAST_EXIT_MS = 160;
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const remove = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = nextId++;
    setItems((list) => [...list, { id, tone, message }]);
  }, []);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-stretch gap-3 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
      >
        {items.map((t) => (
          <ToastCard key={t.id} toast={t} onRemove={remove} />
        ))}
      </div>
    </ToastContext>
  );
}

/**
 * One toast: slides in from the right (220 ms), leaves after 4 s with a 160 ms fade. The time
 * stops while the pointer is over it or the focus is inside it, and continues afterwards.
 */
function ToastCard({ toast, onRemove }: { toast: ToastItem; onRemove: (id: number) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const remaining = useRef(TOAST_DURATION_MS);
  const paused = hovered || focused;

  useEffect(() => {
    if (paused || leaving) return;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => setLeaving(true), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [paused, leaving]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(
      () => onRemove(toast.id),
      prefersReducedMotion() ? 0 : TOAST_EXIT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [leaving, onRemove, toast.id]);

  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      data-leaving={leaving}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      className={cn(
        'pointer-events-auto flex items-start gap-3 rounded-control border border-border bg-bg p-4 shadow-modal',
        leaving ? 'animate-toast-out' : 'animate-toast-in',
      )}
    >
      <span className={cn('mt-0.5 shrink-0', TONE_STYLES[toast.tone])}>
        {TONE_ICONS[toast.tone]}
      </span>
      <p className="min-w-0 flex-1 text-sm break-words">{toast.message}</p>
      <button
        type="button"
        onClick={() => setLeaving(true)}
        aria-label="Cerrar notificación"
        className="-m-2.5 inline-flex size-touch shrink-0 items-center justify-center rounded-control text-muted hover:text-fg"
      >
        <CloseIcon size={18} />
      </button>
    </div>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastApi {
  const api = use(ToastContext);
  if (!api) throw new Error('useToast must be used inside ToastProvider');
  return api;
}
