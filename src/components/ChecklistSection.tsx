import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearDoneChecklistItems,
  createChecklistItem,
  deleteChecklistItem,
  toggleChecklistItem,
  updateChecklistItemText,
} from '../lib/firestoreApi';
import { formatDateTimeLabel } from '../lib/format';
import { LIMITS, type ChecklistItem } from '../lib/types';

interface ChecklistSectionProps {
  uid: string;
  items: ChecklistItem[];
  loading: boolean;
  onToast: (message: string) => void;
}

export function ChecklistSection({
  uid,
  items,
  loading,
  onToast,
}: ChecklistSectionProps) {
  const [draftText, setDraftText] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [doneExpanded, setDoneExpanded] = useState(true);
  const [clearingDone, setClearingDone] = useState(false);

  const remainingItems = useMemo(
    () =>
      items
        .filter((item) => !item.done)
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() || 0;
          const tb = b.createdAt?.toMillis?.() || 0;
          return tb - ta;
        }),
    [items]
  );

  const doneItems = useMemo(
    () =>
      items
        .filter((item) => item.done)
        .sort((a, b) => {
          const da = a.doneAtIso || '';
          const db = b.doneAtIso || '';
          if (da !== db) return db.localeCompare(da);
          const ta = a.updatedAt?.toMillis?.() || 0;
          const tb = b.updatedAt?.toMillis?.() || 0;
          return tb - ta;
        }),
    [items]
  );

  const setItemBusy = (id: string, busy: boolean) => {
    setBusyIds((prev) => {
      if (busy) return { ...prev, [id]: true };
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed || adding) return;
    setAdding(true);
    try {
      await createChecklistItem(uid, trimmed);
      setDraftText('');
      onToast('Added to checklist');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to add item');
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (item: ChecklistItem) => {
    if (busyIds[item.id]) return;
    const nextDone = !item.done;
    setItemBusy(item.id, true);
    try {
      await toggleChecklistItem(item.id, nextDone);
      onToast(nextDone ? 'Moved to Done' : 'Moved back to Remaining');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update item');
    } finally {
      setItemBusy(item.id, false);
    }
  };

  const startEdit = (item: ChecklistItem) => {
    setEditingId(item.id);
    setEditingText(item.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingText('');
  };

  const saveEdit = async (itemId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed || busyIds[itemId]) return;
    setItemBusy(itemId, true);
    try {
      await updateChecklistItemText(itemId, trimmed);
      setEditingId(null);
      setEditingText('');
      onToast('Updated checklist item');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save edit');
    } finally {
      setItemBusy(itemId, false);
    }
  };

  const handleDelete = async (item: ChecklistItem) => {
    if (busyIds[item.id]) return;
    setItemBusy(item.id, true);
    try {
      await deleteChecklistItem(item.id);
      if (editingId === item.id) cancelEdit();
      onToast('Deleted checklist item');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to delete item');
    } finally {
      setItemBusy(item.id, false);
    }
  };

  const handleClearDone = async () => {
    if (clearingDone || doneItems.length === 0) return;
    setClearingDone(true);
    try {
      await clearDoneChecklistItems(doneItems);
      onToast('Cleared done items');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to clear done items');
    } finally {
      setClearingDone(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Title & Live Summary */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111B21]">
            Checklist
          </h1>
          <p className="mt-1 text-sm text-[#54656F] tabular-nums">
            <span className="font-semibold text-[#005C4B]">{remainingItems.length}</span> remaining
            <span className="mx-1.5 text-[#94A3B8]" aria-hidden="true">·</span>
            <span className="font-semibold text-[#3B4A54]">{doneItems.length}</span> done
          </p>
        </div>
      </div>

      {/* Add To-Do Composer */}
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="bg-white border border-[#DCE4E0] rounded-2xl p-3.5 sm:p-4 shadow-xs"
      >
        <label htmlFor="new-checklist-task" className="sr-only">
          Add something to do
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="new-checklist-task"
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            maxLength={LIMITS.checklistText}
            placeholder="Add a task to do on site (e.g., Order 12mm steel, check slab curing)..."
            className="flex-1 min-h-[46px] px-3.5 py-2.5 text-sm bg-[#F8FAF9] border border-[#CBD5E1] rounded-xl text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:border-[#008069] focus:bg-white"
          />
          <button
            type="submit"
            disabled={adding || !draftText.trim()}
            className="min-h-[46px] px-5 py-2.5 bg-[#008069] hover:bg-[#006B58] active:scale-[0.99] disabled:opacity-50 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{adding ? 'Adding...' : 'Add task'}</span>
          </button>
        </div>
      </form>

      {/* Remaining Section */}
      <section
        aria-labelledby="remaining-heading"
        className="bg-white border border-[#DCE4E0] rounded-2xl overflow-hidden shadow-xs"
      >
        <div className="px-4 sm:px-5 py-3.5 bg-[#F7FAF8] border-b border-[#DCE4E0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#25D366] shrink-0" aria-hidden="true" />
            <h2
              id="remaining-heading"
              className="font-display text-base font-bold text-[#111B21]"
            >
              Remaining
            </h2>
          </div>
          <span className="text-xs font-mono font-semibold text-[#54656F] tabular-nums">
            {remainingItems.length} {remainingItems.length === 1 ? 'task' : 'tasks'}
          </span>
        </div>

        {loading ? (
          <div className="p-4 sm:p-5 space-y-3">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-12 rounded-xl bg-[#EEF5F1] animate-pulse" />
            ))}
          </div>
        ) : remainingItems.length === 0 ? (
          <div className="px-5 py-9 text-center">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-[#E7F8EE] text-[#008069] flex items-center justify-center">
              <ListChecks className="w-5 h-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#111B21]">
              {doneItems.length > 0 ? 'All caught up' : 'Nothing on your checklist yet'}
            </p>
            <p className="mt-1 text-xs text-[#667781]">
              {doneItems.length > 0
                ? 'Every task you added has been ticked into Done.'
                : 'Add tasks above. Unticked items stay here until you finish or delete them.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#EEF2F0]">
            {remainingItems.map((item) => {
              const busy = Boolean(busyIds[item.id]);
              const isEditing = editingId === item.id;
              const addedLabel = item.createdAt?.toDate
                ? formatDateTimeLabel(item.createdAt.toDate())
                : '';

              return (
                <li
                  key={item.id}
                  className="px-2 sm:px-3 py-2 flex items-start gap-1.5 sm:gap-2 hover:bg-[#FAFDFB] transition-colors"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggle(item)}
                    aria-label={`Mark "${item.text}" as done`}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-[#E7F8EE] active:scale-95 transition-all shrink-0 disabled:opacity-50 group"
                  >
                    <span className="w-[22px] h-[22px] rounded-md border-2 border-[#94A3B8] group-hover:border-[#008069] bg-white flex items-center justify-center transition-colors" />
                  </button>

                  <div className="flex-1 min-w-0 py-2">
                    {isEditing ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void saveEdit(item.id);
                            } else if (e.key === 'Escape') {
                              cancelEdit();
                            }
                          }}
                          maxLength={LIMITS.checklistText}
                          autoFocus
                          aria-label="Edit checklist task"
                          className="flex-1 min-h-[40px] px-3 py-1.5 text-sm bg-white border border-[#008069] rounded-lg text-[#111B21] focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy || !editingText.trim()}
                            onClick={() => void saveEdit(item.id)}
                            className="min-h-[40px] px-3 bg-[#008069] hover:bg-[#006B58] text-white text-xs font-semibold rounded-lg whitespace-nowrap"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            aria-label="Cancel editing"
                            className="min-h-[40px] min-w-[40px] border border-[#CBD5E1] text-[#54656F] hover:text-[#111B21] rounded-lg flex items-center justify-center"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm sm:text-[15px] font-medium text-[#111B21] leading-snug break-words">
                          {item.text}
                        </p>
                        {addedLabel && (
                          <p className="mt-1 text-[11px] font-mono text-[#667781] tabular-nums">
                            Added {addedLabel}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => startEdit(item)}
                        aria-label={`Edit "${item.text}"`}
                        className="min-w-[42px] min-h-[44px] flex items-center justify-center rounded-xl text-[#667781] hover:text-[#008069] hover:bg-[#F3F7F5] transition-colors disabled:opacity-40"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(item)}
                        aria-label={`Delete "${item.text}"`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#667781] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors disabled:opacity-40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Done Section */}
      <section
        aria-labelledby="done-heading"
        className="bg-white border border-[#DCE4E0] rounded-2xl overflow-hidden shadow-xs"
      >
        <div className="px-4 sm:px-5 py-3 bg-[#F7FAF8] border-b border-[#DCE4E0] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setDoneExpanded((prev) => !prev)}
            aria-expanded={doneExpanded}
            className="min-h-[38px] flex items-center gap-2 text-left"
          >
            <span className="w-5 h-5 rounded-md bg-[#008069] text-white flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
            </span>
            <h2
              id="done-heading"
              className="font-display text-base font-bold text-[#111B21]"
            >
              Done
            </h2>
            <span className="text-xs font-mono font-semibold text-[#54656F] tabular-nums">
              ({doneItems.length})
            </span>
            {doneExpanded ? (
              <ChevronUp className="w-4 h-4 text-[#667781]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#667781]" />
            )}
          </button>

          {doneItems.length > 0 && (
            <button
              type="button"
              disabled={clearingDone}
              onClick={() => void handleClearDone()}
              className="min-h-[38px] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {clearingDone ? 'Clearing...' : 'Clear done'}
            </button>
          )}
        </div>

        {doneExpanded && (
          doneItems.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-[#667781]">
              Ticked items are saved here automatically.
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF2F0]">
              {doneItems.map((item) => {
                const busy = Boolean(busyIds[item.id]);
                const doneTime = item.doneAtIso
                  ? formatDateTimeLabel(new Date(item.doneAtIso))
                  : item.updatedAt?.toDate
                    ? formatDateTimeLabel(item.updatedAt.toDate())
                    : '';

                return (
                  <li
                    key={item.id}
                    className="px-2 sm:px-3 py-2 flex items-start gap-1.5 sm:gap-2 bg-[#FAFDFB]/60 hover:bg-[#F3F7F5] transition-colors"
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggle(item)}
                      aria-label={`Move "${item.text}" back to remaining`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-[#E7F8EE] active:scale-95 transition-all shrink-0 disabled:opacity-50"
                    >
                      <span className="w-[22px] h-[22px] rounded-md bg-[#008069] border-2 border-[#008069] text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                    </button>

                    <div className="flex-1 min-w-0 py-2">
                      <p className="text-sm sm:text-[15px] text-[#667781] line-through leading-snug break-words">
                        {item.text}
                      </p>
                      {doneTime && (
                        <p className="mt-1 text-[11px] font-mono text-[#667781]/80 tabular-nums">
                          Done {doneTime}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(item)}
                      aria-label={`Delete "${item.text}"`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#667781] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors shrink-0 disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        )}
      </section>
    </div>
  );
}
