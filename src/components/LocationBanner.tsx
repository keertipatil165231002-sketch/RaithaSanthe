import React from 'react';
import { LocateFixed, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { translateDistrict } from '../i18n/translations.ts';

interface LocationBannerProps {
  onLocationUpdated?: () => void;
}

export const LocationBanner: React.FC<LocationBannerProps> = ({ onLocationUpdated }) => {
  const { lang, t, location, districts, requestGpsLocation, setManualLocation, clearLocation } = useApp();

  const handleGps = async () => {
    const ok = await requestGpsLocation();
    if (ok) onLocationUpdated?.();
  };

  const handleQuickCity = (districtName: string) => {
    if (!districtName) return;
    const found = districts.find((d) => d.name === districtName);
    if (found) {
      setManualLocation(found.lat, found.lng, translateDistrict(found.name, lang));
      onLocationUpdated?.();
    }
  };

  return (
    <div className="bg-[#E8F5E9]/70 border border-[#C8E6C9] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleGps}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold hover:bg-[#256628] transition-colors min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LocateFixed className="w-4 h-4 shrink-0" />
          {t('useMyLocation')}
        </button>

        {location.lat !== null && (
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#C8E6C9] text-sm text-[#1B5E20] font-medium">
            <span>
              {t('locationActive')}: <strong>{location.label}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                clearLocation();
                onLocationUpdated?.();
              }}
              aria-label={t('clearLocation')}
              className="p-1 rounded hover:bg-[#E8F5E9] text-[#6D4C41] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-[#4A3B34]">{t('locationPromptNote')}</span>
        <select
          aria-label={t('locationPromptNote')}
          value=""
          onChange={(e) => handleQuickCity(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white border border-[#D7CEB8] text-[#2A211B] text-sm min-h-[40px]"
        >
          <option value="">{t('allDistricts')}</option>
          {districts.map((d) => (
            <option key={d.name} value={d.name}>
              {translateDistrict(d.name, lang)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
