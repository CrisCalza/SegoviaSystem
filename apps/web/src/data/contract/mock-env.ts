import { createStore } from 'idb-keyval';
import { DEMO_PASSWORD, createMockServices, MemoryStorage, MockDatabase } from '../mock';
import { MockAuthService } from '../mock/mock-auth-service';
import { MockFileStorage } from '../mock/mock-file-storage';
import { MockUserStore } from '../mock/mock-users';
import { withPermissions } from '../permissions-guard';
import type { DataServices } from '../types';
import type { Actor, ContractEnv } from './harness';

const ACCOUNTS: Record<Actor, string> = {
  admin: 'admin@demo.segovia',
  manager: 'jefatura@demo.segovia',
  operator: 'operario@demo.segovia',
};

/**
 * Demo layer for the contract: one shared database and file store, and one signed-in session per
 * role (each with its own storage), with the permission matrix applied like in the app.
 */
export async function createMockContractEnv(): Promise<ContractEnv> {
  const db = new MockDatabase(new MemoryStorage());
  const files = new MockFileStorage({
    store: createStore(`contract-files-${crypto.randomUUID()}`, 'files'),
    chunkDelayMs: 0,
    chunks: 2,
  });
  const services = {} as Record<Actor, DataServices>;
  for (const actor of Object.keys(ACCOUNTS) as Actor[]) {
    const raw = createMockServices({ db, files, storage: new MemoryStorage() });
    await raw.auth.signIn({ email: ACCOUNTS[actor], password: DEMO_PASSWORD });
    services[actor] = withPermissions(raw);
  }
  return {
    name: 'mock',
    run: Math.random().toString(36).slice(2, 7).toUpperCase(),
    services,
    deniedAccounts: {
      driver: { email: 'piloto@demo.segovia', password: DEMO_PASSWORD },
      inactive: { email: 'inactivo@demo.segovia', password: DEMO_PASSWORD },
    },
    newAuth() {
      const storage = new MemoryStorage();
      return new MockAuthService(storage, new MockUserStore(storage));
    },
    track: () => undefined,
    deleted: () => undefined,
    permanentRowsAllowed: true,
    hasPhase: async () => true,
  };
}
