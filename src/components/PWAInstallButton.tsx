import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'hero' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'hero' }) => {
  const { lang } = useApp();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label = lang === 'kn' ? 'ಆ್ಯಪ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ' : 'Install App';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'hero'
            ? 'px-5 py-3 rounded-xl border border-[#2E7D32] text-[#2E7D32] bg-white font-semibold text-sm hover:bg-[#E8F5E9] transition-colors inline-flex items-center gap-2 min-h-[48px] whitespace-nowrap shrink-0 cursor-pointer'
            : 'px-3.5 py-2 rounded-xl border border-[#2E7D32]/40 text-[#2E7D32] bg-white text-xs font-semibold hover:bg-[#E8F5E9] transition-colors inline-flex items-center gap-1.5 min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        {label}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5DEC9] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img src="/pwa-192x192.png" alt="RaithaSanthe" className="w-10 h-10 rounded-xl" />
                <div>
                  <h3 className="text-lg font-bold text-[#2A211B]">
                    {lang === 'kn' ? 'ರೈತ ಸಂತೆ ಆ್ಯಪ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ' : 'Install RaithaSanthe App'}
                  </h3>
                  <p className="text-xs text-[#6D4C41]">
                    {lang === 'kn' ? 'ನೇರವಾಗಿ ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ನಿಂದ ತೆರೆಯಿರಿ' : 'Opens directly like a native app'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#6D4C41] hover:bg-[#FAF8F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="bg-[#FAF8F2] rounded-xl p-4 text-sm text-[#2A211B] space-y-2 border border-[#E5DEC9]">
                <p className="font-semibold flex items-center gap-1.5 text-[#2E7D32]">
                  <Smartphone className="w-4 h-4" />
                  {lang === 'kn' ? 'iPhone / iPad (Safari):' : 'On iPhone / iPad (Safari):'}
                </p>
                <p>
                  {lang === 'kn'
                    ? '1. ಕೆಳಗಿನ Share ಬಟನ್ ಒತ್ತಿ.'
                    : '1. Tap the Share button in the Safari toolbar.'}
                </p>
                <p>
                  {lang === 'kn'
                    ? '2. "Add to Home Screen" ಆಯ್ಕೆ ಮಾಡಿ ಮತ್ತು Add ಒತ್ತಿ.'
                    : '2. Scroll down and tap "Add to Home Screen", then tap Add.'}
                </p>
              </div>
            ) : (
              <div className="bg-[#FAF8F2] rounded-xl p-4 text-sm text-[#2A211B] space-y-2 border border-[#E5DEC9]">
                <p className="font-semibold flex items-center gap-1.5 text-[#2E7D32]">
                  <Smartphone className="w-4 h-4" />
                  {lang === 'kn' ? 'Android / Desktop (Chrome / Edge):' : 'On Android / Desktop (Chrome / Edge):'}
                </p>
                <p>
                  {lang === 'kn'
                    ? '1. ಮೊದಲು ಈ ಆ್ಯಪ್ ಅನ್ನು ಅದರ ಪ್ರತ್ಯೇಕ ಲಿಂಕ್‌ನಲ್ಲಿ ತೆರೆಯಿರಿ (AI Studio ಚೌಕಟ್ಟಿನ ಹೊರಗೆ).'
                    : '1. Open your deployed/shared app link directly in Chrome or Edge (outside the AI Studio editor).'}
                </p>
                <p>
                  {lang === 'kn'
                    ? '2. ಬ್ರೌಸರ್ ಮೆನು (⋮) → "Install app" ಅಥವಾ "Add to Home screen" ಒತ್ತಿ.'
                    : '2. Tap the Install icon in the address bar or Menu (⋮) → "Install app" / "Add to Home screen".'}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-3 rounded-xl bg-[#2E7D32] text-white font-semibold text-sm hover:bg-[#256628] cursor-pointer min-h-[44px]"
            >
              {lang === 'kn' ? 'ಸರಿ' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const { lang } = useApp();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#6D4C41] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        {lang === 'kn'
          ? 'ಆಫ್‌ಲೈನ್ ಮೋಡ್ — ಉಳಿಸಿದ ಮಾಹಿತಿ ತೋರಿಸಲಾಗುತ್ತಿದೆ.'
          : 'Offline Mode — Showing cached market data.'}
      </span>
    </div>
  );
};
