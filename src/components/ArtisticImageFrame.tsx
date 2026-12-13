import { useEffect, useState } from 'react';
import { BookOpen, Compass, Headphones, Sparkles } from 'lucide-react';

type FallbackTheme = 'studio' | 'lesson' | 'worksheet' | 'vocab';

interface ArtisticImageFrameProps {
  src: string;
  alt: string;
  theme?: FallbackTheme;
  className?: string;
  imgClassName?: string;
}

export function ArtisticImageFrame({
  src,
  alt,
  theme = 'studio',
  className = '',
  imgClassName = 'w-full h-full object-cover',
}: ArtisticImageFrameProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const fallbackPalette: Record<
    FallbackTheme,
    { bg: string; accent: string; label: string }
  > = {
    studio: {
      bg: 'from-[#EFF8FF] via-[#FFFDF7] to-[#ECFDF5]',
      accent: 'text-[#0284C7]',
      label: 'Góc học tập sáng tạo',
    },
    lesson: {
      bg: 'from-[#FFFBEB] via-[#FFFDF7] to-[#EFF8FF]',
      accent: 'text-[#B45309]',
      label: 'Sổ tay bài giảng',
    },
    worksheet: {
      bg: 'from-[#FFFBEB] via-[#FFFDF7] to-[#E0F2FE]',
      accent: 'text-[#0284C7]',
      label: 'Phiếu khám phá kiến thức',
    },
    vocab: {
      bg: 'from-[#ECFDF5] via-[#FFFDF7] to-[#EFF8FF]',
      accent: 'text-[#059669]',
      label: 'Phòng luyện từ vựng & nghe',
    },
  };

  const activeFallback = fallbackPalette[theme];

  return (
    <div className={`relative overflow-hidden bg-[#F8FBFF] ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={imgClassName}
        />
      ) : (
        <div
          className={`w-full h-full min-h-[180px] bg-gradient-to-br ${activeFallback.bg} flex flex-col items-center justify-center p-6 text-center`}
        >
          <div className={`w-12 h-12 rounded-2xl bg-white/90 border border-[#BFDBFE] flex items-center justify-center ${activeFallback.accent}`}>
            {theme === 'lesson' ? (
              <BookOpen className="w-6 h-6" />
            ) : theme === 'worksheet' ? (
              <Compass className="w-6 h-6" />
            ) : theme === 'vocab' ? (
              <Headphones className="w-6 h-6" />
            ) : (
              <Sparkles className="w-6 h-6" />
            )}
          </div>
          <p className="mt-3 text-xs font-bold text-[#0F2744]">
            {activeFallback.label}
          </p>
        </div>
      )}
    </div>
  );
}
