import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Heart, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { translateCategory, translateDistrict, translateStatus, translateUnit } from '../i18n/translations.ts';
import type { Crop } from '../types.ts';
import { isDisplayableImageUrl } from '../utils/validation.ts';
import { CategoryIconPlaceholder } from './CategoryIconPlaceholder.tsx';

interface CropCardProps {
  crop: Crop;
  onFavouriteChange?: (cropId: number, isFav: boolean) => void;
}

export const CropCard: React.FC<CropCardProps> = ({ crop, onFavouriteChange }) => {
  const { lang, t, user, apiFetch, navigate, notify } = useApp();
  const [imgError, setImgError] = useState(false);
  const [fav, setFav] = useState(Boolean(crop.is_favourite));
  const [toggling, setToggling] = useState(false);

  const handleToggleFav = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      notify(t('signInToSave'), 'error');
      navigate('login');
      return;
    }
    setToggling(true);
    try {
      const res = await apiFetch<{ is_favourite: boolean }>(`/api/favourites/${crop.id}`, {
        method: 'POST',
      });
      setFav(res.is_favourite);
      onFavouriteChange?.(crop.id, res.is_favourite);
      notify(res.is_favourite ? t('savedFavourite') : t('addToFavourites'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setToggling(false);
    }
  };

  const statusIcon =
    crop.status === 'AVAILABLE' ? (
      <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D32] shrink-0" />
    ) : crop.status === 'LOW_STOCK' ? (
      <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
    ) : (
      <XCircle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
    );

  const statusColor =
    crop.status === 'AVAILABLE'
      ? 'text-[#1B5E20]'
      : crop.status === 'LOW_STOCK'
      ? 'text-[#92400E]'
      : 'text-[#991B1B]';

  const primaryTitle = lang === 'kn' && crop.crop_name_kn ? crop.crop_name_kn : crop.crop_name;
  const secondaryTitle = lang === 'kn' ? crop.crop_name : crop.crop_name_kn;
  const showImage = !imgError && isDisplayableImageUrl(crop.image_url);

  return (
    <article className="bg-white rounded-2xl border border-[#E5DEC9] overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div>
        {/* 4:3 Image or Category Icon Placeholder */}
        <div className="relative aspect-[4/3] bg-[#EFECE3] overflow-hidden">
          {showImage ? (
            <img
              src={crop.image_url}
              alt={primaryTitle}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <CategoryIconPlaceholder
              category={crop.category}
              title={primaryTitle}
              subtitle={translateCategory(crop.category, lang)}
            />
          )}

          <button
            type="button"
            onClick={handleToggleFav}
            disabled={toggling}
            aria-label={fav ? t('savedFavourite') : t('addToFavourites')}
            className={`absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center shadow-sm border transition-colors cursor-pointer ${
              fav
                ? 'bg-[#2E7D32] border-[#2E7D32] text-white'
                : 'bg-white/95 border-[#E5DEC9] text-[#6D4C41] hover:text-[#2E7D32]'
            }`}
          >
            <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Content */}
        <div className="p-5">
          {/* Unboxed Metadata */}
          <p className="text-xs text-[#6D4C41] flex flex-wrap items-center gap-1.5">
            <span className="font-medium">{translateCategory(crop.category, lang)}</span>
            <span aria-hidden="true">·</span>
            <span>{translateDistrict(crop.district, lang)}</span>
            <span aria-hidden="true">·</span>
            <span>{crop.village}</span>
          </p>

          <h3 className="text-lg font-bold text-[#2A211B] mt-1.5 leading-snug">{primaryTitle}</h3>
          {secondaryTitle && <p className="text-xs text-[#7D6B62] mt-0.5">{secondaryTitle}</p>}

          {/* Price & Quantity Row */}
          <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-[#F0EAE0] pt-3">
            <div>
              <span className="text-xl font-bold text-[#2E7D32] font-mono tabular-nums">
                ₹{crop.price.toLocaleString('en-IN')}
              </span>
              <span className="text-xs text-[#6D4C41] ml-1">/ {translateUnit(crop.unit, lang)}</span>
            </div>
            <span className="text-sm font-medium text-[#4A3B34] font-mono tabular-nums">
              {crop.quantity} {translateUnit(crop.unit, lang)}
            </span>
          </div>

          {/* Status & Distance Row */}
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            <span className={`inline-flex items-center gap-1 font-semibold ${statusColor}`}>
              {statusIcon}
              {translateStatus(crop.status, lang)}
            </span>
            {crop.distance_km !== null && crop.distance_km !== undefined ? (
              <span className="inline-flex items-center gap-1 text-[#2E7D32] font-mono tabular-nums font-medium">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {crop.distance_km} {t('awayKm')}
              </span>
            ) : (
              <span className="text-[#7D6B62] font-mono tabular-nums">
                {t('harvestedOn')}: {crop.harvest_date}
              </span>
            )}
          </div>

          {/* Crisp APMC Fairness Benchmark Line */}
          {crop.apmc_modal_price !== null &&
            crop.apmc_modal_price !== undefined &&
            crop.apmc_diff_pct !== null &&
            crop.apmc_diff_pct !== undefined && (
              <p
                className={`mt-2 pt-2 border-t border-[#F7F3EA] text-xs font-medium font-mono tabular-nums ${
                  crop.apmc_diff_pct <= -5
                    ? 'text-[#1B5E20]'
                    : crop.apmc_diff_pct >= 5
                    ? 'text-[#6D4C41]'
                    : 'text-[#5A4A42]'
                }`}
              >
                {crop.apmc_diff_pct <= -5
                  ? `${Math.abs(crop.apmc_diff_pct)}% ${t('belowApmcAvg')} (₹${crop.apmc_modal_price})`
                  : crop.apmc_diff_pct >= 5
                  ? `+${crop.apmc_diff_pct}% ${t('aboveApmcAvg')} (₹${crop.apmc_modal_price})`
                  : `${t('matchesApmcAvg')} (₹${crop.apmc_modal_price})`}
              </p>
            )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="px-5 pb-5">
        <button
          type="button"
          onClick={() => navigate('crop-detail', { cropId: crop.id })}
          className="w-full py-2.5 px-4 rounded-xl bg-[#E8F5E9] text-[#1B5E20] font-semibold text-sm hover:bg-[#2E7D32] hover:text-white transition-colors min-h-[44px] cursor-pointer"
        >
          {t('viewDetails')}
        </button>
      </div>
    </article>
  );
};
