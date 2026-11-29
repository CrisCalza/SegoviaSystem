import { createSeedData, type SeedData } from '../seed';
import { auditChanges } from './mock-audit';

/** Bump the version whenever the shape of the tables changes, so old data is not misread. */
export const MOCK_STORAGE_KEY = 'segovia.mock.v9';
const LEGACY_KEYS = [
  'segovia.mock.v1',
  'segovia.mock.v2',
  'segovia.mock.v3',
  'segovia.mock.v4',
  'segovia.mock.v5',
  'segovia.mock.v6',
  'segovia.mock.v7',
  'segovia.mock.v8',
];

export type MockTables = SeedData;

function defaultStorage(): Storage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

/**
 * In-memory tables mirrored to localStorage so data survives page reloads.
 * Seeds itself on first use (or when stored data is unreadable).
 */
export class MockDatabase {
  private tables: MockTables;
  /** Who is changing the data (the audit log's changed_by); set by the demo services. */
  actor: () => string | null = () => null;

  constructor(
    private readonly storage: Storage | null = defaultStorage(),
    private readonly key: string = MOCK_STORAGE_KEY,
  ) {
    for (const legacy of LEGACY_KEYS) this.storage?.removeItem(legacy);
    this.tables = this.load() ?? createSeedData();
    this.persist();
  }

  read(): Readonly<MockTables> {
    return this.tables;
  }

  /** Applies a change to a copy of the tables and persists it (all-or-nothing). */
  write(change: (draft: MockTables) => void): void {
    const draft = structuredClone(this.tables);
    change(draft);
    // Like the database triggers: every audited change is appended to the log.
    const entries = auditChanges(this.tables, draft, this.actor());
    if (entries.length > 0) draft.auditLog = [...draft.auditLog, ...entries];
    this.tables = draft;
    this.persist();
  }

  reset(): void {
    this.tables = createSeedData();
    this.persist();
  }

  private load(): MockTables | null {
    const raw = this.storage?.getItem(this.key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as MockTables;
    } catch {
      return null;
    }
  }

  private persist(): void {
    this.storage?.setItem(this.key, JSON.stringify(this.tables));
  }
}

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Returns a deep copy so callers can never mutate stored rows. */
export function clone<T>(value: T): T {
  return structuredClone(value);
}
