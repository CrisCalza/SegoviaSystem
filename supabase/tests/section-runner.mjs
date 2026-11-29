// Runs the sections of a security check one by one, isolated from each other.
//
// A section that throws (an interruption: a setup the Admin could not finish, a network error)
// is recorded as FALLA with its cause and added to `incomplete`; the next sections still run,
// and the cleanup always runs at the end. Only a fatal error (`isFatal`, e.g. a configuration
// problem) stops the run, and even then after the cleanup.

const messageOf = (error) => (error instanceof Error ? error.message : String(error));

/**
 * Runs `fn` as a named part of a section: an exception is recorded and listed in `incomplete`
 * instead of stopping the caller. Returns true when it finished.
 */
export async function guarded(name, actor, fn, { record, incomplete, isFatal = () => false }) {
  try {
    await fn();
    return true;
  } catch (error) {
    if (isFatal(error)) throw error;
    const cause = messageOf(error);
    record(actor, `sección ${name}: se interrumpió`, false, cause);
    incomplete.push({ name, cause });
    return false;
  }
}

/**
 * @param sections [{ name, actor, run }] in order.
 * @param options { record(actor, check, ok, detail), cleanup?, isFatal?, incomplete? }
 * @returns { incomplete: [{ name, cause }] } every section (or guarded part) that did not finish.
 */
export async function runSections(sections, options) {
  const incomplete = options.incomplete ?? [];
  const opts = { ...options, incomplete };
  try {
    for (const section of sections) {
      await guarded(section.name, section.actor, section.run, opts);
    }
  } finally {
    if (options.cleanup) {
      await guarded('limpieza', 'limpieza', options.cleanup, { ...opts, isFatal: () => false });
    }
  }
  return { incomplete };
}

/** The closing lines: which sections did not finish (empty when all did). */
export function incompleteReport(incomplete) {
  if (incomplete.length === 0) return [];
  return [
    'Secciones que no se completaron (sus comprobaciones no corrieron completas):',
    ...incomplete.map((s) => `  - ${s.name}: ${s.cause}`),
  ];
}
