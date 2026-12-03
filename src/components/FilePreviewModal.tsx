import { useEffect, useState } from 'react';
import { Download, FileText, Film, Image as ImageIcon, X } from 'lucide-react';
import { getProtectedFileUrls } from '../lib/api';
import { formatFileSize } from '../lib/domain';

interface FilePreviewModalProps {
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  onClose: () => void;
}

export function FilePreviewModal({ fileId, fileName, mimeType, sizeBytes, onClose }: FilePreviewModalProps) {
  const [urls, setUrls] = useState<{ url: string; downloadUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setUrls(null);
    setError(null);
    getProtectedFileUrls(fileId)
      .then((res) => {
        if (active) setUrls(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load file.');
      });
    return () => {
      active = false;
    };
  }, [fileId]);

  const lowerName = fileName.toLowerCase();
  const isVideo = mimeType.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/.test(lowerName);
  const isImage = mimeType.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif)$/.test(lowerName);
  const isPdf = mimeType === 'application/pdf' || lowerName.endsWith('.pdf');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060D1C]/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${fileName}`}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-[#0B162C]">{fileName}</h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {mimeType || 'Document'}
              {typeof sizeBytes === 'number' ? ` · ${formatFileSize(sizeBytes)}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {urls && (
              <a
                href={urls.downloadUrl}
                download={fileName}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B162C] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#122240] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close file preview"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0B162C]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {!error && !urls && (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              Loading secure file stream...
            </div>
          )}

          {urls && isVideo && (
            <div className="overflow-hidden rounded-lg bg-black">
              <video
                src={urls.url}
                controls
                controlsList="nodownload"
                className="max-h-[65vh] w-full"
              >
                Your browser does not support video playback.
              </video>
            </div>
          )}

          {urls && isImage && (
            <div className="flex justify-center">
              <img
                src={urls.url}
                alt={fileName}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] rounded-lg border border-slate-200 object-contain"
              />
            </div>
          )}

          {urls && isPdf && (
            <iframe
              src={urls.url}
              title={fileName}
              className="h-[68vh] w-full rounded-lg border border-slate-200 bg-white"
            />
          )}

          {urls && !isVideo && !isImage && !isPdf && (
            <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-14 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-[#0B162C]/5 text-[#0B162C]">
                {lowerName.endsWith('.ppt') || lowerName.endsWith('.pptx') ? (
                  <Film className="h-6 w-6" aria-hidden="true" />
                ) : lowerName.endsWith('.png') ? (
                  <ImageIcon className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <FileText className="h-6 w-6" aria-hidden="true" />
                )}
              </div>
              <p className="text-base font-semibold text-[#0B162C]">{fileName}</p>
              <p className="mt-2 max-w-md text-sm text-slate-600">
                Office presentations and Word documents open best in your local viewer. Download the authenticated file directly below.
              </p>
              <a
                href={urls.downloadUrl}
                download={fileName}
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download {fileName}
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
