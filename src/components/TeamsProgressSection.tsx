import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Copy,
  MessageSquare,
  Package,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteSiteMessage,
  postSiteMessage,
  saveAttendanceRecord,
} from '../lib/firestoreApi';
import {
  computeAttendanceTotal,
  copyTextToClipboard,
  formatAttendanceText,
  formatDateTimeLabel,
  formatDisplayDate,
  formatTimeLabel,
  formatTradePair,
  getNowDatetimeLocal,
  getTodayKey,
} from '../lib/format';
import {
  LIMITS,
  type AttendanceRecord,
  type CustomTradeEntry,
  type InventoryItem,
  type SiteMessage,
} from '../lib/types';

type ChatRoom = 'attendance' | 'delivery' | 'general';

interface TeamsProgressSectionProps {
  uid: string;
  siteName: string;
  selectedDate: string;
  attendanceRecords: AttendanceRecord[];
  items: InventoryItem[];
  messages: SiteMessage[];
  loading: boolean;
  onOpenReports?: () => void;
  onToast: (message: string) => void;
}

interface CustomTradeDraft {
  name: string;
  labours: string;
  foreman: string;
}

function toBlank(n: number | undefined): string {
  const num = Number(n) || 0;
  return num > 0 ? String(num) : '';
}

function toCount(raw: string): number {
  const cleaned = raw.replace(/[^0-9]/g, '');
  if (!cleaned) return 0;
  return Math.max(0, Math.min(LIMITS.maxNumeric, parseInt(cleaned, 10) || 0));
}

export function TeamsProgressSection({
  uid,
  siteName,
  selectedDate,
  attendanceRecords,
  items,
  messages,
  loading,
  onToast,
}: TeamsProgressSectionProps) {
  // Three dedicated boxes — Attendance is the main front box!
  const [activeRoom, setActiveRoom] = useState<ChatRoom>('attendance');
  const [showAllDays, setShowAllDays] = useState(false);

  // Morning attendance state (blank-when-empty 12+1 inputs)
  const existingAttendance = useMemo(
    () => attendanceRecords.find((r) => r.dateKey === selectedDate) || null,
    [attendanceRecords, selectedDate]
  );

  const [fitterLab, setFitterLab] = useState('');
  const [fitterFor, setFitterFor] = useState('');
  const [carpLab, setCarpLab] = useState('');
  const [carpFor, setCarpFor] = useState('');
  const [masonLab, setMasonLab] = useState('');
  const [masonFor, setMasonFor] = useState('');
  const [customTrades, setCustomTrades] = useState<CustomTradeDraft[]>([]);
  const [newTradeName, setNewTradeName] = useState('');
  const [savingAtt, setSavingAtt] = useState(false);
  const [copiedAtt, setCopiedAtt] = useState(false);

  const foremanRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (existingAttendance) {
      const mergedFitter =
        (existingAttendance.fitter || 0) + (existingAttendance.steelWorkers || 0);
      setFitterLab(toBlank(mergedFitter));
      setFitterFor(toBlank(existingAttendance.fitterForeman));
      setCarpLab(toBlank(existingAttendance.carpenters));
      setCarpFor(toBlank(existingAttendance.carpentersForeman));
      setMasonLab(toBlank(existingAttendance.masons));
      setMasonFor(toBlank(existingAttendance.masonsForeman));
      setCustomTrades(
        (existingAttendance.customTrades || []).map((t) => ({
          name: t.name,
          labours: toBlank(t.count),
          foreman: toBlank(t.foreman),
        }))
      );
    } else {
      setFitterLab('');
      setFitterFor('');
      setCarpLab('');
      setCarpFor('');
      setMasonLab('');
      setMasonFor('');
      setCustomTrades([]);
    }
  }, [existingAttendance, selectedDate]);

  const numericAtt = useMemo(() => {
    const fL = toCount(fitterLab);
    const fF = toCount(fitterFor);
    const cL = toCount(carpLab);
    const cF = toCount(carpFor);
    const mL = toCount(masonLab);
    const mF = toCount(masonFor);
    const custom: CustomTradeEntry[] = customTrades.map((t) => ({
      name: t.name,
      count: toCount(t.labours),
      foreman: toCount(t.foreman),
    }));
    const totalLabours = fL + cL + mL + custom.reduce((s, t) => s + t.count, 0);
    const totalForemen = fF + cF + mF + custom.reduce((s, t) => s + (t.foreman || 0), 0);
    const totalWorkers = computeAttendanceTotal(fL, 0, cL, mL, custom, fF, cF, mF);
    return { fL, fF, cL, cF, mL, mF, custom, totalLabours, totalForemen, totalWorkers };
  }, [fitterLab, fitterFor, carpLab, carpFor, masonLab, masonFor, customTrades]);

  const handleLabourInput = (
    raw: string,
    setLab: (v: string) => void,
    setFor: (v: string) => void,
    foremanKey: string
  ) => {
    if (raw.includes('+')) {
      const [left = '', right = ''] = raw.split('+');
      setLab(left.replace(/[^0-9]/g, ''));
      const cleanRight = right.replace(/[^0-9]/g, '');
      if (cleanRight) setFor(cleanRight);
      window.setTimeout(() => foremanRefs.current[foremanKey]?.focus(), 0);
      return;
    }
    setLab(raw.replace(/[^0-9]/g, ''));
  };

  const handleAddTrade = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTradeName.trim();
    if (!clean || customTrades.length >= LIMITS.maxCustomTrades) return;
    setCustomTrades((prev) => [
      ...prev,
      { name: clean.slice(0, LIMITS.tradeName), labours: '', foreman: '' },
    ]);
    setNewTradeName('');
  };

  const buildAttPayload = () => ({
    fitter: numericAtt.fL,
    fitterForeman: numericAtt.fF,
    steelWorkers: 0,
    carpenters: numericAtt.cL,
    carpentersForeman: numericAtt.cF,
    masons: numericAtt.mL,
    masonsForeman: numericAtt.mF,
    customTrades: numericAtt.custom,
    shiftNote: '',
  });

  const handleSaveAndPostAttendance = async () => {
    setSavingAtt(true);
    try {
      await saveAttendanceRecord(uid, selectedDate, buildAttPayload(), existingAttendance);
      const lines = [
        `Fitters: ${formatTradePair(numericAtt.fL, numericAtt.fF)}`,
        `Carpenters: ${formatTradePair(numericAtt.cL, numericAtt.cF)}`,
        `Masons: ${formatTradePair(numericAtt.mL, numericAtt.mF)}`,
        ...numericAtt.custom.map((t) => `${t.name}: ${formatTradePair(t.count, t.foreman || 0)}`),
        numericAtt.totalForemen > 0
          ? `Total: ${numericAtt.totalLabours}+${numericAtt.totalForemen} = ${numericAtt.totalWorkers}`
          : `Total: ${numericAtt.totalWorkers}`,
      ];
      await postSiteMessage(uid, {
        channel: 'daily',
        dateKey: selectedDate,
        eventDate: formatTimeLabel(new Date()),
        tag: 'Attendance',
        text: lines.join('\n'),
      });
      onToast('Attendance saved & posted');
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save attendance.');
    } finally {
      setSavingAtt(false);
    }
  };

  const handleCopyAttendance = async () => {
    const rec: AttendanceRecord = {
      id: existingAttendance?.id || 'draft',
      ownerId: uid,
      dateKey: selectedDate,
      ...buildAttPayload(),
      totalWorkers: numericAtt.totalWorkers,
    };
    const ok = await copyTextToClipboard(formatAttendanceText(rec, siteName));
    if (ok) {
      setCopiedAtt(true);
      onToast('Attendance copied');
      window.setTimeout(() => setCopiedAtt(false), 1800);
    }
  };

  // Text-only composer state (no photo/video clutter!)
  const [text, setText] = useState('');
  const [linkedItemName, setLinkedItemName] = useState('');
  const [eventDateInput, setEventDateInput] = useState(() => getNowDatetimeLocal());
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Separate counts per box for selected day
  const roomCounts = useMemo(() => {
    const dayMsgs = messages.filter((m) => showAllDays || m.dateKey === selectedDate);
    return {
      attendance: dayMsgs.filter((m) => m.tag === 'Attendance').length,
      delivery: dayMsgs.filter(
        (m) => m.channel === 'delivery' || m.tag === 'Delivery' || m.tag === 'Material'
      ).length,
      general: dayMsgs.filter(
        (m) =>
          m.channel !== 'delivery' &&
          m.tag !== 'Attendance' &&
          m.tag !== 'Delivery' &&
          m.tag !== 'Material'
      ).length,
    };
  }, [messages, selectedDate, showAllDays]);

  const visibleMessages = useMemo(() => {
    return messages.filter((m) => {
      if (!showAllDays && m.dateKey !== selectedDate) return false;
      if (activeRoom === 'attendance') {
        return m.tag === 'Attendance';
      }
      if (activeRoom === 'delivery') {
        return m.channel === 'delivery' || m.tag === 'Delivery' || m.tag === 'Material';
      }
      // general
      return (
        m.channel !== 'delivery' &&
        m.tag !== 'Attendance' &&
        m.tag !== 'Delivery' &&
        m.tag !== 'Material'
      );
    });
  }, [messages, showAllDays, selectedDate, activeRoom]);

  const groupedByDate = useMemo(() => {
    const groups: Array<{ dateKey: string; items: SiteMessage[] }> = [];
    for (const msg of visibleMessages) {
      const last = groups[groups.length - 1];
      if (last && last.dateKey === msg.dateKey) {
        last.items.push(msg);
      } else {
        groups.push({ dateKey: msg.dateKey, items: [msg] });
      }
    }
    return groups;
  }, [visibleMessages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      const isDelivery = activeRoom === 'delivery';
      const isAttendance = activeRoom === 'attendance';

      const datePart = isDelivery ? eventDateInput?.slice(0, 10) : selectedDate;
      const dateKey =
        datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : getTodayKey();
      const eventDate = isDelivery
        ? eventDateInput
          ? formatDateTimeLabel(new Date(eventDateInput))
          : formatDateTimeLabel(new Date())
        : formatTimeLabel(new Date());

      await postSiteMessage(uid, {
        channel: isDelivery ? 'delivery' : 'daily',
        dateKey,
        eventDate,
        tag: isAttendance ? 'Attendance' : isDelivery ? 'Delivery' : 'General',
        text: text.trim(),
        linkedItemName: isDelivery ? linkedItemName : '',
      });

      setText('');
      setLinkedItemName('');
      if (isDelivery) setEventDateInput(getNowDatetimeLocal());
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const roomMeta: Array<{
    id: ChatRoom;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'attendance',
      title: 'Attendance',
      subtitle:
        numericAtt.totalWorkers > 0
          ? numericAtt.totalForemen > 0
            ? `${numericAtt.totalLabours}+${numericAtt.totalForemen} = ${numericAtt.totalWorkers} today`
            : `${numericAtt.totalWorkers} workers today`
          : `${roomCounts.attendance} logged`,
      icon: ClipboardCheck,
    },
    {
      id: 'delivery',
      title: 'Delivery / Material',
      subtitle: `${roomCounts.delivery} ${roomCounts.delivery === 1 ? 'note' : 'notes'}`,
      icon: Package,
    },
    {
      id: 'general',
      title: 'General Chat',
      subtitle: `${roomCounts.general} ${roomCounts.general === 1 ? 'note' : 'notes'}`,
      icon: MessageSquare,
    },
  ];

  const activeTitle = roomMeta.find((r) => r.id === activeRoom)?.title || 'Chat';

  return (
    <div className="flex flex-col h-[calc(100vh-146px)] lg:h-[calc(100vh-116px)] min-h-[560px] gap-3">
      {/* Three dedicated clickable room boxes — Attendance first (main front one!) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
        {roomMeta.map((room) => {
          const Icon = room.icon;
          const active = activeRoom === room.id;
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => setActiveRoom(room.id)}
              className={`min-h-[68px] sm:min-h-[76px] p-3 sm:p-4 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                active
                  ? 'bg-[#008069] border-[#006B58] text-white'
                  : 'bg-white border-[#DCE4E0] hover:bg-[#F3F7F5] text-[#111B21]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs sm:text-sm font-semibold leading-tight truncate">
                  {room.title}
                </span>
                <Icon
                  className={`w-4 h-4 shrink-0 hidden sm:block ${
                    active ? 'text-[#D9FDD3]' : 'text-[#008069]'
                  }`}
                />
              </div>
              <p
                className={`font-mono text-[11px] tabular-nums truncate mt-1 ${
                  active ? 'text-[#D9FDD3]' : 'text-[#54656F]'
                }`}
              >
                {room.subtitle}
              </p>
            </button>
          );
        })}
      </div>

      {/* Dedicated Chat Box for the selected room */}
      <section className="flex-1 bg-white border border-[#DCE4E0] rounded-xl flex flex-col overflow-hidden min-h-0">
        {/* Room header */}
        <div className="px-4 py-2.5 border-b border-[#DCE4E0] bg-white flex items-center justify-between gap-2 shrink-0">
          <h2 className="text-sm font-semibold text-[#111B21] truncate">{activeTitle}</h2>
          <div className="flex items-center gap-3 shrink-0">
            {activeRoom === 'attendance' && numericAtt.totalWorkers > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyAttendance()}
                className="text-xs font-medium text-[#008069] hover:text-[#016A57] inline-flex items-center gap-1 whitespace-nowrap"
              >
                {copiedAtt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllDays((prev) => !prev)}
              className="text-xs font-medium text-[#54656F] hover:text-[#008069] whitespace-nowrap"
            >
              {showAllDays ? 'Selected day' : 'All days'}
            </button>
          </div>
        </div>

        {/* Compact inline morning attendance entry inside the Attendance box ONLY */}
        {activeRoom === 'attendance' && (
          <div className="px-3 sm:px-4 py-3 border-b border-[#DCE4E0] bg-[#F6FAF8] space-y-2.5 shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {[
                {
                  key: 'fitter',
                  label: 'Fitters',
                  labVal: fitterLab,
                  forVal: fitterFor,
                  setLab: setFitterLab,
                  setFor: setFitterFor,
                },
                {
                  key: 'carpenter',
                  label: 'Carpenters',
                  labVal: carpLab,
                  forVal: carpFor,
                  setLab: setCarpLab,
                  setFor: setCarpFor,
                },
                {
                  key: 'mason',
                  label: 'Masons',
                  labVal: masonLab,
                  forVal: masonFor,
                  setLab: setMasonLab,
                  setFor: setMasonFor,
                },
              ].map((row) => (
                <div
                  key={row.key}
                  className="bg-white border border-[#DCE4E0] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-semibold text-[#111B21] whitespace-nowrap">
                    {row.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={row.labVal}
                      onChange={(e) =>
                        handleLabourInput(e.target.value, row.setLab, row.setFor, row.key)
                      }
                      placeholder="Lab"
                      aria-label={`${row.label} labours`}
                      className="w-12 min-h-[36px] px-1 text-center font-mono text-sm font-semibold tabular-nums border border-[#CBD5E1] rounded-md placeholder:text-[11px] placeholder:font-sans placeholder:font-normal placeholder:text-[#94A3B8]"
                    />
                    <span className="text-[#667781] font-mono text-xs">+</span>
                    <input
                      ref={(el) => {
                        foremanRefs.current[row.key] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      value={row.forVal}
                      onChange={(e) => row.setFor(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="For"
                      aria-label={`${row.label} foreman`}
                      className="w-12 min-h-[36px] px-1 text-center font-mono text-sm font-semibold tabular-nums border border-[#CBD5E1] rounded-md placeholder:text-[11px] placeholder:font-sans placeholder:font-normal placeholder:text-[#94A3B8]"
                    />
                  </div>
                </div>
              ))}
            </div>

            {customTrades.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {customTrades.map((t, idx) => (
                  <div
                    key={`${t.name}-${idx}`}
                    className="bg-white border border-[#DCE4E0] rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-xs font-semibold text-[#111B21] truncate">
                        {t.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomTrades((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#94A3B8] hover:text-[#B91C1C]"
                        aria-label={`Remove ${t.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={t.labours}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw.includes('+')) {
                            const [left = '', right = ''] = raw.split('+');
                            setCustomTrades((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      labours: left.replace(/[^0-9]/g, ''),
                                      foreman: right.replace(/[^0-9]/g, '') || item.foreman,
                                    }
                                  : item
                              )
                            );
                            window.setTimeout(() => foremanRefs.current[`custom-${idx}`]?.focus(), 0);
                            return;
                          }
                          setCustomTrades((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, labours: raw.replace(/[^0-9]/g, '') } : item
                            )
                          );
                        }}
                        placeholder="Lab"
                        className="w-12 min-h-[34px] px-1 text-center font-mono text-xs font-semibold border border-[#CBD5E1] rounded-md placeholder:text-[10px] placeholder:font-sans placeholder:font-normal placeholder:text-[#94A3B8]"
                      />
                      <span className="text-[#667781] font-mono text-xs">+</span>
                      <input
                        ref={(el) => {
                          foremanRefs.current[`custom-${idx}`] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        value={t.foreman}
                        onChange={(e) =>
                          setCustomTrades((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, foreman: e.target.value.replace(/[^0-9]/g, '') }
                                : item
                            )
                          )
                        }
                        placeholder="For"
                        className="w-12 min-h-[34px] px-1 text-center font-mono text-xs font-semibold border border-[#CBD5E1] rounded-md placeholder:text-[10px] placeholder:font-sans placeholder:font-normal placeholder:text-[#94A3B8]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <form onSubmit={handleAddTrade} className="flex gap-1.5 flex-1 max-w-sm">
                <input
                  type="text"
                  maxLength={LIMITS.tradeName}
                  value={newTradeName}
                  onChange={(e) => setNewTradeName(e.target.value)}
                  placeholder="Add trade (Helpers, Electrician...)"
                  className="flex-1 min-h-[34px] px-2.5 text-xs border border-[#CBD5E1] rounded-md bg-white"
                />
                <button
                  type="submit"
                  className="min-h-[34px] px-2.5 text-xs font-medium text-[#005C4B] bg-[#E7F8EE] hover:bg-[#D1F2DF] rounded-md whitespace-nowrap"
                >
                  + Trade
                </button>
              </form>

              <div className="flex items-center justify-between sm:justify-end gap-3">
                <span className="font-mono text-xs font-semibold text-[#111B21] tabular-nums">
                  {numericAtt.totalForemen > 0
                    ? `Total: ${numericAtt.totalLabours}+${numericAtt.totalForemen} = ${numericAtt.totalWorkers}`
                    : `Total: ${numericAtt.totalWorkers}`}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSaveAndPostAttendance()}
                  disabled={savingAtt}
                  className="min-h-[36px] px-4 text-xs font-semibold text-white bg-[#008069] hover:bg-[#016A57] disabled:opacity-60 rounded-lg whitespace-nowrap"
                >
                  {savingAtt ? 'Posting...' : 'Post attendance'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Message stream filtered strictly to the active room */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4 wa-chat-canvas">
          {loading && (
            <div className="space-y-3">
              {[1, 2].map((k) => (
                <div
                  key={k}
                  className="max-w-md h-16 bg-white/80 border border-[#DCE4E0] rounded-xl animate-pulse"
                />
              ))}
            </div>
          )}

          {!loading && visibleMessages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-8">
              <p className="text-sm font-semibold text-[#111B21]">
                {activeRoom === 'attendance'
                  ? 'No attendance posted yet'
                  : activeRoom === 'delivery'
                  ? 'No delivery or material notes yet'
                  : 'No general chat notes yet'}
              </p>
              <p className="mt-1 text-xs text-[#54656F] max-w-xs">
                {activeRoom === 'attendance'
                  ? 'Enter today’s labours + foreman above and tap Post attendance, or type a quick note below.'
                  : activeRoom === 'delivery'
                  ? 'Type whatever material arrived today, truck number, supplier, or quantity note below.'
                  : 'Type site updates or quick team reminders for this day.'}
              </p>
            </div>
          )}

          {!loading &&
            groupedByDate.map((group) => (
              <div key={group.dateKey} className="space-y-2.5">
                <div className="flex justify-center">
                  <span className="font-mono text-[11px] font-medium text-[#3B4A54] px-3 py-1 bg-white/90 border border-[#DCE4E0] rounded-md shadow-xs">
                    {formatDisplayDate(group.dateKey)}
                  </span>
                </div>

                {group.items.map((msg) => (
                  <article
                    key={msg.id}
                    className={`max-w-lg rounded-xl px-3.5 py-2.5 space-y-1.5 shadow-2xs border ${
                      activeRoom === 'delivery'
                        ? 'bg-white border-[#DCE4E0]'
                        : 'ml-auto bg-[#D9FDD3] border-[#C1EBB9]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`font-mono text-[11px] tabular-nums ${
                          activeRoom === 'delivery' ? 'text-[#54656F]' : 'text-[#3B5B42]'
                        }`}
                      >
                        {msg.linkedItemName ? `${msg.linkedItemName} · ` : ''}
                        {msg.eventDate || formatTimeLabel(msg.createdAt?.toDate?.() || new Date())}
                      </p>
                      <button
                        type="button"
                        onClick={() => void deleteSiteMessage(msg.id)}
                        className="w-6 h-6 rounded hover:bg-black/5 text-[#667781] hover:text-[#B91C1C] flex items-center justify-center shrink-0"
                        aria-label="Delete message"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-sm text-[#111B21] leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>
                  </article>
                ))}
              </div>
            ))}
          <div ref={bottomRef} />
        </div>

        {/* Clean text-only composer (no photo/video clutter!) */}
        <form
          onSubmit={handleSend}
          className="border-t border-[#DCE4E0] bg-[#F6FAF8] p-2.5 sm:p-3.5 space-y-2 shrink-0"
        >
          {activeRoom === 'delivery' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="datetime-local"
                value={eventDateInput}
                onChange={(e) => setEventDateInput(e.target.value)}
                aria-label="Delivery date and time"
                className="min-h-[36px] px-2.5 text-xs font-mono border border-[#CBD5E1] rounded-md bg-white text-[#111B21]"
              />
              {items.length > 0 && (
                <select
                  value={linkedItemName}
                  onChange={(e) => setLinkedItemName(e.target.value)}
                  aria-label="Material item"
                  className="min-h-[36px] px-2.5 text-xs border border-[#CBD5E1] rounded-md bg-white text-[#111B21]"
                >
                  <option value="">Link material (optional)</option>
                  {items.map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              maxLength={LIMITS.messageText}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                activeRoom === 'attendance'
                  ? 'Type an attendance note (e.g. 2 masons joined after lunch)...'
                  : activeRoom === 'delivery'
                  ? 'Type material delivered, truck no, bags, supplier...'
                  : 'Type a general site note...'
              }
              className="flex-1 min-h-[44px] max-h-28 px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white resize-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="min-h-[44px] px-4 rounded-lg bg-[#008069] hover:bg-[#016A57] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
