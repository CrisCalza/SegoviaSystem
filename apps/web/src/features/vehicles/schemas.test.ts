import { describe, expect, it } from 'vitest';
import { createSeedData } from '@/data/seed';
import { toFormInput } from './form-values';
import { createVehicleSchema, validateCardFile, type VehicleFormInput } from './schemas';

const NOW = new Date(2026, 10, 22);
const schema = createVehicleSchema(NOW);

const valid: VehicleFormInput = {
  fleetId: 'fleet-1',
  internalCode: ' f1-020 ',
  plate: 'c-123 456',
  vin: '1hgbh41jxmn109186',
  brand: ' Isuzu ',
  model: 'NPR',
  year: '2024',
  color: '',
  type: 'truck',
  fuelType: 'diesel',
  mileageKm: '15000',
  status: 'available',
  notes: '  ',
  circulationCardExpiresOn: '',
};

function errorsOf(input: Partial<VehicleFormInput>) {
  const result = schema.safeParse({ ...valid, ...input });
  // First message per field, like react-hook-form shows it.
  const errors: Record<string, string> = {};
  for (const issue of result.error?.issues ?? []) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

describe('createVehicleSchema', () => {
  it('normalizes codes, trims text and converts numbers and empty values', () => {
    expect(schema.parse(valid)).toEqual({
      fleetId: 'fleet-1',
      internalCode: 'F1-020',
      plate: 'C-123 456',
      vin: '1HGBH41JXMN109186',
      brand: 'Isuzu',
      model: 'NPR',
      year: 2024,
      color: null,
      type: 'truck',
      fuelType: 'diesel',
      mileageKm: 15000,
      status: 'available',
      notes: null,
      circulationCardExpiresOn: null,
    });
  });

  it('marks required fields', () => {
    const errors = errorsOf({
      fleetId: '',
      internalCode: '',
      plate: '',
      brand: '',
      model: '',
      year: '',
      type: '',
      fuelType: '',
      mileageKm: '',
    });
    for (const field of [
      'fleetId',
      'internalCode',
      'plate',
      'brand',
      'model',
      'year',
      'type',
      'fuelType',
      'mileageKm',
    ]) {
      expect(errors[field], field).toBe('Este campo es obligatorio');
    }
  });

  it('accepts years from 1980 to the current year + 1', () => {
    expect(errorsOf({ year: '1980' }).year).toBeUndefined();
    expect(errorsOf({ year: '2027' }).year).toBeUndefined();
    expect(errorsOf({ year: '1979' }).year).toBe('El año debe estar entre 1980 y 2027');
    expect(errorsOf({ year: '2028' }).year).toBe('El año debe estar entre 1980 y 2027');
    expect(errorsOf({ year: '2020.5' }).year).toBe('Debe ser un número entero');
    expect(errorsOf({ year: 'abc' }).year).toBe('Ingresa un número');
  });

  it('follows the clock for the maximum year', () => {
    const next = createVehicleSchema(new Date(2030, 0, 1));
    expect(next.safeParse({ ...valid, year: '2031' }).success).toBe(true);
  });

  it('validates VIN, codes, mileage and enums', () => {
    expect(errorsOf({ vin: 'SHORT' }).vin).toMatch(/17 caracteres/);
    expect(errorsOf({ vin: '1HGBH41JXMN10918O' }).vin).toMatch(/17 caracteres/); // letter O
    expect(errorsOf({ plate: 'C/123' }).plate).toBe('Usa solo letras, números, espacios y guiones');
    expect(errorsOf({ mileageKm: '-5' }).mileageKm).toBe('Debe ser 0 o mayor');
    expect(errorsOf({ type: 'rocket' }).type).toBe('Selecciona una opción válida');
  });

  it('accepts every seed vehicle as-is', () => {
    for (const vehicle of createSeedData().vehicles) {
      const result = schema.safeParse(toFormInput(vehicle));
      expect(
        result.success,
        `${vehicle.internalCode}: ${JSON.stringify(result.error?.issues)}`,
      ).toBe(true);
    }
  });
});

describe('validateCardFile', () => {
  const MB = 1024 * 1024;

  it('accepts jpeg, png, webp and pdf up to 10 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) {
      expect(validateCardFile({ type, size: 10 * MB })).toBeNull();
    }
  });

  it('rejects other types, empty files and files over 10 MB', () => {
    expect(validateCardFile({ type: 'image/gif', size: 100 })).toMatch(/Tipo de archivo/);
    expect(validateCardFile({ type: '', size: 100 })).toMatch(/Tipo de archivo/);
    expect(validateCardFile({ type: 'image/png', size: 0 })).toBe('El archivo está vacío.');
    expect(validateCardFile({ type: 'image/png', size: 10 * MB + 1 })).toBe(
      'El archivo pesa más de 10 MB.',
    );
  });
});
