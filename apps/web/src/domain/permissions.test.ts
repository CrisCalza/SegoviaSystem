import { describe, expect, it } from 'vitest';
import { CAPABILITIES, USER_ROLES } from './enums';
import {
  accessDeniedReason,
  can,
  canUseWeb,
  capabilitiesFor,
  ROLE_CAPABILITIES,
} from './permissions';

describe('permission matrix', () => {
  it('Admin can do everything; Jefatura all but fleets, users, sample data and the audit log', () => {
    expect([...ROLE_CAPABILITIES.fleet_admin].sort()).toEqual([...CAPABILITIES].sort());
    const notManager = CAPABILITIES.filter((c) => !ROLE_CAPABILITIES.manager.includes(c));
    expect(notManager).toEqual(['fleets.manage', 'users.manage', 'demo.delete', 'audit.read']);
  });

  it('Operario reads, uploads files, creates / edits parts and maintenances, buys and receives; deletes nothing', () => {
    expect(ROLE_CAPABILITIES.operator).toEqual([
      'data.read',
      'files.upload',
      'parts.create',
      'parts.edit',
      'maintenances.create',
      'maintenances.edit',
      'purchases.create',
      'purchases.edit',
      'purchases.receive',
      'diagnoses.create',
      'diagnoses.edit',
      'workorders.edit',
      'workorders.close',
    ]);
    expect(ROLE_CAPABILITIES.operator).not.toContain('purchases.cancel');
    expect(ROLE_CAPABILITIES.operator).not.toContain('inventory.adjust');
    expect(ROLE_CAPABILITIES.operator.some((c) => c.endsWith('.delete'))).toBe(false);
    expect(ROLE_CAPABILITIES.operator.some((c) => c.startsWith('vehicles.'))).toBe(false);
  });

  it('reserved roles have nothing; every role is in the matrix', () => {
    for (const role of ['driver', 'observer', 'operations'] as const) {
      expect(ROLE_CAPABILITIES[role]).toEqual([]);
    }
    expect(Object.keys(ROLE_CAPABILITIES).sort()).toEqual([...USER_ROLES].sort());
  });
});

describe('checks', () => {
  it('inactive profiles get no capabilities', () => {
    expect(capabilitiesFor('fleet_admin', false)).toEqual([]);
    expect(capabilitiesFor('operator', true)).toContain('parts.edit');
  });

  it('can() and the reason access is denied', () => {
    const operator = { isActive: true, capabilities: capabilitiesFor('operator', true) };
    expect(can(operator, 'parts.create')).toBe(true);
    expect(can(operator, 'parts.delete')).toBe(false);
    expect(can(null, 'data.read')).toBe(false);

    expect(accessDeniedReason(operator)).toBeNull();
    expect(canUseWeb(operator)).toBe(true);
    expect(accessDeniedReason({ isActive: false, capabilities: [] })).toBe('inactive');
    expect(
      accessDeniedReason({ isActive: true, capabilities: capabilitiesFor('driver', true) }),
    ).toBe('role');
    expect(canUseWeb(null)).toBe(false);
  });
});
