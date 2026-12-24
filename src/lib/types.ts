import type { Timestamp } from 'firebase/firestore';

export type MaterialCategory = 'cement' | 'steel' | 'aggregate' | 'bricks' | 'timber' | 'custom';
export type LogType = 'in' | 'out' | 'adjust';
export type MediaKind = 'none' | 'image' | 'video';
export type MessageChannel = 'delivery' | 'daily';
export type ReportStatus = 'draft' | 'finalized';

export type NavSection = 'teams' | 'stock' | 'reports' | 'checklist';

export const LIMITS = {
  siteName: 120,
  supervisorName: 80,
  engineerName: 80,
  itemName: 80,
  unit: 30,
  itemNotes: 300,
  purpose: 240,
  mediaId: 128,
  mediaName: 120,
  tradeName: 40,
  maxCustomTrades: 12,
  shiftNote: 400,
  eventDate: 40,
  tag: 40,
  messageText: 2000,
  attendanceSummary: 1000,
  stockSummary: 3000,
  progressNotes: 4000,
  formattedText: 8000,
  checklistText: 300,
  maxNumeric: 100000000,
} as const;

export interface SiteProfile {
  ownerId: string;
  siteName: string;
  supervisorName: string;
  engineerName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryItem {
  id: string;
  ownerId: string;
  name: string;
  unit: string;
  currentStock: number;
  totalAdded: number;
  totalUsed: number;
  lowStockThreshold: number;
  category: MaterialCategory;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryLog {
  id: string;
  ownerId: string;
  itemId: string;
  itemName: string;
  unit: string;
  type: LogType;
  quantity: number;
  balanceAfter: number;
  dateKey: string;
  recordedAtIso: string;
  purpose: string;
  mediaId: string;
  mediaKind: MediaKind;
  mediaName: string;
  createdAt?: Timestamp | null;
}

export interface CustomTradeEntry {
  name: string;
  count: number;
  foreman?: number;
}

export interface AttendanceRecord {
  id: string;
  ownerId: string;
  dateKey: string;
  fitter: number;
  fitterForeman?: number;
  steelWorkers: number;
  carpenters: number;
  carpentersForeman?: number;
  masons: number;
  masonsForeman?: number;
  customTrades: CustomTradeEntry[];
  totalWorkers: number;
  shiftNote: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SiteMessage {
  id: string;
  ownerId: string;
  channel: MessageChannel;
  dateKey: string;
  eventDate: string;
  tag: string;
  text: string;
  linkedItemName: string;
  mediaId: string;
  mediaKind: MediaKind;
  mediaName: string;
  createdAt?: Timestamp | null;
}

export interface DailyReport {
  id: string;
  ownerId: string;
  dateKey: string;
  siteName: string;
  supervisorName: string;
  engineerName: string;
  totalWorkers: number;
  attendanceSummary: string;
  stockSummary: string;
  progressNotes: string;
  mediaCount: number;
  messageCount: number;
  formattedText: string;
  status: ReportStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PendingMediaAttachment {
  file: File;
  kind: 'image' | 'video';
  previewUrl: string;
  name: string;
}

export interface ChecklistItem {
  id: string;
  ownerId: string;
  text: string;
  done: boolean;
  doneAtIso: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}
