import { describe, expect, it } from 'vitest';
import type { Maintenance } from '@/domain';
import { healthByFleet, healthFor, summarizeFleets, upToDateRatio } from './fleet-summary';

const TODAY = '2026-11-24';

function m(vehicleId: string, scheduledOn: string, status: Maintenance['status'] = 'scheduled') {
  return { id: `${vehicleId}-${scheduledOn}`, vehicleId, scheduledOn, status } as Maintenance;
}

const vehicles = [
  { id: 'a', fleetId: 'f1', status: 'available' as const },
  { id: 'b', fleetId: 'f1', status: 'in_shop' as const },
  { id: 'c', fleetId: 'f1', status: 'available' as const },
  { id: 'd', fleetId: 'f2', status: 'out_of_service' as const },
];

const scheduled = [
  m('a', '2026-11-20'), // overdue
  m('a', '2026-11-30'), // due soon (same vehicle: still one vehicle with a warning)
  m('b', '2026-12-09'), // due soon: exactly 15 days
  m('c', '2026-12-10'), // 16 days: upcoming, no warning
  m('c', '2026-10-01', 'completed'), // done: ignored
  m('d', '2026-01-01', 'cancelled'), // cancelled: ignored
  m('zzz', '2026-01-01'), // unknown vehicle: ignored
];

describe('summarizeFleets', () => {
  it('counts vehicles, overdue and due-soon maintenances (not vehicles) and vehicles in the shop', () => {
    expect(summarizeFleets(vehicles, scheduled, TODAY)).toEqual({
      vehicles: 4,
      overdue: 1,
      dueSoon: 2,
      inShop: 1,
    });
  });

  it('is all zeros without data', () => {
    expect(summarizeFleets([], [], TODAY)).toEqual({
      vehicles: 0,
      overdue: 0,
      dueSoon: 0,
      inShop: 0,
    });
  });
});

describe('healthByFleet', () => {
  it('splits each fleet into vehicles up to date and vehicles with a warning', () => {
    const health = healthByFleet(vehicles, scheduled, TODAY);
    expect(healthFor(health, 'f1')).toEqual({ total: 3, upToDate: 1, withWarning: 2 });
    expect(healthFor(health, 'f2')).toEqual({ total: 1, upToDate: 1, withWarning: 0 });
    expect(healthFor(health, 'empty')).toEqual({ total: 0, upToDate: 0, withWarning: 0 });
  });

  it('gives the progress bar fraction, 0 for a fleet without vehicles', () => {
    expect(upToDateRatio({ total: 4, upToDate: 3, withWarning: 1 })).toBe(0.75);
    expect(upToDateRatio({ total: 0, upToDate: 0, withWarning: 0 })).toBe(0);
  });
});
