import React, { useEffect, useState } from 'react';
import { ArrowRight, LocateFixed, Search, Sprout } from 'lucide-react';
import { CropCard } from '../components/CropCard.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { useApp } from '../context/AppContext.tsx';
import { translateCategory, translateDistrict } from '../i18n/translations.ts';
import type { Crop, CropCategory } from '../types.ts';

const QUICK_CATEGORIES: CropCategory[] = [
  'Vegetables',
  'Fruits',
  'Grains & Millets',
  'Pulses',
  'Spices & Coffee',
  'Oilseeds',
];

export const HomePage: React.FC = () => {
  const { lang, t, user, districts, navigate, apiFetch, requestGpsLocation } = useApp();
  const [searchText, setSearchText] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('ALL');
  const [featuredCrops, setFeaturedCrops] = useState<Crop[]>([]);
  const [liveStats, setLiveStats] = useState<{
    availableCrops: number;
    totalMarkets: number;
    totalDistricts: number;
    totalPrices: number;
  } | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      apiFetch<{ crops: Crop[] }>('/api/crops/featured'),
      apiFetch<{ availableCrops: number; totalMarkets: number; totalDistricts: number; totalPrices: number }>(
        '/api/meta/stats'
      ),
    ])
      .then(([cropsRes, statsRes]) => {
        if (!mounted) return;
        setFeaturedCrops((cropsRes.crops || []).slice(0, 3));
        if (statsRes) setLiveStats(statsRes);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [apiFetch]);

  const dynamicHeroProof = liveStats
    ? lang === 'kn'
      ? `${liveStats.availableCrops} ಬೆಳೆಗಳು · ${liveStats.totalMarkets} ಎಪಿಎಂಸಿ ಮಂಡಿಗಳು · ${liveStats.totalDistricts} ಜಿಲ್ಲೆಗಳು · ${liveStats.totalPrices} ದರ ದಾಖಲೆಗಳು`
      : `${liveStats.availableCrops} Harvests · ${liveStats.totalMarkets} APMC Mandis · ${liveStats.totalDistricts} Districts · ${liveStats.totalPrices} Reference Prices`
    : t('heroProofLine');

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate('crops', { search: searchText.trim(), district: selectedDistrict, category: 'ALL' });
  };

  const handleUseLocationAndBrowse = async () => {
    const ok = await requestGpsLocation();
    if (ok) {
      navigate('crops');
    }
  };

  const quickSteps = [
    {
      title: t('stepBrowseTitle'),
      desc: t('stepBrowseDesc'),
      action: () => navigate('crops'),
      accent: 'text-[#2E7D32]',
    },
    {
      title: t('stepCompareTitle'),
      desc: t('stepCompareDesc'),
      action: () => navigate('compare'),
      accent: 'text-[#2E7D32]',
    },
    {
      title: t('stepMarketsTitle'),
      desc: t('stepMarketsDesc'),
      action: () => navigate('markets'),
      accent: 'text-[#6D4C41]',
    },
    {
      title: t('stepSellTitle'),
      desc: t('stepSellDesc'),
      action: () => navigate(user?.role === 'FARMER' ? 'farmer-dashboard' : 'login'),
      accent: 'text-[#6D4C41]',
    },
  ];

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* Section 1: Streamlined Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        <div className="bg-white rounded-3xl border border-[#E5DEC9] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-xs">
          {/* Left Column: Search & Quick Category Navigation */}
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs sm:text-sm font-semibold text-[#2E7D32]">{t('heroBadge')}</p>
              <h1 className="text-[clamp(2rem,3.5vw,3.1rem)] font-bold text-[#2A211B] mt-2.5 leading-[1.12] tracking-tight [text-wrap:balance]">
                {t('heroTitle')}
              </h1>
              <p className="text-base text-[#5A4A42] mt-3 max-w-xl leading-relaxed">{t('heroSubtitle')}</p>

              {/* Unified Search Strip */}
              <form onSubmit={handleHeroSearch} className="mt-6 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#7D6B62] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder={t('searchCropPlaceholder')}
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-[#2A211B] text-sm focus:outline-2 focus:outline-[#2E7D32] min-h-[48px]"
                    />
                  </div>
                  <select
                    aria-label={t('filterDistrictLabel')}
                    value={selectedDistrict}
                    onChange={(e) => setSelectedDistrict(e.target.value)}
                    className="px-3.5 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-[#2A211B] text-sm focus:outline-2 focus:outline-[#2E7D32] min-h-[48px] sm:w-44"
                  >
                    <option value="ALL">{t('allDistricts')}</option>
                    {districts.map((d) => (
                      <option key={d.name} value={d.name}>
                        {translateDistrict(d.name, lang)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-6 py-3 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm hover:bg-[#256628] transition-colors inline-flex items-center justify-center gap-2 min-h-[48px] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t('searchButton')}
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>

                {/* Secondary Actions Row */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleUseLocationAndBrowse}
                    className="px-4 py-2.5 rounded-xl bg-[#E8F5E9] text-[#1B5E20] font-semibold text-sm hover:bg-[#C8E6C9] transition-colors inline-flex items-center gap-2 min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LocateFixed className="w-4 h-4 shrink-0" />
                    {t('useMyLocation')}
                  </button>
                  <PWAInstallButton variant="compact" />
                </div>
              </form>
            </div>

            {/* Interactive Category Quick-Filters */}
            <div className="pt-4 border-t border-[#EFECE3]">
              <p className="text-xs font-semibold text-[#6D4C41] mb-2.5">{t('quickCategoryLabel')}</p>
              <div className="flex flex-wrap gap-2">
                {QUICK_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => navigate('crops', { category: cat, search: '', district: 'ALL' })}
                    className="px-3.5 py-2 rounded-xl bg-[#FAF8F2] border border-[#E0D8C3] text-xs font-semibold text-[#2A211B] hover:border-[#2E7D32] hover:bg-[#E8F5E9] hover:text-[#1B5E20] transition-colors min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {translateCategory(cat, lang)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Full-bleed Editorial Image with Measured Proof Scrim */}
          <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-[#EFECE3]">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_karnataka_harvest_1796297697243.jpg"
                alt="Karnataka farmer market produce harvest"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#E8F5E9] via-[#FAF8F2] to-[#F3EFE4] p-8 text-center">
                <Sprout className="w-14 h-14 text-[#2E7D32] mb-3" />
                <p className="text-base font-bold text-[#2A211B]">{t('brandName')}</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 sm:p-6">
              <p className="text-xs sm:text-sm font-medium text-white tracking-wide tabular-nums">
                {dynamicHeroProof}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Clean 4-Step Editorial Navigation Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6" aria-label={t('quickLinksTitle')}>
        <div className="bg-white rounded-2xl border border-[#E5DEC9] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EFECE3] overflow-hidden">
          {quickSteps.map((step) => (
            <button
              key={step.title}
              type="button"
              onClick={step.action}
              className="text-left p-5 sm:p-6 hover:bg-[#FAF8F2] transition-colors cursor-pointer flex flex-col justify-between gap-3 group min-h-[116px]"
            >
              <div>
                <h2 className="text-base font-bold text-[#2A211B] group-hover:text-[#2E7D32] transition-colors">
                  {step.title}
                </h2>
                <p className="text-sm text-[#5A4A42] mt-1 leading-snug">{step.desc}</p>
              </div>
              <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${step.accent}`}>
                <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Section 3: Concise Featured Harvest (3 Cards) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#2A211B]">{t('featuredCropsTitle')}</h2>
            <p className="text-sm sm:text-base text-[#5A4A42] mt-1">{t('featuredCropsSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('crops', { search: '', district: 'ALL', category: 'ALL' })}
            className="px-5 py-2.5 rounded-xl border border-[#2E7D32] text-[#2E7D32] font-semibold text-sm hover:bg-[#2E7D32] hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            {t('viewAllCrops')}
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white rounded-2xl border border-[#E5DEC9] h-96 animate-pulse" />
            ))}
          </div>
        ) : featuredCrops.length === 0 ? (
          <div className="mt-6 bg-white rounded-2xl border border-[#E5DEC9] p-10 text-center">
            <p className="text-base text-[#5A4A42]">{t('noCropsFound')}</p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredCrops.map((crop) => (
              <CropCard key={crop.id} crop={crop} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
