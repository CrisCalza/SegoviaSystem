import { describe, expect, it } from 'vitest';
import {
  buildCompatibleParts,
  compatibilityYearsProblem,
  countActiveWorkOrders,
  coversYear,
  isCompatibleWith,
  partsBelowMinimum,
  stockState,
  suggestedOrderQuantity,
} from './compatibility';
import type { Part, PartCompatibility } from './models';

const range = (yearFrom: number | null, yearTo: number | null) => ({ yearFrom, yearTo });

describe('coversYear (part_compatibility year rule)', () => {
  it('null bounds cover every year, also a vehicle without a year', () => {
    expect(coversYear(range(null, null), 2014)).toBe(true);
    expect(coversYear(range(null, null), null)).toBe(true);
  });

  it('only a lower bound: from that year on', () => {
    expect(coversYear(range(2018, null), 2017)).toBe(false);
    expect(coversYear(range(2018, null), 2018)).toBe(true);
    expect(coversYear(range(2018, null), 2030)).toBe(true);
  });

  it('only an upper bound: up to that year', () => {
    expect(coversYear(range(null, 2019), 2019)).toBe(true);
    expect(coversYear(range(null, 2019), 2020)).toBe(false);
  });

  it('year_from equal to year_to is a single year', () => {
    expect(coversYear(range(2016, 2016), 2016)).toBe(true);
    expect(coversYear(range(2016, 2016), 2015)).toBe(false);
    expect(coversYear(range(2016, 2016), 2017)).toBe(false);
  });

  it('a range that does not include the year', () => {
    expect(coversYear(range(2010, 2013), 2014)).toBe(false);
    expect(coversYear(range(2020, 2024), 2019)).toBe(false);
  });

  it('a vehicle without a year only matches rows without bounds (SQL null semantics)', () => {
    expect(coversYear(range(2018, null), null)).toBe(false);
    expect(coversYear(range(null, 2019), null)).toBe(false);
  });

  it('isCompatibleWith also needs the same model', () => {
    const row: PartCompatibility = {
      partId: 'p',
      vehicleModelId: 'm1',
      yearFrom: null,
      yearTo: null,
    };
    expect(isCompatibleWith(row, { modelId: 'm1', year: 2014 })).toBe(true);
    expect(isCompatibleWith(row, { modelId: 'm2', year: 2014 })).toBe(false);
  });
});

describe('stock state and years', () => {
  it('Sin existencia, Bajo el mínimo, Disponible', () => {
    expect(stockState(0, 2)).toBe('out');
    expect(stockState(-1, 0)).toBe('out');
    expect(stockState(1, 2)).toBe('low');
    expect(stockState(2, 2)).toBe('ok');
    expect(stockState(5, 0)).toBe('ok');
  });

  it('years: empty is valid, reversed and out of range are not', () => {
    expect(compatibilityYearsProblem(null, null)).toBeNull();
    expect(compatibilityYearsProblem(2016, 2016)).toBeNull();
    expect(compatibilityYearsProblem(2020, 2018)).toBe('reversed');
    expect(compatibilityYearsProblem(1949, null)).toBe('out_of_range');
    expect(compatibilityYearsProblem(null, 2101)).toBe('out_of_range');
  });
});

const part = (id: string, code: string, minStock: number, isActive = true): Part => ({
  id,
  internalCode: code,
  name: `Repuesto ${code}`,
  description: null,
  categoryId: 'c',
  unitId: 'u',
  minStock,
  notes: null,
  isActive,
  createdAt: '',
  updatedAt: '',
});

describe('buildCompatibleParts', () => {
  const parts = [
    part('a', 'B-2', 2),
    part('b', 'A-1', 4),
    part('c', 'C-3', 1, false),
    part('d', 'D-4', 1),
  ];
  const compatibility: PartCompatibility[] = [
    { partId: 'a', vehicleModelId: 'm', yearFrom: null, yearTo: null },
    { partId: 'b', vehicleModelId: 'm', yearFrom: 2014, yearTo: 2014 },
    { partId: 'c', vehicleModelId: 'm', yearFrom: null, yearTo: null },
    { partId: 'd', vehicleModelId: 'm', yearFrom: 2018, yearTo: null },
    { partId: 'a', vehicleModelId: 'other', yearFrom: null, yearTo: null },
  ];
  const stock = [
    { partId: 'a', stock: 5, minStock: 2, belowMin: false },
    { partId: 'b', stock: 1, minStock: 4, belowMin: true },
  ];
  const supplierParts = [
    { partId: 'a', listPrice: 12.5 },
    { partId: 'a', listPrice: 9.75 },
    { partId: 'a', listPrice: null },
    { partId: 'b', listPrice: null },
  ];

  it('keeps the active parts of the model whose years cover the vehicle, by code', () => {
    const rows = buildCompatibleParts({
      vehicle: { modelId: 'm', year: 2014 },
      compatibility,
      parts,
      stock,
      supplierParts,
    });
    expect(rows.map((r) => r.part.id)).toEqual(['b', 'a']);
    expect(rows[0]).toMatchObject({
      stock: 1,
      state: 'low',
      belowMin: true,
      lowestListPrice: null,
    });
    expect(rows[1]).toMatchObject({
      stock: 5,
      state: 'ok',
      belowMin: false,
      lowestListPrice: 9.75,
    });
  });

  it('a vehicle without a year gets only the rows without bounds', () => {
    const rows = buildCompatibleParts({
      vehicle: { modelId: 'm', year: null },
      compatibility,
      parts,
      stock: [],
      supplierParts: [],
    });
    expect(rows.map((r) => r.part.id)).toEqual(['a']);
    expect(rows[0]?.state).toBe('out');
  });
});

describe('dashboard counts', () => {
  it('partsBelowMinimum: active parts with stock below the minimum (no stock row = 0)', () => {
    const parts = [
      part('a', 'A', 2),
      part('b', 'B', 0),
      part('c', 'C', 3, false),
      part('d', 'D', 1),
    ];
    const stock = [
      { partId: 'a', stock: 1, minStock: 2, belowMin: true },
      { partId: 'b', stock: 0, minStock: 0, belowMin: false },
      { partId: 'c', stock: 0, minStock: 3, belowMin: true },
    ];
    expect(partsBelowMinimum(parts, stock).map((p) => p.id)).toEqual(['a', 'd']);
  });

  it('countActiveWorkOrders: open and in progress', () => {
    expect(
      countActiveWorkOrders([
        { status: 'open' },
        { status: 'in_progress' },
        { status: 'closed' },
        { status: 'cancelled' },
      ]),
    ).toBe(2);
  });
});

describe('suggestedOrderQuantity', () => {
  it('minimum minus stock while below, otherwise 0', () => {
    expect(suggestedOrderQuantity(1, 4)).toBe(3);
    expect(suggestedOrderQuantity(0, 2)).toBe(2);
    expect(suggestedOrderQuantity(-1, 2)).toBe(3);
    expect(suggestedOrderQuantity(4.5, 6)).toBe(1.5);
    expect(suggestedOrderQuantity(5, 5)).toBe(0);
  });
});
