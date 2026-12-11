import React, { useEffect, useState } from 'react';
import { ArrowRight, MessageSquareText } from 'lucide-react';
import { CropCard } from '../components/CropCard.tsx';
import { useApp } from '../context/AppContext.tsx';
import { translateDistrict, translateInquiryStatus, translateUnit } from '../i18n/translations.ts';
import type { Crop, Inquiry, InquiryStatus } from '../types.ts';

export const FavouritesPage: React.FC = () => {
  const { lang, t, user, apiFetch, navigate } = useApp();
  const [crops, setCrops] = useState<Crop[]>([]);
  const [sentInquiries, setSentInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      apiFetch<{ items: Crop[] }>('/api/favourites').catch(() => ({ items: [] })),
      apiFetch<{ inquiries: Inquiry[] }>('/api/customer/inquiries').catch(() => ({ inquiries: [] })),
    ])
      .then(([favRes, inqRes]) => {
        setCrops(favRes.items);
        setSentInquiries(inqRes.inquiries);
      })
      .finally(() => setLoading(false));
  }, [apiFetch, user]);

  const inquiryBadgeClass = (s: InquiryStatus) => {
    if (s === 'New') return 'bg-[#E8F5E9] text-[#1B5E20] border-[#A5D6A7]';
    if (s === 'Contacted') return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]';
    return 'bg-[#F3EFE4] text-[#5A4A42] border-[#D7CEB8]';
  };

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-12 text-center">
        <div className="bg-white rounded-2xl border border-[#E5DEC9] p-10">
          <h1 className="text-2xl font-bold text-[#2A211B]">{t('favouritesTitle')}</h1>
          <p className="text-sm text-[#5A4A42] mt-2">{t('signInToSave')}</p>
          <button
            type="button"
            onClick={() => navigate('login')}
            className="mt-5 px-6 py-3 rounded-xl bg-[#2E7D32] text-white font-semibold cursor-pointer min-h-[48px]"
          >
            {t('signIn')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-10">
      <section className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-[#2A211B]">{t('favouritesTitle')}</h1>
          <p className="text-base text-[#5A4A42] mt-1">{t('favouritesSubtitle')}</p>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white rounded-2xl border border-[#E5DEC9] h-80 animate-pulse" />
            ))}
          </div>
        ) : crops.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5DEC9] p-12 text-center">
            <p className="text-lg font-semibold text-[#2A211B]">{t('noFavourites')}</p>
            <button
              type="button"
              onClick={() => navigate('crops')}
              className="mt-4 px-6 py-3 rounded-xl bg-[#2E7D32] text-white font-semibold cursor-pointer min-h-[48px]"
            >
              {t('browseCropsCta')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {crops.map((crop) => (
              <CropCard
                key={crop.id}
                crop={crop}
                onFavouriteChange={(id, isFav) => {
                  if (!isFav) {
                    setCrops((prev) => prev.filter((item) => item.id !== id));
                  }
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* Sent Purchase Inquiries Tracking */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold text-[#2A211B] inline-flex items-center gap-2">
            <MessageSquareText className="w-5 h-5 text-[#2E7D32]" />
            {t('myInquiriesTitle')} ({sentInquiries.length})
          </h2>
          <p className="text-sm sm:text-base text-[#5A4A42] mt-1">{t('myInquiriesSubtitle')}</p>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-[#E5DEC9] h-32 animate-pulse" />
        ) : sentInquiries.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5DEC9] p-8 text-center">
            <p className="text-sm text-[#5A4A42]">{t('noSentInquiriesYet')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sentInquiries.map((inq) => {
              const cropLabel =
                lang === 'kn' && inq.crop_name_kn ? inq.crop_name_kn : inq.crop_name || `#${inq.crop_id}`;
              return (
                <div
                  key={inq.id}
                  className="bg-white rounded-2xl border border-[#E5DEC9] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-[#2A211B]">{cropLabel}</h3>
                      <p className="text-xs text-[#6D4C41] mt-0.5">
                        {inq.farmer_name ? `${t('sentToFarmerLabel')}: ${inq.farmer_name}` : ''}
                        {inq.crop_district ? ` · ${translateDistrict(inq.crop_district, lang)}` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${inquiryBadgeClass(
                        inq.status
                      )}`}
                    >
                      {translateInquiryStatus(inq.status, lang)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#4A3B34]">
                    <span className="font-mono tabular-nums font-semibold text-[#2E7D32]">
                      {t('inquiryQtyLabel')}: {inq.needed_quantity} {translateUnit(inq.crop_unit || 'kg', lang)}
                    </span>
                    <span className="text-xs font-mono text-[#7D6B62]">
                      {inq.created_at ? inq.created_at.slice(0, 10) : ''}
                    </span>
                  </div>

                  {inq.message && (
                    <p className="text-sm text-[#5A4A42] bg-[#FAF8F2] border border-[#EFECE3] rounded-xl p-3">
                      {inq.message}
                    </p>
                  )}

                  <div className="pt-2 border-t border-[#F0EAE0] flex justify-end">
                    <button
                      type="button"
                      onClick={() => navigate('crop-detail', { cropId: inq.crop_id })}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2E7D32] hover:underline cursor-pointer min-h-[36px]"
                    >
                      {t('viewDetails')}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
