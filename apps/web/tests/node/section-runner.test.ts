import { describe, expect, it } from 'vitest';
import {
  guarded,
  incompleteReport,
  runSections,
} from '../../../../supabase/tests/section-runner.mjs';

/** security-check.mjs: an interrupted section never stops the others nor the cleanup. */
describe('security check sections', () => {
  it('an interruption halfway through the Admin section lets every other section run', async () => {
    const ran: string[] = [];
    const recorded: Array<{ actor: string; check: string; ok: boolean; detail?: string }> = [];
    const record = (actor: string, check: string, ok: boolean, detail?: string) => {
      recorded.push({ actor, check, ok, detail });
    };
    const section = (name: string) => ({
      name,
      actor: name,
      run: async () => {
        ran.push(name);
      },
    });
    const { incomplete } = await runSections(
      [
        {
          name: 'admin',
          actor: 'admin',
          run: async () => {
            ran.push('admin: leer tablas');
            throw new Error('El administrador no pudo crear el repuesto: tabla ausente');
          },
        },
        section('jefatura'),
        section('operario'),
        section('anon'),
        section('driver'),
        section('inactivo'),
        section('fase B'),
      ],
      {
        record,
        cleanup: async () => {
          ran.push('limpieza');
        },
      },
    );
    expect(ran).toEqual([
      'admin: leer tablas',
      'jefatura',
      'operario',
      'anon',
      'driver',
      'inactivo',
      'fase B',
      'limpieza',
    ]);
    expect(incomplete).toEqual([
      { name: 'admin', cause: 'El administrador no pudo crear el repuesto: tabla ausente' },
    ]);
    expect(recorded).toEqual([
      {
        actor: 'admin',
        check: 'sección admin: se interrumpió',
        ok: false,
        detail: 'El administrador no pudo crear el repuesto: tabla ausente',
      },
    ]);
    expect(incompleteReport(incomplete)[0]).toContain('no se completaron');
  });

  it('a failing cleanup is reported too, and a fatal error still runs the cleanup first', async () => {
    const recorded: string[] = [];
    const record = (_actor: string, check: string) => {
      recorded.push(check);
    };
    const { incomplete } = await runSections([], {
      record,
      cleanup: async () => {
        throw new Error('sin red');
      },
    });
    expect(incomplete).toEqual([{ name: 'limpieza', cause: 'sin red' }]);

    let cleaned = false;
    class Fatal extends Error {}
    await expect(
      runSections(
        [
          {
            name: 'admin',
            actor: 'admin',
            run: async () => {
              throw new Fatal('configuración');
            },
          },
        ],
        {
          record,
          isFatal: (e) => e instanceof Fatal,
          cleanup: async () => {
            cleaned = true;
          },
        },
      ),
    ).rejects.toThrow('configuración');
    expect(cleaned).toBe(true);
  });

  it('a guarded part of a section (one role inside a phase) does not stop the next part', async () => {
    const incomplete: Array<{ name: string; cause: string }> = [];
    const record = () => undefined;
    const done = [];
    for (const actor of ['jefatura', 'operario']) {
      done.push(
        await guarded(
          `fase C · ${actor}`,
          actor,
          async () => {
            if (actor === 'jefatura') throw new Error('falló');
          },
          { record, incomplete },
        ),
      );
    }
    expect(done).toEqual([false, true]);
    expect(incomplete.map((i) => i.name)).toEqual(['fase C · jefatura']);
  });
});
