import React, { useEffect, useState } from 'react';
import { Lock, Save, User as UserIcon } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { translateDistrict, translateRole } from '../i18n/translations.ts';
import type { User } from '../types.ts';
import { isValidIndianPhone } from '../utils/validation.ts';

export const ProfilePage: React.FC = () => {
  const { lang, t, user, authLoading, districts, apiFetch, updateSessionUser, navigate, notify } = useApp();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [district, setDistrict] = useState(user?.district || 'Bengaluru Urban');
  const [village, setVillage] = useState(user?.village || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('login', { replace: true });
    }
  }, [authLoading, navigate, user]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone);
      setDistrict(user.district || 'Bengaluru Urban');
      setVillage(user.village || '');
    }
  }, [user]);

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8">
        <div className="bg-white rounded-3xl border border-[#E5DEC9] h-72 animate-pulse" />
      </div>
    );
  }

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError('');

    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = t('valNameRequired');
    if (!isValidIndianPhone(phone)) errs.phone = t('valPhoneInvalid');
    if (!district) errs.district = t('valDistrictRequired');
    if (newPassword && newPassword.length < 6) errs.new_password = t('valPasswordMin');
    if (newPassword && !currentPassword) errs.current_password = t('valPasswordMin');

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const payload: Record<string, string> = {
        name: name.trim(),
        phone: phone.trim(),
        district,
        village: village.trim(),
      };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      updateSessionUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      notify(t('profileUpdatedSuccess'));
    } catch (err) {
      setApiError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <div className="bg-white rounded-3xl border border-[#E5DEC9] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E8F5E9] text-[#2E7D32] flex items-center justify-center shrink-0">
            <UserIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#6D4C41]">
              {translateRole(user.role, lang)} · <span className="font-mono">{user.email}</span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#2A211B] mt-0.5">{t('profileTitle')}</h1>
            <p className="text-sm text-[#5A4A42] mt-1">{t('profileSubtitle')}</p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white rounded-3xl border border-[#E5DEC9] p-6 sm:p-8 space-y-6"
      >
        {apiError && (
          <div className="p-4 rounded-xl bg-[#FFF5F5] border border-[#DC2626]/30 text-sm text-[#991B1B] font-medium">
            {apiError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('fullNameLabel')} *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
            />
            {fieldErrors.name && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.name}</p>}
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('phoneLabel')} *</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98450 00000"
              className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base font-mono min-h-[48px]"
            />
            {fieldErrors.phone && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.phone}</p>}
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('districtLabel')} *</label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
            >
              {districts.map((d) => (
                <option key={d.name} value={d.name}>
                  {translateDistrict(d.name, lang)}
                </option>
              ))}
            </select>
            {fieldErrors.district && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.district}</p>}
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('villageLabel')}</label>
            <input
              type="text"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#F0EAE0] space-y-4">
          <h2 className="text-base font-bold text-[#2A211B] inline-flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#6D4C41]" />
            {t('changePasswordTitle')}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('currentPasswordLabel')}</label>
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              />
              {fieldErrors.current_password && (
                <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.current_password}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('newPasswordLabel')}</label>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              />
              {fieldErrors.new_password && (
                <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.new_password}</p>
              )}
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving}
            className="px-7 py-3.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-base hover:bg-[#256628] transition-colors inline-flex items-center gap-2 min-h-[48px] cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? t('loadingText') : t('saveProfileBtn')}
          </button>
        </div>
      </form>
    </div>
  );
};
