import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { clampString, computeAttendanceTotal, getTodayKey, makeSafeId } from './format';
import { deleteMediaBlob } from './mediaStore';
import {
  LIMITS,
  type AttendanceRecord,
  type ChecklistItem,
  type CustomTradeEntry,
  type DailyReport,
  type InventoryItem,
  type LogType,
  type MaterialCategory,
  type MediaKind,
  type MessageChannel,
  type ReportStatus,
  type SiteMessage,
  type SiteProfile,
} from './types';

function assertUid(uid: string | undefined): string {
  if (!uid) throw new Error('Please sign in to save site records.');
  return uid;
}

export async function saveSiteProfile(
  uid: string,
  input: { siteName: string; supervisorName: string; engineerName: string },
  exists: boolean
): Promise<void> {
  const safeUid = assertUid(uid);
  const path = `site_profiles/${safeUid}`;
  try {
    if (exists) {
      await updateDoc(doc(db, 'site_profiles', safeUid), {
        siteName: clampString(input.siteName, LIMITS.siteName) || 'Main Site',
        supervisorName: clampString(input.supervisorName, LIMITS.supervisorName) || 'Supervisor',
        engineerName: clampString(input.engineerName, LIMITS.engineerName),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'site_profiles', safeUid), {
        ownerId: safeUid,
        siteName: clampString(input.siteName, LIMITS.siteName) || 'Main Site',
        supervisorName: clampString(input.supervisorName, LIMITS.supervisorName) || 'Supervisor',
        engineerName: clampString(input.engineerName, LIMITS.engineerName),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function createInventoryItem(
  uid: string,
  input: {
    name: string;
    unit: string;
    openingStock: number;
    lowStockThreshold: number;
    category: MaterialCategory;
    notes: string;
    dateKey?: string;
    recordedAtIso?: string;
  }
): Promise<string> {
  const safeUid = assertUid(uid);
  const itemId = makeSafeId('item');
  const opening = Math.max(0, Math.min(LIMITS.maxNumeric, Number(input.openingStock) || 0));
  const threshold = Math.max(0, Math.min(LIMITS.maxNumeric, Number(input.lowStockThreshold) || 0));
  const cleanName = clampString(input.name, LIMITS.itemName) || 'Material';
  const cleanUnit = clampString(input.unit, LIMITS.unit) || 'units';
  const cleanNotes = clampString(input.notes, LIMITS.itemNotes);
  const dateKey = input.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(input.dateKey) ? input.dateKey : getTodayKey();
  const recordedAtIso = clampString(input.recordedAtIso || new Date().toISOString(), 40);

  const batch = writeBatch(db);
  const itemRef = doc(db, 'inventory_items', itemId);
  batch.set(itemRef, {
    ownerId: safeUid,
    name: cleanName,
    unit: cleanUnit,
    currentStock: opening,
    totalAdded: opening,
    totalUsed: 0,
    lowStockThreshold: threshold,
    category: input.category,
    notes: cleanNotes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (opening > 0) {
    const logId = makeSafeId('log');
    batch.set(doc(db, 'inventory_logs', logId), {
      ownerId: safeUid,
      itemId,
      itemName: cleanName,
      unit: cleanUnit,
      type: 'in',
      quantity: opening,
      balanceAfter: opening,
      dateKey,
      recordedAtIso,
      purpose: 'Opening stock / delivery logged',
      mediaId: '',
      mediaKind: 'none',
      mediaName: '',
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return itemId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inventory_items/${itemId}`);
  }
}

export async function addStarterMaterials(uid: string): Promise<void> {
  const safeUid = assertUid(uid);
  const starters: Array<{
    name: string;
    unit: string;
    opening: number;
    threshold: number;
    category: MaterialCategory;
    notes: string;
    purpose: string;
  }> = [
    {
      name: 'Cement (OPC 53)',
      unit: 'bags',
      opening: 2000,
      threshold: 250,
      category: 'cement',
      notes: 'Main dry store shed',
      purpose: 'Initial batch delivered to dry shed',
    },
    {
      name: 'TMT Steel Rebar',
      unit: 'tons',
      opening: 24,
      threshold: 4,
      category: 'steel',
      notes: 'Fe-550D assorted diameters',
      purpose: 'Initial yard stock',
    },
    {
      name: 'River Sand',
      unit: 'brass',
      opening: 18,
      threshold: 3,
      category: 'aggregate',
      notes: 'Washed plaster & concrete sand',
      purpose: 'Initial stock yard bay 1',
    },
  ];

  const batch = writeBatch(db);
  const dateKey = getTodayKey();
  const nowIso = new Date().toISOString();

  for (const s of starters) {
    const itemId = makeSafeId('item');
    batch.set(doc(db, 'inventory_items', itemId), {
      ownerId: safeUid,
      name: s.name,
      unit: s.unit,
      currentStock: s.opening,
      totalAdded: s.opening,
      totalUsed: 0,
      lowStockThreshold: s.threshold,
      category: s.category,
      notes: s.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const logId = makeSafeId('log');
    batch.set(doc(db, 'inventory_logs', logId), {
      ownerId: safeUid,
      itemId,
      itemName: s.name,
      unit: s.unit,
      type: 'in',
      quantity: s.opening,
      balanceAfter: s.opening,
      dateKey,
      recordedAtIso: nowIso,
      purpose: s.purpose,
      mediaId: '',
      mediaKind: 'none',
      mediaName: '',
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'inventory_items');
  }
}

export async function recordStockMovement(
  uid: string,
  item: InventoryItem,
  input: {
    type: LogType;
    quantity: number;
    purpose: string;
    dateKey?: string;
    recordedAtIso?: string;
    mediaId?: string;
    mediaKind?: MediaKind;
    mediaName?: string;
    alsoPostToChat?: boolean;
  }
): Promise<void> {
  const safeUid = assertUid(uid);
  const qty = Math.max(0.01, Math.min(LIMITS.maxNumeric, Number(input.quantity) || 0));
  const nextBalance =
    input.type === 'out'
      ? Math.max(0, Number((item.currentStock - qty).toFixed(2)))
      : Number((item.currentStock + qty).toFixed(2));
  const nextAdded =
    input.type === 'out'
      ? item.totalAdded
      : Number((item.totalAdded + qty).toFixed(2));
  const nextUsed =
    input.type === 'out'
      ? Number((item.totalUsed + qty).toFixed(2))
      : item.totalUsed;

  const logId = makeSafeId('log');
  const dateKey = input.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(input.dateKey) ? input.dateKey : getTodayKey();
  const recordedAtIso = clampString(input.recordedAtIso || new Date().toISOString(), 40);
  const purpose = clampString(input.purpose, LIMITS.purpose);
  const mediaId = clampString(input.mediaId || '', LIMITS.mediaId);
  const mediaKind: MediaKind = mediaId ? input.mediaKind || 'none' : 'none';
  const mediaName = mediaId ? clampString(input.mediaName || '', LIMITS.mediaName) : '';

  const batch = writeBatch(db);
  batch.update(doc(db, 'inventory_items', item.id), {
    currentStock: nextBalance,
    totalAdded: nextAdded,
    totalUsed: nextUsed,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'inventory_logs', logId), {
    ownerId: safeUid,
    itemId: item.id,
    itemName: clampString(item.name, LIMITS.itemName),
    unit: clampString(item.unit, LIMITS.unit),
    type: input.type,
    quantity: qty,
    balanceAfter: nextBalance,
    dateKey,
    recordedAtIso,
    purpose,
    mediaId,
    mediaKind,
    mediaName,
    createdAt: serverTimestamp(),
  });

  const isCement =
    item.category === 'cement' || item.name.toLowerCase().includes('cement');
  const shouldPost =
    Boolean(input.alsoPostToChat) && (input.type === 'in' || (input.type === 'out' && isCement));

  if (shouldPost) {
    const msgId = makeSafeId('msg');
    const isOut = input.type === 'out';
    const verb = isOut ? 'Used' : 'Received';
    const sign = isOut ? '−' : '+';
    const reasonText = purpose ? ` — ${purpose}` : '';
    const qtyLabel = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(qty);
    const balLabel = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(nextBalance);
    batch.set(doc(db, 'site_messages', msgId), {
      ownerId: safeUid,
      channel: isOut ? 'daily' : 'delivery',
      dateKey,
      eventDate: new Date(recordedAtIso).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }),
      tag: isOut ? 'Casting' : 'Delivery',
      text: clampString(
        `${verb} ${sign}${qtyLabel} ${item.unit} of ${item.name}${reasonText}. Remaining: ${balLabel} ${item.unit}.`,
        LIMITS.messageText
      ),
      linkedItemName: clampString(item.name, LIMITS.itemName),
      mediaId,
      mediaKind,
      mediaName,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inventory_items/${item.id}`);
  }
}

export async function updateInventoryItemMeta(
  itemId: string,
  input: {
    name: string;
    unit: string;
    lowStockThreshold: number;
    category: MaterialCategory;
    notes: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'inventory_items', itemId), {
      name: clampString(input.name, LIMITS.itemName) || 'Material',
      unit: clampString(input.unit, LIMITS.unit) || 'units',
      lowStockThreshold: Math.max(0, Math.min(LIMITS.maxNumeric, Number(input.lowStockThreshold) || 0)),
      category: input.category,
      notes: clampString(input.notes, LIMITS.itemNotes),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `inventory_items/${itemId}`);
  }
}

export async function deleteInventoryItem(uid: string, itemId: string): Promise<void> {
  const safeUid = assertUid(uid);
  try {
    const q = query(
      collection(db, 'inventory_logs'),
      where('ownerId', '==', safeUid),
      where('itemId', '==', itemId),
      limit(200)
    );
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      const mId = d.data().mediaId as string | undefined;
      if (mId) void deleteMediaBlob(mId);
      batch.delete(d.ref);
    });
    batch.delete(doc(db, 'inventory_items', itemId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `inventory_items/${itemId}`);
  }
}

export async function deleteInventoryLog(logId: string, mediaId?: string): Promise<void> {
  try {
    if (mediaId) void deleteMediaBlob(mediaId);
    await deleteDoc(doc(db, 'inventory_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `inventory_logs/${logId}`);
  }
}

export async function saveAttendanceRecord(
  uid: string,
  dateKey: string,
  input: {
    fitter: number;
    fitterForeman?: number;
    steelWorkers: number;
    carpenters: number;
    carpentersForeman?: number;
    masons: number;
    masonsForeman?: number;
    customTrades: CustomTradeEntry[];
    shiftNote: string;
  },
  existing: AttendanceRecord | null
): Promise<void> {
  const safeUid = assertUid(uid);
  const recordId = `${safeUid}_${dateKey}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const cleanTrades = input.customTrades
    .slice(0, LIMITS.maxCustomTrades)
    .filter((t) => t.name.trim().length > 0)
    .map((t) => ({
      name: clampString(t.name, LIMITS.tradeName),
      count: Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(t.count) || 0))),
      foreman: Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(t.foreman) || 0))),
    }));

  const fitter = Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(input.fitter) || 0)));
  const fitterForeman = Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(input.fitterForeman) || 0)));
  const steelWorkers = Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(input.steelWorkers) || 0)));
  const carpenters = Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(input.carpenters) || 0)));
  const carpentersForeman = Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(input.carpentersForeman) || 0)));
  const masons = Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(input.masons) || 0)));
  const masonsForeman = Math.max(0, Math.min(LIMITS.maxNumeric, Math.round(Number(input.masonsForeman) || 0)));
  const totalWorkers = computeAttendanceTotal(
    fitter,
    steelWorkers,
    carpenters,
    masons,
    cleanTrades,
    fitterForeman,
    carpentersForeman,
    masonsForeman
  );
  const shiftNote = clampString(input.shiftNote, LIMITS.shiftNote);

  try {
    if (existing) {
      await updateDoc(doc(db, 'attendance_records', existing.id), {
        fitter,
        fitterForeman,
        steelWorkers,
        carpenters,
        carpentersForeman,
        masons,
        masonsForeman,
        customTrades: cleanTrades,
        totalWorkers,
        shiftNote,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'attendance_records', recordId), {
        ownerId: safeUid,
        dateKey,
        fitter,
        fitterForeman,
        steelWorkers,
        carpenters,
        carpentersForeman,
        masons,
        masonsForeman,
        customTrades: cleanTrades,
        totalWorkers,
        shiftNote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      `attendance_records/${recordId}`
    );
  }
}

export async function postSiteMessage(
  uid: string,
  input: {
    channel: MessageChannel;
    dateKey: string;
    eventDate: string;
    tag: string;
    text: string;
    linkedItemName?: string;
    mediaId?: string;
    mediaKind?: MediaKind;
    mediaName?: string;
  }
): Promise<string> {
  const safeUid = assertUid(uid);
  const msgId = makeSafeId('msg');
  const mediaId = clampString(input.mediaId || '', LIMITS.mediaId);
  const mediaKind: MediaKind = mediaId ? input.mediaKind || 'none' : 'none';
  const mediaName = mediaId ? clampString(input.mediaName || '', LIMITS.mediaName) : '';

  try {
    await setDoc(doc(db, 'site_messages', msgId), {
      ownerId: safeUid,
      channel: input.channel,
      dateKey: /^\d{4}-\d{2}-\d{2}$/.test(input.dateKey) ? input.dateKey : getTodayKey(),
      eventDate: clampString(input.eventDate, LIMITS.eventDate),
      tag: clampString(input.tag, LIMITS.tag),
      text: clampString(input.text, LIMITS.messageText),
      linkedItemName: clampString(input.linkedItemName || '', LIMITS.itemName),
      mediaId,
      mediaKind,
      mediaName,
      createdAt: serverTimestamp(),
    });
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `site_messages/${msgId}`);
  }
}

export async function updateSiteMessage(
  msgId: string,
  input: { eventDate: string; tag: string; text: string; linkedItemName: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'site_messages', msgId), {
      eventDate: clampString(input.eventDate, LIMITS.eventDate),
      tag: clampString(input.tag, LIMITS.tag),
      text: clampString(input.text, LIMITS.messageText),
      linkedItemName: clampString(input.linkedItemName, LIMITS.itemName),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `site_messages/${msgId}`);
  }
}

export async function deleteSiteMessage(msgId: string, mediaId?: string): Promise<void> {
  try {
    if (mediaId) void deleteMediaBlob(mediaId);
    await deleteDoc(doc(db, 'site_messages', msgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `site_messages/${msgId}`);
  }
}

export async function saveDailyReport(
  uid: string,
  dateKey: string,
  payload: {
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
  },
  existingDraft: DailyReport | null
): Promise<string> {
  const safeUid = assertUid(uid);
  const cleanPayload = {
    siteName: clampString(payload.siteName, LIMITS.siteName),
    supervisorName: clampString(payload.supervisorName, LIMITS.supervisorName),
    engineerName: clampString(payload.engineerName, LIMITS.engineerName),
    totalWorkers: Math.max(0, Math.min(LIMITS.maxNumeric, payload.totalWorkers)),
    attendanceSummary: clampString(payload.attendanceSummary, LIMITS.attendanceSummary),
    stockSummary: clampString(payload.stockSummary, LIMITS.stockSummary),
    progressNotes: clampString(payload.progressNotes, LIMITS.progressNotes),
    mediaCount: Math.max(0, payload.mediaCount),
    messageCount: Math.max(0, payload.messageCount),
    formattedText: clampString(payload.formattedText, LIMITS.formattedText),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingDraft && existingDraft.status !== 'finalized') {
      await updateDoc(
        doc(db, 'daily_reports', existingDraft.id),
        payload.status === 'finalized'
          ? { ...cleanPayload, status: 'finalized' }
          : cleanPayload
      );
      return existingDraft.id;
    }

    const reportId = makeSafeId('rep');
    await setDoc(doc(db, 'daily_reports', reportId), {
      ownerId: safeUid,
      dateKey,
      ...cleanPayload,
      status: payload.status,
      createdAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'daily_reports');
  }
}

export async function deleteDailyReport(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'daily_reports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `daily_reports/${reportId}`);
  }
}

export async function createChecklistItem(uid: string, text: string): Promise<string> {
  const safeUid = assertUid(uid);
  const cleanText = clampString(text, LIMITS.checklistText);
  if (!cleanText) throw new Error('Please enter a checklist task.');
  const itemId = makeSafeId('chk');
  try {
    await setDoc(doc(db, 'checklist_items', itemId), {
      ownerId: safeUid,
      text: cleanText,
      done: false,
      doneAtIso: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return itemId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `checklist_items/${itemId}`);
  }
}

export async function toggleChecklistItem(itemId: string, nextDone: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'checklist_items', itemId), {
      done: nextDone,
      doneAtIso: nextDone ? clampString(new Date().toISOString(), 40) : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `checklist_items/${itemId}`);
  }
}

export async function updateChecklistItemText(itemId: string, nextText: string): Promise<void> {
  const cleanText = clampString(nextText, LIMITS.checklistText);
  if (!cleanText) throw new Error('Checklist task cannot be empty.');
  try {
    await updateDoc(doc(db, 'checklist_items', itemId), {
      text: cleanText,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `checklist_items/${itemId}`);
  }
}

export async function deleteChecklistItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'checklist_items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `checklist_items/${itemId}`);
  }
}

export async function clearDoneChecklistItems(items: ChecklistItem[]): Promise<void> {
  const doneItems = items.filter((item) => item.done).slice(0, 200);
  if (doneItems.length === 0) return;
  try {
    const batch = writeBatch(db);
    doneItems.forEach((item) => {
      batch.delete(doc(db, 'checklist_items', item.id));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'checklist_items');
  }
}

export function defaultProfileForUser(displayName: string | null | undefined, uid: string): SiteProfile {
  return {
    ownerId: uid,
    siteName: 'Site Block A',
    supervisorName: displayName || 'Site Supervisor',
    engineerName: '',
  };
}
