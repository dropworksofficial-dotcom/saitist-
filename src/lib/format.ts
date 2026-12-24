import type {
  AttendanceRecord,
  InventoryItem,
  InventoryLog,
  SiteMessage,
  SiteProfile,
} from './types';

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowDatetimeLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function formatDisplayDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
}

export function formatTimeLabel(isoOrDate: string | Date): string {
  const dt = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(dt.getTime())) return String(isoOrDate);
  return dt.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDateTimeLabel(isoOrDate: string | Date): string {
  const dt = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(dt.getTime())) return String(isoOrDate);
  return dt.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatExactQty(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCompactQty(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    const num = value / 1_000_000;
    return `${trimTrailingZero(num.toFixed(num >= 10 ? 1 : 2))}M`;
  }
  if (abs >= 1_000) {
    const num = value / 1_000;
    return `${trimTrailingZero(num.toFixed(num >= 10 ? 1 : 2))}k`;
  }
  return formatExactQty(value);
}

function trimTrailingZero(val: string): string {
  return val.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

export function sanitizeIdSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'id';
}

export function makeSafeId(prefix: string): string {
  const cleanPrefix = sanitizeIdSegment(prefix).slice(0, 16);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${cleanPrefix}_${Date.now()}_${rand}`;
}

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function formatTradePair(labours: number, foreman = 0): string {
  const l = Math.max(0, Number(labours) || 0);
  const f = Math.max(0, Number(foreman) || 0);
  if (f > 0) return `${l}+${f}`;
  return `${l}`;
}

export function computeAttendanceTotal(
  fitter: number,
  steelWorkers: number,
  carpenters: number,
  masons: number,
  customTrades: { name: string; count: number; foreman?: number }[],
  fitterForeman = 0,
  carpentersForeman = 0,
  masonsForeman = 0
): number {
  const base =
    Math.max(0, Number(fitter) || 0) +
    Math.max(0, Number(fitterForeman) || 0) +
    Math.max(0, Number(steelWorkers) || 0) +
    Math.max(0, Number(carpenters) || 0) +
    Math.max(0, Number(carpentersForeman) || 0) +
    Math.max(0, Number(masons) || 0) +
    Math.max(0, Number(masonsForeman) || 0);
  const extra = customTrades.reduce(
    (sum, t) => sum + Math.max(0, Number(t.count) || 0) + Math.max(0, Number(t.foreman) || 0),
    0
  );
  return base + extra;
}

export function formatAttendanceText(record: AttendanceRecord, siteName?: string): string {
  const fLab = (record.fitter || 0) + (record.steelWorkers || 0);
  const fFor = record.fitterForeman || 0;
  const cLab = record.carpenters || 0;
  const cFor = record.carpentersForeman || 0;
  const mLab = record.masons || 0;
  const mFor = record.masonsForeman || 0;

  const totalLabours =
    fLab + cLab + mLab + record.customTrades.reduce((s, t) => s + (t.count || 0), 0);
  const totalForemen =
    fFor + cFor + mFor + record.customTrades.reduce((s, t) => s + (t.foreman || 0), 0);

  const lines = [
    siteName ? `Daily Attendance — ${siteName}` : 'Daily Attendance',
    `Date: ${formatDisplayDate(record.dateKey)}`,
    '-------------------------',
    `Fitters: ${formatTradePair(fLab, fFor)}`,
    `Carpenters: ${formatTradePair(cLab, cFor)}`,
    `Masons: ${formatTradePair(mLab, mFor)}`,
    ...record.customTrades.map((t) => `${t.name}: ${formatTradePair(t.count, t.foreman || 0)}`),
    '-------------------------',
    totalForemen > 0
      ? `Total: ${totalLabours}+${totalForemen} = ${record.totalWorkers} workers`
      : `Total Workers: ${record.totalWorkers}`,
  ];
  if (record.shiftNote.trim()) {
    lines.push(`Note: ${record.shiftNote.trim()}`);
  }
  return lines.join('\n');
}

export function formatItemLedgerText(
  item: InventoryItem,
  logs: InventoryLog[],
  siteName?: string
): string {
  const header = [
    `SiteStar Stock Record — ${item.name}`,
    siteName ? `Site: ${siteName}` : null,
    `Current Balance: ${formatExactQty(item.currentStock)} ${item.unit}`,
    `Total Added: ${formatExactQty(item.totalAdded)} ${item.unit} | Total Used: ${formatExactQty(item.totalUsed)} ${item.unit}`,
    '-------------------------',
  ].filter(Boolean) as string[];

  const logLines =
    logs.length === 0
      ? ['No entries recorded yet.']
      : logs.slice(0, 40).map((l) => {
          const sign = l.type === 'out' ? '-' : '+';
          const when = formatDateTimeLabel(l.recordedAtIso);
          const note = l.purpose ? ` — ${l.purpose}` : '';
          return `${when} | ${sign}${formatExactQty(l.quantity)} ${l.unit} (Bal: ${formatExactQty(l.balanceAfter)})${note}`;
        });

  return [...header, ...logLines].join('\n');
}

export function compileDailyReportPayload(params: {
  dateKey: string;
  profile: SiteProfile;
  attendance: AttendanceRecord | null;
  items: InventoryItem[];
  dayLogs: InventoryLog[];
  dayDailyMessages: SiteMessage[];
  dayDeliveryMessages: SiteMessage[];
  manualProgressText?: string;
  extraRemarks: string;
}): {
  attendanceSummary: string;
  stockSummary: string;
  progressNotes: string;
  totalWorkers: number;
  mediaCount: number;
  messageCount: number;
  formattedText: string;
} {
  const {
    dateKey,
    profile,
    attendance,
    dayDailyMessages,
    manualProgressText = '',
    extraRemarks,
  } = params;

  const formatTradeReportLine = (label: string, labours: number, foreman: number) => {
    const sub = labours + foreman;
    return foreman > 0
      ? `• ${label}: ${labours} + ${foreman} (${sub})`
      : `• ${label}: ${labours}`;
  };

  const totalWorkers = attendance ? attendance.totalWorkers : 0;
  const attendanceLines = attendance
    ? (() => {
        const fLab = (attendance.fitter || 0) + (attendance.steelWorkers || 0);
        const fFor = attendance.fitterForeman || 0;
        const cLab = attendance.carpenters || 0;
        const cFor = attendance.carpentersForeman || 0;
        const mLab = attendance.masons || 0;
        const mFor = attendance.masonsForeman || 0;
        const totLab =
          fLab + cLab + mLab + attendance.customTrades.reduce((s, t) => s + (t.count || 0), 0);
        const totFor =
          fFor + cFor + mFor + attendance.customTrades.reduce((s, t) => s + (t.foreman || 0), 0);
        return [
          formatTradeReportLine('Fitters', fLab, fFor),
          formatTradeReportLine('Carpenters', cLab, cFor),
          formatTradeReportLine('Masons', mLab, mFor),
          ...attendance.customTrades.map((t) =>
            formatTradeReportLine(t.name, t.count, t.foreman || 0)
          ),
          totFor > 0
            ? `Total Workforce: ${attendance.totalWorkers} (${totLab} Labours + ${totFor} Foremen)`
            : `Total Workforce: ${attendance.totalWorkers} workers`,
          attendance.shiftNote ? `Note: ${attendance.shiftNote}` : '',
        ].filter(Boolean);
      })()
    : ['No attendance recorded for this date.'];
  const attendanceSummary = clampString(attendanceLines.join('\n'), 1000);

  const stockSummary = '';

  // Materials, deliveries, and casting entries stay in their rooms unless typed manually
  const progressLines: string[] = [];
  if (manualProgressText.trim()) {
    progressLines.push(manualProgressText.trim());
  }
  const generalNotes = dayDailyMessages.filter(
    (m) =>
      m.channel !== 'delivery' &&
      m.tag !== 'Attendance' &&
      m.tag !== 'Casting' &&
      m.tag !== 'Transfer' &&
      m.tag !== 'Material' &&
      m.tag !== 'Delivery'
  );
  if (generalNotes.length > 0) {
    if (progressLines.length > 0) progressLines.push('');
    for (const msg of generalNotes) {
      const time = msg.eventDate
        ? msg.eventDate
        : formatTimeLabel(msg.createdAt?.toDate?.() || new Date());
      progressLines.push(`• [${time}] ${msg.text}`);
    }
  }
  if (progressLines.length === 0) {
    progressLines.push('No work progress recorded.');
  }
  const progressNotes = clampString(progressLines.join('\n'), 4000);

  const mediaCount = 0;
  const messageCount = generalNotes.length;

  const trimmedRemarks = extraRemarks.trim();
  const formattedText = clampString(
    [
      '*DAILY SITE PROGRESS REPORT*',
      `Site: ${profile.siteName}`,
      `Date: ${formatDisplayDate(dateKey)}`,
      '--------------------------------',
      '',
      '*1. WORKFORCE ATTENDANCE*',
      attendanceSummary,
      '',
      '*2. WORK PROGRESS*',
      progressNotes,
      trimmedRemarks ? '' : null,
      trimmedRemarks ? '*3. REMARKS & NEXT PLAN*' : null,
      trimmedRemarks || null,
    ]
      .filter((line) => line !== null)
      .join('\n'),
    8000
  );

  return {
    attendanceSummary,
    stockSummary,
    progressNotes,
    totalWorkers,
    mediaCount,
    messageCount,
    formattedText,
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
