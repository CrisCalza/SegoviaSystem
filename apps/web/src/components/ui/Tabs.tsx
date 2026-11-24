import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TabItem {
  id: string;
  label: string;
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

/** WAI-ARIA tabs with arrow / Home / End keyboard navigation. Scrolls horizontally inside itself if needed. */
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
    const left = tab.offsetLeft - list.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < list.scrollLeft) list.scrollLeft = left - 4;
    else if (right > list.scrollLeft + list.clientWidth)
      list.scrollLeft = right - list.clientWidth + 4;
  }, [selectedIndex]);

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
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex max-w-full gap-1 overflow-x-auto border-b border-border"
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
                  ? `${item.label}, ${item.badge.label}`
                  : undefined
              }
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              className={cn(
                '-mb-px h-touch shrink-0 border-b-[3px] px-4 text-base font-medium whitespace-nowrap transition-colors',
                selected
                  ? 'border-primary font-semibold text-primary'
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
          {item.id === value && item.content}
        </div>
      ))}
    </div>
  );
}
