import React, { useState, useEffect } from 'react';
import {
  Leaf,
  Flower2,
  Droplets,
  Sprout,
  ShieldCheck,
  Package,
  Wrench,
  Sun,
} from 'lucide-react';

interface BotanicalVisualProps {
  imageUrl?: string;
  visualKey: string;
  alt: string;
  className?: string;
  imgClassName?: string;
}

const VISUAL_THEMES: Record<
  string,
  { bg: string; darkBg: string; accent: string; secondary: string; glyph: 'leaf' | 'flower' | 'droplet' | 'sprout' | 'shield' | 'pot' | 'tool' | 'sun' }
> = {
  monstera: { bg: 'from-[#E8F1E6] to-[#D4E6D0]', darkBg: 'dark:from-[#1B2B21] dark:to-[#132018]', accent: '#174E38', secondary: '#4F8A5B', glyph: 'leaf' },
  snake: { bg: 'from-[#EBF2E8] to-[#D7E4D3]', darkBg: 'dark:from-[#19281F] dark:to-[#111C15]', accent: '#174E38', secondary: '#6A9A65', glyph: 'leaf' },
  'peace-lily': { bg: 'from-[#F1F6EF] to-[#DFECDA]', darkBg: 'dark:from-[#1A261F] dark:to-[#141E18]', accent: '#174E38', secondary: '#77A47D', glyph: 'flower' },
  'zz-plant': { bg: 'from-[#E6F0E4] to-[#D3E3CF]', darkBg: 'dark:from-[#16261D] dark:to-[#101C15]', accent: '#134430', secondary: '#4F8A5B', glyph: 'leaf' },
  'areca-palm': { bg: 'from-[#EBF4E8] to-[#D5E6CE]', darkBg: 'dark:from-[#1A2A20] dark:to-[#131F18]', accent: '#1F5C41', secondary: '#679E68', glyph: 'sun' },
  tulsi: { bg: 'from-[#EFF6EC] to-[#DCEAD6]', darkBg: 'dark:from-[#1D2B20] dark:to-[#141F17]', accent: '#235B3F', secondary: '#5D985D', glyph: 'leaf' },
  aloe: { bg: 'from-[#E9F3EC] to-[#D2E7D8]', darkBg: 'dark:from-[#182921] dark:to-[#121E18]', accent: '#1F6047', secondary: '#66A684', glyph: 'leaf' },
  bougainvillea: { bg: 'from-[#F7EEF1] to-[#EBDCE1]', darkBg: 'dark:from-[#291C22] dark:to-[#1E1419]', accent: '#82314F', secondary: '#B05776', glyph: 'flower' },
  jasmine: { bg: 'from-[#F3F6EF] to-[#E2EBDC]', darkBg: 'dark:from-[#1E2720] dark:to-[#161D17]', accent: '#2F5C3F', secondary: '#7DA27A', glyph: 'flower' },
  succulent: { bg: 'from-[#EAF2EE] to-[#D4E4DC]', darkBg: 'dark:from-[#192823] dark:to-[#121E1A]', accent: '#2C6253', secondary: '#699C8C', glyph: 'sprout' },
  cactus: { bg: 'from-[#F2F3EA] to-[#E1E5D3]', darkBg: 'dark:from-[#23261B] dark:to-[#191C14]', accent: '#3B5E38', secondary: '#7E965F', glyph: 'sun' },
  lemon: { bg: 'from-[#F4F5E6] to-[#E6E9CA]', darkBg: 'dark:from-[#242718] dark:to-[#1A1D12]', accent: '#456024', secondary: '#A59E39', glyph: 'sun' },
  tomato: { bg: 'from-[#F6EFEA] to-[#EADAD1]', darkBg: 'dark:from-[#2A1E1B] dark:to-[#1F1614]', accent: '#8A3E2A', secondary: '#4F8A5B', glyph: 'sprout' },
  'pink-princess': { bg: 'from-[#F4ECEE] to-[#E5D7DB]', darkBg: 'dark:from-[#281C21] dark:to-[#1C1418]', accent: '#5A2B3D', secondary: '#B56E87', glyph: 'leaf' },
  pothos: { bg: 'from-[#EAF3E5] to-[#D4E6C9]', darkBg: 'dark:from-[#19291C] dark:to-[#121E14]', accent: '#1F5738', secondary: '#659E59', glyph: 'leaf' },
  'seeds-flower': { bg: 'from-[#F5F2EA] to-[#E7E0CE]', darkBg: 'dark:from-[#25221B] dark:to-[#1B1813]', accent: '#685028', secondary: '#4F8A5B', glyph: 'flower' },
  'seeds-veg': { bg: 'from-[#EEF4EB] to-[#DCE8D4]', darkBg: 'dark:from-[#1B261C] dark:to-[#141C14]', accent: '#235A36', secondary: '#6A9759', glyph: 'sprout' },
  'seeds-fruit': { bg: 'from-[#F5EEF0] to-[#E8DADF]', darkBg: 'dark:from-[#261D20] dark:to-[#1C1517]', accent: '#753447', secondary: '#5C8D5B', glyph: 'sprout' },
  'seeds-herb': { bg: 'from-[#ECF3EC] to-[#D8E7D8]', darkBg: 'dark:from-[#1A271D] dark:to-[#121C14]', accent: '#1F5438', secondary: '#5F936A', glyph: 'leaf' },
  'seeds-organic': { bg: 'from-[#EFF4E8] to-[#DCE6CE]', darkBg: 'dark:from-[#1C261A] dark:to-[#141C13]', accent: '#2A5934', secondary: '#779A5A', glyph: 'sprout' },
  seeds: { bg: 'from-[#F0F4EB] to-[#DCE6D3]', darkBg: 'dark:from-[#1C261B] dark:to-[#141C13]', accent: '#23593B', secondary: '#648F58', glyph: 'sprout' },
  'fertilizer-compost': { bg: 'from-[#EFECE6] to-[#DFD9CE]', darkBg: 'dark:from-[#23201B] dark:to-[#191613]', accent: '#4A3F32', secondary: '#4F8A5B', glyph: 'package' as 'pot' },
  'fertilizer-liquid': { bg: 'from-[#E9F2EC] to-[#D4E6D9]', darkBg: 'dark:from-[#18271F] dark:to-[#111D16]', accent: '#174E38', secondary: '#3E876D', glyph: 'droplet' },
  'fertilizer-soil': { bg: 'from-[#EFECE7] to-[#DFD7CC]', darkBg: 'dark:from-[#221F1A] dark:to-[#181612]', accent: '#544332', secondary: '#5A8455', glyph: 'pot' },
  'fertilizer-npk': { bg: 'from-[#ECF2F0] to-[#D6E4DF]', darkBg: 'dark:from-[#192623] dark:to-[#121C1A]', accent: '#24584C', secondary: '#5D8F82', glyph: 'droplet' },
  'fertilizer-bloom': { bg: 'from-[#F3EFE8] to-[#E5DDD0]', darkBg: 'dark:from-[#24201A] dark:to-[#1A1712]', accent: '#624A32', secondary: '#7B9962', glyph: 'flower' },
  fertilizer: { bg: 'from-[#EFECE6] to-[#E1DBCE]', darkBg: 'dark:from-[#22201B] dark:to-[#191713]', accent: '#4B4033', secondary: '#4F8A5B', glyph: 'droplet' },
  'medicine-neem': { bg: 'from-[#EAF2E8] to-[#D5E6D0]', darkBg: 'dark:from-[#18281C] dark:to-[#121D15]', accent: '#174E38', secondary: '#5A9459', glyph: 'shield' },
  'medicine-fungicide': { bg: 'from-[#E9F1F0] to-[#D4E3E1]', darkBg: 'dark:from-[#182625] dark:to-[#111C1B]', accent: '#1E5450', secondary: '#528E88', glyph: 'shield' },
  'medicine-bio': { bg: 'from-[#EDF4EB] to-[#D7E7D3]', darkBg: 'dark:from-[#19281B] dark:to-[#121D14]', accent: '#1F5738', secondary: '#699C64', glyph: 'shield' },
  'medicine-spray': { bg: 'from-[#ECF3EE] to-[#D5E6DA]', darkBg: 'dark:from-[#18271E] dark:to-[#121D16]', accent: '#1D523E', secondary: '#589476', glyph: 'droplet' },
  medicine: { bg: 'from-[#EAF2EB] to-[#D3E5D6]', darkBg: 'dark:from-[#18271D] dark:to-[#121C15]', accent: '#174E38', secondary: '#4F8A5B', glyph: 'shield' },
  'ceramic-pots': { bg: 'from-[#F1EFE9] to-[#E3DFD5]', darkBg: 'dark:from-[#23211D] dark:to-[#191815]', accent: '#174E38', secondary: '#6B7E6A', glyph: 'pot' },
  'pot-selfwater': { bg: 'from-[#ECF2EE] to-[#D8E5DD]', darkBg: 'dark:from-[#1A261F] dark:to-[#131C17]', accent: '#1E503D', secondary: '#628F7C', glyph: 'pot' },
  'pot-hanging': { bg: 'from-[#F2EFEA] to-[#E3DDD4]', darkBg: 'dark:from-[#23201C] dark:to-[#191714]', accent: '#485A46', secondary: '#829578', glyph: 'pot' },
  'pot-growbag': { bg: 'from-[#EDEBE7] to-[#DDD8D0]', darkBg: 'dark:from-[#211F1C] dark:to-[#181614]', accent: '#3F4A3E', secondary: '#5F7F5B', glyph: 'pot' },
  tools: { bg: 'from-[#F0F2EC] to-[#DDE3D6]', darkBg: 'dark:from-[#1E241C] dark:to-[#161B14]', accent: '#274C38', secondary: '#7B684C', glyph: 'tool' },
  'soil-mix': { bg: 'from-[#EDEAE4] to-[#DCD6CB]', darkBg: 'dark:from-[#211E19] dark:to-[#181512]', accent: '#4B3E31', secondary: '#547D55', glyph: 'pot' },
  'watering-can': { bg: 'from-[#E9F1EC] to-[#D4E3DA]', darkBg: 'dark:from-[#19261E] dark:to-[#121C16]', accent: '#174E38', secondary: '#548C70', glyph: 'droplet' },
  'plant-stand': { bg: 'from-[#F2EDE6] to-[#E3D9CB]', darkBg: 'dark:from-[#241F19] dark:to-[#1A1612]', accent: '#62482C', secondary: '#4F8A5B', glyph: 'tool' },
  sprayer: { bg: 'from-[#ECF2ED] to-[#D6E4D9]', darkBg: 'dark:from-[#1A261D] dark:to-[#131C15]', accent: '#1D523A', secondary: '#61906C', glyph: 'droplet' },
};

export const BotanicalVisual: React.FC<BotanicalVisualProps> = ({
  imageUrl,
  visualKey,
  alt,
  className = '',
  imgClassName = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);
  const theme = VISUAL_THEMES[visualKey] || VISUAL_THEMES.monstera;

  if (imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#F2F7F1] dark:bg-[#18221C] ${className}`}>
        <img
          src={imageUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      </div>
    );
  }

  const renderGlyph = () => {
    const props = { className: 'w-10 h-10 opacity-90', style: { color: theme.accent }, strokeWidth: 1.6 };
    switch (theme.glyph) {
      case 'flower':
        return <Flower2 {...props} />;
      case 'droplet':
        return <Droplets {...props} />;
      case 'sprout':
        return <Sprout {...props} />;
      case 'shield':
        return <ShieldCheck {...props} />;
      case 'pot':
        return <Package {...props} />;
      case 'tool':
        return <Wrench {...props} />;
      case 'sun':
        return <Sun {...props} />;
      default:
        return <Leaf {...props} />;
    }
  };

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${theme.bg} ${theme.darkBg} flex items-center justify-center ${className}`}
      role="img"
      aria-label={alt}
    >
      {/* Subtle botanical arch silhouette */}
      <svg
        viewBox="0 0 240 180"
        className="absolute inset-0 h-full w-full opacity-35 dark:opacity-25 pointer-events-none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path
          d="M120 175 C120 120 140 80 185 38 C135 55 110 92 108 145"
          fill={theme.secondary}
          opacity="0.35"
        />
        <path
          d="M115 175 C112 128 88 92 48 56 C90 66 114 96 122 145"
          fill={theme.accent}
          opacity="0.28"
        />
        <circle cx="192" cy="40" r="46" fill={theme.secondary} opacity="0.16" />
        <path
          d="M120 180 Q120 112 120 55"
          stroke={theme.accent}
          strokeWidth="1.5"
          fill="none"
          opacity="0.25"
        />
      </svg>
      <div className="relative flex flex-col items-center justify-center gap-2 p-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/80 dark:bg-[#0F1411]/60 backdrop-blur-sm shadow-sm">
          {renderGlyph()}
        </div>
      </div>
    </div>
  );
};
