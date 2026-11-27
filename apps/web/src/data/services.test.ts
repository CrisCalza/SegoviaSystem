import { describe, expect, it } from 'vitest';
import { configProblems } from './services';

const URL_OK = 'https://example.supabase.co';

describe('configProblems', () => {
  it('demo mode needs nothing', () => {
    expect(configProblems({})).toEqual([]);
    expect(configProblems({ VITE_DATA_MODE: 'mock', VITE_AUTH_MODE: 'mock' })).toEqual([]);
  });

  it('Supabase data needs the real login, naming the variable', () => {
    const problems = configProblems({
      VITE_DATA_MODE: 'supabase',
      VITE_SUPABASE_URL: URL_OK,
      VITE_SUPABASE_ANON_KEY: 'anon',
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('VITE_AUTH_MODE');
  });

  it('names each missing Supabase variable', () => {
    const problems = configProblems({ VITE_DATA_MODE: 'supabase', VITE_AUTH_MODE: 'supabase' });
    expect(problems.join(' ')).toContain('VITE_SUPABASE_URL');
    expect(problems.join(' ')).toContain('VITE_SUPABASE_ANON_KEY');
  });

  it('the real login alone also needs both Supabase variables', () => {
    expect(configProblems({ VITE_AUTH_MODE: 'supabase', VITE_SUPABASE_URL: URL_OK })).toEqual([
      'Falta la variable VITE_SUPABASE_ANON_KEY.',
    ]);
  });

  it('rejects an unknown mode and a URL without https', () => {
    expect(configProblems({ VITE_DATA_MODE: 'real' }).join(' ')).toContain('VITE_DATA_MODE');
    expect(
      configProblems({
        VITE_AUTH_MODE: 'supabase',
        VITE_SUPABASE_URL: 'http://x',
        VITE_SUPABASE_ANON_KEY: 'k',
      }),
    ).toEqual(['VITE_SUPABASE_URL debe empezar con https://.']);
  });

  it('a complete Supabase configuration is valid', () => {
    expect(
      configProblems({
        VITE_DATA_MODE: 'supabase',
        VITE_AUTH_MODE: 'supabase',
        VITE_SUPABASE_URL: URL_OK,
        VITE_SUPABASE_ANON_KEY: 'anon',
      }),
    ).toEqual([]);
  });
});
