import React from 'react';

interface SiteStarLogoProps {
  size?: number;
  variant?: 'emerald' | 'light' | 'badge';
  className?: string;
}

/**
 * Geometric SiteStar brand emblem combining a structural site-corner frame
 * with a bold four-point star representing peak field execution.
 */
export function SiteStarLogo({
  size = 32,
  variant = 'emerald',
  className = '',
}: SiteStarLogoProps) {
  if (variant === 'badge') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="16" fill="#008069" />
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="13"
          stroke="#25D366"
          strokeOpacity="0.45"
          strokeWidth="2"
        />
        <path
          d="M16 24V18C16 16.8954 16.8954 16 18 16H24"
          stroke="#D9FDD3"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M40 16H46C47.1046 16 48 16.8954 48 18V24"
          stroke="#D9FDD3"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M48 40V46C48 47.1046 47.1046 48 46 48H40"
          stroke="#D9FDD3"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M24 48H18C16.8954 48 16 47.1046 16 46V40"
          stroke="#D9FDD3"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M32 18L35.45 27.55L45 31L35.45 34.45L32 44L28.55 34.45L19 31L28.55 27.55L32 18Z"
          fill="#25D366"
        />
        <circle cx="32" cy="31" r="3.2" fill="#FFFFFF" />
      </svg>
    );
  }

  const isLight = variant === 'light';
  const frameBg = isLight ? 'rgba(255,255,255,0.16)' : '#008069';
  const cornerStroke = isLight ? '#D9FDD3' : '#FFFFFF';
  const starFill = isLight ? '#25D366' : '#25D366';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill={frameBg} />
      <path
        d="M17 24V19C17 17.8954 17.8954 17 19 17H24"
        stroke={cornerStroke}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M40 17H45C46.1046 17 47 17.8954 47 19V24"
        stroke={cornerStroke}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M47 40V45C47 46.1046 46.1046 47 45 47H40"
        stroke={cornerStroke}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 47H19C17.8954 47 17 46.1046 17 45V40"
        stroke={cornerStroke}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M32 19L35.2 28.8L45 32L35.2 35.2L32 45L28.8 35.2L19 32L28.8 28.8L32 19Z"
        fill={starFill}
      />
      <circle cx="32" cy="32" r="3" fill="#FFFFFF" />
    </svg>
  );
}
