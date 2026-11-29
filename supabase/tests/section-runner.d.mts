export interface Incomplete {
  name: string;
  cause: string;
}
export type RecordFn = (actor: string, check: string, ok: boolean, detail?: string) => void;
export interface RunOptions {
  record: RecordFn;
  cleanup?: () => Promise<void>;
  isFatal?: (error: unknown) => boolean;
  incomplete?: Incomplete[];
}
export function guarded(
  name: string,
  actor: string,
  fn: () => Promise<void>,
  options: RunOptions & { incomplete: Incomplete[] },
): Promise<boolean>;
export function runSections(
  sections: Array<{ name: string; actor: string; run: () => Promise<void> }>,
  options: RunOptions,
): Promise<{ incomplete: Incomplete[] }>;
export function incompleteReport(incomplete: Incomplete[]): string[];
