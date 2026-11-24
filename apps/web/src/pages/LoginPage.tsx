import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Logo } from '@/components/layout/Logo';
import type { LoginLocationState } from '@/components/layout/RequireAuth';
import { Button, Card, Input } from '@/components/ui';
import { useCurrentUser, useSignIn } from '@/hooks/useAuth';
import { useDataServices } from '@/data';
import { USER_ROLE_LABELS } from '@/domain';
import { errorMessage } from '@/lib/error-message';
import { es } from '@/i18n/es';

const loginSchema = z.object({
  email: z.email(es.login.invalidEmail),
  password: z.string().min(1, es.login.passwordRequired),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { data: user } = useCurrentUser();
  const signIn = useSignIn();
  const { auth } = useDataServices();
  const demoAccounts = auth.demoAccounts;
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? {};
  // Only paths inside the app (never an absolute URL) are valid destinations.
  const from = state.from?.startsWith('/') && !state.from.startsWith('//') ? state.from : '/flotas';

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  if (user) return <Navigate to={from} replace />;

  const onSubmit = handleSubmit((values) =>
    signIn.mutate(values, { onSuccess: () => navigate(from, { replace: true }) }),
  );

  return (
    <main className="grid min-h-dvh bg-bg lg:grid-cols-2">
      {/* Desktop: logo and a short phrase on white, on the left. */}
      <section
        aria-label={es.app.name}
        className="hidden flex-col items-center justify-center gap-8 border-r border-border px-10 py-12 lg:flex"
      >
        <Logo size="login" className="lg:w-80" />
        <p className="max-w-sm text-center font-display text-section font-semibold">
          {es.login.tagline}
        </p>
      </section>

      <div className="flex flex-col items-center justify-center gap-6 px-4 py-10 sm:px-6 lg:bg-surface">
        {/* Mobile and tablet: the logo above the form. */}
        <Logo size="compact" className="sm:w-32 lg:hidden" />
        <Card className="relative w-full max-w-md overflow-hidden sm:p-10">
          {/* Red fillet at the top right, taken from the logo. */}
          <span aria-hidden="true" className="absolute top-0 right-0 h-1 w-1/3 bg-danger" />
          <div className="mb-8">
            <h1 className="text-page">{es.login.title}</h1>
            <p className="mt-1 text-muted">{es.app.name}</p>
          </div>

          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
            <Input
              label={es.login.email}
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label={es.login.password}
              type="password"
              autoComplete="current-password"
              required
              error={errors.password?.message}
              {...register('password')}
            />
            {state.expired && !signIn.error && (
              <p role="status" className="rounded-control bg-primary-tint p-3 text-sm text-primary">
                {es.login.sessionExpired}
              </p>
            )}
            {signIn.error && (
              <p
                role="alert"
                className="rounded-control bg-danger-tint p-3 text-sm text-danger-strong"
              >
                {errorMessage(signIn.error)}
              </p>
            )}
            <Button type="submit" fullWidth loading={signIn.isPending}>
              {es.login.submit}
            </Button>
          </form>
          {demoAccounts && demoAccounts.length > 0 && (
            <section
              aria-label={es.demo.accountsLabel}
              className="mt-6 rounded-control border border-border bg-surface p-4 text-sm"
            >
              <h2 className="font-sans text-sm font-semibold">{es.demo.accountsTitle}</h2>
              <p className="mt-1 text-muted">{es.demo.accountsHint(auth.demoPassword ?? '')}</p>
              <ul className="mt-3 flex flex-col gap-1">
                {demoAccounts.map((account) => (
                  <li key={account.email} className="flex flex-wrap justify-between gap-x-3">
                    <span className="font-medium break-all">{account.email}</span>
                    <span className="text-muted">
                      {USER_ROLE_LABELS[account.role]}
                      {!account.isActive && ` (${es.demo.inactiveAccount})`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </Card>
      </div>
    </main>
  );
}
