import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  History,
  Minus,
  Pencil,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  addStarterMaterials,
  createInventoryItem,
  deleteInventoryItem,
  deleteInventoryLog,
  recordStockMovement,
  updateInventoryItemMeta,
} from '../lib/firestoreApi';
import {
  copyTextToClipboard,
  formatDateTimeLabel,
  formatExactQty,
  formatItemLedgerText,
  getTodayKey,
  makeSafeId,
} from '../lib/format';
import { saveMediaBlob } from '../lib/mediaStore';
import {
  LIMITS,
  type InventoryItem,
  type InventoryLog,
  type LogType,
  type MaterialCategory,
  type PendingMediaAttachment,
} from '../lib/types';
import { MediaPreview } from './MediaPreview';

interface StockSectionProps {
  uid: string;
  siteName: string;
  selectedDate: string;
  items: InventoryItem[];
  logs: InventoryLog[];
  loading: boolean;
  onToast: (message: string) => void;
}

const CATEGORY_OPTIONS: Array<{ value: MaterialCategory; label: string }> = [
  { value: 'cement', label: 'Cement' },
  { value: 'steel', label: 'Steel / Rebar' },
  { value: 'aggregate', label: 'Sand / Aggregate' },
  { value: 'bricks', label: 'Bricks / Blocks' },
  { value: 'timber', label: 'Timber / Shuttering' },
  { value: 'custom', label: 'Other material' },
];

const QUICK_UNITS = ['bags', 'tons', 'brass', 'm³', 'pcs', 'coils', 'drums', 'bundles', 'trips'];
const QUICK_PRESETS = [10, 25, 50, 100, 250];

export function StockSection({
  uid,
  siteName,
  selectedDate,
  items,
  logs,
  loading,
  onToast,
}: StockSectionProps) {
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<'all' | 'out' | 'in'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add / Edit Item modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemUnit, setItemUnit] = useState('bags');
  const [itemOpening, setItemOpening] = useState('');
  const [itemThreshold, setItemThreshold] = useState('100');
  const [itemCategory, setItemCategory] = useState<MaterialCategory>('cement');
  const [itemNotes, setItemNotes] = useState('');
  const [itemSaving, setItemSaving] = useState(false);
  const [itemError, setItemError] = useState<string | null>(null);

  // + / - Movement modal
  const [moveModal, setMoveModal] = useState<{ item: InventoryItem; type: LogType } | null>(null);
  const [moveQty, setMoveQty] = useState('');
  const [movePurpose, setMovePurpose] = useState('');
  const [moveAlsoChat, setMoveAlsoChat] = useState(true);
  const [moveCapturedAt, setMoveCapturedAt] = useState<Date>(() => new Date());
  const [moveMedia, setMoveMedia] = useState<PendingMediaAttachment | null>(null);
  const [moveSaving, setMoveSaving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [starterBusy, setStarterBusy] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<InventoryItem | null>(null);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === activeItemId) || null,
    [items, activeItemId]
  );

  const todayLogs = useMemo(
    () => logs.filter((l) => l.dateKey === selectedDate),
    [logs, selectedDate]
  );

  const visibleLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((l) => {
      if (selectedItem && l.itemId !== selectedItem.id) return false;
      if (logFilter === 'out' && l.type !== 'out') return false;
      if (logFilter === 'in' && l.type !== 'in') return false;
      if (q) {
        const hay = `${l.itemName} ${l.purpose} ${l.unit} ${l.dateKey}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, selectedItem, logFilter, searchQuery]);

  const openAddItem = () => {
    setEditingItem(null);
    setItemName('');
    setItemUnit('bags');
    setItemOpening('');
    setItemThreshold('100');
    setItemCategory('cement');
    setItemNotes('');
    setItemError(null);
    setItemModalOpen(true);
  };

  const openEditItem = (item: InventoryItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemUnit(item.unit);
    setItemOpening(String(item.currentStock));
    setItemThreshold(String(item.lowStockThreshold));
    setItemCategory(item.category);
    setItemNotes(item.notes);
    setItemError(null);
    setItemModalOpen(true);
  };

  const isCementItem = (item: InventoryItem) =>
    item.category === 'cement' || item.name.toLowerCase().includes('cement');

  const openMovement = (item: InventoryItem, type: LogType) => {
    setMoveModal({ item, type });
    setMoveQty('');
    setMovePurpose('');
    setMoveAlsoChat(type === 'in' || isCementItem(item));
    setMoveCapturedAt(new Date());
    setMoveMedia(null);
    setMoveError(null);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      setItemError('Enter a material name (for example Cement or Bricks).');
      return;
    }
    if (!itemUnit.trim()) {
      setItemError('Enter a unit (for example bags, tons, brass, or pcs).');
      return;
    }
    setItemSaving(true);
    setItemError(null);
    try {
      if (editingItem) {
        await updateInventoryItemMeta(editingItem.id, {
          name: itemName,
          unit: itemUnit,
          lowStockThreshold: Number(itemThreshold) || 0,
          category: itemCategory,
          notes: itemNotes,
        });
        onToast(`Updated ${itemName.trim()}`);
      } else {
        await createInventoryItem(uid, {
          name: itemName,
          unit: itemUnit,
          openingStock: Number(itemOpening) || 0,
          lowStockThreshold: Number(itemThreshold) || 0,
          category: itemCategory,
          notes: itemNotes,
          dateKey: getTodayKey(),
          recordedAtIso: new Date().toISOString(),
        });
        onToast(`Added ${itemName.trim()}`);
      }
      setItemModalOpen(false);
    } catch (err) {
      setItemError(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setItemSaving(false);
    }
  };

  const handlePickMoveMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const previewUrl = URL.createObjectURL(file);
    setMoveMedia({
      file,
      kind: isVideo ? 'video' : 'image',
      previewUrl,
      name: file.name,
    });
    e.target.value = '';
  };

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveModal) return;
    const qty = Number(moveQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setMoveError('Enter a quantity greater than 0.');
      return;
    }
    if (moveModal.type === 'out' && qty > moveModal.item.currentStock) {
      setMoveError(
        `Only ${formatExactQty(moveModal.item.currentStock)} ${moveModal.item.unit} left in stock.`
      );
      return;
    }

    setMoveSaving(true);
    setMoveError(null);
    try {
      let mediaId = '';
      let mediaKind: 'none' | 'image' | 'video' = 'none';
      let mediaName = '';

      if (moveMedia) {
        mediaId = makeSafeId('media');
        mediaKind = moveMedia.kind;
        mediaName = moveMedia.name;
        await saveMediaBlob(mediaId, moveMedia.file, moveMedia.kind);
      }

      const now = new Date();
      const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const allowPost = moveModal.type === 'in' || isCementItem(moveModal.item);
      await recordStockMovement(uid, moveModal.item, {
        type: moveModal.type,
        quantity: qty,
        purpose: movePurpose,
        dateKey,
        recordedAtIso: moveCapturedAt.toISOString(),
        mediaId,
        mediaKind,
        mediaName,
        alsoPostToChat: allowPost ? moveAlsoChat : false,
      });

      const actionLabel = moveModal.type === 'out' ? 'Used' : 'Added';
      onToast(
        `${actionLabel} ${formatExactQty(qty)} ${moveModal.item.unit} of ${moveModal.item.name}`
      );
      if (moveMedia) URL.revokeObjectURL(moveMedia.previewUrl);
      setMoveModal(null);
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : 'Unable to save stock entry.');
    } finally {
      setMoveSaving(false);
    }
  };

  const handleCopyLedger = async (item: InventoryItem) => {
    const itemLogs = logs.filter((l) => l.itemId === item.id);
    const text = formatItemLedgerText(item, itemLogs, siteName);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(item.id);
      onToast(`Copied ${item.name} ledger for engineer`);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2200);
    } else {
      onToast('Could not copy automatically. Try Print / Save PDF.');
    }
  };

  const handleAddStarters = async () => {
    setStarterBusy(true);
    try {
      await addStarterMaterials(uid);
      onToast('Added Cement (2,000 bags), TMT Steel, and River Sand');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to add starter items.');
    } finally {
      setStarterBusy(false);
    }
  };

  const previewBalance = useMemo(() => {
    if (!moveModal) return 0;
    const qty = Number(moveQty) || 0;
    if (moveModal.type === 'out') {
      return Math.max(0, Number((moveModal.item.currentStock - qty).toFixed(2)));
    }
    return Number((moveModal.item.currentStock + qty).toFixed(2));
  }, [moveModal, moveQty]);

  const totalUsedTodayCount = todayLogs.filter((l) => l.type === 'out').length;
  const totalAddedTodayCount = todayLogs.filter((l) => l.type === 'in').length;
  const lowStockCount = items.filter(
    (i) => i.lowStockThreshold > 0 && i.currentStock <= i.lowStockThreshold
  ).length;

  return (
    <div className="space-y-6">
      {/* Top header row & action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#111B21]">
            Stock Inventory
          </h1>
          <p className="mt-1 text-sm text-[#475569] tabular-nums">
            {items.length} tracked {items.length === 1 ? 'item' : 'items'}
            <span aria-hidden="true"> · </span>
            {totalUsedTodayCount} used today
            <span aria-hidden="true"> · </span>
            {totalAddedTodayCount} received today
            {lowStockCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-[#B45309] font-semibold">{lowStockCount} low stock</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-3.5 py-2 text-sm font-semibold text-[#334155] bg-white border border-[#DCE4E0] hover:bg-[#F3F7F5] active:scale-[0.98] rounded-xl inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all"
          >
            <Printer className="w-4 h-4" strokeWidth={2.1} />
            <span className="hidden sm:inline">Print ledger</span>
          </button>
          <button
            type="button"
            onClick={openAddItem}
            className="min-h-[44px] px-4 py-2 text-sm font-bold text-white bg-[#008069] hover:bg-[#016A57] active:scale-[0.98] rounded-xl inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            Add item
          </button>
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((k) => (
            <div key={k} className="bg-white border border-[#E2E5E9] rounded-xl p-5 h-52 animate-pulse">
              <div className="h-4 w-32 bg-[#E2E8F0] rounded" />
              <div className="mt-6 h-10 w-24 bg-[#E2E8F0] rounded" />
              <div className="mt-8 h-11 w-full bg-[#F1F5F9] rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && items.length === 0 && (
        <div className="bg-white border border-[#E2E5E9] rounded-xl p-8 text-center">
          <h2 className="text-lg font-semibold text-[#0F172A]">Start tracking your site stock</h2>
          <p className="mt-2 text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
            Add Cement, Steel, Sand, or any material with your own custom unit name. Every time you tap minus or plus, the exact date and time is recorded automatically.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={openAddItem}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#008069] hover:bg-[#016A57] rounded-lg inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Create custom item
            </button>
            <button
              type="button"
              onClick={() => void handleAddStarters()}
              disabled={starterBusy}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              {starterBusy ? 'Adding...' : 'Quick add Cement (2,000 bags) & basics'}
            </button>
          </div>
        </div>
      )}

      {/* Item Counter Grid */}
      {!loading && items.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((item) => {
            const isLow = item.lowStockThreshold > 0 && item.currentStock <= item.lowStockThreshold;
            const isSelected = activeItemId === item.id;
            const exact = formatExactQty(item.currentStock);
            const itemLogCount = logs.filter((l) => l.itemId === item.id).length;

            return (
              <article
                key={item.id}
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                  isSelected ? 'border-[#00A884] ring-1 ring-[#00A884]/25' : 'border-[#DCE4E0]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-[#0F172A] truncate">
                        {item.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#64748B] truncate">
                        {CATEGORY_OPTIONS.find((c) => c.value === item.category)?.label || 'Material'}
                        {item.notes ? ` · ${item.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0 no-print">
                      <button
                        type="button"
                        onClick={() => openEditItem(item)}
                        className="w-8 h-8 rounded-md hover:bg-[#F1F5F9] text-[#64748B] hover:text-[#0F172A] flex items-center justify-center"
                        aria-label={`Edit ${item.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteItem(item)}
                        className="w-8 h-8 rounded-md hover:bg-[#FEF2F2] text-[#64748B] hover:text-[#B91C1C] flex items-center justify-center"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Big Live Exact Counter */}
                  <div className="mt-5 flex items-baseline gap-2 flex-wrap">
                    <span className="font-display text-4xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
                      {exact}
                    </span>
                    <span className="text-sm font-semibold text-[#475569]">
                      {item.unit} remaining
                    </span>
                  </div>

                  <p className="mt-2 font-mono text-xs text-[#64748B] tabular-nums">
                    In: {formatExactQty(item.totalAdded)}
                    <span aria-hidden="true"> · </span>
                    Out: {formatExactQty(item.totalUsed)}
                    {isLow && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-sans font-bold text-[#B45309]">Low stock</span>
                      </>
                    )}
                  </p>
                </div>

                {/* Big Touch Controls: Minus (Use) & Plus (Add) */}
                <div className="mt-5 pt-4 border-t border-[#E2E5E9] space-y-2.5 no-print">
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => openMovement(item, 'out')}
                      className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/55 hover:bg-[#FEF3C7] active:scale-[0.98] text-[#92400E] text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                    >
                      <Minus className="w-4 h-4" strokeWidth={2.5} />
                      Use stock
                    </button>
                    <button
                      type="button"
                      onClick={() => openMovement(item, 'in')}
                      className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#E7F8EE] border border-[#25D366]/60 hover:bg-[#D1F2DF] active:scale-[0.98] text-[#005C4B] text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" strokeWidth={2.5} />
                      Add stock
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <button
                      type="button"
                      onClick={() => setActiveItemId(isSelected ? null : item.id)}
                      className={`inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap ${
                        isSelected ? 'text-[#008069]' : 'text-[#54656F] hover:text-[#111B21]'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      {isSelected ? 'Showing logs below' : `History (${itemLogCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyLedger(item)}
                      className="inline-flex items-center gap-1 font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803D]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy for eng
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Timestamped Usage & Receipt Ledger */}
      <section className="bg-white border border-[#E2E5E9] rounded-xl overflow-hidden print-surface">
        <div className="p-4 sm:p-5 border-b border-[#E2E5E9] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              {selectedItem ? `${selectedItem.name} usage log` : 'All stock movements'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              Auto-stamped date, time, purpose, and remaining balance · {visibleLogs.length} entries
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            {selectedItem && (
              <button
                type="button"
                onClick={() => setActiveItemId(null)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] border border-[#E2E5E9] rounded-lg whitespace-nowrap"
              >
                Show all items
              </button>
            )}

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search slab, truck, item..."
              className="min-h-[38px] px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg bg-white text-[#0F172A] w-48 sm:w-56"
            />

            <div className="flex items-center p-1 bg-[#F1F5F9] rounded-lg">
              {(['all', 'out', 'in'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLogFilter(tab)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    logFilter === tab
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'out' ? 'Used' : 'Added'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {visibleLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            No stock records match this view yet. Tap <span className="font-medium text-[#0F172A]">Use stock</span> or <span className="font-medium text-[#0F172A]">Add stock</span> on any item above to create a timestamped entry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E5E9] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
                  <th className="py-3 px-4 whitespace-nowrap">Date & time</th>
                  <th className="py-3 px-4 whitespace-nowrap">Item</th>
                  <th className="py-3 px-4 whitespace-nowrap">Change</th>
                  <th className="py-3 px-4 whitespace-nowrap">Balance</th>
                  <th className="py-3 px-4">Purpose / location</th>
                  <th className="py-3 px-4 whitespace-nowrap no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E9] text-sm">
                {visibleLogs.map((log) => {
                  const isOut = log.type === 'out';
                  return (
                    <tr key={log.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                        {formatDateTimeLabel(log.recordedAtIso)}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#0F172A] whitespace-nowrap">
                        {log.itemName}
                      </td>
                      <td
                        className={`py-3 px-4 font-mono text-xs font-semibold whitespace-nowrap tabular-nums ${
                          isOut ? 'text-[#B45309]' : 'text-[#15803D]'
                        }`}
                      >
                        {isOut ? '−' : '+'}
                        {formatExactQty(log.quantity)} {log.unit}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#0F172A] whitespace-nowrap tabular-nums">
                        {formatExactQty(log.balanceAfter)} {log.unit}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#334155] max-w-sm">
                        <div className="space-y-1.5">
                          <p>{log.purpose || (isOut ? 'Site consumption' : 'Stock received')}</p>
                          {log.mediaId && log.mediaKind !== 'none' && (
                            <MediaPreview
                              mediaId={log.mediaId}
                              mediaKind={log.mediaKind}
                              mediaName={log.mediaName}
                              compact
                            />
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() => void deleteInventoryLog(log.id, log.mediaId)}
                          className="w-8 h-8 rounded-md hover:bg-[#FEF2F2] text-[#94A3B8] hover:text-[#B91C1C] flex items-center justify-center"
                          aria-label="Remove log entry"
                          title="Delete log row (does not adjust current balance)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Item Modal */}
      {itemModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setItemModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg bg-white border border-[#E2E5E9] rounded-t-2xl sm:rounded-xl p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#0F172A]">
                {editingItem ? 'Edit material' : 'Add material counter'}
              </h2>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="w-9 h-9 rounded-lg hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="mt-5 space-y-4">
              <div>
                <label htmlFor="item-name" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Material name
                </label>
                <input
                  id="item-name"
                  type="text"
                  maxLength={LIMITS.itemName}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Cement (PPC), 12mm Steel, M-Sand"
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="item-unit" className="block text-xs font-medium text-[#334155] mb-1.5">
                    Unit (type your own)
                  </label>
                  <input
                    id="item-unit"
                    type="text"
                    maxLength={LIMITS.unit}
                    value={itemUnit}
                    onChange={(e) => setItemUnit(e.target.value)}
                    placeholder="e.g. bags, tons, brass"
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_UNITS.slice(0, 6).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setItemUnit(u)}
                        className={`px-2 py-1 text-xs rounded-md border transition-colors ${
                          itemUnit === u
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-[#F8FAFC] text-[#475569] border-[#E2E5E9] hover:text-[#0F172A]'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="item-category" className="block text-xs font-medium text-[#334155] mb-1.5">
                    Category
                  </label>
                  <select
                    id="item-category"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value as MaterialCategory)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {!editingItem && (
                  <div>
                    <label htmlFor="item-opening" className="block text-xs font-medium text-[#334155] mb-1.5">
                      Starting stock
                    </label>
                    <input
                      id="item-opening"
                      type="number"
                      min="0"
                      step="any"
                      value={itemOpening}
                      onChange={(e) => setItemOpening(e.target.value)}
                      placeholder="e.g. 2000"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="item-threshold" className="block text-xs font-medium text-[#334155] mb-1.5">
                    Low-stock alert below
                  </label>
                  <input
                    id="item-threshold"
                    type="number"
                    min="0"
                    step="any"
                    value={itemThreshold}
                    onChange={(e) => setItemThreshold(e.target.value)}
                    placeholder="e.g. 200"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="item-notes" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Storage location / note (optional)
                </label>
                <input
                  id="item-notes"
                  type="text"
                  maxLength={LIMITS.itemNotes}
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder="e.g. Shed A next to mixer"
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              {itemError && <p className="text-xs text-[#B91C1C]">{itemError}</p>}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={itemSaving}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#008069] hover:bg-[#016A57] disabled:opacity-60 rounded-lg"
                >
                  {itemSaving ? 'Saving...' : editingItem ? 'Save changes' : 'Create counter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Movement (+ / -) Modal */}
      {moveModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMoveModal(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white border border-[#E2E5E9] rounded-t-2xl sm:rounded-xl p-6 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#0F172A]">
                  {moveModal.type === 'out' ? 'Use stock' : 'Add stock'} · {moveModal.item.name}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#64748B] tabular-nums">
                  Auto-stamped: {formatDateTimeLabel(moveCapturedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoveModal(null)}
                className="w-9 h-9 rounded-lg hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569] shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitMovement} className="mt-5 space-y-4">
              <div>
                <label htmlFor="move-qty" className="block text-xs font-medium text-[#334155] mb-1.5">
                  How many {moveModal.item.unit}{' '}
                  {moveModal.type === 'out' ? 'were used?' : 'arrived?'}
                </label>
                <input
                  id="move-qty"
                  type="number"
                  min="0.01"
                  step="any"
                  autoFocus
                  value={moveQty}
                  onChange={(e) => setMoveQty(e.target.value)}
                  placeholder={`Enter ${moveModal.item.unit}`}
                  className="w-full min-h-[50px] px-4 py-2 text-xl font-mono font-semibold tabular-nums border border-[#CBD5E1] rounded-lg"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMoveQty(String(n))}
                      className="px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border border-[#E2E5E9] bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[#0F172A] tabular-nums"
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E5E9] font-mono text-xs tabular-nums">
                <span className="text-[#475569]">
                  {formatExactQty(moveModal.item.currentStock)} {moveModal.type === 'out' ? '−' : '+'}{' '}
                  {formatExactQty(Number(moveQty) || 0)}
                </span>
                <span className="font-semibold text-[#0F172A]">
                  Remaining: {formatExactQty(previewBalance)} {moveModal.item.unit}
                </span>
              </div>

              <div>
                <label htmlFor="move-purpose" className="block text-xs font-medium text-[#334155] mb-1.5">
                  {moveModal.type === 'out'
                    ? 'Where was it used? (part / slab / work)'
                    : 'Delivery note / truck / supplier'}
                </label>
                <input
                  id="move-purpose"
                  type="text"
                  maxLength={LIMITS.purpose}
                  value={movePurpose}
                  onChange={(e) => setMovePurpose(e.target.value)}
                  placeholder={
                    moveModal.type === 'out'
                      ? 'e.g. 2nd Floor Slab Casting — Bay B'
                      : 'e.g. Morning truck delivery, invoice #412'
                  }
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handlePickMoveMedia}
                  className="hidden"
                />
                {moveMedia ? (
                  <div className="flex items-center gap-3 p-2.5 border border-[#E2E5E9] rounded-lg bg-[#F8FAFC]">
                    {moveMedia.kind === 'video' ? (
                      <video src={moveMedia.previewUrl} className="w-16 h-12 rounded object-cover" />
                    ) : (
                      <img src={moveMedia.previewUrl} alt="Attachment preview" className="w-16 h-12 rounded object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#0F172A] truncate">{moveMedia.name}</p>
                      <p className="text-xs text-[#64748B]">Attached to this entry</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(moveMedia.previewUrl);
                        setMoveMedia(null);
                      }}
                      className="w-8 h-8 rounded-md hover:bg-[#E2E8F0] flex items-center justify-center text-[#475569]"
                      aria-label="Remove attachment"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[44px] px-3 py-2 text-xs font-medium text-[#334155] border border-dashed border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg inline-flex items-center justify-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    Attach photo or video (optional)
                  </button>
                )}
              </div>

              {(moveModal.type === 'in' || isCementItem(moveModal.item)) && (
                <label className="flex items-center gap-2.5 text-xs text-[#334155] select-none">
                  <input
                    type="checkbox"
                    checked={moveAlsoChat}
                    onChange={(e) => setMoveAlsoChat(e.target.checked)}
                    className="w-4 h-4 accent-[#008069]"
                  />
                  <span>
                    {moveModal.type === 'out'
                      ? 'Also post to Casting Registry (Site Progress)'
                      : 'Also post arrival to Delivery / Material (Site Progress)'}
                  </span>
                </label>
              )}

              {moveError && <p className="text-xs text-[#B91C1C]">{moveError}</p>}

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMoveModal(null)}
                  className="min-h-[46px] px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={moveSaving}
                  className={`min-h-[46px] px-5 py-2 text-sm font-semibold text-white rounded-lg disabled:opacity-60 ${
                    moveModal.type === 'out'
                      ? 'bg-[#B45309] hover:bg-[#92400E]'
                      : 'bg-[#008069] hover:bg-[#016A57]'
                  }`}
                >
                  {moveSaving
                    ? 'Saving...'
                    : moveModal.type === 'out'
                    ? 'Save usage'
                    : 'Save stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Item Confirmation Modal */}
      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteItem(null)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#E2E5E9] rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-[#0F172A]">
              Delete {confirmDeleteItem.name}?
            </h2>
            <p className="mt-2 text-sm text-[#475569]">
              This removes the counter and its logged movement history. This cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmDeleteItem;
                  setConfirmDeleteItem(null);
                  void deleteInventoryItem(uid, target.id).then(() => {
                    if (activeItemId === target.id) setActiveItemId(null);
                    onToast(`Deleted ${target.name}`);
                  });
                }}
                className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
