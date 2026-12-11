import React from 'react';
import { useApp } from '../context/AppContext.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export const Footer: React.FC = () => {
  const { t, navigate } = useApp();

  return (
    <footer className="mt-16 border-t border-[#E5DEC9] bg-[#F3EFE4]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <p className="text-lg font-bold text-[#2E7D32] font-display">{t('brandName')}</p>
          <p className="text-sm text-[#5A4A42] mt-1">{t('footerTagline')}</p>
          <p className="text-xs text-[#7D6B62] mt-1">{t('footerNote')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm font-medium text-[#5A4A42]">
          <button type="button" onClick={() => navigate('crops')} className="hover:text-[#2E7D32] cursor-pointer">
            {t('navCrops')}
          </button>
          <button type="button" onClick={() => navigate('compare')} className="hover:text-[#2E7D32] cursor-pointer">
            {t('navCompare')}
          </button>
          <button type="button" onClick={() => navigate('markets')} className="hover:text-[#2E7D32] cursor-pointer">
            {t('navMarkets')}
          </button>
          <button type="button" onClick={() => navigate('login')} className="hover:text-[#2E7D32] cursor-pointer">
            {t('signIn')}
          </button>
          <PWAInstallButton variant="compact" />
        </div>
      </div>
    </footer>
  );
};
