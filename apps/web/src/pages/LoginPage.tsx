import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button, GlassPanel, Input, TruckIcon } from '@/components/ui';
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
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <GlassPanel className="w-full max-w-md sm:p-10">
        <div className="mb-8 text-center">
          <span className="mx-auto mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-accent/16 text-accent">
            <TruckIcon size={26} />
          </span>
          <h1 className="text-3xl">{es.login.title}</h1>
          <p className="mt-2 text-sm text-muted">{es.app.name}</p>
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
            <p role="alert" className="text-sm text-danger-text">
              {signIn.error.message}
            </p>
          )}
          <Button type="submit" fullWidth loading={signIn.isPending}>
            {es.login.submit}
          </Button>
          {isDemo && <p className="text-center text-xs text-muted">{es.demo.sampleLoginHint}</p>}
        </form>
      </GlassPanel>
    </main>
  );
}
