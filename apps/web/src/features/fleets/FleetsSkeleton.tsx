import { LoadingSkeleton, Skeleton } from '@/components/ui';

/** /flotas while the fleets load: the summary row and three fleet cards, at their real size. */
export function FleetsSkeleton() {
  return (
    <LoadingSkeleton>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:mb-8 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="card flex h-[104px] flex-col justify-between rounded-card p-4 sm:p-5"
          >
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-8 w-12" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card flex min-h-72 flex-col gap-4 rounded-card p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <Skeleton className="size-12 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
            <Skeleton className="h-9 w-16" />
            <Skeleton className="h-2 w-full rounded-full" />
            <Skeleton className="mt-auto h-6 w-28" />
          </div>
        ))}
      </div>
    </LoadingSkeleton>
  );
}
