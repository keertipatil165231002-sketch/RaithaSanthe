import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Calendar, Clock, ExternalLink, MapPin, Phone, Search, X } from 'lucide-react';
import { LocationBanner } from '../components/LocationBanner.tsx';
import { useApp } from '../context/AppContext.tsx';
import { translateDistrict, translateMarketCropName, translateUnit } from '../i18n/translations.ts';
import type { Market } from '../types.ts';

interface MarketCommodityRate {
  crop_name: string;
  category: string;
  min_price: number;
  modal_price: number;
  max_price: number;
  unit: string;
  recorded_date: string;
}

export const MarketsPage: React.FC = () => {
  const { lang, t, districts, location, apiFetch, navigate, notify } = useApp();
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('ALL');
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMarket, setSelectedMarket] = useState<Market | null>(null);
  const [marketPrices, setMarketPrices] = useState<MarketCommodityRate[]>([]);
  const [loadingPrices, setLoadingPrices] = useState(false);

  const loadMarkets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (district !== 'ALL') params.set('district', district);
      if (location.lat !== null && location.lng !== null) {
        params.set('lat', String(location.lat));
        params.set('lng', String(location.lng));
        params.set('sort', 'distance');
      }
      const res = await apiFetch<{ markets: Market[] }>(`/api/markets?${params.toString()}`);
      setMarkets(res.markets);
    } catch {
      setMarkets([]);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, search, district, location.lat, location.lng]);

  useEffect(() => {
    loadMarkets();
  }, [loadMarkets]);

  const handleViewMarketPrices = async (market: Market) => {
    setSelectedMarket(market);
    setMarketPrices([]);
    setLoadingPrices(true);
    try {
      const res = await apiFetch<{ prices: MarketCommodityRate[] }>(`/api/markets/${market.id}/prices`);
      setMarketPrices(res.prices || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setLoadingPrices(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl border border-[#E5DEC9] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <h1 className="text-3xl font-bold text-[#2A211B]">{t('marketsTitle')}</h1>
          <p className="text-base text-[#5A4A42] mt-2">{t('marketsSubtitle')}</p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7D6B62] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchMarketsPlaceholder')}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[44px]"
              />
            </div>
            <select
              aria-label={t('filterDistrictLabel')}
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[44px]"
            >
              <option value="ALL">{t('allDistricts')}</option>
              {districts.map((d) => (
                <option key={d.name} value={d.name}>
                  {translateDistrict(d.name, lang)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="lg:col-span-5 min-h-[200px] bg-[#EFECE3]">
          <img
            src="/src/assets/images/market_apmc_karnataka_1796297698862.jpg"
            alt="Karnataka APMC market yard"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <LocationBanner />

      {/* Markets Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-[#E5DEC9] h-64 animate-pulse" />
          ))}
        </div>
      ) : markets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5DEC9] p-12 text-center">
          <p className="text-lg font-semibold text-[#2A211B]">{t('noMarketsFound')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {markets.map((m) => (
            <article
              key={m.id}
              className="bg-white rounded-2xl border border-[#E5DEC9] p-6 flex flex-col justify-between space-y-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-[#6D4C41]">
                    {translateDistrict(m.district, lang)}
                  </p>
                  {m.distance_km !== null && m.distance_km !== undefined && (
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#2E7D32]">
                      {m.distance_km} {t('awayKm')}
                    </span>
                  )}
                </div>

                <h2 className="text-xl font-bold text-[#2A211B] mt-1">
                  {lang === 'kn' && m.name_kn ? m.name_kn : m.name}
                </h2>
                {m.name_kn && (
                  <p className="text-xs text-[#7D6B62] mt-0.5">{lang === 'kn' ? m.name : m.name_kn}</p>
                )}

                <p className="text-sm text-[#4A3B34] mt-3 inline-flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#2E7D32] shrink-0 mt-0.5" />
                  <span>{m.address}</span>
                </p>

                <div className="mt-4 pt-4 border-t border-[#F0EAE0] space-y-2 text-sm text-[#4A3B34]">
                  <p className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#6D4C41] shrink-0" />
                    <span>
                      <strong>{t('marketDaysLabel')}:</strong> {m.market_days}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#6D4C41] shrink-0" />
                    <span>
                      <strong>{t('marketHoursLabel')}:</strong> {m.hours}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#2E7D32] shrink-0" />
                    <a href={`tel:${m.phone}`} className="font-mono tabular-nums text-[#2E7D32] font-semibold hover:underline">
                      {m.phone}
                    </a>
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => handleViewMarketPrices(m)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#E8F5E9] border border-[#2E7D32]/30 text-[#1B5E20] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#C8E6C9] transition-colors min-h-[44px] cursor-pointer"
                >
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  {t('viewMarketPricesBtn')}
                </button>
                <a
                  href={m.maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-4 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm text-center inline-flex items-center justify-center gap-2 hover:bg-[#256628] transition-colors min-h-[44px]"
                >
                  {t('directionsBtn')}
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Market Today's Prices Lookup Modal */}
      {selectedMarket && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E5DEC9] max-w-3xl w-full max-h-[85vh] flex flex-col shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5DEC9] flex items-start justify-between gap-4 bg-[#FAF8F2]">
              <div>
                <p className="text-xs font-semibold text-[#6D4C41]">
                  {translateDistrict(selectedMarket.district, lang)} · {t('marketPricesModalTitle')}
                </p>
                <h3 className="text-xl font-bold text-[#2A211B] mt-0.5">
                  {lang === 'kn' && selectedMarket.name_kn ? selectedMarket.name_kn : selectedMarket.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t('closeBtn')}
                onClick={() => setSelectedMarket(null)}
                className="p-2 rounded-xl text-[#5A4A42] hover:bg-[#EFECE3] min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {loadingPrices ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-12 bg-[#FAF8F2] rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : marketPrices.length === 0 ? (
                <p className="text-sm text-[#5A4A42] text-center py-8">{t('noMarketRatesFound')}</p>
              ) : (
                <div className="overflow-x-auto border border-[#E5DEC9] rounded-xl">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F3EFE4] border-b border-[#E5DEC9] text-xs font-semibold text-[#5A4A42]">
                      <tr>
                        <th className="py-3 px-4">{t('cropNameLabel')}</th>
                        <th className="py-3 px-4 text-right">{t('minPriceCol')}</th>
                        <th className="py-3 px-4 text-right">{t('modalPriceCol')}</th>
                        <th className="py-3 px-4 text-right">{t('maxPriceCol')}</th>
                        <th className="py-3 px-4">{t('dateCol')}</th>
                        <th className="py-3 px-4 text-right">{t('navCompare')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EAE0]">
                      {marketPrices.map((p) => (
                        <tr key={`${p.crop_name}-${p.recorded_date}`} className="hover:bg-[#FAF8F2]">
                          <td className="py-3 px-4 font-semibold text-[#2A211B]">
                            {translateMarketCropName(p.crop_name, lang)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5A4A42]">
                            ₹{p.min_price}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#2E7D32]">
                            ₹{p.modal_price} / {translateUnit(p.unit, lang)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5A4A42]">
                            ₹{p.max_price}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#6D4C41]">
                            {p.recorded_date}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMarket(null);
                                navigate('compare', { compareCrop: p.crop_name });
                              }}
                              className="text-xs font-semibold text-[#2E7D32] hover:underline cursor-pointer"
                            >
                              {t('compareFullChartBtn')}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#E5DEC9] bg-[#FAF8F2] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedMarket(null)}
                className="px-5 py-2.5 rounded-xl border border-[#D7CEB8] text-sm font-semibold text-[#5A4A42] hover:bg-white min-h-[44px] cursor-pointer"
              >
                {t('closeBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
