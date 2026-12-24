import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { SiteStarLogo } from './SiteStarLogo';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  error: string | null;
  loading: boolean;
}

const HERO_IMG = '/src/assets/images/sitist_hero_site_1797787938002.jpg';
const CEMENT_IMG = '/src/assets/images/sitist_cement_bags_1797787939123.jpg';
const REBAR_IMG = '/src/assets/images/sitist_steel_rebar_1797787937864.jpg';

export function AuthGate({ onSignIn, error, loading }: AuthGateProps) {
  const [heroFailed, setHeroFailed] = useState(false);
  const [cementFailed, setCementFailed] = useState(false);
  const [rebarFailed, setRebarFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F0F4F2] flex flex-col">
      <header className="w-full bg-[#008069] border-b border-[#006B58]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 shrink-0">
            <SiteStarLogo size={32} variant="light" />
            <span className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
              Site<span className="text-[#25D366]">Star</span>
            </span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-white/85">
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Progress
            </a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Stock
            </a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Reports
            </a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Checklist
            </a>
          </nav>
          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={loading}
            className="px-4 py-2 text-sm font-bold text-[#005C4B] bg-[#D9FDD3] hover:bg-[#C4F4BC] active:scale-[0.98] disabled:opacity-60 rounded-lg transition-all whitespace-nowrap shrink-0"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-8 sm:py-12">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="lg:col-span-5 bg-white border border-[#E2E5E9] rounded-xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#475569] tracking-normal">
                Site Supervisor Workspace
              </p>
              <h1 className="mt-3 text-[clamp(2rem,3.4vw,2.75rem)] font-bold leading-[1.1] tracking-tight text-[#0F172A] [text-wrap:balance]">
                Stock, attendance, and daily reports in one place.
              </h1>
              <p className="mt-4 text-[15px] leading-relaxed text-[#475569]">
                Count cement bags and custom site materials with automatic usage timestamps, capture delivery photos, log crew attendance, and finish your day with a ready-to-share engineer report.
              </p>

              <ul className="mt-6 space-y-3 text-sm text-[#334155]">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
                  <span>Tap minus on Cement (or any item) to auto-stamp date, time, and slab area used</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
                  <span>WhatsApp-style delivery photo inbox and daily progress chatbox</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
                  <span>Fitters, Carpenters, and Masons attendance with instant total</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E2E5E9]">
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={loading}
                className="w-full min-h-[48px] px-5 py-3 bg-[#008069] hover:bg-[#016A57] disabled:opacity-60 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <span>{loading ? 'Connecting Google account...' : 'Continue with Google'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
              {error && (
                <p className="mt-3 text-xs text-[#B91C1C]" role="alert">
                  {error}
                </p>
              )}
              <p className="mt-3 text-xs text-[#64748B]">
                Your logs, counters, and daily reports sync securely to your own account.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-[#E2E5E9] min-h-[280px] bg-[#1E293B]">
            {!heroFailed ? (
              <img
                src={HERO_IMG}
                alt="Concrete construction site with organized cement pallets and steel columns"
                referrerPolicy="no-referrer"
                onError={() => setHeroFailed(true)}
                className="w-full h-full lg:h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#005C4B] to-[#004A3C] flex items-end p-6">
                <p className="text-white/90 font-display text-base font-bold">SiteStar Field Operations</p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent pointer-events-none" />
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <p className="font-mono text-xs text-white/80 tabular-nums">
                Cement · Rebar · Sand · Attendance · Daily Log
              </p>
              <p className="mt-1 text-base sm:text-lg font-semibold leading-snug">
                Built for fast field entry and clear engineer handoffs.
              </p>
            </div>
          </div>
        </section>

        <section id="workflow" className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-[#E2E5E9] rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[16/9] bg-[#E2E8F0] overflow-hidden">
              {!cementFailed ? (
                <img
                  src={CEMENT_IMG}
                  alt="Neatly stacked Portland cement bags on wooden pallets"
                  referrerPolicy="no-referrer"
                  onError={() => setCementFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#CBD5E1] to-[#94A3B8]" />
              )}
            </div>
            <div className="p-5">
              <h2 className="text-base font-semibold text-[#0F172A]">Cement & Custom Stock</h2>
              <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                See exact counts (2,000 / 2k bags). Tap minus when casting a slab to log quantity, purpose, and exact timestamp automatically.
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E2E5E9] rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[16/9] bg-[#E2E8F0] overflow-hidden">
              {!rebarFailed ? (
                <img
                  src={REBAR_IMG}
                  alt="Bundled steel reinforcement bars stacked on concrete blocks"
                  referrerPolicy="no-referrer"
                  onError={() => setRebarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#CBD5E1] to-[#94A3B8]" />
              )}
            </div>
            <div className="p-5">
              <h2 className="text-base font-semibold text-[#0F172A]">Delivery Photo Inbox</h2>
              <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                Snap photos or videos of incoming trucks and material stacks, attach the date and delivery note in a familiar chat stream.
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E2E5E9] rounded-xl p-5 flex flex-col justify-between">
            <div>
              <p className="font-mono text-xs text-[#64748B] tabular-nums">Sample End-of-Day Output</p>
              <div className="mt-3 pt-3 border-t border-[#E2E5E9] space-y-2 font-mono text-xs text-[#334155] tabular-nums">
                <div className="flex justify-between">
                  <span>Fitters</span>
                  <span>12+1</span>
                </div>
                <div className="flex justify-between">
                  <span>Carpenters</span>
                  <span>8+1</span>
                </div>
                <div className="flex justify-between">
                  <span>Masons</span>
                  <span>10+1</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#E2E5E9] font-semibold text-[#0F172A]">
                  <span>Total (30+3)</span>
                  <span>33</span>
                </div>
              </div>
            </div>
            <div className="mt-5">
              <h2 className="text-base font-semibold text-[#0F172A]">Finish My Day</h2>
              <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                Compile attendance, stock used, chat updates, and media into one clean engineer-ready report in a single tap.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-5 sm:px-8 pb-8 pt-2">
        <hr className="border-t border-[#DCE4E0] mb-4" />
        <p className="text-center text-xs text-[#667781]">
          <span className="font-display font-bold text-[#005C4B]">SiteStar</span>
          <span aria-hidden="true"> · </span>
          Made by <span className="font-semibold text-[#3B4A54]">Swapnil Bansode</span>
        </p>
      </footer>
    </div>
  );
}
