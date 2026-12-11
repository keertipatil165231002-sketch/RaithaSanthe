import React from 'react';
import { AlertOctagon, ArrowLeft, Compass, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export const Error403Page: React.FC = () => {
  const { t, navigate } = useApp();
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-14 pb-8 text-center">
      <div className="bg-white rounded-3xl border border-[#E5DEC9] p-8 sm:p-12 shadow-xs">
        <div className="w-16 h-16 rounded-2xl bg-[#FFF5F5] border border-[#DC2626]/20 text-[#B91C1C] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <p className="mt-5 text-sm font-mono font-bold text-[#6D4C41]">403</p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#2A211B]">{t('err403Title')}</h1>
        <p className="mt-3 text-base text-[#5A4A42] leading-relaxed">{t('err403Desc')}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="px-6 py-3.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-base hover:bg-[#256628] inline-flex items-center gap-2 min-h-[48px] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('backToHome')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const Error404Page: React.FC = () => {
  const { t, navigate } = useApp();
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-14 pb-8 text-center">
      <div className="bg-white rounded-3xl border border-[#E5DEC9] p-8 sm:p-12 shadow-xs">
        <div className="w-16 h-16 rounded-2xl bg-[#E8F5E9] border border-[#2E7D32]/20 text-[#2E7D32] flex items-center justify-center mx-auto">
          <Compass className="w-8 h-8" />
        </div>
        <p className="mt-5 text-sm font-mono font-bold text-[#6D4C41]">404</p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#2A211B]">{t('err404Title')}</h1>
        <p className="mt-3 text-base text-[#5A4A42] leading-relaxed">{t('err404Desc')}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="px-6 py-3.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-base hover:bg-[#256628] inline-flex items-center gap-2 min-h-[48px] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('backToHome')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const Error500Page: React.FC<{ onReset?: () => void }> = ({ onReset }) => {
  const { t, navigate } = useApp();
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-14 pb-8 text-center">
      <div className="bg-white rounded-3xl border border-[#E5DEC9] p-8 sm:p-12 shadow-xs">
        <div className="w-16 h-16 rounded-2xl bg-[#FEF3C7] border border-[#D97706]/25 text-[#92400E] flex items-center justify-center mx-auto">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <p className="mt-5 text-sm font-mono font-bold text-[#6D4C41]">500</p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#2A211B]">{t('err500Title')}</h1>
        <p className="mt-3 text-base text-[#5A4A42] leading-relaxed">{t('err500Desc')}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              onReset?.();
              navigate('home');
            }}
            className="px-6 py-3.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-base hover:bg-[#256628] inline-flex items-center gap-2 min-h-[48px] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('backToHome')}
          </button>
        </div>
      </div>
    </div>
  );
};
