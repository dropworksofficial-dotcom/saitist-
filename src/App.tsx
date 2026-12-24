import React, { useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ClipboardCheck,
  ListChecks,
  LogOut,
  MessagesSquare,
  PackageCheck,
  Settings,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ChecklistSection } from './components/ChecklistSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingSplash } from './components/LoadingSplash';
import { ReportsSection } from './components/ReportsSection';
import { SiteSettingsModal } from './components/SiteSettingsModal';
import { SiteStarLogo } from './components/SiteStarLogo';
import { StockSection } from './components/StockSection';
import { TeamsProgressSection } from './components/TeamsProgressSection';
import {
  auth,
  db,
  friendlyAuthError,
  handleFirestoreError,
  nameToInternalEmail,
  OperationType,
} from './lib/firebase';
import { defaultProfileForUser, saveSiteProfile } from './lib/firestoreApi';
import { clampString, getTodayKey } from './lib/format';
import {
  LIMITS,
  type AttendanceRecord,
  type ChecklistItem,
  type DailyReport,
  type InventoryItem,
  type InventoryLog,
  type NavSection,
  type SiteMessage,
  type SiteProfile,
} from './lib/types';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'teams', label: 'Site Progress', shortLabel: 'Progress', icon: MessagesSquare },
  { id: 'stock', label: 'Stock Inventory', shortLabel: 'Stock', icon: PackageCheck },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: ClipboardCheck },
  { id: 'checklist', label: 'Checklist', shortLabel: 'Checklist', icon: ListChecks },
];

function SiteStarWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [minSplashDone, setMinSplashDone] = useState(false);
  const [splashMounted, setSplashMounted] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('teams');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayKey());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [profileDocExists, setProfileDocExists] = useState(false);
  const [profile, setProfile] = useState<SiteProfile | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [messages, setMessages] = useState<SiteMessage[]>([]);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    const t = window.setTimeout(() => setMinSplashDone(true), 950);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!authReady || !minSplashDone) return;
    const t = window.setTimeout(() => setSplashMounted(false), 320);
    return () => window.clearTimeout(t);
  }, [authReady, minSplashDone]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setProfileDocExists(false);
        setItems([]);
        setLogs([]);
        setAttendanceRecords([]);
        setMessages([]);
        setReports([]);
        setChecklistItems([]);
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setDataLoading(true);
    let pending = 7;
    const markDone = () => {
      pending -= 1;
      if (pending <= 0) setDataLoading(false);
    };

    const unsubProfile = onSnapshot(
      doc(db, 'site_profiles', uid),
      (snap) => {
        if (snap.exists()) {
          setProfileDocExists(true);
          setProfile(snap.data() as SiteProfile);
        } else {
          setProfileDocExists(false);
          setProfile(defaultProfileForUser(user?.displayName, uid));
        }
        markDone();
      },
      (error) => {
        markDone();
        handleFirestoreError(error, OperationType.GET, `site_profiles/${uid}`);
      }
    );

    const unsubItems = onSnapshot(
      query(collection(db, 'inventory_items'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryItem, 'id'>) }))
          .sort((a, b) => {
            if (a.category === 'cement' && b.category !== 'cement') return -1;
            if (b.category === 'cement' && a.category !== 'cement') return 1;
            return a.name.localeCompare(b.name);
          });
        setItems(list);
        markDone();
      },
      (error) => {
        markDone();
        handleFirestoreError(error, OperationType.LIST, 'inventory_items');
      }
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'inventory_logs'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryLog, 'id'>) }))
          .sort((a, b) => b.recordedAtIso.localeCompare(a.recordedAtIso));
        setLogs(list);
        markDone();
      },
      (error) => {
        markDone();
        handleFirestoreError(error, OperationType.LIST, 'inventory_logs');
      }
    );

    const unsubAttendance = onSnapshot(
      query(collection(db, 'attendance_records'), where('ownerId', '==', uid), limit(120)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setAttendanceRecords(list);
        markDone();
      },
      (error) => {
        markDone();
        handleFirestoreError(error, OperationType.LIST, 'attendance_records');
      }
    );

    const unsubMessages = onSnapshot(
      query(collection(db, 'site_messages'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SiteMessage, 'id'>) }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() || 0;
            const tb = b.createdAt?.toMillis?.() || 0;
            return ta - tb;
          });
        setMessages(list);
        markDone();
      },
      (error) => {
        markDone();
        handleFirestoreError(error, OperationType.LIST, 'site_messages');
      }
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'daily_reports'), where('ownerId', '==', uid), limit(120)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DailyReport, 'id'>) }))
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setReports(list);
        markDone();
      },
      (error) => {
        markDone();
        handleFirestoreError(error, OperationType.LIST, 'daily_reports');
      }
    );

    const unsubChecklist = onSnapshot(
      query(collection(db, 'checklist_items'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChecklistItem, 'id'>),
        }));
        setChecklistItems(list);
        markDone();
      },
      (error) => {
        markDone();
        handleFirestoreError(error, OperationType.LIST, 'checklist_items');
      }
    );

    return () => {
      unsubProfile();
      unsubItems();
      unsubLogs();
      unsubAttendance();
      unsubMessages();
      unsubReports();
      unsubChecklist();
    };
  }, [authReady, uid, user?.displayName]);

  const handleSignIn = async (name: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const internalEmail = await nameToInternalEmail(name);
      const cred = await signInWithEmailAndPassword(auth, internalEmail, password);
      const trimmedName = clampString(name, LIMITS.supervisorName);
      if (cred.user && !cred.user.displayName && trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName });
      }
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignUp = async (name: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const trimmedName = clampString(name, LIMITS.supervisorName);
      const internalEmail = await nameToInternalEmail(trimmedName);
      const cred = await createUserWithEmailAndPassword(auth, internalEmail, password);
      await updateProfile(cred.user, { displayName: trimmedName });
      await saveSiteProfile(
        cred.user.uid,
        {
          siteName: 'Site Block A',
          supervisorName: trimmedName || 'Site Supervisor',
          engineerName: '',
        },
        false
      );
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const activeProfile: SiteProfile = useMemo(
    () => profile || defaultProfileForUser(user?.displayName, uid || 'user'),
    [profile, user?.displayName, uid]
  );

  const selectedAttendance = useMemo(
    () => attendanceRecords.find((r) => r.dateKey === selectedDate) || null,
    [attendanceRecords, selectedDate]
  );

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];

  const showSplash = !authReady || !minSplashDone;

  if (!authReady) {
    return <LoadingSplash />;
  }

  if (!user || !uid) {
    return (
      <>
        <AuthGate
          onSignIn={handleSignIn}
          onSignUp={handleSignUp}
          error={authError}
          loading={authLoading}
          onClearError={() => setAuthError(null)}
        />
        {splashMounted && <LoadingSplash exiting={!showSplash} />}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#EEF5F1] text-[#111B21] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#DCE4E0] z-30 no-print">
        <div className="h-16 px-4 flex items-center gap-2.5 bg-[#008069] border-b border-[#006B58]">
          <SiteStarLogo size={32} variant="light" className="shrink-0" />
          <span className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
            Site<span className="text-[#25D366]">Star</span>
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm flex items-center gap-2.5 transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#E7F8EE] text-[#005C4B] font-bold shadow-xs'
                    : 'text-[#475569] font-medium hover:bg-[#F3F7F5] hover:text-[#111B21]'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#008069]' : 'text-[#667781]'}`}
                  strokeWidth={active ? 2.3 : 1.9}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#DCE4E0] space-y-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full px-3 py-2 rounded-lg hover:bg-[#F3F7F5] text-left flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111B21] truncate">
                {activeProfile.siteName}
              </p>
              <p className="text-[11px] text-[#667781] truncate">
                {activeProfile.supervisorName}
              </p>
            </div>
            <Settings className="w-4 h-4 text-[#667781] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#54656F] hover:bg-[#F3F7F5] hover:text-[#111B21] flex items-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>

          <hr className="border-t border-[#DCE4E0] my-1" />
          <p className="px-3 pt-1 pb-0.5 text-[11px] text-[#667781]">
            Made by <span className="font-semibold text-[#3B4A54]">Swapnil Bansode</span>
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar (energetic WhatsApp green on mobile, crisp emerald-accented bar on desktop) */}
        <header className="sticky top-0 z-20 h-[54px] lg:h-16 bg-[#008069] lg:bg-white/95 lg:backdrop-blur-sm border-b border-[#006B58] lg:border-[#DCE4E0] px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <div className="lg:hidden flex items-center gap-2 shrink-0">
              <SiteStarLogo size={26} variant="light" />
              <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
                Site<span className="text-[#25D366]">Star</span>
              </span>
            </div>
            <span className="lg:hidden text-white/50" aria-hidden="true">/</span>
            <div className="hidden lg:flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="text-[#54656F] hover:text-[#008069] truncate max-w-[200px]"
              >
                {activeProfile.siteName}
              </button>
              <span className="text-[#CBD5E1]" aria-hidden="true">/</span>
              <span className="font-semibold text-[#111B21] whitespace-nowrap shrink-0">
                {activeNavMeta.label}
              </span>
            </div>
            <span className="lg:hidden text-sm font-medium text-white/90 truncate">
              {activeNavMeta.shortLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              aria-label="Working date"
              className="hidden sm:block min-h-[38px] px-2.5 py-1 text-xs font-mono border border-[#CBD5E1] rounded-lg bg-white text-[#111B21]"
            />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-lg hover:bg-white/15 text-white flex items-center justify-center"
              aria-label="Site settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-10">
          {/* Mobile date picker (scrollable, NOT sticky!) */}
          <div className="sm:hidden mb-4 flex items-center justify-between gap-3 no-print">
            <span className="text-xs text-[#64748B] truncate">{activeProfile.siteName}</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              aria-label="Working date"
              className="min-h-[36px] px-2.5 py-1 text-xs font-mono border border-[#CBD5E1] rounded-lg bg-white text-[#0F172A]"
            />
          </div>

          {section === 'teams' && (
            <TeamsProgressSection
              uid={uid}
              siteName={activeProfile.siteName}
              selectedDate={selectedDate}
              attendanceRecords={attendanceRecords}
              items={items}
              messages={messages}
              loading={dataLoading}
              onOpenReports={() => setSection('reports')}
              onToast={showToast}
            />
          )}

          {section === 'stock' && (
            <StockSection
              uid={uid}
              siteName={activeProfile.siteName}
              selectedDate={selectedDate}
              items={items}
              logs={logs}
              loading={dataLoading}
              onToast={showToast}
            />
          )}

          {section === 'reports' && (
            <ReportsSection
              uid={uid}
              profile={activeProfile}
              selectedDate={selectedDate}
              attendance={selectedAttendance}
              items={items}
              logs={logs}
              messages={messages}
              reports={reports}
              loading={dataLoading}
              onSelectDate={setSelectedDate}
              onToast={showToast}
            />
          )}

          {section === 'checklist' && (
            <ChecklistSection
              uid={uid}
              items={checklistItems}
              loading={dataLoading}
              onToast={showToast}
            />
          )}
          <footer className="mt-8 pt-4 border-t border-[#DCE4E0] text-center no-print">
            <p className="text-xs text-[#667781]">
              <span className="font-display font-bold text-[#005C4B]">SiteStar</span>
              <span aria-hidden="true"> · </span>
              Made by <span className="font-semibold text-[#3B4A54]">Swapnil Bansode</span>
            </p>
          </footer>
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (4 main sections) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#DCE4E0] grid grid-cols-4 h-[60px] pb-safe no-print"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                active ? 'text-[#008069]' : 'text-[#667781]'
              }`}
            >
              {active && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[3px] rounded-b-full bg-[#25D366]" aria-hidden="true" />
              )}
              <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.3 : 1.9} />
              <span className={`text-[10px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Site Settings Modal */}
      <SiteSettingsModal
        open={settingsOpen}
        profile={activeProfile}
        onClose={() => setSettingsOpen(false)}
        onSave={async (next) => {
          await saveSiteProfile(uid, next, profileDocExists);
          showToast('Saved site details');
        }}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-[#005C4B] text-white text-xs font-medium rounded-lg shadow-lg whitespace-nowrap no-print"
        >
          {toast}
        </div>
      )}
      {/* Branded Launch Splash */}
      {splashMounted && <LoadingSplash exiting={!showSplash} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SiteStarWorkspace />
    </ErrorBoundary>
  );
}
