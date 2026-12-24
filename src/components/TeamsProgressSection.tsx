import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  HardHat,
  Layers,
  MessagesSquare,
  Send,
  Trash2,
  Truck,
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

type ChatRoom = 'attendance' | 'casting' | 'delivery' | 'transfers' | 'general';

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
  // WhatsApp-style groups flow: null shows the 3 floating boxes; tapping one opens ONLY its chat
  const [activeRoom, setActiveRoom] = useState<ChatRoom | null>(null);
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
  const [transferSite, setTransferSite] = useState('');
  const [eventDateInput, setEventDateInput] = useState(() => getNowDatetimeLocal());
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Separate message buckets per box for selected day (or all days)
  const roomBuckets = useMemo(() => {
    const dayMsgs = messages.filter((m) => showAllDays || m.dateKey === selectedDate);
    const attendanceMsgs = dayMsgs.filter((m) => m.tag === 'Attendance');
    const castingMsgs = dayMsgs.filter(
      (m) =>
        m.tag === 'Casting' ||
        (m.tag === 'Material' &&
          m.text.startsWith('Used ') &&
          m.linkedItemName.toLowerCase().includes('cement'))
    );
    const deliveryMsgs = dayMsgs.filter(
      (m) =>
        (m.channel === 'delivery' || m.tag === 'Delivery' || m.tag === 'Material') &&
        !m.text.startsWith('Used ')
    );
    const transferMsgs = dayMsgs.filter((m) => m.tag === 'Transfer');
    const generalMsgs = dayMsgs.filter(
      (m) =>
        m.channel !== 'delivery' &&
        m.tag !== 'Attendance' &&
        m.tag !== 'Casting' &&
        m.tag !== 'Transfer' &&
        m.tag !== 'Delivery' &&
        m.tag !== 'Material'
    );
    return {
      attendance: attendanceMsgs,
      casting: castingMsgs,
      delivery: deliveryMsgs,
      transfers: transferMsgs,
      general: generalMsgs,
    };
  }, [messages, selectedDate, showAllDays]);

  const roomCounts = {
    attendance: roomBuckets.attendance.length,
    casting: roomBuckets.casting.length,
    delivery: roomBuckets.delivery.length,
    transfers: roomBuckets.transfers.length,
    general: roomBuckets.general.length,
  };

  const visibleMessages = useMemo(() => {
    if (!activeRoom) return [];
    return roomBuckets[activeRoom];
  }, [roomBuckets, activeRoom]);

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
    if (!text.trim() || !activeRoom) return;
    setSending(true);
    try {
      const isDelivery = activeRoom === 'delivery';
      const isAttendance = activeRoom === 'attendance';
      const isCasting = activeRoom === 'casting';
      const isTransfer = activeRoom === 'transfers';

      const datePart = isDelivery || isTransfer ? eventDateInput?.slice(0, 10) : selectedDate;
      const dateKey =
        datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : getTodayKey();
      const eventDate =
        isDelivery || isTransfer
          ? eventDateInput
            ? formatDateTimeLabel(new Date(eventDateInput))
            : formatDateTimeLabel(new Date())
          : formatTimeLabel(new Date());

      const bodyText =
        isTransfer && transferSite.trim()
          ? `To ${transferSite.trim()}: ${text.trim()}`
          : text.trim();

      await postSiteMessage(uid, {
        channel: isDelivery ? 'delivery' : 'daily',
        dateKey,
        eventDate,
        tag: isAttendance
          ? 'Attendance'
          : isCasting
          ? 'Casting'
          : isTransfer
          ? 'Transfer'
          : isDelivery
          ? 'Delivery'
          : 'General',
        text: bodyText,
        linkedItemName: isDelivery || isTransfer ? linkedItemName : '',
      });

      setText('');
      setLinkedItemName('');
      setTransferSite('');
      if (isDelivery || isTransfer) setEventDateInput(getNowDatetimeLocal());
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const getLastPreview = (list: SiteMessage[], fallback: string) => {
    if (list.length === 0) return { preview: fallback, time: '' };
    const last = list[list.length - 1];
    const singleLine = last.text.replace(/\s+/g, ' ').trim();
    const preview = last.linkedItemName ? `${last.linkedItemName}: ${singleLine}` : singleLine;
    const time = last.eventDate || formatTimeLabel(last.createdAt?.toDate?.() || new Date());
    return { preview, time };
  };

  const attLast = getLastPreview(
    roomBuckets.attendance,
    'Tap to upload morning labours + foreman'
  );
  const castLast = getLastPreview(
    roomBuckets.casting,
    'Cement used for slab, columns & casting logs'
  );
  const delLast = getLastPreview(
    roomBuckets.delivery,
    'New arrivals & material received on site'
  );
  const trfLast = getLastPreview(
    roomBuckets.transfers,
    'Materials or items sent from this site to another site'
  );
  const genLast = getLastPreview(
    roomBuckets.general,
    'Tap to post general site updates & notes'
  );

  const roomMeta: Array<{
    id: ChatRoom;
    title: string;
    subtitle: string;
    preview: string;
    time: string;
    count: number;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    avatarClass: string;
    featured?: boolean;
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
      preview:
        numericAtt.totalWorkers > 0
          ? numericAtt.totalForemen > 0
            ? `Today: ${numericAtt.totalLabours}+${numericAtt.totalForemen} = ${numericAtt.totalWorkers} workers`
            : `Today: ${numericAtt.totalWorkers} workers logged`
          : attLast.preview,
      time: attLast.time,
      count: roomCounts.attendance,
      icon: HardHat,
      avatarClass: 'bg-[#008069] text-[#25D366]',
      featured: true,
    },
    {
      id: 'casting',
      title: 'Casting Registry',
      subtitle: `${roomCounts.casting} ${roomCounts.casting === 1 ? 'entry' : 'entries'}`,
      preview: castLast.preview,
      time: castLast.time,
      count: roomCounts.casting,
      icon: Layers,
      avatarClass: 'bg-[#FFFBEB] text-[#B45309]',
    },
    {
      id: 'delivery',
      title: 'Delivery / Material',
      subtitle: `${roomCounts.delivery} ${roomCounts.delivery === 1 ? 'arrival' : 'arrivals'}`,
      preview: delLast.preview,
      time: delLast.time,
      count: roomCounts.delivery,
      icon: Truck,
      avatarClass: 'bg-[#E7F8EE] text-[#008069]',
    },
    {
      id: 'transfers',
      title: 'Sent to Other Site',
      subtitle: `${roomCounts.transfers} ${roomCounts.transfers === 1 ? 'transfer' : 'transfers'}`,
      preview: trfLast.preview,
      time: trfLast.time,
      count: roomCounts.transfers,
      icon: ArrowUpRight,
      avatarClass: 'bg-[#F0F9FF] text-[#0369A1]',
    },
    {
      id: 'general',
      title: 'General Chat',
      subtitle: `${roomCounts.general} ${roomCounts.general === 1 ? 'note' : 'notes'}`,
      preview: genLast.preview,
      time: genLast.time,
      count: roomCounts.general,
      icon: MessagesSquare,
      avatarClass: 'bg-[#D9FDD3] text-[#005C4B]',
    },
  ];

  // SCREEN 1: WhatsApp-style floating group boxes list (full view, NO chat visible yet)
  if (!activeRoom) {
    return (
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#111B21]">
              Site Progress
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#54656F]">
              {showAllDays ? 'Showing all days' : formatDisplayDate(selectedDate)}
              <span aria-hidden="true"> · </span>
              Tap a group to open its chat
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAllDays((prev) => !prev)}
            className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#005C4B] bg-[#E7F8EE] hover:bg-[#D1F2DF] transition-colors whitespace-nowrap shrink-0"
          >
            {showAllDays ? 'Selected day' : 'All days'}
          </button>
        </div>

        <div className="space-y-3">
          {roomMeta.map((room) => {
            const Icon = room.icon;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => setActiveRoom(room.id)}
                className={`w-full p-4 sm:p-5 rounded-2xl border text-left transition-all duration-150 active:scale-[0.99] flex items-center gap-3.5 sm:gap-4 shadow-xs ${
                  room.featured
                    ? 'bg-white border-[#00A884]/45 hover:bg-[#F6FAF8]'
                    : 'bg-white border-[#DCE4E0] hover:bg-[#F6FAF8]'
                }`}
              >
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 ${room.avatarClass}`}
                >
                  <Icon className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={2.2} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#111B21] truncate">
                      {room.title}
                    </h2>
                    {room.time && (
                      <span className="font-mono text-[11px] text-[#667781] tabular-nums shrink-0">
                        {room.time}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-[#54656F] truncate">
                    {room.preview}
                  </p>
                  <p className="mt-1 font-mono text-[11px] font-medium text-[#008069] tabular-nums">
                    {room.featured && numericAtt.totalWorkers > 0
                      ? room.subtitle
                      : `${room.count} ${room.count === 1 ? 'note' : 'notes'}${showAllDays ? ' total' : ' today'}`}
                  </p>
                </div>

                <ChevronRight className="w-5 h-5 text-[#94A3B8] shrink-0" strokeWidth={2.2} />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // SCREEN 2: ONLY the selected room's full-height WhatsApp chat view
  const activeMeta = roomMeta.find((r) => r.id === activeRoom) || roomMeta[0];
  const ActiveIcon = activeMeta.icon;

  return (
    <div className="flex flex-col h-[calc(100vh-146px)] lg:h-[calc(100vh-116px)] min-h-[540px]">
      <section className="flex-1 bg-white border border-[#DCE4E0] rounded-2xl flex flex-col overflow-hidden min-h-0 shadow-xs">
        {/* WhatsApp-style green group header with Back button */}
        <div className="px-2.5 sm:px-4 py-2.5 bg-[#008069] border-b border-[#006B58] flex items-center justify-between gap-2 shrink-0 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveRoom(null)}
              className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-white/15 active:scale-95 flex items-center justify-center shrink-0 transition-all"
              aria-label="Back to groups"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={2.3} />
            </button>
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ActiveIcon className="w-[18px] h-[18px] text-[#25D366]" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold leading-tight truncate">
                {activeMeta.title}
              </h2>
              <p className="font-mono text-[11px] text-[#D9FDD3] tabular-nums truncate">
                {activeMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {activeRoom === 'attendance' && numericAtt.totalWorkers > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyAttendance()}
                className="min-h-[36px] px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap"
              >
                {copiedAtt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllDays((prev) => !prev)}
              className="min-h-[36px] px-2.5 rounded-lg hover:bg-white/15 text-xs font-medium text-[#D9FDD3] hover:text-white whitespace-nowrap"
            >
              {showAllDays ? 'Day' : 'All'}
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
                  : activeRoom === 'casting'
                  ? 'No cement casting entries yet'
                  : activeRoom === 'transfers'
                  ? 'No items sent to another site yet'
                  : activeRoom === 'delivery'
                  ? 'No new material deliveries yet'
                  : 'No general chat notes yet'}
              </p>
              <p className="mt-1 text-xs text-[#54656F] max-w-xs">
                {activeRoom === 'attendance'
                  ? 'Enter today’s labours + foreman above and tap Post attendance, or type a quick note below.'
                  : activeRoom === 'casting'
                  ? 'Whenever you use Cement in Stock Inventory, it logs here automatically. You can also type casting notes below.'
                  : activeRoom === 'transfers'
                  ? 'Type whatever you sent to another site (e.g. 20 blocks, 5 bags PPC, tools) below.'
                  : activeRoom === 'delivery'
                  ? 'Record only new materials arriving on site — truck no, supplier, and incoming quantities.'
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
                      activeRoom === 'delivery' ||
                      activeRoom === 'casting' ||
                      activeRoom === 'transfers'
                        ? 'bg-white border-[#DCE4E0]'
                        : 'ml-auto bg-[#D9FDD3] border-[#C1EBB9]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`font-mono text-[11px] tabular-nums ${
                          activeRoom === 'delivery' ||
                          activeRoom === 'casting' ||
                          activeRoom === 'transfers'
                            ? 'text-[#54656F]'
                            : 'text-[#3B5B42]'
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
          {(activeRoom === 'delivery' || activeRoom === 'transfers') && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="datetime-local"
                value={eventDateInput}
                onChange={(e) => setEventDateInput(e.target.value)}
                aria-label={activeRoom === 'transfers' ? 'Transfer date and time' : 'Delivery date and time'}
                className="min-h-[36px] px-2.5 text-xs font-mono border border-[#CBD5E1] rounded-md bg-white text-[#111B21]"
              />
              {activeRoom === 'transfers' && (
                <input
                  type="text"
                  maxLength={80}
                  value={transferSite}
                  onChange={(e) => setTransferSite(e.target.value)}
                  placeholder="Sent to site (e.g. Site B)"
                  aria-label="Destination site"
                  className="min-h-[36px] px-2.5 text-xs border border-[#CBD5E1] rounded-md bg-white text-[#111B21]"
                />
              )}
              {items.length > 0 && (
                <select
                  value={linkedItemName}
                  onChange={(e) => setLinkedItemName(e.target.value)}
                  aria-label="Material item"
                  className={`min-h-[36px] px-2.5 text-xs border border-[#CBD5E1] rounded-md bg-white text-[#111B21] ${
                    activeRoom === 'delivery' ? 'sm:col-span-2' : ''
                  }`}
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
                  : activeRoom === 'casting'
                  ? 'Type a cement casting note (e.g. 2nd floor slab bay B cast)...'
                  : activeRoom === 'transfers'
                  ? 'Type what you sent (e.g. 20 blocks, 5 bags of PPC)...'
                  : activeRoom === 'delivery'
                  ? 'Type new material arrived on site (truck no, bags, supplier)...'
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
