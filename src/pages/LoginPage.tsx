import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { User } from '../types.ts';

export const LoginPage: React.FC = () => {
  const { t, apiFetch, loginWithPayload, navigate, notify, adminNeedsSetup, requiresSetupToken, refreshAuthStatus } =
    useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // First-time Admin setup state (shown only when ADMIN_PASSWORD env var is unset and admin is unclaimed)
  const [setupPassword, setSetupPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [setupError, setSetupError] = useState('');
  const [settingUp, setSettingUp] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(t('valEmailInvalid'));
      return;
    }
    if (!password) {
      setError(t('valPasswordMin'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      loginWithPayload(res.user, res.token);
      notify(`${t('signIn')}: ${res.user.name}`);
      if (res.user.role === 'FARMER') navigate('farmer-dashboard', { replace: true });
      else if (res.user.role === 'ADMIN') navigate('admin-dashboard', { replace: true });
      else navigate('crops', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError('');
    if (setupPassword.length < 8) {
      setSetupError(t('valAdminPasswordMin'));
      return;
    }
    setSettingUp(true);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/admin-setup', {
        method: 'POST',
        body: JSON.stringify({
          password: setupPassword,
          ...(requiresSetupToken ? { setupToken: setupToken.trim() } : {}),
        }),
      });
      loginWithPayload(res.user, res.token);
      await refreshAuthStatus();
      notify(t('adminSetupSuccess'));
      navigate('admin-dashboard', { replace: true });
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setSettingUp(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 pt-10 space-y-6">
      <div className="bg-white rounded-3xl border border-[#E5DEC9] p-6 sm:p-8 shadow-xs">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#2A211B]">{t('loginTitle')}</h1>
        <p className="text-sm text-[#5A4A42] mt-1.5">{t('loginSubtitle')}</p>

        {error && (
          <div className="mt-4 p-3.5 rounded-xl bg-[#FFF5F5] border border-[#DC2626]/30 text-sm text-[#991B1B] font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold text-[#2A211B] mb-1.5">
              {t('emailLabel')}
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[48px]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-semibold text-[#2A211B] mb-1.5">
              {t('passwordLabel')}
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[48px]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-base hover:bg-[#256628] transition-colors disabled:opacity-60 min-h-[48px] cursor-pointer"
          >
            {submitting ? t('loadingText') : t('signInBtn')}
          </button>
        </form>

        <p className="mt-5 text-sm text-center text-[#5A4A42]">
          {t('noAccountPrompt')}{' '}
          <button
            type="button"
            onClick={() => navigate('register')}
            className="font-semibold text-[#2E7D32] hover:underline cursor-pointer"
          >
            {t('createAccountLink')}
          </button>
        </p>
      </div>

      {adminNeedsSetup && (
        <div className="bg-white rounded-3xl border border-[#2E7D32]/35 p-6 sm:p-8 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F5E9] text-[#2E7D32] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#2A211B]">{t('adminSetupTitle')}</h2>
              <p className="text-sm text-[#5A4A42] mt-1">{t('adminSetupSubtitle')}</p>
            </div>
          </div>

          {setupError && (
            <div className="mt-4 p-3 rounded-xl bg-[#FFF5F5] border border-[#DC2626]/30 text-sm text-[#991B1B] font-medium">
              {setupError}
            </div>
          )}

          <form onSubmit={handleAdminSetup} noValidate className="mt-4 space-y-3">
            {requiresSetupToken && (
              <div>
                <label className="block text-xs font-semibold text-[#2A211B] mb-1">{t('setupTokenLabel')}</label>
                <input
                  type="password"
                  required
                  value={setupToken}
                  onChange={(e) => setSetupToken(e.target.value)}
                  placeholder={t('setupTokenPlaceholder')}
                  className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[48px]"
                />
              </div>
            )}
            <input
              type="password"
              required
              minLength={8}
              value={setupPassword}
              onChange={(e) => setSetupPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[48px]"
            />
            <button
              type="submit"
              disabled={settingUp}
              className="w-full py-3 rounded-xl bg-[#6D4C41] text-white font-semibold text-sm hover:bg-[#5A3D33] transition-colors disabled:opacity-60 min-h-[48px] cursor-pointer"
            >
              {settingUp ? t('loadingText') : t('adminSetupBtn')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
