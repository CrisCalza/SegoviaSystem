import type { ReactNode } from 'react';
import { LoadingSkeleton, Skeleton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useObjectUrl, useStoredFile } from './api';

interface StoredImageProps {
  fileId: string;
  alt: string;
  className?: string;
  /** Shown while loading fails or the file is missing. */
  fallback?: ReactNode;
  /** Show a skeleton while loading (off for small thumbnails and images inside buttons). */
  skeleton?: boolean;
}

/** An image read from file storage, with its object URL managed. */
export function StoredImage({
  fileId,
  alt,
  className,
  fallback,
  skeleton = true,
}: StoredImageProps) {
  const blob = useStoredFile(fileId);
  const url = useObjectUrl(blob.data);

  if (blob.isPending || (blob.data && !url)) {
    if (!skeleton) return <span aria-hidden="true" className={cn('block', className)} />;
    return (
      <LoadingSkeleton className={className}>
        <Skeleton className="size-full" />
      </LoadingSkeleton>
    );
  }
  if (!url) return <>{fallback ?? null}</>;
  return <img src={url} alt={alt} className={className} />;
}
