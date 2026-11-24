import type { ReactNode } from 'react';
import { Spinner } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useObjectUrl, useStoredFile } from './api';

interface StoredImageProps {
  fileId: string;
  alt: string;
  className?: string;
  /** Shown while loading fails or the file is missing. */
  fallback?: ReactNode;
  /** Show a spinner while loading (off for small thumbnails). */
  spinner?: boolean;
}

/** An image read from file storage, with its object URL managed. */
export function StoredImage({
  fileId,
  alt,
  className,
  fallback,
  spinner = true,
}: StoredImageProps) {
  const blob = useStoredFile(fileId);
  const url = useObjectUrl(blob.data);

  if (blob.isPending || (blob.data && !url)) {
    return (
      <span className={cn('flex items-center justify-center text-primary', className)}>
        {spinner && <Spinner size={24} />}
      </span>
    );
  }
  if (!url) return <>{fallback ?? null}</>;
  return <img src={url} alt={alt} className={className} />;
}
