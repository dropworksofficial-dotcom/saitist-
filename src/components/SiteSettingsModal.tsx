import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LIMITS, type SiteProfile } from '../lib/types';

interface SiteSettingsModalProps {
  open: boolean;
  profile: SiteProfile;
  onClose: () => void;
  onSave: (input: { siteName: string; supervisorName: string; engineerName: string }) => Promise<void>;
}

export function SiteSettingsModal({ open, profile, onClose, onSave }: SiteSettingsModalProps) {
  const [siteName, setSiteName] = useState(profile.siteName);
  const [supervisorName, setSupervisorName] = useState(profile.supervisorName);
  const [engineerName, setEngineerName] = useState(profile.engineerName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSiteName(profile.siteName);
      setSupervisorName(profile.supervisorName);
      setEngineerName(profile.engineerName);
      setError(null);
    }
  }, [open, profile]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) {
      setError('Please enter a site name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ siteName, supervisorName, engineerName });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-white border border-[#E2E5E9] rounded-t-2xl sm:rounded-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#0F172A]">Site details</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-1 text-sm text-[#64748B]">
          Shown at the top of your stock records and Finish My Day reports.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="site-name" className="block text-xs font-medium text-[#334155] mb-1.5">
              Site / Project name
            </label>
            <input
              id="site-name"
              type="text"
              maxLength={LIMITS.siteName}
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="e.g. Tower B — Metro Plaza"
              className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white text-[#0F172A]"
            />
          </div>

          <div>
            <label htmlFor="supervisor-name" className="block text-xs font-medium text-[#334155] mb-1.5">
              Supervisor name
            </label>
            <input
              id="supervisor-name"
              type="text"
              maxLength={LIMITS.supervisorName}
              value={supervisorName}
              onChange={(e) => setSupervisorName(e.target.value)}
              placeholder="Your name"
              className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white text-[#0F172A]"
            />
          </div>

          <div>
            <label htmlFor="engineer-name" className="block text-xs font-medium text-[#334155] mb-1.5">
              Site engineer name (optional)
            </label>
            <input
              id="engineer-name"
              type="text"
              maxLength={LIMITS.engineerName}
              value={engineerName}
              onChange={(e) => setEngineerName(e.target.value)}
              placeholder="e.g. Er. Rajesh Kumar"
              className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white text-[#0F172A]"
            />
          </div>

          {error && <p className="text-xs text-[#B91C1C]">{error}</p>}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#008069] hover:bg-[#016A57] disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Saving...' : 'Save details'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
