import { describeRepositoryContract } from './repository-contract';
import { createSupabaseContractEnv } from './supabase-env';

/**
 * The repository contract against TSGDEV. Only through pnpm test:supabase (it checks the accounts,
 * counts the tables and cleans up): the file name keeps it out of pnpm test and the CI.
 */
describeRepositoryContract(createSupabaseContractEnv);
