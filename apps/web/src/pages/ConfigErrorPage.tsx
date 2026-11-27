import { Card } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { es } from '@/i18n/es';

/** Shown instead of the app when an environment variable is missing or wrong (configProblems). */
export function ConfigErrorPage({ problems }: { problems: string[] }) {
  const t = es.config;
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4">
      <Card className="w-full max-w-lg">
        <Logo size="sidebar" className="mb-6" />
        <h1 className="font-display text-page">{t.title}</h1>
        <p className="mt-2 text-muted">{t.description}</p>
        <ul role="alert" className="mt-4 list-disc space-y-1 pl-5 text-danger">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">{t.hint}</p>
      </Card>
    </main>
  );
}
