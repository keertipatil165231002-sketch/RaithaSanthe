import React, { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ExternalLink,
  Info,
  Minus,
  Search,
  Sprout,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { LocationBanner } from '../components/LocationBanner.tsx';
import { useApp } from '../context/AppContext.tsx';
import { translateDistrict, translateMarketCropName, translateUnit } from '../i18n/translations.ts';
import type { FarmerPriceBenchmark, MarketPriceComparison, PriceRecommendation, PriceTrendPoint } from '../types.ts';

interface PriceCropOption {
  crop_name: string;
  category: string;
  unit: string;
}

interface FarmerCropOption {
  crop_name: string;
  crop_name_kn: string;
  category: string;
  unit: string;
}

interface MatchingFarmerListing {
  id: number;
  crop_name: string;
  crop_name_kn: string;
  price: number;
  unit: string;
  district: string;
  village: string;
  farmer_name: string;
}

export const ComparePricesPage: React.FC = () => {
  const { lang, t, location, apiFetch, navigate, searchPreset } = useApp();
  const [cropOptions, setCropOptions] = useState<PriceCropOption[]>([]);
  const [farmerCropOptions, setFarmerCropOptions] = useState<FarmerCropOption[]>([]);
  const [selectedCrop, setSelectedCrop] = useState(searchPreset.compareCrop || 'Tomato');
  const [cropInput, setCropInput] = useState(searchPreset.compareCrop || 'Tomato');
  const [resolvedCrop, setResolvedCrop] = useState(searchPreset.compareCrop || 'Tomato');
  const [comparisons, setComparisons] = useState<MarketPriceComparison[]>([]);
  const [trend, setTrend] = useState<PriceTrendPoint[]>([]);
  const [recommendation, setRecommendation] = useState<PriceRecommendation | null>(null);
  const [farmerBenchmark, setFarmerBenchmark] = useState<FarmerPriceBenchmark | null>(null);
  const [matchingFarmerCrops, setMatchingFarmerCrops] = useState<MatchingFarmerListing[]>([]);
  const [isSampleData, setIsSampleData] = useState(true);
  const [priceSource, setPriceSource] = useState<'sample' | 'agmarknet' | 'admin_updated'>('sample');
  const [loading, setLoading] = useState(true);

  const barCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const barChartRef = useRef<Chart | null>(null);

  const lineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lineChartRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (searchPreset.compareCrop) {
      setSelectedCrop(searchPreset.compareCrop);
      setCropInput(searchPreset.compareCrop);
    }
  }, [searchPreset.compareCrop]);

  useEffect(() => {
    apiFetch<{ crops: PriceCropOption[]; farmerCrops?: FarmerCropOption[] }>('/api/prices/crops')
      .then((res) => {
        setCropOptions(res.crops || []);
        setFarmerCropOptions(res.farmerCrops || []);
      })
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    if (!selectedCrop.trim()) return;
    setLoading(true);
    const params = new URLSearchParams({ crop: selectedCrop.trim() });
    if (location.lat !== null && location.lng !== null) {
      params.set('lat', String(location.lat));
      params.set('lng', String(location.lng));
    }

    apiFetch<{
      crop?: string;
      comparisons: MarketPriceComparison[];
      trend?: PriceTrendPoint[];
      recommendation?: PriceRecommendation | null;
      farmerBenchmark?: FarmerPriceBenchmark | null;
      matchingFarmerCrops?: MatchingFarmerListing[];
      isSampleData?: boolean;
      priceSource?: 'sample' | 'agmarknet' | 'admin_updated';
    }>(`/api/prices/compare?${params.toString()}`)
      .then((res) => {
        setResolvedCrop(res.crop || selectedCrop);
        setComparisons(res.comparisons || []);
        setTrend(res.trend || []);
        setRecommendation(res.recommendation ?? null);
        setFarmerBenchmark(res.farmerBenchmark ?? null);
        setMatchingFarmerCrops(res.matchingFarmerCrops || []);
        setIsSampleData(res.isSampleData !== false);
        setPriceSource(res.priceSource || 'sample');
      })
      .catch(() => {
        setComparisons([]);
        setTrend([]);
        setRecommendation(null);
        setFarmerBenchmark(null);
        setMatchingFarmerCrops([]);
      })
      .finally(() => setLoading(false));
  }, [apiFetch, selectedCrop, location.lat, location.lng]);

  const suggestionNames = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of cropOptions) {
      if (!seen.has(c.crop_name)) {
        seen.add(c.crop_name);
        list.push(c.crop_name);
      }
      const kn = translateMarketCropName(c.crop_name, 'kn');
      if (kn && kn !== c.crop_name && !seen.has(kn)) {
        seen.add(kn);
        list.push(kn);
      }
    }
    for (const fc of farmerCropOptions) {
      if (fc.crop_name && !seen.has(fc.crop_name)) {
        seen.add(fc.crop_name);
        list.push(fc.crop_name);
      }
      if (fc.crop_name_kn && !seen.has(fc.crop_name_kn)) {
        seen.add(fc.crop_name_kn);
        list.push(fc.crop_name_kn);
      }
    }
    return list;
  }, [cropOptions, farmerCropOptions]);

  // Market Bar Chart (cheapest market in green)
  useEffect(() => {
    if (!barCanvasRef.current) return;
    if (barChartRef.current) {
      barChartRef.current.destroy();
      barChartRef.current = null;
    }
    if (comparisons.length === 0) return;

    const labels = comparisons.map((c) =>
      lang === 'kn' && c.market_name_kn ? c.market_name_kn : c.market_name
    );
    const dataValues = comparisons.map((c) => c.modal_price);
    const bgColors = comparisons.map((c) => (c.is_cheapest ? '#2E7D32' : '#8D6E63'));

    barChartRef.current = new Chart(barCanvasRef.current, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: `${translateMarketCropName(resolvedCrop, lang)} (${t('modalPriceCol')})`,
            data: dataValues,
            backgroundColor: bgColors,
            borderRadius: 8,
            borderSkipped: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `₹${Number(ctx.raw).toLocaleString('en-IN')}`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: (val) => `₹${val}`,
            },
            grid: { color: '#F0EAE0' },
          },
          x: {
            grid: { display: false },
            ticks: { maxRotation: 30, minRotation: 0 },
          },
        },
      },
    });

    return () => {
      if (barChartRef.current) {
        barChartRef.current.destroy();
        barChartRef.current = null;
      }
    };
  }, [comparisons, lang, resolvedCrop, t]);

  // 7-Day Trend Line Chart
  useEffect(() => {
    if (!lineCanvasRef.current) return;
    if (lineChartRef.current) {
      lineChartRef.current.destroy();
      lineChartRef.current = null;
    }
    if (trend.length === 0) return;

    const labels = trend.map((pt) => pt.recorded_date.slice(5));
    const avgSeries = trend.map((pt) => Number(pt.avg_modal_price));

    lineChartRef.current = new Chart(lineCanvasRef.current, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: `${translateMarketCropName(resolvedCrop, lang)} (${t('trendChartTitle')})`,
            data: avgSeries,
            borderColor: '#2E7D32',
            backgroundColor: 'rgba(46, 125, 50, 0.14)',
            fill: true,
            tension: 0.28,
            pointRadius: 5,
            pointHoverRadius: 7,
            pointBackgroundColor: '#2E7D32',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `₹${Number(ctx.raw).toLocaleString('en-IN')}`,
            },
          },
        },
        scales: {
          y: {
            ticks: {
              callback: (val) => `₹${val}`,
            },
            grid: { color: '#F0EAE0' },
          },
          x: {
            grid: { display: false },
          },
        },
      },
    });

    return () => {
      if (lineChartRef.current) {
        lineChartRef.current.destroy();
        lineChartRef.current = null;
      }
    };
  }, [lang, trend, resolvedCrop, t]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cropInput.trim();
    if (!cleaned) return;
    setSelectedCrop(cleaned);
  };

  const handleQuickPick = (cropName: string) => {
    setCropInput(cropName);
    setSelectedCrop(cropName);
  };

  const cheapest = comparisons.find((c) => c.is_cheapest) || null;

  const renderSignalBadge = (rec: PriceRecommendation) => {
    if (rec.signal === 'GOOD_TO_SELL') {
      return {
        label: t('signalGoodToSell'),
        classes: 'bg-[#E8F5E9] border-[#2E7D32] text-[#1B5E20]',
        Icon: TrendingUp,
      };
    }
    if (rec.signal === 'WAIT') {
      return {
        label: t('signalWait'),
        classes: 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]',
        Icon: TrendingDown,
      };
    }
    return {
      label: t('signalNormal'),
      classes: 'bg-[#F3EFE4] border-[#6D4C41] text-[#4A3B34]',
      Icon: Minus,
    };
  };

  const badgeMeta = recommendation ? renderSignalBadge(recommendation) : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-[#2A211B]">{t('compareTitle')}</h1>
          <p className="text-base text-[#5A4A42] mt-1">{t('compareSubtitle')}</p>
        </div>
      </div>

      {/* Type Any Crop Search Bar + APMC Quick Picks */}
      <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5 space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#6D4C41] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              list="crop-compare-suggestions"
              value={cropInput}
              onChange={(e) => setCropInput(e.target.value)}
              placeholder={t('typeCropPlaceholder')}
              aria-label={t('selectCropLabel')}
              className="w-full pl-11 pr-10 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base font-semibold text-[#2A211B] focus:outline-none focus:border-[#2E7D32] min-h-[50px]"
            />
            {cropInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setCropInput('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#7D6B62] hover:text-[#2A211B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <datalist id="crop-compare-suggestions">
              {suggestionNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>
          <button
            type="submit"
            className="px-6 py-3 rounded-xl bg-[#2E7D32] text-white font-bold text-base hover:bg-[#256628] transition-colors inline-flex items-center justify-center gap-2 min-h-[50px] whitespace-nowrap cursor-pointer"
          >
            <Search className="w-4 h-4" />
            {t('compareSearchBtn')}
          </button>
        </form>

        {cropOptions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#6D4C41] mr-1">{t('quickPickCropLabel')}:</span>
            {cropOptions.map((opt) => {
              const active = resolvedCrop.toLowerCase() === opt.crop_name.toLowerCase() && comparisons.length > 0;
              return (
                <button
                  key={opt.crop_name}
                  type="button"
                  onClick={() => handleQuickPick(opt.crop_name)}
                  className={`px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors cursor-pointer min-h-[36px] ${
                    active
                      ? 'bg-[#2E7D32] border-[#2E7D32] text-white'
                      : 'bg-[#FAF8F2] border-[#D7CEB8] text-[#4A3B34] hover:border-[#2E7D32] hover:text-[#2E7D32]'
                  }`}
                >
                  {translateMarketCropName(opt.crop_name, lang)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {comparisons.length > 0 ? (
        isSampleData ? (
          <div className="bg-[#FFFBEB] border border-[#F59E0B]/40 rounded-2xl px-4 py-3 flex items-center gap-3 text-sm text-[#92400E]">
            <Info className="w-4 h-4 shrink-0 text-[#D97706]" />
            <span className="font-medium">{t('sampleDataNotice')}</span>
          </div>
        ) : (
          <div className="bg-[#E8F5E9] border border-[#A5D6A7] rounded-2xl px-4 py-3 flex items-center gap-3 text-sm text-[#1B5E20]">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#2E7D32]" />
            <span className="font-medium">
              {priceSource === 'agmarknet' ? t('liveApmcNotice') : t('adminUpdatedPriceNotice')}
              {recommendation?.latestDate ? ` (${recommendation.latestDate})` : ''}
            </span>
          </div>
        )
      ) : !loading && matchingFarmerCrops.length > 0 ? (
        <div className="bg-[#FAF8F2] border border-[#D7CEB8] rounded-2xl px-4 py-3 flex items-center gap-3 text-sm text-[#4A3B34]">
          <Info className="w-4 h-4 shrink-0 text-[#6D4C41]" />
          <span className="font-medium">{t('noApmcButFarmerFound')}</span>
        </div>
      ) : null}

      {farmerBenchmark && farmerBenchmark.count > 0 && (
        <div className="bg-white rounded-2xl border border-[#E5DEC9] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F5E9] text-[#2E7D32] flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#6D4C41]">
                {t('farmerAvgBannerTitle')} · {farmerBenchmark.count} {t('farmerListingsCountLabel')}
              </p>
              <p className="text-base sm:text-lg font-bold text-[#2A211B] font-mono tabular-nums mt-0.5">
                ₹{farmerBenchmark.avgPrice.toLocaleString('en-IN')} / {translateUnit(farmerBenchmark.unit, lang)}{' '}
                <span className="text-xs font-sans font-normal text-[#5A4A42]">
                  ({t('farmerRangeLabel')}: ₹{farmerBenchmark.minPrice.toLocaleString('en-IN')} – ₹
                  {farmerBenchmark.maxPrice.toLocaleString('en-IN')})
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('crops', { search: selectedCrop })}
            className="px-4 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-semibold text-[#2E7D32] hover:bg-[#E8F5E9] inline-flex items-center justify-center gap-1.5 min-h-[42px] whitespace-nowrap cursor-pointer"
          >
            {t('browseMatchingCropsBtn')}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <LocationBanner />

      {/* Direct Farmer Listings Matching Search (shown prominently when no APMC rows exist or alongside) */}
      {matchingFarmerCrops.length > 0 && comparisons.length === 0 && !loading && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#2A211B]">{t('matchingFarmerListingsTitle')}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {matchingFarmerCrops.map((item) => {
              const title = lang === 'kn' && item.crop_name_kn ? item.crop_name_kn : item.crop_name;
              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#E5DEC9] p-5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#6D4C41]">
                      {translateDistrict(item.district, lang)} · {item.village}
                    </p>
                    <h3 className="text-lg font-bold text-[#2A211B] mt-1">{title}</h3>
                    <p className="text-xs text-[#5A4A42] mt-0.5">{item.farmer_name}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-[#F0EAE0]">
                    <span className="text-lg font-bold text-[#2E7D32] font-mono tabular-nums">
                      ₹{item.price.toLocaleString('en-IN')} / {translateUnit(item.unit, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('crop-detail', { cropId: item.id })}
                      className="text-sm font-semibold text-[#2E7D32] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      {t('viewDetails')}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Cheapest Highlight + Best Time to Sell */}
      {(loading || comparisons.length > 0 || matchingFarmerCrops.length === 0) && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            <div className="bg-[#E8F5E9] rounded-2xl border border-[#A5D6A7] p-5 flex flex-col justify-between gap-2">
              {cheapest ? (
                <>
                  <div>
                    <p className="text-xs font-bold text-[#1B5E20] inline-flex items-center gap-1.5">
                      <Award className="w-4 h-4" />
                      {t('cheapestMarketBanner')}
                    </p>
                    <h2 className="text-xl font-bold text-[#1B5E20] mt-1">
                      {lang === 'kn' && cheapest.market_name_kn ? cheapest.market_name_kn : cheapest.market_name}
                    </h2>
                    <p className="text-sm text-[#2E7D32] mt-0.5">
                      {translateDistrict(cheapest.district, lang)}
                      {cheapest.distance_km !== null ? ` · ${cheapest.distance_km} ${t('awayKm')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-baseline justify-between pt-2 border-t border-[#2E7D32]/20">
                    <p className="text-xs text-[#2E7D32]">
                      {t('modalPriceCol')} / {translateUnit(cheapest.unit, lang)}
                    </p>
                    <p className="text-2xl font-bold text-[#1B5E20] font-mono tabular-nums">
                      ₹{cheapest.modal_price.toLocaleString('en-IN')}
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-sm text-[#1B5E20]">{t('noPricesForCrop')}</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5 flex flex-col justify-between gap-3">
              {recommendation && badgeMeta ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#6D4C41]">{t('bestTimeToSellLabel')}</p>
                      <div
                        className={`mt-2 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-bold ${badgeMeta.classes}`}
                      >
                        <badgeMeta.Icon className="w-4 h-4 shrink-0" />
                        <span>{badgeMeta.label}</span>
                      </div>
                    </div>
                    <span className="text-sm font-mono tabular-nums font-bold text-[#2A211B]">
                      {recommendation.diffPct > 0 ? `+${recommendation.diffPct}%` : `${recommendation.diffPct}%`}
                      <span className="block text-[11px] font-sans font-normal text-[#7D6B62]">
                        {t('signalVs7DayAvg')}
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F0EAE0] text-xs">
                    <div>
                      <span className="text-[#7D6B62] block">{t('todayAvgLabel')}</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-[#2A211B]">
                        ₹{recommendation.todayAvg.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#7D6B62] block">{t('sevenDayAvgLabel')}</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-[#6D4C41]">
                        ₹{recommendation.sevenDayAvg.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-sm text-[#5A4A42]">{t('noPricesForCrop')}</p>
              )}
            </div>
          </div>

          {/* Charts Grid: Market Bar Chart + 7-Day Trend Line Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-6">
              <h2 className="text-lg font-bold text-[#2A211B] mb-4">{t('priceChartTitle')}</h2>
              {loading ? (
                <div className="h-72 bg-[#FAF8F2] rounded-xl animate-pulse" />
              ) : comparisons.length === 0 ? (
                <p className="text-sm text-[#5A4A42] py-12 text-center">{t('noPricesForCrop')}</p>
              ) : (
                <div className="h-72 sm:h-80 w-full">
                  <canvas ref={barCanvasRef} />
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-6">
              <h2 className="text-lg font-bold text-[#2A211B] mb-4">{t('trendChartTitle')}</h2>
              {loading ? (
                <div className="h-72 bg-[#FAF8F2] rounded-xl animate-pulse" />
              ) : trend.length === 0 ? (
                <p className="text-sm text-[#5A4A42] py-12 text-center">{t('noPricesForCrop')}</p>
              ) : (
                <div className="h-72 sm:h-80 w-full">
                  <canvas ref={lineCanvasRef} />
                </div>
              )}
            </div>
          </div>

          {/* Comparison Table */}
          {comparisons.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#E5DEC9] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F3EFE4] border-b border-[#E5DEC9] text-xs font-semibold text-[#5A4A42]">
                      <th className="py-3.5 px-4">{t('marketCol')}</th>
                      <th className="py-3.5 px-4">{t('districtCol')}</th>
                      <th className="py-3.5 px-4 text-right">{t('minPriceCol')}</th>
                      <th className="py-3.5 px-4 text-right">{t('modalPriceCol')}</th>
                      <th className="py-3.5 px-4 text-right">{t('maxPriceCol')}</th>
                      {location.lat !== null && <th className="py-3.5 px-4 text-right">{t('distanceCol')}</th>}
                      <th className="py-3.5 px-4">{t('dateCol')}</th>
                      <th className="py-3.5 px-4 text-right">{t('actionCol')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EAE0] text-sm">
                    {comparisons.map((row) => (
                      <tr key={row.id} className={row.is_cheapest ? 'bg-[#E8F5E9]/70 font-semibold' : 'hover:bg-[#FAF8F2]'}>
                        <td className="py-3.5 px-4 text-[#2A211B]">
                          <div>{lang === 'kn' && row.market_name_kn ? row.market_name_kn : row.market_name}</div>
                          {row.is_cheapest && (
                            <span className="text-xs font-bold text-[#1B5E20] inline-flex items-center gap-1 mt-0.5">
                              <Award className="w-3.5 h-3.5" /> {t('cheapestTag')}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[#5A4A42]">{translateDistrict(row.district, lang)}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#5A4A42]">
                          ₹{row.min_price.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#2E7D32] font-bold">
                          ₹{row.modal_price.toLocaleString('en-IN')} / {translateUnit(row.unit, lang)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#5A4A42]">
                          ₹{row.max_price.toLocaleString('en-IN')}
                        </td>
                        {location.lat !== null && (
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#2E7D32]">
                            {row.distance_km !== null ? `${row.distance_km} km` : '—'}
                          </td>
                        )}
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#7D6B62]">{row.recorded_date}</td>
                        <td className="py-3.5 px-4 text-right">
                          <a
                            href={row.maps_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E7D32] hover:underline whitespace-nowrap"
                          >
                            {t('openInMaps')} <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
