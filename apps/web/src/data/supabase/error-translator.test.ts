import { describe, expect, it } from 'vitest';
import { errorMessage } from '@/lib/error-message';
import { es } from '@/i18n/es';
import {
  DataNetworkError,
  DuplicateValueError,
  ForbiddenError,
  InvalidRoleError,
  LastAdminError,
  MaintenanceNotScheduledError,
  NotFoundError,
  PhotoLimitError,
  RuleError,
  SessionExpiredError,
} from '../errors';
import {
  CONSTRAINTS,
  NAMED_ERRORS,
  SQLSTATES,
  translateError,
  type DbError,
} from './error-translator';

interface Case {
  error: DbError;
  expect: (e: Error) => void;
}

function rule(code: string, sqlState: string): Case {
  return {
    error: { code: sqlState, message: code, details: null },
    expect: (e) => {
      expect(e).toBeInstanceOf(RuleError);
      expect((e as RuleError).code).toBe(code);
    },
  };
}

const ruleCode = (code: string) => (e: Error) => {
  expect(e).toBeInstanceOf(RuleError);
  expect((e as RuleError).code).toBe(code);
};

/** One case per code the translator knows: what the database sends and the error expected. */
const NAMED_CASES: Record<string, Case> = {
  not_authorized: {
    error: { code: '42501', message: 'not_authorized', details: 'vehicles.edit' },
    expect: (e) => expect(e).toEqual(new ForbiddenError('vehicles.edit')),
  },
  invalid_driver: rule('invalid_driver', 'P0001'),
  vehicle_out_of_service: rule('vehicle_out_of_service', 'P0001'),
  invalid_date: rule('invalid_date', 'P0001'),
  already_assigned: rule('already_assigned', 'P0001'),
  no_active_assignment: rule('no_active_assignment', 'P0001'),
  not_found: {
    error: { code: 'P0002', message: 'not_found', details: 'vehicle' },
    expect: (e) => expect(e).toBeInstanceOf(NotFoundError),
  },
  supervisor_cycle: rule('supervisor_cycle', 'P0001'),
  photo_limit: {
    error: { code: 'P0001', message: 'photo_limit', details: 'max 12 photos per vehicle' },
    expect: (e) => expect(e).toEqual(new PhotoLimitError('veh-1', 12)),
  },
  photo_not_found: {
    error: { code: 'P0002', message: 'photo_not_found' },
    expect: (e) => expect(e).toEqual(new NotFoundError('VehiclePhoto', 'veh-1')),
  },
  maintenance_not_scheduled: {
    error: { code: 'P0001', message: 'maintenance_not_scheduled' },
    expect: (e) => expect(e).toEqual(new MaintenanceNotScheduledError('veh-1')),
  },
  maintenance_not_found: {
    error: { code: 'P0002', message: 'maintenance_not_found' },
    expect: (e) => expect(e).toEqual(new NotFoundError('Maintenance', 'veh-1')),
  },
  completed_on_required: rule('completed_on_required', '22023'),
  completed_on_in_future: rule('completed_on_in_future', '22023'),
  file_not_uploaded: rule('file_not_uploaded', '22023'),
  file_path_outside_folder: rule('file_path_outside_folder', '22023'),
  file_queued_for_deletion: rule('file_queued_for_deletion', '22023'),
  invalid_role: {
    error: { code: '22023', message: 'invalid_role', details: 'driver' },
    expect: (e) => expect(e).toEqual(new InvalidRoleError('driver')),
  },
  last_active_admin: {
    error: { code: 'P0001', message: 'last_active_admin' },
    expect: (e) => expect(e).toBeInstanceOf(LastAdminError),
  },
  user_not_found: {
    error: { code: 'P0002', message: 'user_not_found' },
    expect: (e) => expect(e).toEqual(new NotFoundError('user', 'veh-1')),
  },
  invalid_active: rule('invalid_active', '22023'),
  invalid_salesperson: rule('invalid_salesperson', 'P0001'),
  invalid_branch: rule('invalid_branch', 'P0001'),
  already_in_branch: rule('already_in_branch', 'P0001'),
  order_not_editable: rule('order_not_editable', 'P0001'),
  ordered_on_required: rule('ordered_on_required', 'P0001'),
  order_without_items: rule('order_without_items', 'P0001'),
  cancel_reason_required: rule('cancel_reason_required', 'P0001'),
  invalid_status_change: rule('invalid_status_change', 'P0001'),
  order_not_sent: rule('order_not_sent', 'P0001'),
  invoice_number_required: rule('invoice_number_required', 'P0001'),
  duplicate_invoice: rule('duplicate_invoice', 'P0001'),
  use_function: rule('use_function', 'P0001'),
  invalid_part: rule('invalid_part', 'P0001'),
  invalid_quantity: rule('invalid_quantity', 'P0001'),
  reason_required: rule('reason_required', 'P0001'),
  negative_stock: rule('negative_stock', 'P0001'),
  append_only: rule('append_only', 'P0001'),
  diagnosis_not_open: rule('diagnosis_not_open', 'P0001'),
  diagnosis_without_items: rule('diagnosis_without_items', 'P0001'),
  invalid_mechanic: rule('invalid_mechanic', 'P0001'),
  reject_reason_required: rule('reject_reason_required', 'P0001'),
  diagnosis_not_editable: rule('diagnosis_not_editable', 'P0001'),
  order_not_open: rule('order_not_open', 'P0001'),
  invalid_mileage: rule('invalid_mileage', 'P0001'),
  insufficient_stock: rule('insufficient_stock', 'P0001'),
  maintenance_already_has_order: rule('maintenance_already_has_order', 'P0001'),
  vehicle_has_history: rule('vehicle_has_history', 'P0001'),
};

const unique = (constraint: string, details: string): DbError => ({
  code: '23505',
  message: `duplicate key value violates unique constraint "${constraint}"`,
  details,
});

const CONSTRAINT_CASES: Record<string, Case> = {
  vehicles_plate_key: {
    error: unique('vehicles_plate_key', 'Key (plate)=(P 123-456) already exists.'),
    expect: (e) => expect(e).toEqual(new DuplicateValueError('plate', 'P 123-456')),
  },
  vehicles_internal_code_key: {
    error: unique('vehicles_internal_code_key', 'Key (internal_code)=(F1-001) already exists.'),
    expect: (e) => expect(e).toEqual(new DuplicateValueError('internalCode', 'F1-001')),
  },
  vehicle_models_brand_model_key: {
    error: unique(
      'vehicle_models_brand_model_key',
      'Key (lower(brand), lower(model))=(isuzu, npr)',
    ),
    expect: ruleCode('duplicate'),
  },
  part_categories_name_key: {
    error: unique('part_categories_name_key', 'Key (lower(name))=(filtros)'),
    expect: ruleCode('duplicate'),
  },
  units_of_measure_code_key: {
    error: unique('units_of_measure_code_key', 'Key (code)=(gal)'),
    expect: ruleCode('duplicate'),
  },
  maintenance_types_name_key: {
    error: unique('maintenance_types_name_key', 'Key (lower(name))=(cambio de aceite)'),
    expect: ruleCode('duplicate'),
  },
  employees_profile_id_key: {
    error: unique('employees_profile_id_key', 'Key (profile_id)=(x)'),
    expect: ruleCode('account_taken'),
  },
  employees_supervisor_not_self: {
    error: {
      code: '23514',
      message:
        'new row for relation "employees" violates check constraint "employees_supervisor_not_self"',
    },
    expect: ruleCode('supervisor_cycle'),
  },
  vehicle_drivers_no_overlap: {
    error: {
      code: '23P01',
      message: 'conflicting key value violates exclusion constraint "vehicle_drivers_no_overlap"',
    },
    expect: ruleCode('invalid_date'),
  },
};

const PHASE_B_CONSTRAINTS: Record<string, [string, string]> = {
  parts_internal_code_key: ['23505', 'duplicate'],
  suppliers_name_key: ['23505', 'duplicate'],
  supplier_branches_name_key: ['23505', 'duplicate'],
  part_compatibility_pkey: ['23505', 'duplicate'],
  supplier_parts_pkey: ['23505', 'duplicate'],
  part_compatibility_years: ['23514', 'invalid_value'],
  salesperson_assignments_no_overlap: ['23P01', 'invalid_date'],
  purchase_order_items_order_part_key: ['23505', 'duplicate'],
  purchase_orders_supplier_invoice_key: ['23505', 'duplicate_invoice'],
  purchase_orders_sent_needs_date: ['23514', 'ordered_on_required'],
  inventory_movements_kind_rules: ['23514', 'reason_required'],
};
for (const [constraint, [code, ruleName]] of Object.entries(PHASE_B_CONSTRAINTS)) {
  CONSTRAINT_CASES[constraint] = {
    error: { code, message: `violates constraint "${constraint}"` },
    expect: ruleCode(ruleName),
  };
}

const SQLSTATE_CASES: Record<string, (e: Error) => void> = {
  '23505': ruleCode('duplicate'),
  '23503': ruleCode('in_use'),
  '23P01': ruleCode('invalid_date'),
  '23514': ruleCode('invalid_value'),
  '23502': ruleCode('invalid_value'),
  '22P02': ruleCode('invalid_value'),
  '22007': ruleCode('invalid_value'),
  '22008': ruleCode('invalid_value'),
  '42501': (e) => expect(e).toEqual(new ForbiddenError('vehicles.edit')),
  P0002: (e) => expect(e).toBeInstanceOf(NotFoundError),
  PGRST116: (e) => expect(e).toBeInstanceOf(NotFoundError),
  PGRST301: (e) => expect(e).toBeInstanceOf(SessionExpiredError),
  PGRST303: (e) => expect(e).toBeInstanceOf(SessionExpiredError),
};

describe('translateError', () => {
  it('has a case here for every named error, constraint and SQLSTATE it translates', () => {
    expect(Object.keys(NAMED_CASES).sort()).toEqual(Object.keys(NAMED_ERRORS).sort());
    expect(Object.keys(CONSTRAINT_CASES).sort()).toEqual(Object.keys(CONSTRAINTS).sort());
    expect(Object.keys(SQLSTATE_CASES).sort()).toEqual(Object.keys(SQLSTATES).sort());
  });

  for (const [name, c] of Object.entries(NAMED_CASES)) {
    it(`named error ${name}`, () => {
      const translated = translateError(c.error, { id: 'veh-1' });
      c.expect(translated);
      expect(errorMessage(translated)).not.toContain(name);
    });
  }

  for (const [name, c] of Object.entries(CONSTRAINT_CASES)) {
    it(`constraint ${name}`, () => {
      const translated = translateError(c.error);
      c.expect(translated);
      expect(errorMessage(translated)).not.toContain(name);
    });
  }

  for (const [code, check] of Object.entries(SQLSTATE_CASES)) {
    it(`SQLSTATE ${code}`, () => {
      const translated = translateError(
        { code, message: 'some raw SQL text: relation "x" column "y"', details: null },
        { capability: 'vehicles.edit' },
      );
      check(translated);
      expect(errorMessage(translated)).not.toContain('relation');
    });
  }

  it('Storage 415 (InvalidMimeType) is the file type validation error', () => {
    const error = translateError({
      message: 'mime type application/octet-stream is not supported',
      statusCode: '415',
      name: 'StorageApiError',
    });
    expect(error).toBeInstanceOf(RuleError);
    expect((error as RuleError).code).toBe('invalid_file_type');
    expect(errorMessage(error)).toBe('Tipo de archivo no permitido. Usa JPG, PNG, WEBP o PDF.');
  });

  it('42501 without detail shows "No tienes permiso para hacer esto"', () => {
    const translated = translateError({ code: '42501', message: 'permission denied for table x' });
    expect(translated).toBeInstanceOf(ForbiddenError);
    expect(errorMessage(translated)).toBe(es.errors.forbidden);
  });

  it('an unknown error shows the generic message, never the SQL text', () => {
    const translated = translateError({
      code: 'XX000',
      message: 'syntax error at or near "select" in function public.x()',
      details: 'SQL statement "insert into ..."',
    });
    expect(errorMessage(translated)).toBe(es.errors.generic);
    expect(translated.message).not.toContain('select');
  });

  it('Storage: 401 expires the session, 403 and RLS refusals are forbidden, 404 not found', () => {
    expect(translateError({ message: 'jwt expired', statusCode: '401' })).toBeInstanceOf(
      SessionExpiredError,
    );
    expect(
      translateError({ message: 'new row violates row-level security policy', statusCode: '400' }),
    ).toBeInstanceOf(ForbiddenError);
    expect(translateError({ message: 'Object not found', statusCode: '404' })).toBeInstanceOf(
      NotFoundError,
    );
  });

  it('network failures become DataNetworkError', () => {
    expect(translateError(new TypeError('Failed to fetch'))).toBeInstanceOf(DataNetworkError);
  });
});
