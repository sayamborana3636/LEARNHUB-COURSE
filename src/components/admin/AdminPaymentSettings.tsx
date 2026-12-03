import { useEffect, useState, type FormEvent } from 'react';
import { QrCode, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { AdminPaymentSettings as PaymentSettingsDto } from '../../types/api';

interface AdminPaymentSettingsProps {
  settings: PaymentSettingsDto | null;
  onReload: () => Promise<void>;
}

export function AdminPaymentSettings({ settings, onReload }: AdminPaymentSettingsProps) {
  const [upiId, setUpiId] = useState(settings?.upiId ?? '');
  const [accountName, setAccountName] = useState(settings?.accountName ?? 'LEARNHUB');
  const [instructions, setInstructions] = useState(settings?.instructions ?? '');
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrInputKey, setQrInputKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setUpiId(settings.upiId);
      setAccountName(settings.accountName);
      setInstructions(settings.instructions);
    }
  }, [settings]);

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/payment-settings', {
        method: 'PUT',
        body: JSON.stringify({ upiId, accountName, instructions }),
      });
      await onReload();
      setMessage('UPI payment settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadQr = async (e: FormEvent) => {
    e.preventDefault();
    if (!qrFile) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('qrImage', qrFile);
      await apiRequest('/api/admin/payment-settings/qr', {
        method: 'POST',
        body: formData,
      });
      setQrFile(null);
      setQrInputKey((k) => k + 1);
      await onReload();
      setMessage('Your official UPI QR image has been uploaded and is now active for student enrolment.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload UPI QR image.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveQr = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/payment-settings/qr', { method: 'DELETE' });
      await onReload();
      setMessage('UPI QR image removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove QR image.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h2 className="text-xl font-bold text-[#0B162C]">Payment Settings &amp; UPI QR Code</h2>
        <p className="mt-1 text-sm text-slate-600">
          Upload your own genuine UPI QR image for the ₹{settings?.courseFee ?? 500} course fee. LEARNHUB never generates placeholder or fake QR codes.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* UPI QR Upload Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#0B162C]">Official UPI QR Image</h3>
            <p className="mt-1 text-xs text-slate-500">
              Accepted formats: PNG, JPG, WEBP (up to 10 MB).
            </p>
          </div>

          {settings?.hasQrImage && settings.qrImageUrl ? (
            <div className="space-y-4">
              <div className="flex justify-center rounded-lg border border-slate-200 bg-[#F8FAFC] p-4">
                <img
                  src={settings.qrImageUrl}
                  alt="Uploaded official UPI payment QR code"
                  referrerPolicy="no-referrer"
                  className="max-h-64 rounded object-contain"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleRemoveQr}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove current QR image
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#C99A2E]/60 bg-[#FAF3E0]/50 px-6 py-10 text-center">
              <QrCode className="h-10 w-10 text-[#A87C1E]" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#0B162C]">No UPI QR uploaded yet</p>
              <p className="mt-1 text-xs text-slate-600">
                Upload your bank or UPI app QR screenshot below so students can pay ₹500 and submit their UTR number.
              </p>
            </div>
          )}

          <form onSubmit={handleUploadQr} className="space-y-3 border-t border-slate-200 pt-4">
            <label htmlFor="upi-qr-upload" className="block text-xs font-semibold text-slate-700">
              {settings?.hasQrImage ? 'Replace UPI QR Image' : 'Upload Your UPI QR Image'}
            </label>
            <input
              key={qrInputKey}
              id="upi-qr-upload"
              type="file"
              accept=".png,.jpg,.jpeg,.webp"
              onChange={(e) => setQrFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[#0B162C] file:px-3 py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#122240]"
            />
            <button
              type="submit"
              disabled={!qrFile || busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Save Uploaded UPI QR
            </button>
          </form>
        </div>

        {/* UPI Metadata Form */}
        <form onSubmit={handleSaveDetails} className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#0B162C]">Payment Details &amp; Instructions</h3>
            <p className="mt-1 text-xs text-slate-500">
              Course fee is set at ₹{settings?.courseFee ?? 500} per student.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="upi-account-name" className="block text-xs font-semibold text-slate-700">
                Payee / Business Name
              </label>
              <input
                id="upi-account-name"
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="LEARNHUB"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B162C]"
              />
            </div>
            <div>
              <label htmlFor="upi-id-input" className="block text-xs font-semibold text-slate-700">
                UPI ID (displayed alongside QR)
              </label>
              <input
                id="upi-id-input"
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@upi"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm text-[#0B162C]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="upi-instructions" className="block text-xs font-semibold text-slate-700">
              Instructions Shown to Students
            </label>
            <textarea
              id="upi-instructions"
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B162C]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#0B162C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#122240] disabled:opacity-50 cursor-pointer"
          >
            Save Payment Instructions
          </button>
        </form>
      </div>
    </div>
  );
}
