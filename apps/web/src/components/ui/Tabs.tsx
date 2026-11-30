import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

export interface TabItem {
  id: string;
  /** Short label shown on the tab. */
  label: string;
  /**
   * Full name when the label is shortened ("Órdenes" → "Órdenes de trabajo"): the tab's
   * accessible name and the panel title (h2). It contains the label, so voice control still works.
   */
  fullLabel?: string;
  content: ReactNode;
  /** Red count pill next to the label (e.g. overdue items). Hidden when count is 0. */
  badge?: { count: number; label: string };
}

interface TabsProps {
  label: string;
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
}

interface Indicator {
  left: number;
  width: number;
  /** False for the first measurement, so the bar does not slide in from the left on load. */
  animate: boolean;
}

/** Width of the fade at a scrolled edge; the selected tab is kept clear of it. */
const EDGE = 32;

/** Which edges of the bar have hidden tabs. */
interface Overflow {
  left: boolean;
  right: boolean;
}

/**
 * WAI-ARIA tabs with arrow / Home / End keyboard navigation. When the tabs do not fit, the bar
 * scrolls sideways without a visible scrollbar: the hidden side fades out and shows an arrow
 * button for the mouse (touch swipes, the keyboard moves with the arrows), and the selected tab
 * is always scrolled into view.
 * A blue 3 px indicator slides to the selected tab (200 ms, transform only) and is measured again
 * whenever the bar or a tab changes size. Without ResizeObserver the selected tab keeps its own
 * underline instead.
 */
export function Tabs({ label, items, value, onChange }: TabsProps) {
  const baseId = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const listRef = useRef<HTMLDivElement>(null);

  // On narrow screens the tab bar scrolls sideways: keep the selected tab fully visible.
  // Only the bar scrolls (never the page), so it is safe on load and on every change.
  const selectedIndex = items.findIndex((i) => i.id === value);
  useEffect(() => {
    const list = listRef.current;
    const tab = refs.current[selectedIndex];
    if (!list || !tab) return;
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left - EDGE < list.scrollLeft) list.scrollLeft = Math.max(0, left - EDGE);
    else if (right + EDGE > list.scrollLeft + list.clientWidth)
      list.scrollLeft = right - list.clientWidth + EDGE;
  }, [selectedIndex]);

  const [overflow, setOverflow] = useState<Overflow>({ left: false, right: false });
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const update = () => {
      const max = list.scrollWidth - list.clientWidth;
      const next = { left: list.scrollLeft > 1, right: list.scrollLeft < max - 1 };
      setOverflow((prev) => (prev.left === next.left && prev.right === next.right ? prev : next));
    };
    update();
    list.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(list);
    return () => {
      list.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, [items.length]);

  function scrollByPage(direction: 1 | -1) {
    const list = listRef.current;
    if (!list) return;
    list.scrollBy({ left: direction * list.clientWidth * 0.7, behavior: 'smooth' });
  }

  const fade =
    overflow.left || overflow.right
      ? `linear-gradient(to right, ${overflow.left ? 'transparent' : 'black'} 0, black ${EDGE}px, black calc(100% - ${EDGE}px), ${overflow.right ? 'transparent' : 'black'} 100%)`
      : undefined;

  const [indicator, setIndicator] = useState<Indicator | null>(null);
  const measured = useRef(false);
  useEffect(() => {
    const list = listRef.current;
    const tab = refs.current[selectedIndex];
    if (!list || !tab || typeof ResizeObserver === 'undefined') return;
    // The first notification arrives right after observe(), so this also measures on change.
    const observer = new ResizeObserver(() => {
      setIndicator({ left: tab.offsetLeft, width: tab.offsetWidth, animate: measured.current });
      measured.current = true;
    });
    observer.observe(list);
    for (const el of refs.current) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [selectedIndex, items.length]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = items.findIndex((i) => i.id === value);
    const last = items.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % items.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + items.length) % items.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : -1;
    if (next < 0) return;
    event.preventDefault();
    const item = items[next];
    if (item) {
      onChange(item.id);
      refs.current[next]?.focus();
    }
  }

  return (
    <div>
      <div className="relative">
        <div
          ref={listRef}
          role="tablist"
          aria-label={label}
          onKeyDown={onKeyDown}
          data-overflow-left={overflow.left || undefined}
          data-overflow-right={overflow.right || undefined}
          style={fade ? { maskImage: fade, WebkitMaskImage: fade } : undefined}
          className="relative flex max-w-full gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item, i) => {
            const selected = item.id === value;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${item.id}`}
                aria-selected={selected}
                // Explicit name so the count reads "Mantenimientos, 1 vencido" in every browser.
                aria-label={
                  item.badge && item.badge.count > 0
                    ? `${item.fullLabel ?? item.label}, ${item.badge.label}`
                    : item.fullLabel
                }
                aria-controls={`${baseId}-panel-${item.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => onChange(item.id)}
                className={cn(
                  'h-touch shrink-0 border-b-[3px] px-4 text-base font-medium whitespace-nowrap transition-colors',
                  selected
                    ? cn(
                        'font-semibold text-primary',
                        indicator ? 'border-transparent' : 'border-primary',
                      )
                    : 'border-transparent text-muted hover:border-control-border hover:text-fg',
                )}
              >
                {item.label}
                {item.badge && item.badge.count > 0 && (
                  <>
                    <span
                      aria-hidden="true"
                      className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-xs leading-5 font-semibold text-on-primary"
                    >
                      {item.badge.count}
                    </span>
                  </>
                )}
              </button>
            );
          })}
          {indicator && (
            <span
              aria-hidden="true"
              data-testid="tab-indicator"
              className={cn(
                'pointer-events-none absolute bottom-0 left-0 h-[3px] w-px origin-left bg-primary',
                indicator.animate && 'transition-transform duration-(--dur-tab) ease-out',
              )}
              style={{ transform: `translateX(${indicator.left}px) scaleX(${indicator.width})` }}
            />
          )}
        </div>
        {/* Mouse only: touch swipes and the keyboard uses the arrow keys on the tabs. */}
        {overflow.left && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="tabs-scroll-left"
            onClick={() => scrollByPage(-1)}
            className="absolute inset-y-0 left-0 hidden w-8 items-center justify-start text-muted hover:text-fg pointer-fine:flex"
          >
            <ChevronLeftIcon size={18} />
          </button>
        )}
        {overflow.right && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="tabs-scroll-right"
            onClick={() => scrollByPage(1)}
            className="absolute inset-y-0 right-0 hidden w-8 items-center justify-end text-muted hover:text-fg pointer-fine:flex"
          >
            <ChevronRightIcon size={18} />
          </button>
        )}
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${baseId}-panel-${item.id}`}
          aria-labelledby={`${baseId}-tab-${item.id}`}
          hidden={item.id !== value}
          tabIndex={0}
          className="mt-6"
        >
          {item.id === value && item.fullLabel && (
            <h2 className="mb-4 font-display text-section">{item.fullLabel}</h2>
          )}
          {item.id === value && item.content}
        </div>
      ))}
    </div>
  );
}
