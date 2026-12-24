import React, { useRef, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, Lock, User } from 'lucide-react';
import { LIMITS } from '../lib/types';
import { SiteStarLogo } from './SiteStarLogo';

interface AuthGateProps {
  onSignIn: (name: string, password: string) => Promise<void>;
  onSignUp: (name: string, password: string) => Promise<void>;
  error: string | null;
  loading: boolean;
  onClearError: () => void;
}

const HERO_IMG = '/src/assets/images/sitist_hero_site_1797787938002.jpg';
const CEMENT_IMG = '/src/assets/images/sitist_cement_bags_1797787939123.jpg';
const REBAR_IMG = '/src/assets/images/sitist_steel_rebar_1797787937864.jpg';

export function AuthGate({
  onSignIn,
  onSignUp,
  error,
  loading,
  onClearError,
}: AuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [heroFailed, setHeroFailed] = useState(false);
  const [cementFailed, setCementFailed] = useState(false);
  const [rebarFailed, setRebarFailed] = useState(false);

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const switchMode = (nextMode: 'signin' | 'signup') => {
    setMode(nextMode);
    setLocalError(null);
    onClearError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setLocalError('Enter your name (at least 2 characters).');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    setLocalError(null);
    if (mode === 'signin') {
      await onSignIn(trimmedName, password);
    } else {
      await onSignUp(trimmedName, password);
    }
  };

  const displayedError = localError || error;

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
            onClick={() => nameInputRef.current?.focus()}
            className="px-4 py-2 text-sm font-bold text-[#005C4B] bg-[#D9FDD3] hover:bg-[#C4F4BC] active:scale-[0.98] rounded-lg transition-all whitespace-nowrap shrink-0"
          >
            Sign in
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
              <h1 className="mt-2 font-display text-[clamp(1.75rem,3vw,2.45rem)] font-extrabold leading-[1.1] tracking-tight text-[#0F172A] [text-wrap:balance]">
                Stock, progress, reports, and checklist in one place.
              </h1>

              {/* Mode Switcher: Sign in vs Create account */}
              <div
                className="mt-5 grid grid-cols-2 gap-1 p-1 bg-[#EEF5F1] rounded-xl border border-[#DCE4E0]"
                role="tablist"
                aria-label="Account access mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => switchMode('signin')}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold transition-all ${
                    mode === 'signin'
                      ? 'bg-white text-[#005C4B] shadow-xs'
                      : 'text-[#54656F] hover:text-[#111B21]'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold transition-all ${
                    mode === 'signup'
                      ? 'bg-white text-[#005C4B] shadow-xs'
                      : 'text-[#54656F] hover:text-[#111B21]'
                  }`}
                >
                  Create account
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Your Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={nameInputRef}
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={LIMITS.supervisorName}
                      autoComplete="username"
                      placeholder="e.g., Swapnil Bansode"
                      className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#008069] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={6}
                      maxLength={128}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      placeholder={mode === 'signup' ? 'Create a password (min 6 chars)' : 'Enter your password'}
                      className="w-full min-h-[46px] pl-10 pr-12 py-2.5 text-sm bg-[#F8FAF9] border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#008069] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] rounded-md"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {displayedError && (
                  <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 leading-relaxed" role="alert">
                    {displayedError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] px-5 py-3 bg-[#008069] hover:bg-[#016A57] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-bold rounded-lg flex items-center justify-center gap-2 transition-all whitespace-nowrap"
                >
                  <span>
                    {loading
                      ? mode === 'signin'
                        ? 'Signing in...'
                        : 'Creating account...'
                      : mode === 'signin'
                        ? 'Sign in to SiteStar'
                        : 'Create account & enter'}
                  </span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            </div>

            <div className="mt-6 pt-5 border-t border-[#E2E5E9]">
              <ul className="space-y-2 text-xs text-[#475569]">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#15803D] mt-0.5 shrink-0" />
                  <span>Enter your name and password once per device to stay signed in</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#15803D] mt-0.5 shrink-0" />
                  <span>Use the same name and password on any new device to sync all site records</span>
                </li>
              </ul>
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
                Progress · Stock · Reports · Checklist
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
              <h2 className="text-base font-semibold text-[#0F172A]">Cement & Exact Stock</h2>
              <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                See exact counts (e.g. 2,988 bags remaining). Log cement usage to Casting Registry with timestamps automatically.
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
              <h2 className="text-base font-semibold text-[#0F172A]">WhatsApp-Style Site Groups</h2>
              <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                Separate Attendance, Casting Registry, Delivery / Material, Sent to Other Site, and General Chat sections.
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
              <h2 className="text-base font-semibold text-[#0F172A]">Finish My Day & Checklist</h2>
              <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                Copy clean engineer-ready daily reports to clipboard in one tap and track Remaining vs Done site tasks.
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
