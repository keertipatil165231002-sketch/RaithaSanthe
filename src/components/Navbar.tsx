import React, { useState } from 'react';
import { Menu, User as UserIcon, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { AppView } from '../types.ts';

export const Navbar: React.FC = () => {
  const { lang, setLang, t, user, newInquiryCount, logout, view, navigate } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'home', label: t('navHome') },
    { id: 'crops', label: t('navCrops') },
    { id: 'compare', label: t('navCompare') },
    { id: 'markets', label: t('navMarkets') },
  ];

  if (user?.role === 'CUSTOMER') {
    navItems.push({ id: 'favourites', label: t('navFavourites') });
  } else if (user?.role === 'FARMER') {
    navItems.push({ id: 'farmer-dashboard', label: t('navFarmerDash') });
  } else if (user?.role === 'ADMIN') {
    navItems.push({ id: 'admin-dashboard', label: t('navAdminDash') });
  }

  const handleNav = (id: AppView) => {
    navigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F2]/95 backdrop-blur border-b border-[#E5DEC9]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="text-xl font-bold tracking-tight text-[#2E7D32] font-display whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2E7D32] rounded"
        >
          {t('brandName')}
        </button>

        {/* Zone 2: Concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const active = view === item.id || (item.id === 'crops' && view === 'crop-detail');
            const showBadge = item.id === 'farmer-dashboard' && newInquiryCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer border-b-2 inline-flex items-center gap-1.5 ${
                  active
                    ? 'text-[#2E7D32] border-[#2E7D32]'
                    : 'text-[#5A4A42] border-transparent hover:text-[#2E7D32]'
                }`}
              >
                <span>{item.label}</span>
                {showBadge && (
                  <span className="bg-[#B91C1C] text-white rounded-md px-1.5 py-0.5 text-[11px] font-mono leading-none tabular-nums">
                    {newInquiryCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language Switch + Primary Account Action */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <div
            className="flex items-center bg-[#EFECE3] rounded-lg p-0.5 border border-[#E0D8C3]"
            role="group"
            aria-label="Language switcher"
          >
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'en' ? 'bg-white text-[#2E7D32] shadow-xs' : 'text-[#6D4C41] hover:text-[#2A211B]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('kn')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'kn' ? 'bg-white text-[#2E7D32] shadow-xs' : 'text-[#6D4C41] hover:text-[#2A211B]'
              }`}
            >
              ಕನ್ನಡ
            </button>
          </div>

          {user ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className={`px-3 py-2 text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                  view === 'profile'
                    ? 'bg-[#E8F5E9] border-[#2E7D32] text-[#1B5E20]'
                    : 'border-[#D7CEB8] text-[#2A211B] hover:bg-[#EFECE3]'
                }`}
              >
                <UserIcon className="w-4 h-4 text-[#2E7D32]" />
                <span>{user.name.split(' ')[0] || t('navProfile')}</span>
              </button>
              <button
                type="button"
                onClick={logout}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-[#6D4C41]/30 text-[#6D4C41] hover:bg-[#6D4C41] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('signOut')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('login')}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#2E7D32] text-white hover:bg-[#256628] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('signIn')}
            </button>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'kn' : 'en')}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#EFECE3] text-[#2E7D32] border border-[#E0D8C3]"
          >
            {lang === 'en' ? 'ಕನ್ನಡ' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle menu"
            className="p-2 rounded-lg text-[#2A211B] hover:bg-[#EFECE3] min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E5DEC9] bg-[#FAF8F2] px-4 py-4 space-y-2">
          {navItems.map((item) => {
            const showBadge = item.id === 'farmer-dashboard' && newInquiryCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left px-4 py-3 rounded-xl text-base font-medium min-h-[44px] flex items-center justify-between ${
                  view === item.id ? 'bg-[#E8F5E9] text-[#2E7D32]' : 'text-[#2A211B] hover:bg-[#EFECE3]'
                }`}
              >
                <span>{item.label}</span>
                {showBadge && (
                  <span className="bg-[#B91C1C] text-white rounded-md px-1.5 py-0.5 text-xs font-mono leading-none tabular-nums">
                    {newInquiryCount}
                  </span>
                )}
              </button>
            );
          })}
          <div className="pt-2 border-t border-[#E5DEC9] flex gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('profile')}
                  className="flex-1 py-3 rounded-xl border border-[#2E7D32]/40 text-[#2E7D32] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <UserIcon className="w-4 h-4" />
                  {t('navProfile')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="flex-1 py-3 rounded-xl border border-[#6D4C41]/40 text-[#6D4C41] font-semibold"
                >
                  {t('signOut')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('login')}
                  className="flex-1 py-3 rounded-xl bg-[#2E7D32] text-white font-semibold"
                >
                  {t('signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('register')}
                  className="flex-1 py-3 rounded-xl border border-[#2E7D32] text-[#2E7D32] font-semibold"
                >
                  {t('register')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
