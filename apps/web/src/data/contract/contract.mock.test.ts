import { describeRepositoryContract } from './repository-contract';
import { createMockContractEnv } from './mock-env';

/** The repository contract against the demo layer (runs in the CI). */
describeRepositoryContract(createMockContractEnv);
