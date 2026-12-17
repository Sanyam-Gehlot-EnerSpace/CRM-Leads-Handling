/**
 * FILE: client/src/pages/LoginPage.jsx
 * PURPOSE (plain English): Sign-in screen allowing team members to log into the platform using their email and password (or click a demo fill button for quick testing).
 * TECHNICAL NOTES: Uses react-hook-form + zod validation and redirects back to the intended route after authentication.
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, ArrowRight } from 'lucide-react';
import { useAuth } from '../api/authContext.jsx';
import { Button, Card, Input } from '../components/ui/index.js';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

/**
 * Login page component.
 * What: Renders the frosted pastel sign-in card with email/password inputs and a demo-fill helper.
 * Why: Secures dashboard routes behind JWT authentication while making demo evaluation effortless.
 * Returns: Centered login screen JSX.
 */
export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await login(values.email, values.password);
      const target = location.state?.from?.pathname || '/';
      navigate(target, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Unable to sign in');
    }
  };

  const fillDemo = (email) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', 'Password123!', { shouldValidate: true });
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="glass-panel rounded-panel shadow-soft border border-white/80 p-3 sm:p-4 max-w-md w-full">
        <Card className="p-7 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-indigoPrimary text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-ink">LeadPulse CRM</h1>
              <p className="text-xs text-muted">Multi-Lead Capture &amp; Live Display</p>
            </div>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              id="email"
              label="Work Email"
              type="email"
              placeholder="admin@leadpulse.io"
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              id="password"
              label="Password"
              type="password"
              placeholder="••••••••"
              error={errors.password?.message}
              {...register('password')}
            />

            {serverError && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
              >
                {serverError}
              </div>
            )}

            <Button type="submit" disabled={isSubmitting} className="w-full h-11">
              {isSubmitting ? 'Signing in...' : 'Sign in to Dashboard'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-trackGrey/80">
            <p className="text-[11px] font-semibold text-muted uppercase tracking-wider mb-2.5">
              Quick Demo Accounts
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('admin@leadpulse.io')}
                className="text-left px-3 py-2 rounded-xl bg-surface hover:bg-lavender/25 transition-colors text-xs"
              >
                <span className="font-bold text-ink block">Admin</span>
                <span className="text-muted text-[11px]">admin@leadpulse.io</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('liam@leadpulse.io')}
                className="text-left px-3 py-2 rounded-xl bg-surface hover:bg-lavender/25 transition-colors text-xs"
              >
                <span className="font-bold text-ink block">Sales Agent</span>
                <span className="text-muted text-[11px]">liam@leadpulse.io</span>
              </button>
            </div>
          </div>
        </Card>
      </div>
    </main>
  );
}
