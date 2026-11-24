import { useRef } from 'react';
import { IMAGE_ACCEPT } from './file-rules';

export interface ImagePickerOptions {
  multiple?: boolean;
  /** Receives a copy of the chosen files (the input is cleared right after). */
  onFiles: (files: File[]) => void;
  /** Prefix for the inputs' test ids. */
  testId: string;
}

/**
 * The two hidden file inputs (gallery and rear camera) and functions to open them, so a screen can
 * place its own triggers (e.g. the dashed "add" tile of the truck photos).
 */
export function useImagePicker({ multiple = false, onFiles, testId }: ImagePickerOptions) {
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

  const inputs = (
    <>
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
    </>
  );

  return {
    inputs,
    openGallery: () => galleryRef.current?.click(),
    openCamera: () => cameraRef.current?.click(),
  };
}
