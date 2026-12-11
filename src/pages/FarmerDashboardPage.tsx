import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Edit3, Inbox, MessageCircle, Phone, Plus, Trash2, X } from 'lucide-react';
import { CategoryIconPlaceholder } from '../components/CategoryIconPlaceholder.tsx';
import { useApp } from '../context/AppContext.tsx';
import {
  translateCategory,
  translateDistrict,
  translateInquiryStatus,
  translateStatus,
  translateUnit,
} from '../i18n/translations.ts';
import type { Crop, CropCategory, CropStatus, CropUnit, Inquiry, InquiryStatus } from '../types.ts';
import {
  compressImageToJpegBase64,
  isDisplayableImageUrl,
  isValidHttpImageUrl,
  toWhatsAppDigits,
} from '../utils/validation.ts';
import { Error403Page } from './ErrorPages.tsx';

const CATEGORIES: CropCategory[] = [
  'Vegetables',
  'Fruits',
  'Grains & Millets',
  'Pulses',
  'Spices & Coffee',
  'Oilseeds',
];
const UNITS: CropUnit[] = ['kg', 'quintal', 'dozen', 'bundle', 'crate'];
const STATUSES: CropStatus[] = ['AVAILABLE', 'LOW_STOCK', 'SOLD_OUT'];
const INQUIRY_STATUSES: InquiryStatus[] = ['New', 'Contacted', 'Closed'];

export const FarmerDashboardPage: React.FC = () => {
  const { lang, t, user, authLoading, districts, apiFetch, refreshInquiryCount, navigate, notify } = useApp();
  const [activeTab, setActiveTab] = useState<'listings' | 'inquiries'>('listings');
  const [crops, setCrops] = useState<Crop[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [inquiriesLoading, setInquiriesLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Crop | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [cropName, setCropName] = useState('');
  const [cropNameKn, setCropNameKn] = useState('');
  const [category, setCategory] = useState<CropCategory>('Vegetables');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<CropUnit>('kg');
  const [price, setPrice] = useState('');
  const [district, setDistrict] = useState(user?.district || 'Mandya');
  const [village, setVillage] = useState(user?.village || '');
  const [harvestDate, setHarvestDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<CropStatus>('AVAILABLE');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadMyCrops = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ items: Crop[] }>(`/api/crops?farmerId=${user.id}&limit=100`);
      setCrops(res.items);
    } catch {
      setCrops([]);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, user]);

  const loadInquiries = useCallback(async () => {
    if (!user || (user.role !== 'FARMER' && user.role !== 'ADMIN')) return;
    setInquiriesLoading(true);
    try {
      const res = await apiFetch<{ inquiries: Inquiry[] }>('/api/farmer/inquiries');
      setInquiries(res.inquiries);
    } catch {
      setInquiries([]);
    } finally {
      setInquiriesLoading(false);
    }
  }, [apiFetch, user]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('login', { replace: true });
      return;
    }
    if (user && (user.role === 'FARMER' || user.role === 'ADMIN')) {
      loadMyCrops();
      loadInquiries();
    }
  }, [authLoading, loadInquiries, loadMyCrops, navigate, user]);

  if (authLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8">
        <div className="bg-white rounded-3xl border border-[#E5DEC9] h-52 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (user.role !== 'FARMER' && user.role !== 'ADMIN') {
    return <Error403Page />;
  }

  const openAddForm = () => {
    setEditingId(null);
    setCropName('');
    setCropNameKn('');
    setCategory('Vegetables');
    setQuantity('');
    setUnit('kg');
    setPrice('');
    setDistrict(user.district || 'Mandya');
    setVillage(user.village || '');
    setHarvestDate(new Date().toISOString().slice(0, 10));
    setStatus('AVAILABLE');
    setImageUrl('');
    setDescription('');
    setFieldErrors({});
    setShowForm(true);
  };

  const openEditForm = (crop: Crop) => {
    setEditingId(crop.id);
    setCropName(crop.crop_name);
    setCropNameKn(crop.crop_name_kn || '');
    setCategory(crop.category);
    setQuantity(String(crop.quantity));
    setUnit(crop.unit);
    setPrice(String(crop.price));
    setDistrict(crop.district);
    setVillage(crop.village);
    setHarvestDate(crop.harvest_date);
    setStatus(crop.status);
    setImageUrl(crop.image_url || '');
    setDescription(crop.description || '');
    setFieldErrors({});
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.image_url;
      return next;
    });
    setUploadingPhoto(true);
    try {
      const base64 = await compressImageToJpegBase64(file);
      const res = await apiFetch<{ url: string }>('/api/media', {
        method: 'POST',
        body: JSON.stringify({ base64 }),
      });
      setImageUrl(res.url);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (cropName.trim().length < 2) errs.crop_name = t('valCropNameRequired');
    const numQty = Number(quantity);
    if (!quantity || Number.isNaN(numQty) || numQty <= 0) errs.quantity = t('valPositiveQty');
    const numPrice = Number(price);
    if (!price || Number.isNaN(numPrice) || numPrice <= 0) errs.price = t('valPositivePrice');
    if (!district) errs.district = t('valDistrictRequired');
    if (village.trim().length < 2) errs.village = t('valVillageRequired');
    if (!isValidHttpImageUrl(imageUrl)) errs.image_url = t('valImageUrlInvalid');

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        crop_name: cropName.trim(),
        crop_name_kn: cropNameKn.trim(),
        category,
        quantity: numQty,
        unit,
        price: numPrice,
        district,
        village: village.trim(),
        harvest_date: harvestDate,
        status,
        image_url: imageUrl.trim(),
        description: description.trim(),
      };
      if (editingId) {
        await apiFetch(`/api/crops/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify(t('updateListingBtn'));
      } else {
        await apiFetch('/api/crops', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify(t('saveListingBtn'));
      }
      setShowForm(false);
      await loadMyCrops();
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (crop: Crop) => {
    const nextStatus: CropStatus = crop.status === 'AVAILABLE' ? 'SOLD_OUT' : 'AVAILABLE';
    try {
      await apiFetch(`/api/crops/${crop.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadMyCrops();
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/crops/${deleteTarget.id}`, { method: 'DELETE' });
      setCrops((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setInquiries((prev) => prev.filter((inq) => inq.crop_id !== deleteTarget.id));
      setDeleteTarget(null);
      await refreshInquiryCount();
      notify(t('deleteBtn'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleInquiryStatusChange = async (inquiryId: number, nextStatus: InquiryStatus) => {
    try {
      const res = await apiFetch<{ inquiry: Inquiry }>(`/api/farmer/inquiries/${inquiryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setInquiries((prev) => prev.map((item) => (item.id === inquiryId ? res.inquiry : item)));
      await refreshInquiryCount();
      notify(t('inquiryUpdatedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  const inquiryBadgeClass = (s: InquiryStatus) => {
    if (s === 'New') return 'bg-[#E8F5E9] text-[#1B5E20] border-[#A5D6A7]';
    if (s === 'Contacted') return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]';
    return 'bg-[#F3EFE4] text-[#5A4A42] border-[#D7CEB8]';
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
      {/* Header + Big Add Button */}
      <div className="bg-white rounded-3xl border border-[#E5DEC9] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#6D4C41]">
            {user.name} · {translateDistrict(user.district, lang)}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#2A211B] mt-1">{t('farmerDashTitle')}</h1>
          <p className="text-sm sm:text-base text-[#5A4A42] mt-1">{t('farmerDashSubtitle')}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('listings');
            openAddForm();
          }}
          className="px-6 py-4 rounded-2xl bg-[#2E7D32] text-white font-bold text-base hover:bg-[#256628] transition-colors inline-flex items-center justify-center gap-2 min-h-[52px] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
        >
          <Plus className="w-5 h-5" />
          {t('addNewCropBtn').replace(/^\+\s*/, '')}
        </button>
      </div>

      {/* Section Switcher Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 bg-[#EFECE3] rounded-2xl border border-[#E0D8C3]">
        <button
          type="button"
          onClick={() => setActiveTab('listings')}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] ${
            activeTab === 'listings' ? 'bg-[#2E7D32] text-white shadow-xs' : 'text-[#5A4A42] hover:text-[#2A211B]'
          }`}
        >
          {t('myListingsTab')} ({crops.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('inquiries')}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] inline-flex items-center gap-2 ${
            activeTab === 'inquiries' ? 'bg-[#2E7D32] text-white shadow-xs' : 'text-[#5A4A42] hover:text-[#2A211B]'
          }`}
        >
          <span>{t('buyerInquiriesTab')} ({inquiries.length})</span>
          {inquiries.filter((i) => i.status === 'New').length > 0 && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-xs font-mono leading-none tabular-nums ${
                activeTab === 'inquiries' ? 'bg-white text-[#B91C1C]' : 'bg-[#B91C1C] text-white'
              }`}
            >
              {inquiries.filter((i) => i.status === 'New').length} {t('statusNew')}
            </span>
          )}
        </button>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          noValidate
          className="bg-white rounded-3xl border-2 border-[#2E7D32]/40 p-6 sm:p-8 space-y-5"
        >
          <h2 className="text-xl font-bold text-[#2A211B]">
            {editingId ? t('editCropTitle') : t('addCropTitle')}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('cropNameLabel')} *</label>
              <input
                type="text"
                required
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                placeholder="e.g. Nati Tomato"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              />
              {fieldErrors.crop_name && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.crop_name}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('cropNameKnLabel')}</label>
              <input
                type="text"
                value={cropNameKn}
                onChange={(e) => setCropNameKn(e.target.value)}
                placeholder="ಉದಾ: ನಾಟಿ ಟೊಮೆಟೊ"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('categoryLabel')} *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CropCategory)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {translateCategory(c, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('quantityLabel')} *</label>
              <input
                type="number"
                required
                min="0.5"
                step="0.5"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base font-mono tabular-nums min-h-[48px]"
              />
              {fieldErrors.quantity && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.quantity}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('unitLabel')} *</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as CropUnit)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {translateUnit(u, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('priceLabel')} *</label>
              <input
                type="number"
                required
                min="0.5"
                step="0.5"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base font-mono tabular-nums min-h-[48px]"
              />
              {fieldErrors.price && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.price}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('districtLabel')} *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              >
                {districts.map((d) => (
                  <option key={d.name} value={d.name}>
                    {translateDistrict(d.name, lang)}
                  </option>
                ))}
              </select>
              {fieldErrors.district && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.district}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('villageLabel')} *</label>
              <input
                type="text"
                required
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              />
              {fieldErrors.village && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.village}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('harvestDateLabel')} *</label>
              <input
                type="date"
                required
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base font-mono min-h-[48px]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('statusLabel')}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CropStatus)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {translateStatus(s, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('imageUrlLabel')}</label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder={t('imageUrlPlaceholder')}
                  className="flex-1 px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-3 rounded-xl bg-[#EFECE3] border border-[#D7CEB8] text-[#2A211B] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E5DEC9] min-h-[48px] whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-4 h-4 text-[#2E7D32]" />
                  {uploadingPhoto ? t('uploadingPhoto') : t('uploadPhotoBtn')}
                </button>
              </div>
              {isDisplayableImageUrl(imageUrl) && (
                <div className="mt-2.5 inline-flex items-center gap-3 bg-[#FAF8F2] border border-[#E5DEC9] rounded-xl p-2 pr-3">
                  <img
                    src={imageUrl}
                    alt={cropName || 'Crop preview'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-cover bg-[#EFECE3]"
                  />
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer min-h-[32px]"
                  >
                    <X className="w-3.5 h-3.5" />
                    {t('clearPhotoBtn')}
                  </button>
                </div>
              )}
              {fieldErrors.image_url && <p className="mt-1 text-xs text-[#B91C1C] font-medium">{fieldErrors.image_url}</p>}
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-sm font-semibold text-[#2A211B] mb-1.5">{t('descriptionLabel')}</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-base min-h-[48px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-7 py-3.5 rounded-xl bg-[#2E7D32] text-white font-bold text-base hover:bg-[#256628] min-h-[48px] cursor-pointer disabled:opacity-60"
            >
              {saving ? t('loadingText') : editingId ? t('updateListingBtn') : t('saveListingBtn')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-6 py-3.5 rounded-xl border border-[#D7CEB8] text-[#5A4A42] font-semibold text-base hover:bg-[#FAF8F2] min-h-[48px] cursor-pointer"
            >
              {t('cancelBtn')}
            </button>
          </div>
        </form>
      )}

      {/* Farmer's Listings */}
      {activeTab === 'listings' && (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-[#2A211B]">
          {t('myActiveListings')} ({crops.length})
        </h2>

        {loading ? (
          <div className="bg-white rounded-2xl border border-[#E5DEC9] h-48 animate-pulse" />
        ) : crops.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5DEC9] p-10 text-center">
            <p className="text-base text-[#5A4A42]">{t('noFarmerCrops')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {crops.map((crop) => {
              const title = lang === 'kn' && crop.crop_name_kn ? crop.crop_name_kn : crop.crop_name;
              const hasImg = isDisplayableImageUrl(crop.image_url);
              return (
                <div
                  key={crop.id}
                  className="bg-white rounded-2xl border border-[#E5DEC9] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#EFECE3] shrink-0">
                      {hasImg ? (
                        <img
                          src={crop.image_url}
                          alt={title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <CategoryIconPlaceholder category={crop.category} compact />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-[#6D4C41]">
                        {translateCategory(crop.category, lang)} · {translateDistrict(crop.district, lang)} · {crop.village}
                      </p>
                      <div className="flex items-start justify-between gap-2 mt-1">
                        <h3 className="text-lg font-bold text-[#2A211B] truncate">{title}</h3>
                        <span className="text-base font-bold text-[#2E7D32] font-mono tabular-nums whitespace-nowrap">
                          ₹{crop.price} / {translateUnit(crop.unit, lang)}
                        </span>
                      </div>
                      <p className="text-sm text-[#4A3B34] mt-1 font-mono tabular-nums">
                        {t('quantityLabel')}: {crop.quantity} {translateUnit(crop.unit, lang)} ·{' '}
                        {translateStatus(crop.status, lang)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-3 border-t border-[#F0EAE0]">
                    <button
                      type="button"
                      onClick={() => openEditForm(crop)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-[#E8F5E9] text-[#1B5E20] font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-[#C8E6C9] min-h-[44px] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                      {t('editBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(crop)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-[#F3EFE4] text-[#4A3B34] font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-[#E5DEC9] min-h-[44px] cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {crop.status === 'AVAILABLE' ? t('markSoldOut') : t('markAvailable')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(crop)}
                      className="py-2.5 px-4 rounded-xl bg-[#FFF5F5] text-[#B91C1C] font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-[#FEE2E2] min-h-[44px] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      {t('deleteBtn')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Buyer Inquiries Inbox */}
      {activeTab === 'inquiries' && (
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#2A211B] inline-flex items-center gap-2">
              <Inbox className="w-5 h-5 text-[#2E7D32]" />
              {t('farmerInquiriesTitle')} ({inquiries.length})
            </h2>
            <p className="text-sm text-[#5A4A42] mt-0.5">{t('farmerInquiriesSubtitle')}</p>
          </div>
        </div>

        {inquiriesLoading ? (
          <div className="bg-white rounded-2xl border border-[#E5DEC9] h-32 animate-pulse" />
        ) : inquiries.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5DEC9] p-8 text-center">
            <p className="text-sm text-[#5A4A42]">{t('noInquiriesYet')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {inquiries.map((inq) => {
              const cropLabel =
                lang === 'kn' && inq.crop_name_kn ? inq.crop_name_kn : inq.crop_name || `#${inq.crop_id}`;
              const waDigits = toWhatsAppDigits(inq.buyer_phone);
              return (
                <div key={inq.id} className="bg-white rounded-2xl border border-[#E5DEC9] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#6D4C41]">
                        {t('inquiryCropLabel')}: {cropLabel}
                      </p>
                      <h3 className="text-lg font-bold text-[#2A211B] mt-0.5">{inq.buyer_name}</h3>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${inquiryBadgeClass(
                        inq.status
                      )}`}
                    >
                      {translateInquiryStatus(inq.status, lang)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-sm text-[#4A3B34]">
                    <span className="font-mono tabular-nums font-semibold text-[#2E7D32]">
                      {t('inquiryQtyLabel')}: {inq.needed_quantity} {translateUnit(inq.crop_unit || 'kg', lang)}
                    </span>
                    <a
                      href={`tel:${inq.buyer_phone}`}
                      className="inline-flex items-center gap-1 font-mono tabular-nums text-[#2A211B] hover:text-[#2E7D32] hover:underline"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#2E7D32]" />
                      {inq.buyer_phone}
                    </a>
                    {waDigits && (
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#1B5E20] font-semibold hover:underline"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {t('whatsappFarmer')}
                      </a>
                    )}
                  </div>

                  {inq.message && (
                    <p className="text-sm text-[#5A4A42] bg-[#FAF8F2] border border-[#EFECE3] rounded-xl p-3">
                      {inq.message}
                    </p>
                  )}

                  <div className="pt-3 border-t border-[#F0EAE0] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#6D4C41]">{t('inquiryStatusLabel')}:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {INQUIRY_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleInquiryStatusChange(inq.id, st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] cursor-pointer transition-colors ${
                            inq.status === st
                              ? 'bg-[#2E7D32] text-white'
                              : 'bg-[#FAF8F2] border border-[#D7CEB8] text-[#5A4A42] hover:bg-[#EFECE3]'
                          }`}
                        >
                          {translateInquiryStatus(st, lang)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E5DEC9] max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-xl font-bold text-[#2A211B]">{t('confirmDeleteTitle')}</h3>
            <p className="text-sm text-[#5A4A42] leading-relaxed">
              {t('confirmDeleteCrop')}{' '}
              <strong className="text-[#2A211B]">
                ({lang === 'kn' && deleteTarget.crop_name_kn ? deleteTarget.crop_name_kn : deleteTarget.crop_name})
              </strong>
            </p>
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-5 py-2.5 rounded-xl border border-[#D7CEB8] text-sm font-semibold text-[#5A4A42] min-h-[44px] cursor-pointer"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold hover:bg-[#991B1B] min-h-[44px] cursor-pointer disabled:opacity-60"
              >
                {deleting ? t('loadingText') : t('confirmDeleteAction')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
