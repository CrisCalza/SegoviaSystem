import { es } from '@/i18n/es';
import { Button } from './Button';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

interface PaginationProps {
  /** 1-based. */
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageCount, total, pageSize, onPageChange }: PaginationProps) {
  const t = es.pagination;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav
      aria-label={t.label}
      className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <p className="text-muted" aria-live="polite">
        {t.range(from, to, total)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<ChevronLeftIcon size={18} />}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          {t.previous}
        </Button>
        <span className="px-2 text-muted tabular-nums">{t.page(page, pageCount)}</span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          {t.next}
          <ChevronRightIcon size={18} />
        </Button>
      </div>
    </nav>
  );
}
