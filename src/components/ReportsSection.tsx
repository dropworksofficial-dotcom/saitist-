import React, { useMemo, useState } from 'react';
import { Check, Copy, Lock, Printer, Share2, Trash2 } from 'lucide-react';
import { deleteDailyReport, saveDailyReport } from '../lib/firestoreApi';
import {
  compileDailyReportPayload,
  copyTextToClipboard,
  formatDisplayDate,
  formatShortDate,
} from '../lib/format';
import {
  type AttendanceRecord,
  type DailyReport,
  type InventoryItem,
  type InventoryLog,
  type SiteMessage,
  type SiteProfile,
} from '../lib/types';

interface ReportsSectionProps {
  uid: string;
  profile: SiteProfile;
  selectedDate: string;
  attendance: AttendanceRecord | null;
  items: InventoryItem[];
  logs: InventoryLog[];
  messages: SiteMessage[];
  reports: DailyReport[];
  loading: boolean;
  onSelectDate: (dateKey: string) => void;
  onToast: (message: string) => void;
}

export function ReportsSection({
  uid,
  profile,
  selectedDate,
  attendance,
  items,
  logs,
  messages,
  reports,
  loading,
  onSelectDate,
  onToast,
}: ReportsSectionProps) {
  const [manualProgress, setManualProgress] = useState('');
  const [extraRemarks, setExtraRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeArchivedId, setActiveArchivedId] = useState<string | null>(null);

  const dayLogs = useMemo(
    () => logs.filter((l) => l.dateKey === selectedDate),
    [logs, selectedDate]
  );
  const dayDailyMessages = useMemo(
    () => messages.filter((m) => m.channel === 'daily' && m.dateKey === selectedDate),
    [messages, selectedDate]
  );
  const dayDeliveryMessages = useMemo(
    () => messages.filter((m) => m.channel === 'delivery' && m.dateKey === selectedDate),
    [messages, selectedDate]
  );

  const existingDraftForDay = useMemo(
    () => reports.find((r) => r.dateKey === selectedDate && r.status === 'draft') || null,
    [reports, selectedDate]
  );

  const finalizedForDay = useMemo(
    () => reports.find((r) => r.dateKey === selectedDate && r.status === 'finalized') || null,
    [reports, selectedDate]
  );

  const compiled = useMemo(
    () =>
      compileDailyReportPayload({
        dateKey: selectedDate,
        profile,
        attendance,
        items,
        dayLogs,
        dayDailyMessages,
        dayDeliveryMessages,
        manualProgressText: manualProgress,
        extraRemarks,
      }),
    [
      selectedDate,
      profile,
      attendance,
      items,
      dayLogs,
      dayDailyMessages,
      dayDeliveryMessages,
      manualProgress,
      extraRemarks,
    ]
  );

  const sortedReports = useMemo(
    () => [...reports].sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [reports]
  );

  const viewedReport = useMemo(
    () => sortedReports.find((r) => r.id === activeArchivedId) || null,
    [sortedReports, activeArchivedId]
  );

  const handleSave = async (status: 'draft' | 'finalized') => {
    // Copy immediately within user gesture so mobile/desktop browsers allow clipboard access
    const copiedOnTap =
      status === 'finalized' ? await copyTextToClipboard(compiled.formattedText) : false;

    setSaving(true);
    try {
      await saveDailyReport(
        uid,
        selectedDate,
        {
          siteName: profile.siteName,
          supervisorName: profile.supervisorName,
          engineerName: profile.engineerName,
          ...compiled,
          status,
        },
        existingDraftForDay
      );
      if (status === 'finalized') {
        setCopiedId('live');
        setTimeout(() => setCopiedId((prev) => (prev === 'live' ? null : prev)), 2500);
        onToast(
          copiedOnTap
            ? 'Report copied & ready to paste in your group!'
            : 'Day saved — tap Copy to share in your group.'
        );
      } else {
        onToast('Draft saved');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save report.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (text: string, idKey: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(idKey);
      onToast('Report copied');
      setTimeout(() => setCopiedId((prev) => (prev === idKey ? null : prev)), 2000);
    } else {
      onToast('Could not copy automatically. Try Print / PDF.');
    }
  };

  const handleShare = async (text: string, title: string) => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopy(text, 'live-share');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#111B21]">
            Reports
          </h1>
          <p className="mt-1 text-sm text-[#54656F]">
            {formatDisplayDate(selectedDate)}
            <span aria-hidden="true"> · </span>
            {compiled.totalWorkers} workers
            {compiled.messageCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                {compiled.messageCount} general {compiled.messageCount === 1 ? 'note' : 'notes'}
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-3.5 py-2 text-sm font-medium text-[#3B4A54] bg-white border border-[#DCE4E0] hover:bg-[#F3F7F5] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={() =>
              void handleShare(compiled.formattedText, `SiteStar Report — ${selectedDate}`)
            }
            className="min-h-[42px] px-3.5 py-2 text-sm font-medium text-[#111B21] bg-white border border-[#CBD5E1] hover:bg-[#F3F7F5] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>
          <button
            type="button"
            onClick={() => void handleCopy(compiled.formattedText, 'live')}
            className="min-h-[42px] px-3.5 py-2 text-sm font-medium text-[#111B21] bg-white border border-[#CBD5E1] hover:bg-[#F3F7F5] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {copiedId === 'live' ? (
              <Check className="w-4 h-4 text-[#008069]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            Copy
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-[#DCE4E0] rounded-xl h-72 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Daily Progress & Report Composer */}
          <div className="lg:col-span-8 bg-white border border-[#DCE4E0] rounded-xl p-5 sm:p-6 space-y-5 print-surface">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#DCE4E0]">
              <div>
                <p className="text-xs font-semibold text-[#008069]">
                  Daily Site Progress Report
                </p>
                <h2 className="text-xl font-bold text-[#111B21] mt-0.5">{profile.siteName}</h2>
                <p className="text-xs text-[#54656F] mt-1 font-mono tabular-nums">
                  Date: {formatDisplayDate(selectedDate)}
                </p>
              </div>
              {finalizedForDay && (
                <p className="font-mono text-xs font-semibold text-[#008069]">Finalized</p>
              )}
            </div>

            {/* 1. Workforce Attendance */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#111B21]">1. Workforce Attendance</h3>
              <pre className="whitespace-pre-wrap font-mono text-xs text-[#3B4A54] leading-relaxed bg-[#F6FAF8] border border-[#DCE4E0] rounded-lg p-3.5 tabular-nums">
                {compiled.attendanceSummary}
              </pre>
            </div>

            {/* 2. Work Progress (type directly here; materials stay in Delivery / Material unless typed) */}
            <div className="space-y-2 no-print">
              <label
                htmlFor="daily-progress-input"
                className="block text-sm font-semibold text-[#111B21]"
              >
                2. Work Progress
              </label>
              <textarea
                id="daily-progress-input"
                rows={4}
                value={manualProgress}
                onChange={(e) => setManualProgress(e.target.value)}
                placeholder="Type today’s work progress (e.g. 2nd floor slab casting, column shuttering, brickwork, material notes you want included)..."
                className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white leading-relaxed"
              />
            </div>

            {/* Collected General Chat notes preview (excludes Delivery / Material / Casting / Transfer) */}
            {dayDailyMessages.some(
              (m) =>
                m.channel !== 'delivery' &&
                m.tag !== 'Attendance' &&
                m.tag !== 'Casting' &&
                m.tag !== 'Transfer' &&
                m.tag !== 'Material' &&
                m.tag !== 'Delivery'
            ) && (
              <div className="space-y-1.5 no-print">
                <h3 className="text-xs font-semibold text-[#54656F]">
                  Included from General Chat
                </h3>
                <pre className="whitespace-pre-wrap font-mono text-xs text-[#3B4A54] leading-relaxed bg-[#F6FAF8] border border-[#DCE4E0] rounded-lg p-3.5">
                  {compiled.progressNotes}
                </pre>
              </div>
            )}

            {/* Print-only progress */}
            <div className="hidden print-only space-y-1.5">
              <h3 className="text-sm font-semibold text-[#111B21]">2. Work Progress</h3>
              <pre className="whitespace-pre-wrap font-mono text-xs text-[#3B4A54]">
                {compiled.progressNotes}
              </pre>
            </div>

            {/* 3. Remarks & Next Plan */}
            <div className="space-y-2 no-print">
              <label
                htmlFor="final-remarks"
                className="block text-sm font-semibold text-[#111B21]"
              >
                3. Remarks & Next Plan
              </label>
              <textarea
                id="final-remarks"
                rows={2}
                value={extraRemarks}
                onChange={(e) => setExtraRemarks(e.target.value)}
                placeholder="Any pending items, site instructions, or tomorrow's plan..."
                className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              />
            </div>

            {extraRemarks.trim() && (
              <div className="hidden print-only space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111B21]">3. Remarks & Next Plan</h3>
                <p className="text-xs text-[#3B4A54] whitespace-pre-wrap">{extraRemarks.trim()}</p>
              </div>
            )}

            {/* THE ONLY Finish My Day CTA in the entire app */}
            <div className="pt-3 border-t border-[#DCE4E0] flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 no-print">
              <button
                type="button"
                onClick={() => void handleSave('draft')}
                disabled={saving}
                className="min-h-[44px] px-4 text-sm font-medium text-[#005C4B] bg-[#E7F8EE] hover:bg-[#D1F2DF] rounded-lg whitespace-nowrap"
              >
                Save draft
              </button>
              <button
                type="button"
                onClick={() => void handleSave('finalized')}
                disabled={saving}
                className="min-h-[46px] px-6 text-sm font-bold text-white bg-[#008069] hover:bg-[#016A57] active:scale-[0.98] disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all"
              >
                <Lock className="w-4 h-4" strokeWidth={2.2} />
                {saving
                  ? 'Finishing day...'
                  : finalizedForDay
                  ? 'Save new report copy'
                  : 'Finish my day'}
              </button>
            </div>
          </div>

          {/* Saved Archive Sidebar */}
          <aside className="lg:col-span-4 space-y-4 no-print">
            <div className="bg-white border border-[#DCE4E0] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DCE4E0]">
                <h3 className="text-sm font-semibold text-[#111B21]">Saved reports</h3>
                <p className="text-xs text-[#667781] mt-0.5 tabular-nums">
                  {sortedReports.length} saved
                </p>
              </div>

              {sortedReports.length === 0 ? (
                <p className="p-4 text-xs text-[#667781]">
                  Tap Finish my day to save and copy your report here.
                </p>
              ) : (
                <div className="divide-y divide-[#DCE4E0]">
                  {sortedReports.map((rep) => (
                    <div
                      key={rep.id}
                      className={`p-3.5 flex items-center justify-between gap-2 ${
                        viewedReport?.id === rep.id ? 'bg-[#E7F8EE]' : 'hover:bg-[#F3F7F5]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveArchivedId(rep.id === activeArchivedId ? null : rep.id);
                          onSelectDate(rep.dateKey);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="font-mono text-xs font-semibold text-[#111B21] tabular-nums">
                          {formatShortDate(rep.dateKey)}
                          <span className="font-sans font-normal text-[#667781]">
                            {' '}
                            · {rep.status === 'finalized' ? 'Finalized' : 'Draft'}
                          </span>
                        </p>
                        <p className="text-xs text-[#54656F] mt-0.5 tabular-nums truncate">
                          {rep.totalWorkers} workers · {rep.messageCount} updates
                        </p>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopy(rep.formattedText, rep.id)}
                          className="w-8 h-8 rounded hover:bg-[#E7F8EE] text-[#54656F] flex items-center justify-center"
                          aria-label="Copy report"
                        >
                          {copiedId === rep.id ? (
                            <Check className="w-3.5 h-3.5 text-[#008069]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeArchivedId === rep.id) setActiveArchivedId(null);
                            void deleteDailyReport(rep.id);
                            onToast('Deleted saved report');
                          }}
                          className="w-8 h-8 rounded hover:bg-[#FEF2F2] text-[#94A3B8] hover:text-[#B91C1C] flex items-center justify-center"
                          aria-label="Delete report"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {viewedReport && (
              <div className="bg-white border border-[#DCE4E0] rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#111B21]">
                    Saved ({formatShortDate(viewedReport.dateKey)})
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveArchivedId(null)}
                    className="text-xs text-[#667781] hover:text-[#111B21]"
                  >
                    Close
                  </button>
                </div>
                <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-[#3B4A54] leading-relaxed bg-[#F6FAF8] border border-[#DCE4E0] rounded-lg p-3">
                  {viewedReport.formattedText}
                </pre>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
