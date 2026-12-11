import React, { useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, CheckCircle2, Heart, Mail, MapPin, MessageCircle, Phone, Send, User as UserIcon } from 'lucide-react';
import { CategoryIconPlaceholder } from '../components/CategoryIconPlaceholder.tsx';
import { useApp } from '../context/AppContext.tsx';
import { translateCategory, translateDistrict, translateStatus, translateUnit } from '../i18n/translations.ts';
import type { Crop } from '../types.ts';
import { isDisplayableImageUrl, isValidIndianPhone, toWhatsAppDigits } from '../utils/validation.ts';
import { Error404Page } from './ErrorPages.tsx';

const TRACKED_APMC_CROPS = [
  { match: 'tomato', target: 'Tomato' },
  { match: 'potato', target: 'Potato' },
  { match: 'onion', target: 'Red Onion' },
  { match: 'byadagi', target: 'Byadagi Chilli' },
  { match: 'byadgi', target: 'Byadagi Chilli' },
  { match: 'chilli', target: 'Green Chilli' },
  { match: 'ragi', target: 'Finger Millet (Ragi)' },
  { match: 'rice', target: 'Sona Masoori Rice' },
  { match: 'sona masoori', target: 'Sona Masoori Rice' },
  { match: 'toor', target: 'Toor Dal' },
  { match: 'tur', target: 'Toor Dal' },
  { match: 'banana', target: 'Yelakki Banana' },
];

function findMatchingApmcCrop(cropName: string): string | null {
  const lower = cropName.toLowerCase();
  const hit = TRACKED_APMC_CROPS.find((item) => lower.includes(item.match));
  return hit ? hit.target : null;
}

export const CropDetailPage: React.FC = () => {
  const { lang, t, selectedCropId, user, apiFetch, navigate, notify } = useApp();
  const [crop, setCrop] = useState<Crop | null>(null);
  const [loading, setLoading] = useState(true);
  const [fav, setFav] = useState(false);
  const [imgError, setImgError] = useState(false);

  // Purchase Inquiry Form State
  const [buyerName, setBuyerName] = useState(user?.name || '');
  const [buyerPhone, setBuyerPhone] = useState(user?.phone || '');
  const [neededQty, setNeededQty] = useState('');
  const [message, setMessage] = useState('');
  const [inquiryErrors, setInquiryErrors] = useState<Record<string, string>>({});
  const [inquiryApiError, setInquiryApiError] = useState('');
  const [inquirySubmitting, setInquirySubmitting] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);

  useEffect(() => {
    if (user) {
      setBuyerName((prev) => prev || user.name);
      setBuyerPhone((prev) => prev || user.phone);
    }
  }, [user]);

  useEffect(() => {
    if (!selectedCropId) return;
    setLoading(true);
    setImgError(false);
    setInquirySent(false);
    apiFetch<{ crop: Crop }>(`/api/crops/${selectedCropId}`)
      .then((res) => {
        setCrop(res.crop);
        setFav(Boolean(res.crop.is_favourite));
      })
      .catch(() => setCrop(null))
      .finally(() => setLoading(false));
  }, [apiFetch, selectedCropId]);

  const handleToggleFav = async () => {
    if (!crop) return;
    if (!user) {
      notify(t('signInToSave'), 'error');
      navigate('login');
      return;
    }
    try {
      const res = await apiFetch<{ is_favourite: boolean }>(`/api/favourites/${crop.id}`, {
        method: 'POST',
      });
      setFav(res.is_favourite);
      notify(res.is_favourite ? t('savedFavourite') : t('addToFavourites'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crop) return;
    setInquiryApiError('');
    setInquirySent(false);

    const errs: Record<string, string> = {};
    if (buyerName.trim().length < 2) errs.buyer_name = t('valBuyerNameRequired');
    if (!isValidIndianPhone(buyerPhone)) errs.buyer_phone = t('valPhoneInvalid');
    const qtyNum = Number(neededQty);
    if (!neededQty || Number.isNaN(qtyNum) || qtyNum <= 0) errs.needed_quantity = t('valPositiveQty');

    setInquiryErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setInquirySubmitting(true);
    try {
      await apiFetch(`/api/crops/${crop.id}/inquiries`, {
        method: 'POST',
        body: JSON.stringify({
          buyer_name: buyerName.trim(),
          buyer_phone: buyerPhone.trim(),
          needed_quantity: qtyNum,
          message: message.trim(),
        }),
      });
      setInquirySent(true);
      setNeededQty('');
      setMessage('');
      notify(t('inquirySentSuccess'));
    } catch (err) {
      setInquiryApiError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setInquirySubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8">
        <div className="bg-white rounded-2xl border border-[#E5DEC9] h-96 animate-pulse" />
      </div>
    );
  }

  if (!crop) {
    return <Error404Page />;
  }

  const title = lang === 'kn' && crop.crop_name_kn ? crop.crop_name_kn : crop.crop_name;
  const subtitle = lang === 'kn' ? crop.crop_name : crop.crop_name_kn;
  const showImage = !imgError && isDisplayableImageUrl(crop.image_url);
  const waDigits = crop.farmer_phone ? toWhatsAppDigits(crop.farmer_phone) : '';
  const waText = encodeURIComponent(`${t('whatsappPresetMsg')} ${title} (${crop.village}, ${crop.district})`);
  const matchedApmc = findMatchingApmcCrop(crop.crop_name);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <button
        type="button"
        onClick={() => navigate('crops')}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#2E7D32] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        {t('backToCrops')}
      </button>

      <div className="bg-white rounded-3xl border border-[#E5DEC9] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-6 bg-[#EFECE3] min-h-[280px]">
          {showImage ? (
            <img
              src={crop.image_url}
              alt={title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <CategoryIconPlaceholder
              category={crop.category}
              title={title}
              subtitle={translateCategory(crop.category, lang)}
            />
          )}
        </div>

        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div>
            <p className="text-xs font-semibold text-[#6D4C41] flex flex-wrap items-center gap-2">
              <span>{translateCategory(crop.category, lang)}</span>
              <span aria-hidden="true">·</span>
              <span>{translateStatus(crop.status, lang)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {t('harvestedOn')}: {crop.harvest_date}
              </span>
            </p>

            <h1 className="text-3xl font-bold text-[#2A211B] mt-2">{title}</h1>
            {subtitle && <p className="text-sm text-[#7D6B62] mt-1">{subtitle}</p>}

            <div className="mt-6 grid grid-cols-2 gap-4 py-4 border-y border-[#F0EAE0]">
              <div>
                <p className="text-xs text-[#6D4C41]">{t('askingPrice')}</p>
                <p className="text-2xl font-bold text-[#2E7D32] font-mono tabular-nums mt-0.5">
                  ₹{crop.price.toLocaleString('en-IN')}{' '}
                  <span className="text-sm font-normal text-[#5A4A42]">/ {translateUnit(crop.unit, lang)}</span>
                </p>
                {crop.apmc_modal_price !== null &&
                  crop.apmc_modal_price !== undefined &&
                  crop.apmc_diff_pct !== null &&
                  crop.apmc_diff_pct !== undefined && (
                    <p
                      className={`text-xs font-mono tabular-nums font-medium mt-1 ${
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
              <div>
                <p className="text-xs text-[#6D4C41]">{t('availableQuantity')}</p>
                <p className="text-2xl font-bold text-[#2A211B] font-mono tabular-nums mt-0.5">
                  {crop.quantity} {translateUnit(crop.unit, lang)}
                </p>
              </div>
            </div>

            {crop.description && (
              <div className="mt-5">
                <p className="text-xs font-semibold text-[#6D4C41]">{t('cropDescription')}</p>
                <p className="text-sm text-[#4A3B34] mt-1 leading-relaxed">{crop.description}</p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#6D4C41]">{t('farmerLocation')}</p>
                <p className="text-sm font-medium text-[#2A211B] mt-1 inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#2E7D32]" />
                  {crop.village}, {translateDistrict(crop.district, lang)}, Karnataka
                </p>
              </div>
              {matchedApmc && (
                <button
                  type="button"
                  onClick={() => navigate('compare', { compareCrop: matchedApmc })}
                  className="px-4 py-2.5 rounded-xl bg-[#F3EFE4] border border-[#D7CEB8] text-[#2E7D32] font-semibold text-xs hover:bg-[#E8F5E9] hover:border-[#2E7D32] transition-colors inline-flex items-center gap-1.5 min-h-[40px] cursor-pointer"
                >
                  <BarChart3 className="w-4 h-4" />
                  {t('compareApmcBtn')}
                </button>
              )}
            </div>
          </div>

          {/* Direct Farmer Contact */}
          <div className="pt-5 border-t border-[#F0EAE0] space-y-4">
            <h2 className="text-sm font-bold text-[#2A211B]">{t('farmerContactTitle')}</h2>
            <div className="flex flex-wrap items-center gap-4 text-sm text-[#4A3B34]">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <UserIcon className="w-4 h-4 text-[#2E7D32]" />
                {crop.farmer_name}
              </span>
              {crop.farmer_phone && (
                <a
                  href={`tel:${crop.farmer_phone}`}
                  className="inline-flex items-center gap-1.5 text-[#2E7D32] font-mono tabular-nums font-semibold hover:underline"
                >
                  <Phone className="w-4 h-4" />
                  {crop.farmer_phone}
                </a>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              {crop.farmer_phone && (
                <a
                  href={`tel:${crop.farmer_phone}`}
                  className="flex-1 min-w-[140px] py-3 px-4 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm text-center inline-flex items-center justify-center gap-2 hover:bg-[#256628] min-h-[44px]"
                >
                  <Phone className="w-4 h-4" />
                  {t('callFarmer')}
                </a>
              )}
              {waDigits && (
                <a
                  href={`https://wa.me/${waDigits}?text=${waText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-3 px-4 rounded-xl bg-[#E8F5E9] border border-[#2E7D32]/30 text-[#1B5E20] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#C8E6C9] min-h-[44px]"
                >
                  <MessageCircle className="w-4 h-4" />
                  {t('whatsappFarmer')}
                </a>
              )}
              {crop.farmer_email && (
                <a
                  href={`mailto:${crop.farmer_email}?subject=${encodeURIComponent(crop.crop_name)}`}
                  className="py-3 px-4 rounded-xl border border-[#D7CEB8] text-[#2A211B] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FAF8F2] min-h-[44px]"
                >
                  <Mail className="w-4 h-4" />
                  {t('emailFarmer')}
                </a>
              )}
              <button
                type="button"
                onClick={handleToggleFav}
                className={`py-3 px-4 rounded-xl border font-semibold text-sm inline-flex items-center justify-center gap-2 min-h-[44px] cursor-pointer ${
                  fav
                    ? 'bg-[#E8F5E9] border-[#2E7D32] text-[#1B5E20]'
                    : 'border-[#D7CEB8] text-[#6D4C41] hover:bg-[#FAF8F2]'
                }`}
              >
                <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                {fav ? t('savedFavourite') : t('addToFavourites')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Purchase Inquiry Form */}
      <section className="bg-white rounded-3xl border border-[#E5DEC9] p-6 sm:p-8 shadow-xs">
        <div className="max-w-3xl">
          <h2 className="text-xl sm:text-2xl font-bold text-[#2A211B]">{t('inquiryFormTitle')}</h2>
          <p className="text-sm text-[#5A4A42] mt-1">{t('inquiryFormSubtitle')}</p>

          {inquirySent && (
            <div className="mt-4 p-4 rounded-xl bg-[#E8F5E9] border border-[#2E7D32]/30 text-sm text-[#1B5E20] font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              {t('inquirySentSuccess')}
            </div>
          )}

          {inquiryApiError && (
            <div className="mt-4 p-4 rounded-xl bg-[#FFF5F5] border border-[#DC2626]/30 text-sm text-[#991B1B] font-medium">
              {inquiryApiError}
            </div>
          )}

          <form onSubmit={handleInquirySubmit} noValidate className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('buyerNameLabel')} *</label>
              <input
                type="text"
                required
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[48px]"
              />
              {inquiryErrors.buyer_name && (
                <p className="mt-1 text-xs text-[#B91C1C] font-medium">{inquiryErrors.buyer_name}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('buyerPhoneLabel')} *</label>
              <input
                type="tel"
                required
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="+91 98450 00000"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[48px]"
              />
              {inquiryErrors.buyer_phone && (
                <p className="mt-1 text-xs text-[#B91C1C] font-medium">{inquiryErrors.buyer_phone}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">
                {t('neededQtyLabel')} ({translateUnit(crop.unit, lang)}) *
              </label>
              <input
                type="number"
                required
                min="0.5"
                step="0.5"
                value={neededQty}
                onChange={(e) => setNeededQty(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-mono tabular-nums min-h-[48px]"
              />
              {inquiryErrors.needed_quantity && (
                <p className="mt-1 text-xs text-[#B91C1C] font-medium">{inquiryErrors.needed_quantity}</p>
              )}
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('inquiryMessageLabel')}</label>
              <input
                type="text"
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('inquiryMessagePlaceholder')}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm min-h-[48px]"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={inquirySubmitting}
                className="px-7 py-3.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-base hover:bg-[#256628] transition-colors inline-flex items-center gap-2 min-h-[48px] cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {inquirySubmitting ? t('loadingText') : t('sendInquiryBtn')}
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
};
