import { useRef, type ReactNode } from 'react';
import { Button, CameraIcon, UploadIcon, type ButtonVariant } from '@/components/ui';
import { es } from '@/i18n/es';
import { IMAGE_ACCEPT } from './file-rules';

interface ImagePickerButtonsProps {
  /** Label of the single button shown from tablet up (e.g. "Subir fotos"). */
  label: ReactNode;
  multiple?: boolean;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
  /** Receives a copy of the chosen files (the input is cleared right after). */
  onFiles: (files: File[]) => void;
  /** Prefix for the inputs' test ids. */
  testId: string;
}

/**
 * Image picker. Mobile: "Tomar foto" (opens the rear camera) and "Elegir de la galería".
 * Tablet and desktop: a single upload button.
 */
export function ImagePickerButtons({
  label,
  multiple = false,
  disabled,
  loading,
  variant = 'primary',
  onFiles,
  testId,
}: ImagePickerButtonsProps) {
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  function handleChange(input: HTMLInputElement) {
    // FileList is live: copy it before clearing the input (decision 38).
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length > 0) onFiles(files);
  }

  const inputProps = {
    type: 'file',
    accept: IMAGE_ACCEPT,
    className: 'sr-only',
    tabIndex: -1,
    'aria-hidden': true,
  } as const;

  return (
    <div className="flex flex-wrap gap-3 [&>button]:flex-1">
      <input
        {...inputProps}
        ref={galleryRef}
        multiple={multiple}
        data-testid={`${testId}-input`}
        onChange={(e) => handleChange(e.currentTarget)}
      />
      <input
        {...inputProps}
        ref={cameraRef}
        capture="environment"
        data-testid={`${testId}-camera-input`}
        onChange={(e) => handleChange(e.currentTarget)}
      />
      <Button
        variant={variant}
        icon={<CameraIcon />}
        disabled={disabled}
        loading={loading}
        className="sm:hidden"
        onClick={() => cameraRef.current?.click()}
      >
        {es.files.takePhoto}
      </Button>
      <Button
        variant="secondary"
        icon={<UploadIcon />}
        disabled={disabled || loading}
        className="sm:hidden"
        onClick={() => galleryRef.current?.click()}
      >
        {es.files.chooseFromGallery}
      </Button>
      <Button
        variant={variant}
        icon={<UploadIcon />}
        disabled={disabled}
        loading={loading}
        className="max-sm:hidden"
        onClick={() => galleryRef.current?.click()}
      >
        {label}
      </Button>
    </div>
  );
}
