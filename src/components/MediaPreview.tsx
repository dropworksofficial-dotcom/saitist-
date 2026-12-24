import React, { useEffect, useState } from 'react';
import { Download, FileImage, Film, Maximize2, X } from 'lucide-react';
import { getMediaObjectUrl } from '../lib/mediaStore';
import type { MediaKind } from '../lib/types';

interface MediaPreviewProps {
  mediaId: string;
  mediaKind: MediaKind;
  mediaName: string;
  compact?: boolean;
}

export function MediaPreview({ mediaId, mediaKind, mediaName, compact = false }: MediaPreviewProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let active = true;
    if (!mediaId || mediaKind === 'none') {
      setUrl(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    void getMediaObjectUrl(mediaId).then((resolved) => {
      if (!active) return;
      setUrl(resolved);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [mediaId, mediaKind]);

  if (!mediaId || mediaKind === 'none') return null;

  if (loading) {
    return (
      <div
        className={`${compact ? 'w-20 h-16' : 'w-full max-w-xs h-44'} rounded-lg bg-[#E2E8F0] animate-pulse`}
      />
    );
  }

  if (!url) {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F1F5F9] border border-[#E2E5E9] text-xs text-[#475569]">
        {mediaKind === 'video' ? <Film className="w-4 h-4 shrink-0" /> : <FileImage className="w-4 h-4 shrink-0" />}
        <span className="truncate max-w-[200px]">{mediaName || `${mediaKind} attachment`}</span>
        <span className="text-[#64748B]">· saved on original device</span>
      </div>
    );
  }

  return (
    <>
      <div className={`relative group overflow-hidden rounded-lg border border-[#E2E5E9] bg-[#0F172A] ${compact ? 'w-24 h-20' : 'w-full max-w-sm'}`}>
        {mediaKind === 'video' ? (
          <video
            src={url}
            controls={!compact}
            muted={compact}
            playsInline
            className={`w-full ${compact ? 'h-20 object-cover' : 'max-h-72 object-contain bg-black'}`}
          />
        ) : (
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="block w-full h-full text-left"
            aria-label={`View photo ${mediaName || 'attachment'}`}
          >
            <img
              src={url}
              alt={mediaName || 'Site attachment'}
              className={`w-full ${compact ? 'h-20 object-cover' : 'max-h-72 object-cover'}`}
            />
          </button>
        )}

        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
          {mediaKind === 'image' && (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="w-8 h-8 rounded-md bg-black/65 hover:bg-black/80 text-white flex items-center justify-center"
              aria-label="Open full view"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          <a
            href={url}
            download={mediaName || `sitestar-${mediaKind}`}
            className="w-8 h-8 rounded-md bg-black/65 hover:bg-black/80 text-white flex items-center justify-center"
            aria-label="Download media"
          >
            <Download className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="relative max-w-4xl w-full flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-full flex items-center justify-between text-white mb-3">
              <span className="text-sm truncate pr-4">{mediaName || 'Site photo'}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={url}
                  download={mediaName || 'sitestar-photo.jpg'}
                  className="px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center"
                  aria-label="Close viewer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={url}
              alt={mediaName || 'Site photo full view'}
              className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
