import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Logo } from '@/components/layout/Logo';
import { Button, Card, Input } from '@/components/ui';
import { useCurrentUser, useSignIn } from '@/hooks/useAuth';
import { useIsDemoMode } from '@/hooks/useDemo';
import { es } from '@/i18n/es';

const loginSchema = z.object({
  email: z.email(es.login.invalidEmail),
  password: z.string().min(1, es.login.passwordRequired),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { data: user } = useCurrentUser();
  const signIn = useSignIn();
  const isDemo = useIsDemoMode();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/flotas';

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
            {signIn.error && (
              <p role="alert" className="text-sm text-danger">
                {signIn.error.message}
              </p>
            )}
            <Button type="submit" fullWidth loading={signIn.isPending}>
              {es.login.submit}
            </Button>
            {isDemo && <p className="text-center text-xs text-muted">{es.demo.sampleLoginHint}</p>}
          </form>
        </Card>
      </div>
    </main>
  );
}
