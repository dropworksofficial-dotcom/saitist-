import React from 'react';
import { SiteStarLogo } from './SiteStarLogo';

interface LoadingSplashProps {
  exiting?: boolean;
}

export function LoadingSplash({ exiting = false }: LoadingSplashProps) {
  return (
    <div
      className={`fixed inset-0 z-50 bg-gradient-to-b from-[#008069] via-[#006B58] to-[#004A3C] flex flex-col items-center justify-between px-6 py-10 text-white transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Loading SiteStar"
    >
      <div className="h-6" aria-hidden="true" />

      <div className="flex flex-col items-center text-center splash-enter">
        <div className="p-2 rounded-[22px] bg-white/10 shadow-xl shadow-black/20 ring-1 ring-white/20">
          <SiteStarLogo size={76} variant="light" />
        </div>
        <h1 className="mt-5 font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
          Site<span className="text-[#25D366]">Star</span>
        </h1>
        <p className="mt-2 text-sm font-medium text-[#D9FDD3]/90 tracking-wide">
          Site Progress · Stock · Reports · Checklist
        </p>

        <div className="mt-7 w-40 h-1 rounded-full bg-white/20 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-[#25D366] splash-bar" />
        </div>
      </div>

      <div className="w-full max-w-xs flex flex-col items-center gap-3">
        <hr className="w-full border-t border-white/20" />
        <p className="text-xs font-medium text-[#D9FDD3]/90 tracking-wide">
          Made by <span className="font-semibold text-white">Swapnil Bansode</span>
        </p>
      </div>
    </div>
  );
}
