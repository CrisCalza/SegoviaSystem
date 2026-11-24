import { LoadingSkeleton, Skeleton } from '@/components/ui';

/** Vehicle record while it loads: header, tabs, photo and data card at their real size. */
export function VehicleDetailSkeleton() {
  return (
    <LoadingSkeleton>
      <Skeleton className="mb-4 h-4 w-48" />
      <div className="mb-6 flex flex-col gap-2 sm:mb-8">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-5 w-72 max-w-full" />
      </div>
      <div className="flex h-touch items-end gap-6 border-b border-border">
        <Skeleton className="mb-3 h-5 w-16" />
        <Skeleton className="mb-3 h-5 w-24" />
        <Skeleton className="mb-3 h-5 w-32" />
      </div>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="card flex flex-col gap-4 rounded-card p-5 sm:p-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-photo w-full" />
        </div>
        <div className="card flex flex-col gap-4 rounded-card p-5 sm:p-6">
          <Skeleton className="h-6 w-44" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      </div>
    </LoadingSkeleton>
  );
}
