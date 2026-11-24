import { describe, expect, it } from 'vitest';
import { isImageType, isPdfType, validateImageFile, validateUploadFile } from './file-rules';

const MB = 1024 * 1024;

describe('validateUploadFile', () => {
  it('accepts jpeg, png, webp and pdf up to 10 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) {
      expect(validateUploadFile({ type, size: 10 * MB })).toBeNull();
    }
  });

  it('rejects other types, empty files and files over 10 MB', () => {
    expect(validateUploadFile({ type: 'image/gif', size: 100 })).toMatch(/Tipo de archivo/);
    expect(validateUploadFile({ type: '', size: 100 })).toMatch(/Tipo de archivo/);
    expect(validateUploadFile({ type: 'image/png', size: 0 })).toBe('El archivo está vacío.');
    expect(validateUploadFile({ type: 'image/png', size: 10 * MB + 1 })).toBe(
      'El archivo pesa más de 10 MB.',
    );
  });

  it('classifies images and PDFs', () => {
    expect(isImageType('image/webp')).toBe(true);
    expect(isPdfType('application/pdf')).toBe(true);
    expect(isImageType('application/pdf')).toBe(false);
  });
});

describe('validateImageFile', () => {
  it('accepts jpeg, png and webp up to 10 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validateImageFile({ type, size: 10 * MB })).toBeNull();
    }
  });

  it('rejects PDFs and other types, empty files and files over 10 MB', () => {
    expect(validateImageFile({ type: 'application/pdf', size: 100 })).toBe(
      'Solo se permiten imágenes JPG, PNG o WEBP.',
    );
    expect(validateImageFile({ type: 'image/gif', size: 100 })).toMatch(/Solo se permiten/);
    expect(validateImageFile({ type: 'image/png', size: 0 })).toBe('El archivo está vacío.');
    expect(validateImageFile({ type: 'image/jpeg', size: 10 * MB + 1 })).toBe(
      'El archivo pesa más de 10 MB.',
    );
  });
});
