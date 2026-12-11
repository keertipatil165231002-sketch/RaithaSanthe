import React from 'react';
import { Apple, Bean, Carrot, Droplets, Flame, Sprout, Wheat } from 'lucide-react';
import type { CropCategory } from '../types.ts';

interface CategoryIconPlaceholderProps {
  category: CropCategory | string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export const CategoryIconPlaceholder: React.FC<CategoryIconPlaceholderProps> = ({
  category,
  title,
  subtitle,
  compact = false,
}) => {
  const iconClass = compact ? 'w-7 h-7' : 'w-11 h-11';

  const renderIcon = () => {
    switch (category) {
      case 'Vegetables':
        return <Carrot className={`${iconClass} text-[#2E7D32]`} />;
      case 'Fruits':
        return <Apple className={`${iconClass} text-[#2E7D32]`} />;
      case 'Grains & Millets':
        return <Wheat className={`${iconClass} text-[#6D4C41]`} />;
      case 'Pulses':
        return <Bean className={`${iconClass} text-[#6D4C41]`} />;
      case 'Spices & Coffee':
        return <Flame className={`${iconClass} text-[#6D4C41]`} />;
      case 'Oilseeds':
        return <Droplets className={`${iconClass} text-[#6D4C41]`} />;
      default:
        return <Sprout className={`${iconClass} text-[#2E7D32]`} />;
    }
  };

  if (compact) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#E8F5E9] via-[#FAF8F2] to-[#F3EFE4] select-none">
        {renderIcon()}
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#E8F5E9] via-[#FAF8F2] to-[#F3EFE4] p-5 text-center select-none">
      <div className="w-16 h-16 rounded-2xl bg-white/90 border border-[#E5DEC9] flex items-center justify-center mb-3 shadow-xs">
        {renderIcon()}
      </div>
      {title && <span className="text-sm font-bold text-[#2A211B] line-clamp-1">{title}</span>}
      {subtitle && <span className="text-xs text-[#6D4C41] mt-0.5">{subtitle}</span>}
    </div>
  );
};
