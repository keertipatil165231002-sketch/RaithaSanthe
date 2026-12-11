import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { CropCard } from '../components/CropCard.tsx';
import { LocationBanner } from '../components/LocationBanner.tsx';
import { useApp } from '../context/AppContext.tsx';
import { translateCategory, translateDistrict } from '../i18n/translations.ts';
import type { Crop, CropCategory } from '../types.ts';

const CATEGORIES: CropCategory[] = [
  'Vegetables',
  'Fruits',
  'Grains & Millets',
  'Pulses',
  'Spices & Coffee',
  'Oilseeds',
];

export const CropsPage: React.FC = () => {
  const { lang, t, districts, searchPreset, location, apiFetch } = useApp();

  const [search, setSearch] = useState(searchPreset.search || '');
  const [category, setCategory] = useState(searchPreset.category || 'ALL');
  const [district, setDistrict] = useState(searchPreset.district || 'ALL');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState(location.lat !== null ? 'distance' : 'newest');
  const [page, setPage] = useState(1);

  const [crops, setCrops] = useState<Crop[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSearch(searchPreset.search || '');
    setCategory(searchPreset.category || 'ALL');
    setDistrict(searchPreset.district || 'ALL');
    setPage(1);
  }, [searchPreset]);

  const fetchCrops = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (category !== 'ALL') params.set('category', category);
      if (district !== 'ALL') params.set('district', district);
      if (maxPrice && Number(maxPrice) > 0) params.set('maxPrice', maxPrice);
      params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', '9');
      if (location.lat !== null && location.lng !== null) {
        params.set('lat', String(location.lat));
        params.set('lng', String(location.lng));
      }

      const data = await apiFetch<{ items: Crop[]; total: number; page: number; totalPages: number }>(
        `/api/crops?${params.toString()}`
      );
      setCrops(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch {
      setCrops([]);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, search, category, district, maxPrice, sort, page, location.lat, location.lng]);

  useEffect(() => {
    fetchCrops();
  }, [fetchCrops]);

  const handleReset = () => {
    setSearch('');
    setCategory('ALL');
    setDistrict('ALL');
    setMaxPrice('');
    setSort(location.lat !== null ? 'distance' : 'newest');
    setPage(1);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-[#2A211B]">{t('cropsPageTitle')}</h1>
        <p className="text-base text-[#5A4A42] mt-1">{t('cropsPageSubtitle')}</p>
      </div>

      <LocationBanner
        onLocationUpdated={() => {
          setSort('distance');
          setPage(1);
        }}
      />

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-[#5A4A42] mb-1.5">{t('filterSearchLabel')}</label>
          <div className="relative">
            <Search className="w-4 h-4 text-[#7D6B62] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('searchCropPlaceholder')}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[44px]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A4A42] mb-1.5">{t('filterCategoryLabel')}</label>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[44px]"
          >
            <option value="ALL">{t('allCategories')}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {translateCategory(c, lang)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A4A42] mb-1.5">{t('filterDistrictLabel')}</label>
          <select
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[44px]"
          >
            <option value="ALL">{t('allDistricts')}</option>
            {districts.map((d) => (
              <option key={d.name} value={d.name}>
                {translateDistrict(d.name, lang)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A4A42] mb-1.5">{t('filterMaxPriceLabel')}</label>
          <input
            type="number"
            min="1"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. 150"
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-mono tabular-nums min-h-[44px]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A4A42] mb-1.5">{t('filterSortLabel')}</label>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[44px]"
          >
            <option value="newest">{t('sortNewest')}</option>
            <option value="price_asc">{t('sortPriceLow')}</option>
            <option value="price_desc">{t('sortPriceHigh')}</option>
            {location.lat !== null && <option value="distance">{t('sortDistance')}</option>}
          </select>
        </div>
      </div>

      {/* Results Count + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#5A4A42]">
        <p className="font-mono tabular-nums">
          {t('showingResults')} {crops.length} {t('ofResults')} {total} {t('listingsUnit')}
        </p>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[#6D4C41] hover:bg-[#EFECE3] font-medium cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {t('resetFilters')}
        </button>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-[#E5DEC9] h-96 animate-pulse" />
          ))}
        </div>
      ) : crops.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5DEC9] p-12 text-center">
          <h3 className="text-xl font-bold text-[#2A211B]">{t('noCropsFound')}</h3>
          <p className="text-sm text-[#5A4A42] mt-2">{t('tryResetting')}</p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm cursor-pointer"
          >
            {t('resetFilters')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {crops.map((crop) => (
            <CropCard key={crop.id} crop={crop} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 py-2 rounded-xl border border-[#D7CEB8] bg-white text-sm font-semibold disabled:opacity-40 cursor-pointer min-h-[44px]"
          >
            {t('previousPage')}
          </button>
          {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pNum) => (
            <button
              key={pNum}
              type="button"
              onClick={() => setPage(pNum)}
              className={`w-11 h-11 rounded-xl text-sm font-mono tabular-nums font-semibold cursor-pointer ${
                pNum === page
                  ? 'bg-[#2E7D32] text-white'
                  : 'bg-white border border-[#D7CEB8] text-[#2A211B] hover:bg-[#E8F5E9]'
              }`}
            >
              {pNum}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-4 py-2 rounded-xl border border-[#D7CEB8] bg-white text-sm font-semibold disabled:opacity-40 cursor-pointer min-h-[44px]"
          >
            {t('nextPage')}
          </button>
        </div>
      )}
    </div>
  );
};
