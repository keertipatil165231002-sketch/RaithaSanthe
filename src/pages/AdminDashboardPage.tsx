import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Download, Edit3, FileSpreadsheet, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { translateCategory, translateDistrict, translateInquiryStatus, translateMarketCropName, translateRole, translateStatus, translateUnit } from '../i18n/translations.ts';
import type { AdminStats, Crop, CropCategory, CropStatus, CropUnit, Inquiry, InquiryStatus, Market, User, UserRole } from '../types.ts';
import { isValidHttpImageUrl, isValidIndianPhone } from '../utils/validation.ts';
import { Error403Page } from './ErrorPages.tsx';

type AdminTab = 'overview' | 'users' | 'crops' | 'markets' | 'prices' | 'inquiries';

interface AdminPriceRow {
  id: number;
  market_id: number;
  market_name: string;
  district: string;
  crop_name: string;
  category: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  unit: string;
  recorded_date: string;
}

interface DeleteConfirmState {
  type: 'user' | 'crop' | 'market' | 'price';
  id: number;
  label: string;
}

const CATEGORIES: CropCategory[] = ['Vegetables', 'Fruits', 'Grains & Millets', 'Pulses', 'Spices & Coffee', 'Oilseeds'];
const UNITS: CropUnit[] = ['kg', 'quintal', 'dozen', 'bundle', 'crate'];
const STATUSES: CropStatus[] = ['AVAILABLE', 'LOW_STOCK', 'SOLD_OUT'];

export const AdminDashboardPage: React.FC = () => {
  const { lang, t, user, authLoading, districts, apiFetch, navigate, notify } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [byCategory, setByCategory] = useState<Array<{ category: string; count: number }>>([]);
  const [byDistrict, setByDistrict] = useState<Array<{ district: string; count: number }>>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [prices, setPrices] = useState<AdminPriceRow[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(null);
  const [deleting, setDeleting] = useState(false);

  // User Form State
  const [showUserForm, setShowUserForm] = useState(false);
  const [editUserId, setEditUserId] = useState<number | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<UserRole>('CUSTOMER');
  const [uPhone, setUPhone] = useState('');
  const [uDistrict, setUDistrict] = useState('Bengaluru Urban');
  const [uVillage, setUVillage] = useState('');

  // Crop Form State
  const [showCropForm, setShowCropForm] = useState(false);
  const [editCropId, setEditCropId] = useState<number | null>(null);
  const [cFarmerId, setCFarmerId] = useState('');
  const [cName, setCName] = useState('');
  const [cNameKn, setCNameKn] = useState('');
  const [cCategory, setCCategory] = useState<CropCategory>('Vegetables');
  const [cQty, setCQty] = useState('');
  const [cUnit, setCUnit] = useState<CropUnit>('kg');
  const [cPrice, setCPrice] = useState('');
  const [cDistrict, setCDistrict] = useState('Mandya');
  const [cVillage, setCVillage] = useState('');
  const [cStatus, setCStatus] = useState<CropStatus>('AVAILABLE');
  const [cImageUrl, setCImageUrl] = useState('');

  // Market Form State
  const [showMarketForm, setShowMarketForm] = useState(false);
  const [editMarketId, setEditMarketId] = useState<number | null>(null);
  const [mName, setMName] = useState('');
  const [mNameKn, setMNameKn] = useState('');
  const [mAddress, setMAddress] = useState('');
  const [mDistrict, setMDistrict] = useState('Bengaluru Urban');
  const [mDays, setMDays] = useState('Mon - Sat');
  const [mHours, setMHours] = useState('06:00 AM - 06:00 PM');
  const [mPhone, setMPhone] = useState('');

  // Price Form State
  const [showPriceForm, setShowPriceForm] = useState(false);
  const [editPriceId, setEditPriceId] = useState<number | null>(null);
  const [pMarketId, setPMarketId] = useState('');
  const [pCropName, setPCropName] = useState('Tomato');
  const [pCategory, setPCategory] = useState<CropCategory>('Vegetables');
  const [pMin, setPMin] = useState('');
  const [pModal, setPModal] = useState('');
  const [pMax, setPMax] = useState('');
  const [pUnit, setPUnit] = useState('kg');
  const [pDate, setPDate] = useState(new Date().toISOString().slice(0, 10));

  // Bulk Price Automation State
  const [syncHasKey, setSyncHasKey] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [cloningPrices, setCloningPrices] = useState(false);
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  const loadAllAdminData = useCallback(async () => {
    if (!user || user.role !== 'ADMIN') return;
    try {
      const [statsRes, usersRes, cropsRes, marketsRes, pricesRes, syncStatusRes, inquiriesRes] = await Promise.all([
        apiFetch<{ stats: AdminStats; byCategory: Array<{ category: string; count: number }>; byDistrict: Array<{ district: string; count: number }> }>('/api/admin/stats'),
        apiFetch<{ users: User[] }>('/api/admin/users'),
        apiFetch<{ items: Crop[] }>('/api/crops?limit=100'),
        apiFetch<{ markets: Market[] }>('/api/markets'),
        apiFetch<{ prices: AdminPriceRow[] }>('/api/admin/prices'),
        apiFetch<{ hasApiKey: boolean }>('/api/admin/prices/sync-status').catch(() => ({ hasApiKey: false })),
        apiFetch<{ inquiries: Inquiry[] }>('/api/admin/inquiries').catch(() => ({ inquiries: [] })),
      ]);
      setStats(statsRes.stats);
      setByCategory(statsRes.byCategory);
      setByDistrict(statsRes.byDistrict);
      setUsers(usersRes.users);
      setCrops(cropsRes.items);
      setMarkets(marketsRes.markets);
      setPrices(pricesRes.prices);
      setSyncHasKey(syncStatusRes.hasApiKey);
      setInquiries(inquiriesRes.inquiries || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  }, [apiFetch, notify, t, user]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('login', { replace: true });
      return;
    }
    if (user?.role === 'ADMIN') {
      loadAllAdminData();
    }
  }, [authLoading, loadAllAdminData, navigate, user]);

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
        <div className="bg-white rounded-3xl border border-[#E5DEC9] h-52 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (user.role !== 'ADMIN') {
    return <Error403Page />;
  }

  // ---- USER CRUD ----
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uName.trim().length < 2) {
      notify(t('valNameRequired'), 'error');
      return;
    }
    if (!isValidIndianPhone(uPhone)) {
      notify(t('valPhoneInvalid'), 'error');
      return;
    }
    if (!editUserId && uPassword.length < 6) {
      notify(t('valPasswordMin'), 'error');
      return;
    }
    try {
      if (editUserId) {
        await apiFetch(`/api/admin/users/${editUserId}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: uName.trim(),
            role: uRole,
            phone: uPhone.trim(),
            district: uDistrict,
            village: uVillage.trim(),
            ...(uPassword ? { password: uPassword } : {}),
          }),
        });
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            name: uName.trim(),
            email: uEmail.trim(),
            password: uPassword,
            role: uRole,
            phone: uPhone.trim(),
            district: uDistrict,
            village: uVillage.trim(),
          }),
        });
      }
      setShowUserForm(false);
      await loadAllAdminData();
      notify(t('saveBtn'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  const handleToggleUserActive = async (target: User) => {
    try {
      await apiFetch(`/api/admin/users/${target.id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !target.active }),
      });
      await loadAllAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  // ---- CROP CRUD ----
  const handleSaveCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cName.trim().length < 2) {
      notify(t('valCropNameRequired'), 'error');
      return;
    }
    if (Number(cQty) <= 0 || Number.isNaN(Number(cQty))) {
      notify(t('valPositiveQty'), 'error');
      return;
    }
    if (Number(cPrice) <= 0 || Number.isNaN(Number(cPrice))) {
      notify(t('valPositivePrice'), 'error');
      return;
    }
    if (!isValidHttpImageUrl(cImageUrl)) {
      notify(t('valImageUrlInvalid'), 'error');
      return;
    }
    try {
      const payload = {
        farmer_id: cFarmerId ? Number(cFarmerId) : undefined,
        crop_name: cName.trim(),
        crop_name_kn: cNameKn.trim(),
        category: cCategory,
        quantity: Number(cQty),
        unit: cUnit,
        price: Number(cPrice),
        district: cDistrict,
        village: cVillage.trim() || cDistrict,
        status: cStatus,
        image_url: cImageUrl.trim(),
      };
      if (editCropId) {
        await apiFetch(`/api/crops/${editCropId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/api/crops', { method: 'POST', body: JSON.stringify(payload) });
      }
      setShowCropForm(false);
      await loadAllAdminData();
      notify(t('saveBtn'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  // ---- MARKET CRUD ----
  const handleSaveMarket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mPhone && !isValidIndianPhone(mPhone)) {
      notify(t('valPhoneInvalid'), 'error');
      return;
    }
    try {
      const payload = {
        name: mName.trim(),
        name_kn: mNameKn.trim(),
        address: mAddress.trim(),
        district: mDistrict,
        market_days: mDays.trim(),
        hours: mHours.trim(),
        phone: mPhone.trim(),
      };
      if (editMarketId) {
        await apiFetch(`/api/admin/markets/${editMarketId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/api/admin/markets', { method: 'POST', body: JSON.stringify(payload) });
      }
      setShowMarketForm(false);
      await loadAllAdminData();
      notify(t('saveBtn'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  // ---- PRICE CRUD ----
  const handleSavePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Number(pMin) <= 0 || Number(pModal) <= 0 || Number(pMax) <= 0) {
      notify(t('valPositivePrice'), 'error');
      return;
    }
    try {
      const payload = {
        market_id: Number(pMarketId),
        crop_name: pCropName.trim(),
        category: pCategory,
        min_price: Number(pMin),
        modal_price: Number(pModal),
        max_price: Number(pMax),
        unit: pUnit,
        recorded_date: pDate,
      };
      if (editPriceId) {
        await apiFetch(`/api/admin/prices/${editPriceId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/api/admin/prices', { method: 'POST', body: JSON.stringify(payload) });
      }
      setShowPriceForm(false);
      await loadAllAdminData();
      notify(t('saveBtn'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  const handleSyncLiveApmc = async () => {
    setSyncingLive(true);
    try {
      const res = await apiFetch<{ recordsSynced: number }>('/api/admin/prices/sync-live', { method: 'POST' });
      await loadAllAdminData();
      notify(`${t('syncLiveApmcBtn')}: ${res.recordsSynced}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setSyncingLive(false);
    }
  };

  const handleCloneLatestPrices = async () => {
    setCloningPrices(true);
    try {
      const res = await apiFetch<{ clonedCount: number; targetDate: string }>('/api/admin/prices/clone-latest', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadAllAdminData();
      notify(`${t('cloneLatestBtn')}: ${res.clonedCount} (${res.targetDate})`);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setCloningPrices(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const today = new Date().toISOString().slice(0, 10);
    const sample = [
      'market_name,crop_name,min_price,modal_price,max_price,unit,recorded_date',
      `Yeshwanthpur APMC Market,Tomato,24,29,34,kg,${today}`,
      `Kolar APMC Tomato Market,Tomato,18,22,26,kg,${today}`,
      `Mysuru Bandipalya APMC,Red Onion,29,34,39,kg,${today}`,
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raitasante-apmc-prices-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportingCsv(true);
    try {
      const res = await apiFetch<{ importedCount: number; skippedCount: number }>('/api/admin/prices/bulk-csv', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      });
      setShowCsvPanel(false);
      setCsvText('');
      await loadAllAdminData();
      notify(`${t('applyCsvBtn')}: ${res.importedCount}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const executeConfirmedDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      const urlMap: Record<DeleteConfirmState['type'], string> = {
        user: `/api/admin/users/${deleteConfirm.id}`,
        crop: `/api/crops/${deleteConfirm.id}`,
        market: `/api/admin/markets/${deleteConfirm.id}`,
        price: `/api/admin/prices/${deleteConfirm.id}`,
      };
      await apiFetch(urlMap[deleteConfirm.type], { method: 'DELETE' });
      setDeleteConfirm(null);
      await loadAllAdminData();
      notify(t('deleteBtn'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleAdminInquiryStatus = async (inquiryId: number, status: InquiryStatus) => {
    try {
      const res = await apiFetch<{ inquiry: Inquiry }>(`/api/admin/inquiries/${inquiryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setInquiries((prev) => prev.map((inq) => (inq.id === inquiryId ? res.inquiry : inq)));
      notify(t('inquiryUpdatedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('errorGeneric'), 'error');
    }
  };

  const farmerUsers = users.filter((u) => u.role === 'FARMER');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-[#2A211B]">{t('adminDashTitle')}</h1>
        <p className="text-base text-[#5A4A42] mt-1">{t('adminDashSubtitle')}</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 bg-[#EFECE3] rounded-2xl border border-[#E0D8C3]">
        {(
          [
            ['overview', t('tabOverview')],
            ['users', t('tabUsers')],
            ['crops', t('tabCrops')],
            ['markets', t('tabMarkets')],
            ['prices', t('tabPrices')],
            ['inquiries', `${t('tabInquiries')} (${inquiries.length})`],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] ${
              tab === id ? 'bg-[#2E7D32] text-white shadow-xs' : 'text-[#5A4A42] hover:text-[#2A211B]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4">
            {[
              [t('statTotalUsers'), stats.totalUsers],
              [t('statFarmers'), stats.totalFarmers],
              [t('statCustomers'), stats.totalCustomers],
              [t('statTotalCrops'), stats.totalCrops],
              [t('statAvailableCrops'), stats.availableCrops],
              [t('statTotalMarkets'), stats.totalMarkets],
              [t('statTotalPrices'), stats.totalPrices],
              [t('statTotalInquiries'), stats.totalInquiries ?? 0],
            ].map(([label, val]) => (
              <div key={String(label)} className="bg-white rounded-2xl border border-[#E5DEC9] p-4">
                <p className="text-2xl font-bold text-[#2E7D32] font-mono tabular-nums">{val}</p>
                <p className="text-xs text-[#5A4A42] mt-1">{label}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-6">
              <h2 className="text-lg font-bold text-[#2A211B] mb-4">{t('cropsByCategory')}</h2>
              <div className="space-y-3">
                {byCategory.map((item) => (
                  <div key={item.category} className="flex items-center justify-between text-sm border-b border-[#F0EAE0] pb-2">
                    <span className="font-medium text-[#2A211B]">{translateCategory(item.category, lang)}</span>
                    <span className="font-mono tabular-nums font-bold text-[#2E7D32]">{item.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-6">
              <h2 className="text-lg font-bold text-[#2A211B] mb-4">{t('cropsByDistrict')}</h2>
              <div className="space-y-3">
                {byDistrict.map((item) => (
                  <div key={item.district} className="flex items-center justify-between text-sm border-b border-[#F0EAE0] pb-2">
                    <span className="font-medium text-[#2A211B]">{translateDistrict(item.district, lang)}</span>
                    <span className="font-mono tabular-nums font-bold text-[#6D4C41]">{item.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditUserId(null);
                setUName('');
                setUEmail('');
                setUPassword('');
                setURole('FARMER');
                setUPhone('');
                setUDistrict('Mandya');
                setUVillage('');
                setShowUserForm(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {t('addUserBtn').replace(/^\+\s*/, '')}
            </button>
          </div>

          {showUserForm && (
            <form onSubmit={handleSaveUser} className="bg-white rounded-2xl border border-[#2E7D32]/40 p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                required
                placeholder={t('fullNameLabel')}
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm"
              />
              {!editUserId && (
                <input
                  type="email"
                  required
                  placeholder={t('emailLabel')}
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm"
                />
              )}
              <input
                type="password"
                required={!editUserId}
                placeholder={editUserId ? `${t('passwordLabel')} (optional)` : t('passwordLabel')}
                value={uPassword}
                onChange={(e) => setUPassword(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm"
              />
              <select
                value={uRole}
                onChange={(e) => setURole(e.target.value as UserRole)}
                className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm"
              >
                <option value="FARMER">{t('roleFarmer')}</option>
                <option value="CUSTOMER">{t('roleCustomer')}</option>
                <option value="ADMIN">{t('roleAdmin')}</option>
              </select>
              <input
                type="tel"
                required
                placeholder={t('phoneLabel')}
                value={uPhone}
                onChange={(e) => setUPhone(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm"
              />
              <select
                value={uDistrict}
                onChange={(e) => setUDistrict(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm"
              >
                {districts.map((d) => (
                  <option key={d.name} value={d.name}>{translateDistrict(d.name, lang)}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder={t('villageLabel')}
                value={uVillage}
                onChange={(e) => setUVillage(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm"
              />
              <div className="sm:col-span-3 flex gap-3">
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold cursor-pointer min-h-[44px]">
                  {t('saveBtn')}
                </button>
                <button type="button" onClick={() => setShowUserForm(false)} className="px-5 py-2.5 rounded-xl border border-[#D7CEB8] text-sm cursor-pointer min-h-[44px]">
                  {t('cancelBtn')}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-[#E5DEC9] overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3EFE4] border-b border-[#E5DEC9] text-xs font-semibold text-[#5A4A42]">
                <tr>
                  <th className="py-3 px-4">{t('fullNameLabel')}</th>
                  <th className="py-3 px-4">{t('emailLabel')}</th>
                  <th className="py-3 px-4">{t('roleLabel')}</th>
                  <th className="py-3 px-4">{t('districtLabel')}</th>
                  <th className="py-3 px-4">{t('statusLabel')}</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4 font-semibold text-[#2A211B]">{u.name}</td>
                    <td className="py-3 px-4 text-[#5A4A42] font-mono text-xs">{u.email}</td>
                    <td className="py-3 px-4">{translateRole(u.role, lang)}</td>
                    <td className="py-3 px-4">{translateDistrict(u.district, lang)}</td>
                    <td className="py-3 px-4">
                      <span className={u.active ? 'text-[#2E7D32] font-semibold' : 'text-[#B91C1C] font-semibold'}>
                        {u.active ? t('userStatusActive') : t('userStatusInactive')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditUserId(u.id);
                          setUName(u.name);
                          setUEmail(u.email);
                          setUPassword('');
                          setURole(u.role);
                          setUPhone(u.phone);
                          setUDistrict(u.district);
                          setUVillage(u.village);
                          setShowUserForm(true);
                        }}
                        className="text-xs font-semibold text-[#2E7D32] hover:underline cursor-pointer"
                      >
                        {t('editBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleUserActive(u)}
                        className="text-xs font-semibold text-[#6D4C41] hover:underline cursor-pointer"
                      >
                        {t('toggleActiveBtn')}
                      </button>
                      {u.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirm({ type: 'user', id: u.id, label: u.name })}
                          className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          {t('deleteBtn')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CROPS TAB */}
      {tab === 'crops' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditCropId(null);
                setCFarmerId(farmerUsers[0] ? String(farmerUsers[0].id) : '');
                setCName('');
                setCNameKn('');
                setCCategory('Vegetables');
                setCQty('100');
                setCUnit('kg');
                setCPrice('40');
                setCDistrict('Mandya');
                setCVillage('Maddur');
                setCStatus('AVAILABLE');
                setCImageUrl('');
                setShowCropForm(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {t('addNewCropBtn').replace(/^\+\s*/, '')}
            </button>
          </div>

          {showCropForm && (
            <form onSubmit={handleSaveCrop} className="bg-white rounded-2xl border border-[#2E7D32]/40 p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {!editCropId && farmerUsers.length > 0 && (
                <select value={cFarmerId} onChange={(e) => setCFarmerId(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                  {farmerUsers.map((f) => (
                    <option key={f.id} value={f.id}>{f.name} ({f.district})</option>
                  ))}
                </select>
              )}
              <input type="text" required placeholder={t('cropNameLabel')} value={cName} onChange={(e) => setCName(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <input type="text" placeholder={t('cropNameKnLabel')} value={cNameKn} onChange={(e) => setCNameKn(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <select value={cCategory} onChange={(e) => setCCategory(e.target.value as CropCategory)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                {CATEGORIES.map((c) => <option key={c} value={c}>{translateCategory(c, lang)}</option>)}
              </select>
              <input type="number" required min="0.5" step="0.5" placeholder={t('quantityLabel')} value={cQty} onChange={(e) => setCQty(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-mono" />
              <select value={cUnit} onChange={(e) => setCUnit(e.target.value as CropUnit)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                {UNITS.map((u) => <option key={u} value={u}>{translateUnit(u, lang)}</option>)}
              </select>
              <input type="number" required min="0.5" step="0.5" placeholder={t('priceLabel')} value={cPrice} onChange={(e) => setCPrice(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-mono" />
              <select value={cDistrict} onChange={(e) => setCDistrict(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                {districts.map((d) => <option key={d.name} value={d.name}>{translateDistrict(d.name, lang)}</option>)}
              </select>
              <input type="text" required placeholder={t('villageLabel')} value={cVillage} onChange={(e) => setCVillage(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <select value={cStatus} onChange={(e) => setCStatus(e.target.value as CropStatus)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                {STATUSES.map((s) => <option key={s} value={s}>{translateStatus(s, lang)}</option>)}
              </select>
              <input
                type="text"
                placeholder={t('imageUrlLabel')}
                value={cImageUrl}
                onChange={(e) => setCImageUrl(e.target.value)}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm"
              />
              <div className="sm:col-span-3 flex gap-3">
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold cursor-pointer min-h-[44px]">{t('saveBtn')}</button>
                <button type="button" onClick={() => setShowCropForm(false)} className="px-5 py-2.5 rounded-xl border border-[#D7CEB8] text-sm cursor-pointer min-h-[44px]">{t('cancelBtn')}</button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-[#E5DEC9] overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3EFE4] border-b border-[#E5DEC9] text-xs font-semibold text-[#5A4A42]">
                <tr>
                  <th className="py-3 px-4">{t('cropNameLabel')}</th>
                  <th className="py-3 px-4">{t('roleFarmer')}</th>
                  <th className="py-3 px-4">{t('districtLabel')}</th>
                  <th className="py-3 px-4 text-right">{t('priceLabel')}</th>
                  <th className="py-3 px-4 text-right">{t('quantityLabel')}</th>
                  <th className="py-3 px-4">{t('statusLabel')}</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {crops.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-semibold text-[#2A211B]">
                      {lang === 'kn' && c.crop_name_kn ? c.crop_name_kn : c.crop_name}
                    </td>
                    <td className="py-3 px-4 text-[#5A4A42]">{c.farmer_name}</td>
                    <td className="py-3 px-4">{translateDistrict(c.district, lang)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#2E7D32] font-semibold">
                      ₹{c.price} / {translateUnit(c.unit, lang)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.quantity}</td>
                    <td className="py-3 px-4">{translateStatus(c.status, lang)}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditCropId(c.id);
                          setCName(c.crop_name);
                          setCNameKn(c.crop_name_kn || '');
                          setCCategory(c.category);
                          setCQty(String(c.quantity));
                          setCUnit(c.unit);
                          setCPrice(String(c.price));
                          setCDistrict(c.district);
                          setCVillage(c.village);
                          setCStatus(c.status);
                          setCImageUrl(c.image_url || '');
                          setShowCropForm(true);
                        }}
                        className="text-xs font-semibold text-[#2E7D32] hover:underline cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 inline mr-0.5" />{t('editBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm({ type: 'crop', id: c.id, label: c.crop_name })}
                        className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline mr-0.5" />{t('deleteBtn')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MARKETS TAB */}
      {tab === 'markets' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditMarketId(null);
                setMName('');
                setMNameKn('');
                setMAddress('');
                setMDistrict('Bengaluru Urban');
                setMDays('Mon - Sat');
                setMHours('06:00 AM - 06:00 PM');
                setMPhone('');
                setShowMarketForm(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {t('addMarketBtn').replace(/^\+\s*/, '')}
            </button>
          </div>

          {showMarketForm && (
            <form onSubmit={handleSaveMarket} className="bg-white rounded-2xl border border-[#2E7D32]/40 p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input type="text" required placeholder={t('marketNameLabel')} value={mName} onChange={(e) => setMName(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <input type="text" placeholder={t('marketNameKnLabel')} value={mNameKn} onChange={(e) => setMNameKn(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <select value={mDistrict} onChange={(e) => setMDistrict(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                {districts.map((d) => <option key={d.name} value={d.name}>{translateDistrict(d.name, lang)}</option>)}
              </select>
              <input type="text" required placeholder={t('addressLabel')} value={mAddress} onChange={(e) => setMAddress(e.target.value)} className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <input type="text" required placeholder={t('phoneLabel')} value={mPhone} onChange={(e) => setMPhone(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <input type="text" required placeholder={t('marketDaysLabel')} value={mDays} onChange={(e) => setMDays(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <input type="text" required placeholder={t('marketHoursLabel')} value={mHours} onChange={(e) => setMHours(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <div className="sm:col-span-3 flex gap-3">
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold cursor-pointer min-h-[44px]">{t('saveBtn')}</button>
                <button type="button" onClick={() => setShowMarketForm(false)} className="px-5 py-2.5 rounded-xl border border-[#D7CEB8] text-sm cursor-pointer min-h-[44px]">{t('cancelBtn')}</button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-[#E5DEC9] overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3EFE4] border-b border-[#E5DEC9] text-xs font-semibold text-[#5A4A42]">
                <tr>
                  <th className="py-3 px-4">{t('marketCol')}</th>
                  <th className="py-3 px-4">{t('districtCol')}</th>
                  <th className="py-3 px-4">{t('marketDaysLabel')}</th>
                  <th className="py-3 px-4">{t('marketPhoneLabel')}</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {markets.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4 font-semibold text-[#2A211B]">{m.name}</td>
                    <td className="py-3 px-4">{translateDistrict(m.district, lang)}</td>
                    <td className="py-3 px-4">{m.market_days}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{m.phone}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditMarketId(m.id);
                          setMName(m.name);
                          setMNameKn(m.name_kn);
                          setMAddress(m.address);
                          setMDistrict(m.district);
                          setMDays(m.market_days);
                          setMHours(m.hours);
                          setMPhone(m.phone);
                          setShowMarketForm(true);
                        }}
                        className="text-xs font-semibold text-[#2E7D32] hover:underline cursor-pointer"
                      >
                        {t('editBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm({ type: 'market', id: m.id, label: m.name })}
                        className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        {t('deleteBtn')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRICES TAB */}
      {tab === 'prices' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#E5DEC9] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#5A4A42]">
              {syncHasKey ? t('agmarknetConfigured') : t('agmarknetNotConfigured')}
            </p>
            <div className="flex flex-wrap gap-2">
              {syncHasKey && (
                <button
                  type="button"
                  disabled={syncingLive}
                  onClick={handleSyncLiveApmc}
                  className="px-4 py-2.5 rounded-xl bg-[#1B5E20] text-white font-semibold text-sm inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${syncingLive ? 'animate-spin' : ''}`} />
                  {syncingLive ? t('syncingText') : t('syncLiveApmcBtn')}
                </button>
              )}
              <button
                type="button"
                disabled={cloningPrices}
                onClick={handleCloneLatestPrices}
                className="px-4 py-2.5 rounded-xl bg-[#EFECE3] border border-[#D7CEB8] text-[#2A211B] font-semibold text-sm inline-flex items-center gap-1.5 hover:bg-[#E5DEC9] min-h-[44px] cursor-pointer disabled:opacity-60"
              >
                <Copy className="w-4 h-4 text-[#6D4C41]" />
                {t('cloneLatestBtn')}
              </button>
              <button
                type="button"
                onClick={() => setShowCsvPanel((v) => !v)}
                className="px-4 py-2.5 rounded-xl bg-[#EFECE3] border border-[#D7CEB8] text-[#2A211B] font-semibold text-sm inline-flex items-center gap-1.5 hover:bg-[#E5DEC9] min-h-[44px] cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#2E7D32]" />
                {t('importCsvBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditPriceId(null);
                  setPMarketId(markets[0] ? String(markets[0].id) : '');
                  setPCropName('Tomato');
                  setPCategory('Vegetables');
                  setPMin('15');
                  setPModal('20');
                  setPMax('26');
                  setPUnit('kg');
                  setPDate(new Date().toISOString().slice(0, 10));
                  setShowPriceForm(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer"
              >
                <Plus className="w-4 h-4" /> {t('addPriceBtn').replace(/^\+\s*/, '')}
              </button>
            </div>
          </div>

          {showCsvPanel && (
            <form onSubmit={handleImportCsv} className="bg-white rounded-2xl border border-[#2E7D32]/40 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#2A211B]">{t('csvImportTitle')}</h3>
                  <p className="text-xs font-mono text-[#5A4A42] mt-0.5">{t('csvFormatHint')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="px-3.5 py-2 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-xs font-semibold text-[#2A211B] inline-flex items-center gap-1.5 cursor-pointer min-h-[38px]"
                  >
                    <Download className="w-3.5 h-3.5 text-[#2E7D32]" />
                    {t('downloadCsvTemplateBtn')}
                  </button>
                  <label className="px-3.5 py-2 rounded-xl bg-[#EFECE3] border border-[#D7CEB8] text-xs font-semibold text-[#2A211B] inline-flex items-center gap-1.5 cursor-pointer min-h-[38px]">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#6D4C41]" />
                    {t('uploadCsvFileBtn')}
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={async (ev) => {
                        const file = ev.target.files?.[0];
                        ev.target.value = '';
                        if (file) setCsvText(await file.text());
                      }}
                    />
                  </label>
                </div>
              </div>
              <textarea
                rows={5}
                required
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'market_name,crop_name,min_price,modal_price,max_price,unit,recorded_date\nYeshwanthpur APMC Market,Tomato,24,29,34,kg,2026-12-05'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-xs font-mono"
              />
              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={importingCsv}
                  className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold cursor-pointer min-h-[44px] disabled:opacity-60"
                >
                  {importingCsv ? t('loadingText') : t('applyCsvBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCsvPanel(false)}
                  className="px-5 py-2.5 rounded-xl border border-[#D7CEB8] text-sm cursor-pointer min-h-[44px]"
                >
                  {t('cancelBtn')}
                </button>
              </div>
            </form>
          )}

          {showPriceForm && (
            <form onSubmit={handleSavePrice} className="bg-white rounded-2xl border border-[#2E7D32]/40 p-6 grid grid-cols-1 sm:grid-cols-4 gap-4">
              <select value={pMarketId} onChange={(e) => setPMarketId(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                {markets.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <input type="text" required placeholder={t('cropNameLabel')} value={pCropName} onChange={(e) => setPCropName(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm" />
              <select value={pCategory} onChange={(e) => setPCategory(e.target.value as CropCategory)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                {CATEGORIES.map((c) => <option key={c} value={c}>{translateCategory(c, lang)}</option>)}
              </select>
              <select value={pUnit} onChange={(e) => setPUnit(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm">
                {UNITS.map((u) => <option key={u} value={u}>{translateUnit(u, lang)}</option>)}
              </select>
              <input type="number" required min="0.5" step="0.5" placeholder={t('minPriceLabel')} value={pMin} onChange={(e) => setPMin(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-mono" />
              <input type="number" required min="0.5" step="0.5" placeholder={t('modalPriceLabel')} value={pModal} onChange={(e) => setPModal(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-mono" />
              <input type="number" required min="0.5" step="0.5" placeholder={t('maxPriceLabel')} value={pMax} onChange={(e) => setPMax(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-mono" />
              <input type="date" required value={pDate} onChange={(e) => setPDate(e.target.value)} className="px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#D7CEB8] text-sm font-mono" />
              <div className="sm:col-span-4 flex gap-3">
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold cursor-pointer min-h-[44px]">{t('saveBtn')}</button>
                <button type="button" onClick={() => setShowPriceForm(false)} className="px-5 py-2.5 rounded-xl border border-[#D7CEB8] text-sm cursor-pointer min-h-[44px]">{t('cancelBtn')}</button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-[#E5DEC9] overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3EFE4] border-b border-[#E5DEC9] text-xs font-semibold text-[#5A4A42]">
                <tr>
                  <th className="py-3 px-4">{t('cropNameLabel')}</th>
                  <th className="py-3 px-4">{t('marketCol')}</th>
                  <th className="py-3 px-4 text-right">{t('minPriceCol')}</th>
                  <th className="py-3 px-4 text-right">{t('modalPriceCol')}</th>
                  <th className="py-3 px-4 text-right">{t('maxPriceCol')}</th>
                  <th className="py-3 px-4">{t('dateCol')}</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {prices.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-semibold text-[#2A211B]">{translateMarketCropName(p.crop_name, lang)}</td>
                    <td className="py-3 px-4 text-[#5A4A42]">{p.market_name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">₹{p.min_price}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#2E7D32]">
                      ₹{p.modal_price} / {translateUnit(p.unit, lang)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">₹{p.max_price}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs">{p.recorded_date}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditPriceId(p.id);
                          setPMarketId(String(p.market_id));
                          setPCropName(p.crop_name);
                          setPCategory(p.category as CropCategory);
                          setPMin(String(p.min_price));
                          setPModal(String(p.modal_price));
                          setPMax(String(p.max_price));
                          setPUnit(p.unit);
                          setPDate(p.recorded_date);
                          setShowPriceForm(true);
                        }}
                        className="text-xs font-semibold text-[#2E7D32] hover:underline cursor-pointer"
                      >
                        {t('editBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteConfirm({ type: 'price', id: p.id, label: `${p.crop_name} (${p.market_name})` })
                        }
                        className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        {t('deleteBtn')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* INQUIRIES TAB */}
      {tab === 'inquiries' && (
        <div className="bg-white rounded-2xl border border-[#E5DEC9] overflow-x-auto">
          {inquiries.length === 0 ? (
            <p className="p-8 text-sm text-[#5A4A42] text-center">{t('noInquiriesYet')}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3EFE4] border-b border-[#E5DEC9] text-xs font-semibold text-[#5A4A42]">
                <tr>
                  <th className="py-3 px-4">{t('buyerCol')}</th>
                  <th className="py-3 px-4">{t('inquiryCropLabel')}</th>
                  <th className="py-3 px-4">{t('farmerCol')}</th>
                  <th className="py-3 px-4 text-right">{t('inquiryQtyLabel')}</th>
                  <th className="py-3 px-4">{t('inquiryMessageLabel')}</th>
                  <th className="py-3 px-4">{t('inquiryStatusLabel')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {inquiries.map((inq) => (
                  <tr key={inq.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#2A211B]">{inq.buyer_name}</p>
                      <a
                        href={`tel:${inq.buyer_phone}`}
                        className="text-xs font-mono text-[#2E7D32] hover:underline"
                      >
                        {inq.buyer_phone}
                      </a>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#2A211B]">
                      {lang === 'kn' && inq.crop_name_kn ? inq.crop_name_kn : inq.crop_name || `#${inq.crop_id}`}
                    </td>
                    <td className="py-3 px-4 text-[#5A4A42]">
                      {inq.farmer_name || '-'}
                      {inq.crop_district ? ` (${translateDistrict(inq.crop_district, lang)})` : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {inq.needed_quantity} {translateUnit(inq.crop_unit || 'kg', lang)}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5A4A42] max-w-xs truncate">
                      {inq.message || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={t('inquiryStatusLabel')}
                        value={inq.status}
                        onChange={(e) => handleAdminInquiryStatus(inq.id, e.target.value as InquiryStatus)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F2] border border-[#D7CEB8] text-xs font-semibold min-h-[36px]"
                      >
                        {(['New', 'Contacted', 'Closed'] as InquiryStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {translateInquiryStatus(st, lang)}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E5DEC9] max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-xl font-bold text-[#2A211B]">{t('confirmDeleteTitle')}</h3>
            <p className="text-sm text-[#5A4A42] leading-relaxed">
              {t('confirmDeleteCrop')} <strong className="text-[#2A211B]">({deleteConfirm.label})</strong>
            </p>
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteConfirm(null)}
                className="px-5 py-2.5 rounded-xl border border-[#D7CEB8] text-sm font-semibold text-[#5A4A42] min-h-[44px] cursor-pointer"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={executeConfirmedDelete}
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
