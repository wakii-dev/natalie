import type { CompanionMood } from '../utils/companion';
import type { CompanionType } from '../utils/firestoreSync';

interface CompanionMascotProps {
  type: CompanionType;
  level: number;
  mood?: CompanionMood;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function CompanionMascot({
  type,
  level,
  mood = 'happy',
  size = 'lg',
  className = '',
}: CompanionMascotProps) {
  const sizeClass =
    size === 'sm'
      ? 'w-14 h-14'
      : size === 'md'
      ? 'w-20 h-20'
      : 'w-28 h-28 sm:w-32 sm:h-32';

  const isCelebrating = mood === 'celebrating';
  const isSleepy = mood === 'sleepy';
  const isReminding = mood === 'reminding';

  const animClass = isCelebrating
    ? 'atelier-mascot-celebrate'
    : isSleepy
    ? ''
    : 'atelier-mascot-bob';

  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      className={`${sizeClass} shrink-0 select-none transition-transform duration-200 ${animClass} ${className}`}
      fill="none"
    >
      {/* Subtle grounded shadow */}
      <ellipse cx="60" cy="107" rx="34" ry="6" fill="#DCE7F5" />

      {/* Level 5 subtle golden crown halo */}
      {level >= 5 && (
        <path
          d="M44 20 50 10 60 17 70 10 76 20Z"
          fill="#FBBF24"
          stroke="#B45309"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      )}

      {/* Level 4 scholar cape */}
      {level >= 4 && (
        <path
          d="M27 62c-5 14-6 27-2 36h70c4-9 3-22-2-36l-10 6H37l-10-6Z"
          fill={
            type === 'owl'
              ? '#0369A1'
              : type === 'fox'
              ? '#B45309'
              : type === 'bird'
              ? '#0284C7'
              : type === 'fish'
              ? '#0E7490'
              : type === 'frog'
              ? '#15803D'
              : '#047857'
          }
          stroke="#0F2744"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}

      {type === 'owl' && (
        <>
          {/* Ear tufts */}
          <path
            d="M35 34 29 20l14 7M85 34l6-14-14 7"
            fill="#0284C7"
            stroke="#0F2744"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Wings */}
          <path
            d={
              isCelebrating
                ? 'M26 60c-9-11-12-20-6-26 6 2 12 10 14 20M94 60c9-11 12-20 6-26-6 2-12 10-14 20'
                : 'M28 56c-8 8-10 22-4 31 6-2 10-10 10-20M92 56c8 8 10 22 4 31-6-2-10-10-10-20'
            }
            fill="#0369A1"
            stroke="#0F2744"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Body */}
          <rect
            x="29"
            y="27"
            width="62"
            height="71"
            rx="30"
            fill="#38BDF8"
            stroke="#0F2744"
            strokeWidth="2.4"
          />
          {/* Belly */}
          <ellipse cx="60" cy="74" rx="20" ry="20" fill="#FFFFFF" />
          <path
            d="M50 70c2 2 4 2 6 0M64 70c2 2 4 2 6 0M57 78c2 2 4 2 6 0"
            stroke="#CBD5E1"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Eye mask */}
          <circle cx="47" cy="48" r="12" fill="#FFFFFF" stroke="#0F2744" strokeWidth="2" />
          <circle cx="73" cy="48" r="12" fill="#FFFFFF" stroke="#0F2744" strokeWidth="2" />
          {/* Eyes */}
          {isSleepy ? (
            <>
              <path d="M41 49c3 3 9 3 12 0" stroke="#0F2744" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M67 49c3 3 9 3 12 0" stroke="#0F2744" strokeWidth="2.5" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="48" cy="48" r="5" fill="#0F2744" />
              <circle cx="72" cy="48" r="5" fill="#0F2744" />
              <circle cx="49.5" cy="46.5" r="1.7" fill="#FFFFFF" />
              <circle cx="73.5" cy="46.5" r="1.7" fill="#FFFFFF" />
            </>
          )}
          {/* Beak */}
          <path
            d="M55 54h10l-5 8-5-8Z"
            fill="#F59E0B"
            stroke="#0F2744"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Feet */}
          <path
            d="M46 98v5M43 102h6M74 98v5M71 102h6"
            stroke="#D97706"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      )}

      {type === 'fox' && (
        <>
          {/* Fluffy tail */}
          <path
            d="M84 82c16-4 24-18 18-30-6 2-12 8-14 16l-6 14Z"
            fill="#E08A1E"
            stroke="#0F2744"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M96 60c5-3 7-7 6-8-4 1-7 4-9 8 1 0 2 0 3 0Z"
            fill="#FFFFFF"
          />
          {/* Ears */}
          <path
            d="M32 41 28 16l20 14M88 41l4-25-20 14"
            fill="#E08A1E"
            stroke="#0F2744"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M33 36 31 23l12 9M87 36l2-13-12 9" fill="#FDE68A" />
          {/* Body */}
          <rect
            x="33"
            y="58"
            width="54"
            height="40"
            rx="20"
            fill="#E08A1E"
            stroke="#0F2744"
            strokeWidth="2.4"
          />
          <ellipse cx="60" cy="81" rx="15" ry="14" fill="#FFFFFF" />
          {/* Head */}
          <ellipse
            cx="60"
            cy="47"
            rx="30"
            ry="23"
            fill="#F59E0B"
            stroke="#0F2744"
            strokeWidth="2.4"
          />
          {/* Cheeks */}
          <path
            d="M33 50c8 10 17 16 27 16s19-6 27-16c-6 0-14 2-27 10-13-8-21-10-27-10Z"
            fill="#FFFFFF"
          />
          {/* Eyes */}
          {isSleepy ? (
            <>
              <path d="M43 46c3 2.5 7 2.5 10 0" stroke="#0F2744" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M67 46c3 2.5 7 2.5 10 0" stroke="#0F2744" strokeWidth="2.5" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="48" cy="46" r="4.3" fill="#0F2744" />
              <circle cx="72" cy="46" r="4.3" fill="#0F2744" />
              <circle cx="49.3" cy="44.7" r="1.5" fill="#FFFFFF" />
              <circle cx="73.3" cy="44.7" r="1.5" fill="#FFFFFF" />
            </>
          )}
          {/* Nose & smile */}
          <ellipse cx="60" cy="54" rx="4" ry="3" fill="#0F2744" />
          <path
            d={isCelebrating ? 'M54 59c3 4 9 4 12 0' : 'M56 59c2 2 6 2 8 0'}
            stroke="#0F2744"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Paws */}
          <ellipse cx="45" cy="96" rx="7" ry="4" fill="#0F2744" />
          <ellipse cx="75" cy="96" rx="7" ry="4" fill="#0F2744" />
        </>
      )}

      {type === 'dragon' && (
        <>
          {/* Little wings */}
          <path
            d="M30 62c-12-10-16-20-10-25 8 2 14 10 16 18M90 62c12-10 16-20 10-25-8 2-14 10-16 18"
            fill="#F59E0B"
            stroke="#0F2744"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Tail */}
          <path
            d="M84 86c14-1 22-8 22-17l-5 2-3-5-6 12"
            fill="#059669"
            stroke="#0F2744"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Horns */}
          <path
            d="M42 29 36 16l12 8M78 29l6-13-12 8"
            fill="#FBBF24"
            stroke="#0F2744"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Body */}
          <rect
            x="30"
            y="27"
            width="60"
            height="70"
            rx="28"
            fill="#10B981"
            stroke="#0F2744"
            strokeWidth="2.4"
          />
          {/* Belly plates */}
          <ellipse cx="60" cy="76" rx="18" ry="18" fill="#FFFBEB" />
          <path
            d="M46 72h28M45 80h30"
            stroke="#FDE68A"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Eyes */}
          {isSleepy ? (
            <>
              <path d="M41 47c3 2.5 8 2.5 11 0" stroke="#0F2744" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M68 47c3 2.5 8 2.5 11 0" stroke="#0F2744" strokeWidth="2.5" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="47" cy="46" r="5" fill="#FFFFFF" stroke="#0F2744" strokeWidth="1.8" />
              <circle cx="73" cy="46" r="5" fill="#FFFFFF" stroke="#0F2744" strokeWidth="1.8" />
              <circle cx="47.5" cy="46" r="3" fill="#0F2744" />
              <circle cx="72.5" cy="46" r="3" fill="#0F2744" />
              <circle cx="48.5" cy="44.8" r="1.2" fill="#FFFFFF" />
              <circle cx="73.5" cy="44.8" r="1.2" fill="#FFFFFF" />
            </>
          )}
          {/* Snout & smile */}
          <ellipse cx="60" cy="56" rx="13" ry="7" fill="#A7F3D0" stroke="#0F2744" strokeWidth="1.8" />
          <circle cx="55" cy="54.5" r="1.5" fill="#0F2744" />
          <circle cx="65" cy="54.5" r="1.5" fill="#0F2744" />
          <path
            d={isCelebrating ? 'M53 58c4 3.5 10 3.5 14 0' : 'M55 58.5c3 2 7 2 10 0'}
            stroke="#0F2744"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Feet */}
          <path
            d="M42 97h10M68 97h10"
            stroke="#0F2744"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      )}

      {type === 'bird' && (
        <>
          {/* Crown tuft */}
          <path
            d="M54 27c-3-9 2-14 6-14s9 5 6 14"
            fill="#FBBF24"
            stroke="#0F2744"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Tail feathers */}
          <path
            d="M84 82c12-2 19-9 18-17l-7 2-3-5-10 12"
            fill="#0284C7"
            stroke="#0F2744"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Wings */}
          <path
            d={
              isCelebrating
                ? 'M29 58c-11-9-15-18-9-24 7 2 13 9 15 17M91 58c11-9 15-18 9-24-7 2-13 9-15 17'
                : 'M30 55c-8 6-10 18-4 26 6-2 10-8 10-16M90 55c8 6 10 18 4 26-6-2-10-8-10-16'
            }
            fill="#0284C7"
            stroke="#0F2744"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          {/* Body */}
          <ellipse
            cx="60"
            cy="62"
            rx="28"
            ry="34"
            fill="#38BDF8"
            stroke="#0F2744"
            strokeWidth="2.4"
          />
          {/* Sunny yellow breast */}
          <ellipse cx="60" cy="72" rx="18" ry="18" fill="#FEF3C7" />
          {/* Eyes */}
          {isSleepy ? (
            <>
              <path d="M43 47c3 2.5 7 2.5 10 0" stroke="#0F2744" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M67 47c3 2.5 7 2.5 10 0" stroke="#0F2744" strokeWidth="2.4" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="48" cy="47" r="4.6" fill="#0F2744" />
              <circle cx="72" cy="47" r="4.6" fill="#0F2744" />
              <circle cx="49.5" cy="45.5" r="1.6" fill="#FFFFFF" />
              <circle cx="73.5" cy="45.5" r="1.6" fill="#FFFFFF" />
            </>
          )}
          {/* Cheeks & Beak */}
          <circle cx="40" cy="54" r="4" fill="#FDA4AF" opacity="0.65" />
          <circle cx="80" cy="54" r="4" fill="#FDA4AF" opacity="0.65" />
          <path
            d="M54 51h12l-6 9-6-9Z"
            fill="#F59E0B"
            stroke="#0F2744"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Feet */}
          <path
            d="M49 95v7M46 101h6M71 95v7M68 101h6"
            stroke="#D97706"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </>
      )}

      {type === 'fish' && (
        <>
          {/* Water ripple cushion */}
          <ellipse cx="60" cy="99" rx="28" ry="6" fill="#BAE6FD" stroke="#0EA5E9" strokeWidth="1.6" />
          {/* Tail & Top Fins */}
          <path
            d="M84 78c15-3 22-14 19-24-7 2-12 7-15 13M32 62c-10-4-15-12-10-18 6 1 11 6 13 12M88 62c10-4 15-12 10-18-6 1-11 6-13 12"
            fill="#FDBA74"
            stroke="#0F2744"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Body */}
          <rect
            x="32"
            y="29"
            width="56"
            height="66"
            rx="28"
            fill="#FB923C"
            stroke="#0F2744"
            strokeWidth="2.4"
          />
          {/* Pearl Koi Spot & Belly */}
          <ellipse cx="60" cy="72" rx="18" ry="18" fill="#FFFFFF" />
          <circle cx="44" cy="40" r="7" fill="#FFFFFF" opacity="0.85" />
          {/* Eyes */}
          {isSleepy ? (
            <>
              <path d="M43 49c3 2.5 7 2.5 10 0" stroke="#0F2744" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M67 49c3 2.5 7 2.5 10 0" stroke="#0F2744" strokeWidth="2.4" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="47" cy="48" r="5" fill="#FFFFFF" stroke="#0F2744" strokeWidth="1.8" />
              <circle cx="73" cy="48" r="5" fill="#FFFFFF" stroke="#0F2744" strokeWidth="1.8" />
              <circle cx="47.5" cy="48" r="3" fill="#0F2744" />
              <circle cx="72.5" cy="48" r="3" fill="#0F2744" />
              <circle cx="48.7" cy="46.7" r="1.2" fill="#FFFFFF" />
              <circle cx="73.7" cy="46.7" r="1.2" fill="#FFFFFF" />
            </>
          )}
          {/* Barbels & cute fish lips */}
          <path
            d="M46 56c-5 2-7 6-5 9M74 56c5 2 7 6 5 9"
            stroke="#D97706"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <ellipse cx="60" cy="56" rx="5.5" ry="3.6" fill="#FDE68A" stroke="#0F2744" strokeWidth="1.8" />
        </>
      )}

      {type === 'frog' && (
        <>
          {/* Frog bulbous eye domes */}
          <circle cx="43" cy="34" r="11" fill="#4ADE80" stroke="#0F2744" strokeWidth="2.4" />
          <circle cx="77" cy="34" r="11" fill="#4ADE80" stroke="#0F2744" strokeWidth="2.4" />
          {/* Hind legs */}
          <ellipse cx="33" cy="86" rx="11" ry="12" fill="#22C55E" stroke="#0F2744" strokeWidth="2.3" />
          <ellipse cx="87" cy="86" rx="11" ry="12" fill="#22C55E" stroke="#0F2744" strokeWidth="2.3" />
          {/* Body + wide face */}
          <rect
            x="29"
            y="36"
            width="62"
            height="60"
            rx="29"
            fill="#4ADE80"
            stroke="#0F2744"
            strokeWidth="2.4"
          />
          {/* Mint belly */}
          <ellipse cx="60" cy="76" rx="20" ry="17" fill="#F0FDF4" />
          {/* Eyes inside domes */}
          {isSleepy ? (
            <>
              <path d="M38 35c3 2.5 7 2.5 10 0" stroke="#0F2744" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M72 35c3 2.5 7 2.5 10 0" stroke="#0F2744" strokeWidth="2.4" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="43" cy="34" r="6" fill="#FFFFFF" stroke="#0F2744" strokeWidth="1.6" />
              <circle cx="77" cy="34" r="6" fill="#FFFFFF" stroke="#0F2744" strokeWidth="1.6" />
              <circle cx="43.5" cy="34" r="3.4" fill="#0F2744" />
              <circle cx="76.5" cy="34" r="3.4" fill="#0F2744" />
              <circle cx="44.8" cy="32.5" r="1.3" fill="#FFFFFF" />
              <circle cx="77.8" cy="32.5" r="1.3" fill="#FFFFFF" />
            </>
          )}
          {/* Rosy cheeks & big frog smile */}
          <ellipse cx="39" cy="51" rx="4.5" ry="2.8" fill="#FDA4AF" opacity="0.7" />
          <ellipse cx="81" cy="51" rx="4.5" ry="2.8" fill="#FDA4AF" opacity="0.7" />
          <path
            d={isCelebrating ? 'M45 50c6 8 24 8 30 0' : 'M47 51c5 5 21 5 26 0'}
            stroke="#0F2744"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Front feet */}
          <path
            d="M44 96h10M66 96h10"
            stroke="#0F2744"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </>
      )}

      {/* Level 2+ explorer scarf */}
      {level >= 2 && (
        <path
          d="M36 62c8 5 16 7 24 7s16-2 24-7l-4 7c-7 4-13 5-20 5s-13-1-20-5l-4-7Z"
          fill={type === 'fox' || type === 'bird' || type === 'fish' ? '#0284C7' : '#F59E0B'}
          stroke="#0F2744"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}

      {/* Level 3+ star crest on scarf */}
      {level >= 3 && (
        <path
          d="m60 66 2 4 4.4.6-3.2 3.1.8 4.3-4-2.1-4 2.1.8-4.3-3.2-3.1 4.4-.6 2-4Z"
          fill="#FFFFFF"
          stroke="#0F2744"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}

      {/* Subtle speech/attention indicator for reminding or celebrating */}
      {isReminding && (
        <g>
          <circle cx="98" cy="24" r="10" fill="#FFFBEB" stroke="#D97706" strokeWidth="2" />
          <path d="M98 19v6" stroke="#B45309" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="98" cy="29" r="1.4" fill="#B45309" />
        </g>
      )}
      {isCelebrating && (
        <g>
          <path
            d="m98 16 2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.3-4.5 2.3.9-5-3.6-3.5 5-.7L98 16Z"
            fill="#FBBF24"
            stroke="#B45309"
            strokeWidth="1.6"
            strokeLinejoin="round"
            className="origin-[98px_23px] atelier-twinkle"
          />
          <circle cx="22" cy="24" r="2.6" fill="#F59E0B" className="atelier-twinkle-delayed" />
          <circle cx="104" cy="40" r="2.2" fill="#0284C7" className="atelier-twinkle" />
        </g>
      )}
    </svg>
  );
}
