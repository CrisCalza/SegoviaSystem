import { useState, type ReactNode } from 'react';
import { LoadingSkeleton, Skeleton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useFileUrl } from './api';

interface StoredImageProps {
  fileId: string;
  alt: string;
  className?: string;
  /** Shown while loading fails or the file is missing. */
  fallback?: ReactNode;
  /** Show a skeleton while loading (off for small thumbnails and images inside buttons). */
  skeleton?: boolean;
}

/** An image read from file storage. A missing or broken file shows the fallback. */
export function StoredImage({
  fileId,
  alt,
  className,
  fallback,
  skeleton = true,
}: StoredImageProps) {
  const query = useFileUrl(fileId);
  const url = query.data ?? null;
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  if (query.isPending) {
    if (!skeleton) return <span aria-hidden="true" className={cn('block', className)} />;
    return (
      <LoadingSkeleton className={className}>
        <Skeleton className="size-full" />
      </LoadingSkeleton>
    );
  }
  // The object was deleted after the URL was signed: the image fails to load.
  if (!url || url === brokenUrl) return <>{fallback ?? null}</>;
  return <img src={url} alt={alt} className={className} onError={() => setBrokenUrl(url)} />;
}
