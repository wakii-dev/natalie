interface BrandLogoProps {
  size?: 'sm' | 'md';
  showSubtitle?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 'md',
  showSubtitle = false,
  className = '',
}: BrandLogoProps) {
  const isSmall = size === 'sm';

  return (
    <span className={`group inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Custom Storybook Atelier Emblem */}
      <svg
        viewBox="0 0 48 48"
        aria-hidden="true"
        className={`${
          isSmall ? 'w-9 h-9' : 'w-11 h-11'
        } shrink-0 transition-transform duration-300 ease-out group-hover:-rotate-3 group-hover:scale-105`}
        fill="none"
      >
        {/* Bright sunlit sky paper badge backing */}
        <rect
          x="3"
          y="5"
          width="42"
          height="38"
          rx="12"
          fill="#EFF8FF"
          stroke="#BFDBFE"
          strokeWidth="1.8"
        />

        {/* Open storybook cover */}
        <path
          d="M8.5 18.5c0-1.6 1.3-2.8 2.9-2.5L24 18.4l12.6-2.4c1.6-.3 2.9.9 2.9 2.5v14.8c0 1.3-.9 2.4-2.2 2.6L24 38.4l-13.3-2.5c-1.3-.2-2.2-1.3-2.2-2.6V18.5Z"
          fill="#0284C7"
          stroke="#0F2744"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Crisp white open pages */}
        <path
          d="M11.5 16.5c4.2-.6 8.6.4 12.5 2.7v15.4c-3.8-1.9-8.1-2.8-12.5-2.3V16.5Z"
          fill="#FFFFFF"
          stroke="#0F2744"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M36.5 16.5c-4.2-.6-8.6.4-12.5 2.7v15.4c3.8-1.9 8.1-2.8 12.5-2.3V16.5Z"
          fill="#FFFFFF"
          stroke="#0F2744"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Handwritten ink lines inside left page */}
        <path
          d="M14.5 21.5c2-.2 4 .2 5.8.9M14.5 25.5c2-.2 4 .2 5.8.9"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Emerald bookmark ribbon */}
        <path
          d="M27.5 18.2v11.6l2.3-1.8 2.3 1.8V17.4"
          fill="#158D64"
          stroke="#0F2744"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Rising golden learning star above the open book */}
        <path
          d="m24 4.5 1.8 4.1 4.4.5-3.3 2.9.9 4.3-3.8-2.2-3.8 2.2.9-4.3-3.3-2.9 4.4-.5L24 4.5Z"
          fill="#F59E0B"
          stroke="#0F2744"
          strokeWidth="1.5"
          strokeLinejoin="round"
          className="origin-[24px_11px] atelier-twinkle"
        />

        {/* Tiny joyful sparkle dot */}
        <circle cx="37.5" cy="9.5" r="2" fill="#0284C7" className="atelier-twinkle-delayed" />
      </svg>

      {/* Wordmark */}
      <span className="flex flex-col text-left leading-none">
        <span
          className={`font-display font-extrabold tracking-tight whitespace-nowrap ${
            isSmall ? 'text-[15px] sm:text-base' : 'text-[17px] sm:text-xl'
          }`}
        >
          <span className="text-[#0F2744]">Học cùng </span>
          <span className="text-[#0284C7] group-hover:text-[#0369A1] transition-colors">
            Ms.Như
          </span>
        </span>
        {showSubtitle && (
          <span className="mt-1 text-[10px] sm:text-[11px] font-semibold tracking-wide text-[#64748B] whitespace-nowrap">
            Cambridge Flyers · Prepare 3
          </span>
        )}
      </span>
    </span>
  );
}
