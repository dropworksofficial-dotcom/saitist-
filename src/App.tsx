import React, { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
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
  Boxes,
  FileText,
  LogOut,
  MessageSquareText,
  Settings,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ReportsSection } from './components/ReportsSection';
import { SiteSettingsModal } from './components/SiteSettingsModal';
import { StockSection } from './components/StockSection';
import { TeamsProgressSection } from './components/TeamsProgressSection';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { defaultProfileForUser, saveSiteProfile } from './lib/firestoreApi';
import { getTodayKey } from './lib/format';
import type {
  AttendanceRecord,
  DailyReport,
  InventoryItem,
  InventoryLog,
  NavSection,
  SiteMessage,
  SiteProfile,
} from './lib/types';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'teams', label: 'Teams & Progress', shortLabel: 'Teams', icon: MessageSquareText },
  { id: 'stock', label: 'Stock Inventory', shortLabel: 'Stock', icon: Boxes },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: FileText },
];

function SaitistWorkspace() {
  const [authReady, setAuthReady] = useState(false);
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
  const [dataLoading, setDataLoading] = useState(true);

  const showToast = (msg: string) => {
    setToast(msg);
  };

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
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setDataLoading(true);
    let pending = 6;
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

    return () => {
      unsubProfile();
      unsubItems();
      unsubLogs();
      unsubAttendance();
      unsubMessages();
      unsubReports();
    };
  }, [authReady, uid, user?.displayName]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F0F4F2] flex items-center justify-center">
        <p className="text-sm font-medium text-[#008069]">Loading Saitist...</p>
      </div>
    );
  }

  if (!user || !uid) {
    return <AuthGate onSignIn={handleSignIn} error={authError} loading={authLoading} />;
  }

  return (
    <div className="min-h-screen bg-[#F0F4F2] text-[#111B21] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#DCE4E0] z-30 no-print">
        <div className="h-16 px-5 flex items-center bg-[#008069] border-b border-[#006B58]">
          <span className="text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Saitist
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#E7F8EE] text-[#005C4B] font-semibold'
                    : 'text-[#475569] hover:bg-[#F3F7F5] hover:text-[#111B21]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#008069]' : 'text-[#667781]'}`} />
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
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar (energetic WhatsApp green on mobile, crisp emerald-accented bar on desktop) */}
        <header className="sticky top-0 z-20 h-[54px] lg:h-16 bg-[#008069] lg:bg-white/95 lg:backdrop-blur-sm border-b border-[#006B58] lg:border-[#DCE4E0] px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <span className="lg:hidden text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              Saitist
            </span>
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
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (3 main sections) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#DCE4E0] grid grid-cols-3 h-[58px] pb-safe no-print"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                active ? 'text-[#008069]' : 'text-[#667781]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className={`text-[10px] leading-none ${active ? 'font-semibold' : 'font-medium'}`}>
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
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SaitistWorkspace />
    </ErrorBoundary>
  );
}
