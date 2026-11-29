import type { Capability } from '@/domain';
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
  MAX_VEHICLE_PHOTOS,
  type RuleErrorCode,
} from '../errors';

/**
 * The single translator from PostgREST / Postgres / Storage errors to the app's error classes,
 * the same ones the demo layer throws, so the screens show the same Spanish message in both
 * modes. Driven by three tables:
 *
 *   NAMED_ERRORS   the text of `raise exception '<code>'` in our migrations;
 *   CONSTRAINTS    unique / foreign key / exclusion constraints, by name;
 *   SQLSTATES      the error class when nothing more specific matched.
 *
 * An unknown error becomes a plain Error with a generic message: raw SQL text never reaches
 * the screen (errorMessage() shows es.errors.generic for it).
 */

/** What PostgREST, supabase-js and Storage return as `error`. */
export interface DbError {
  code?: string | null;
  message: string;
  details?: string | null;
  hint?: string | null;
  /** Storage errors carry an HTTP status. */
  status?: number | string | null;
  statusCode?: number | string | null;
  name?: string | null;
}

/** What the call was about, to fill the error (entity and id for NotFoundError, and so on). */
export interface ErrorContext {
  entity?: string;
  id?: string;
  /** The capability the call needs, reported by ForbiddenError when the database omits it. */
  capability?: Capability;
}

type Factory = (error: DbError, ctx: ErrorContext) => Error;

const rule =
  (code: RuleErrorCode): Factory =>
  (error) =>
    new RuleError(code, error.details ?? undefined);

const forbidden: Factory = (error, ctx) =>
  new ForbiddenError(error.details || ctx.capability || 'unknown');

const notFound: Factory = (error, ctx) =>
  new NotFoundError(ctx.entity ?? error.details ?? 'record', ctx.id ?? '');

/** `raise exception '<code>'` in the migrations: the message is the code. */
export const NAMED_ERRORS: Readonly<Record<string, Factory>> = {
  not_authorized: forbidden,
  // Process 6 (assign_vehicle_driver / end_vehicle_driver, vehicle_drivers_check_driver).
  invalid_driver: rule('invalid_driver'),
  vehicle_out_of_service: rule('vehicle_out_of_service'),
  invalid_date: rule('invalid_date'),
  already_assigned: rule('already_assigned'),
  no_active_assignment: rule('no_active_assignment'),
  not_found: notFound,
  // Employees.
  supervisor_cycle: rule('supervisor_cycle'),
  // Photos.
  photo_limit: (_e, ctx) => new PhotoLimitError(ctx.id ?? '', MAX_VEHICLE_PHOTOS),
  photo_not_found: (_e, ctx) => new NotFoundError('VehiclePhoto', ctx.id ?? ''),
  // Maintenances.
  maintenance_not_scheduled: (_e, ctx) => new MaintenanceNotScheduledError(ctx.id ?? ''),
  maintenance_not_found: (_e, ctx) => new NotFoundError('Maintenance', ctx.id ?? ''),
  completed_on_required: rule('completed_on_required'),
  completed_on_in_future: rule('completed_on_in_future'),
  // File references (private.assert_file_reference).
  file_not_uploaded: rule('file_not_uploaded'),
  file_path_outside_folder: rule('file_path_outside_folder'),
  file_queued_for_deletion: rule('file_queued_for_deletion'),
  // Users (assign_role, set_user_active).
  invalid_role: (error) => new InvalidRoleError(error.details ?? ''),
  last_active_admin: () => new LastAdminError(),
  user_not_found: (_e, ctx) => new NotFoundError('user', ctx.id ?? ''),
  invalid_active: rule('invalid_active'),
  // Process 8 (move_salesperson).
  invalid_salesperson: rule('invalid_salesperson'),
  invalid_branch: rule('invalid_branch'),
  already_in_branch: rule('already_in_branch'),
  // Processes 3 and 5 (purchases and inventory).
  order_not_editable: rule('order_not_editable'),
  ordered_on_required: rule('ordered_on_required'),
  order_without_items: rule('order_without_items'),
  cancel_reason_required: rule('cancel_reason_required'),
  invalid_status_change: rule('invalid_status_change'),
  order_not_sent: rule('order_not_sent'),
  invoice_number_required: rule('invoice_number_required'),
  duplicate_invoice: rule('duplicate_invoice'),
  use_function: rule('use_function'),
  invalid_part: rule('invalid_part'),
  invalid_quantity: rule('invalid_quantity'),
  reason_required: rule('reason_required'),
  negative_stock: rule('negative_stock'),
  append_only: rule('append_only'),
  // Processes 1 and 4 (diagnoses and work orders).
  diagnosis_not_open: rule('diagnosis_not_open'),
  diagnosis_without_items: rule('diagnosis_without_items'),
  invalid_mechanic: rule('invalid_mechanic'),
  reject_reason_required: rule('reject_reason_required'),
  diagnosis_not_editable: rule('diagnosis_not_editable'),
  order_not_open: rule('order_not_open'),
  invalid_mileage: rule('invalid_mileage'),
  insufficient_stock: rule('insufficient_stock'),
  // Processes 2 and 7.
  maintenance_already_has_order: rule('maintenance_already_has_order'),
  vehicle_has_history: rule('vehicle_has_history'),
};

/** Constraint name (from the message) → error. */
export const CONSTRAINTS: Readonly<Record<string, Factory>> = {
  vehicles_plate_key: (error) => new DuplicateValueError('plate', keyValue(error)),
  vehicles_internal_code_key: (error) => new DuplicateValueError('internalCode', keyValue(error)),
  vehicle_models_brand_model_key: rule('duplicate'),
  part_categories_name_key: rule('duplicate'),
  units_of_measure_code_key: rule('duplicate'),
  maintenance_types_name_key: rule('duplicate'),
  employees_profile_id_key: rule('account_taken'),
  employees_supervisor_not_self: rule('supervisor_cycle'),
  // Two current assignments for one vehicle (exclusion): someone assigned it meanwhile.
  vehicle_drivers_no_overlap: rule('invalid_date'),
  // Phase B.
  parts_internal_code_key: rule('duplicate'),
  suppliers_name_key: rule('duplicate'),
  supplier_branches_name_key: rule('duplicate'),
  part_compatibility_pkey: rule('duplicate'),
  supplier_parts_pkey: rule('duplicate'),
  part_compatibility_years: rule('invalid_value'),
  salesperson_assignments_no_overlap: rule('invalid_date'),
  // Phase C.
  purchase_order_items_order_part_key: rule('duplicate'),
  purchase_orders_supplier_invoice_key: rule('duplicate_invoice'),
  purchase_orders_sent_needs_date: rule('ordered_on_required'),
  inventory_movements_kind_rules: rule('reason_required'),
};

/** SQLSTATE / PostgREST code → error, when no named error or constraint matched. */
export const SQLSTATES: Readonly<Record<string, Factory>> = {
  '23505': rule('duplicate'),
  '23503': rule('in_use'),
  '23P01': rule('invalid_date'),
  '23514': rule('invalid_value'),
  '23502': rule('invalid_value'),
  '22P02': rule('invalid_value'),
  '22007': rule('invalid_value'),
  '22008': rule('invalid_value'),
  '42501': forbidden,
  P0002: notFound,
  // PostgREST: .single() found no row.
  PGRST116: notFound,
  // PostgREST: JWT expired / invalid.
  PGRST301: () => new SessionExpiredError(),
  PGRST303: () => new SessionExpiredError(),
};

/** "Key (plate)=(P 123) already exists." → "P 123". */
function keyValue(error: DbError): string {
  return /\)=\((.*)\)/.exec(error.details ?? '')?.[1] ?? '';
}

/** The constraint named in a Postgres message, e.g. ... constraint "vehicles_plate_key". */
export function constraintOf(error: DbError): string | null {
  return /constraint "([^"]+)"/.exec(error.message)?.[1] ?? null;
}

const STORAGE_FORBIDDEN = /row-level security|unauthorized|not authorized|permission/i;

/** Translates any error the Supabase client returned. Never throws. */
export function translateError(error: DbError | Error | unknown, ctx: ErrorContext = {}): Error {
  if (!isDbError(error)) {
    if (!(error instanceof Error)) return new Error('Unknown error');
    if (/failed to fetch|network|load failed/i.test(error.message)) return new DataNetworkError();
    return error;
  }

  const named = NAMED_ERRORS[error.message.trim()];
  if (named) return named(error, ctx);

  const constraint = constraintOf(error);
  if (constraint) {
    const byConstraint = CONSTRAINTS[constraint];
    if (byConstraint) return byConstraint(error, ctx);
  }

  const code = error.code ?? '';
  const bySqlState = SQLSTATES[code];
  if (bySqlState) return bySqlState(error, ctx);

  const status = Number(error.status ?? error.statusCode ?? 0);
  if (status === 401) return new SessionExpiredError();
  if (status === 403 || (status === 400 && STORAGE_FORBIDDEN.test(error.message))) {
    return forbidden(error, ctx);
  }
  if (status === 404) return notFound(error, ctx);
  // Storage refused the file type (415 InvalidMimeType): the same validation error as the
  // check before uploading, never a generic one (decision 201).
  if (status === 415 || /invalid ?mime ?type|mime type .* is not supported/i.test(error.message)) {
    return new RuleError('invalid_file_type', error.message);
  }
  if (/failed to fetch|network/i.test(error.message)) return new DataNetworkError();

  // Unknown: a generic error. The original stays in `cause` for the console, not the screen.
  return new Error('Unexpected database error', { cause: error });
}

function isDbError(value: unknown): value is DbError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof (value as { message: unknown }).message === 'string' &&
    ('code' in value || 'details' in value || 'status' in value || 'statusCode' in value)
  );
}

/** Throws the translated error when a Supabase result carries one. */
export function throwIfError(
  result: { error: DbError | null | unknown },
  ctx: ErrorContext = {},
): void {
  if (result.error) throw translateError(result.error, ctx);
}
