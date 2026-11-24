import { describe, expect, it } from 'vitest';
import type { Maintenance, Vehicle } from '@/domain';
import { countVehicleFilters } from './vehicle-query';

const v = (id: string, status: Vehicle['status']) => ({ id, status }) as Vehicle;
const next = (vehicleId: string, scheduledOn: string) =>
  ({ id: vehicleId, vehicleId, scheduledOn, status: 'scheduled' }) as Maintenance;

describe('countVehicleFilters', () => {
  it('counts every status and the vehicles with an overdue maintenance', () => {
    const vehicles = [
      v('a', 'available'),
      v('b', 'available'),
      v('c', 'in_shop'),
      v('d', 'out_of_service'),
    ];
    const nextByVehicle = new Map([
      ['a', next('a', '2026-11-01')], // overdue
      ['c', next('c', '2026-11-24')], // today: not overdue
    ]);
    expect(countVehicleFilters(vehicles, { nextByVehicle, today: '2026-11-24' })).toEqual({
      all: 4,
      byStatus: { available: 2, in_shop: 1, out_of_service: 1 },
      overdue: 1,
    });
  });

  it('is all zeros for an empty fleet', () => {
    expect(countVehicleFilters([])).toEqual({
      all: 0,
      byStatus: { available: 0, in_shop: 0, out_of_service: 0 },
      overdue: 0,
    });
  });
});
