import type { ReactNode } from 'react';
import { Button, CameraIcon, UploadIcon, type ButtonVariant } from '@/components/ui';
import { es } from '@/i18n/es';
import { useImagePicker, type ImagePickerOptions } from './useImagePicker';

interface MobilePickerButtonsProps {
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
  openCamera: () => void;
  openGallery: () => void;
}

/** Mobile only (< 640 px): "Tomar foto" (rear camera) and "Elegir de la galería". */
export function MobilePickerButtons({
  disabled,
  loading,
  variant = 'primary',
  openCamera,
  openGallery,
}: MobilePickerButtonsProps) {
  return (
    <>
      <Button
        variant={variant}
        icon={<CameraIcon />}
        disabled={disabled}
        loading={loading}
        className="sm:hidden"
        onClick={openCamera}
      >
        {es.files.takePhoto}
      </Button>
      <Button
        variant="secondary"
        icon={<UploadIcon />}
        disabled={disabled || loading}
        className="sm:hidden"
        onClick={openGallery}
      >
        {es.files.chooseFromGallery}
      </Button>
    </>
  );
}

interface ImagePickerButtonsProps extends ImagePickerOptions {
  /** Label of the single button shown from tablet up (e.g. "Subir fotos"). */
  label: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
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
  const picker = useImagePicker({ multiple, onFiles, testId });
  return (
    <div className="flex flex-wrap gap-3 [&>button]:flex-1">
      {picker.inputs}
      <MobilePickerButtons
        disabled={disabled}
        loading={loading}
        variant={variant}
        openCamera={picker.openCamera}
        openGallery={picker.openGallery}
      />
      <Button
        variant={variant}
        icon={<UploadIcon />}
        disabled={disabled}
        loading={loading}
        className="max-sm:hidden"
        onClick={picker.openGallery}
      >
        {label}
      </Button>
    </div>
  );
}
