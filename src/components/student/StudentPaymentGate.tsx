import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Lock, QrCode, Upload } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { StudentDashboardResponse } from '../../types/api';

interface StudentPaymentGateProps {
  dashboard: StudentDashboardResponse;
  onSubmitted: () => Promise<void>;
}

export function StudentPaymentGate({ dashboard, onSubmitted }: StudentPaymentGateProps) {
  const [utrNumber, setUtrNumber] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const { paymentStatus, payment, paymentConfig } = dashboard;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!screenshot) {
      setError('Attach your UPI payment screenshot (PNG, JPG, or WEBP).');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('utrNumber', utrNumber);
      formData.append('screenshot', screenshot);
      await apiRequest('/api/student/payment', {
        method: 'POST',
        body: formData,
      });
      setUtrNumber('');
      setScreenshot(null);
      setSuccess('Payment proof submitted. Your enrolment is now awaiting manual verification by the administrator.');
      await onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payment details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0B162C] text-[#DFB753]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0B162C]">Course Enrolment Verification Required</h2>
            <p className="mt-1 text-sm text-slate-600">
              Course modules, demo videos, downloadable resources, and doubt-clearing bookings unlock automatically once your ₹{paymentConfig.courseFee} UPI payment is manually verified.
            </p>
          </div>
        </div>
      </div>

      {paymentStatus === 'pending' && payment && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-[#0B162C]">Payment Proof Under Manual Review</h3>
              <p className="mt-1 text-sm text-slate-700">
                We received your payment submission for <span className="font-mono font-semibold">₹{payment.amount}</span> with UTR reference{' '}
                <span className="font-mono font-semibold">{payment.utrNumber}</span> on{' '}
                {new Date(payment.submittedAt).toLocaleString()}.
              </p>
              <p className="mt-2 text-xs text-slate-600">
                The administrator verifies each UTR directly before approving access. Refresh this dashboard once verified.
              </p>
            </div>
          </div>
        </div>
      )}

      {paymentStatus === 'rejected' && payment && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <p className="font-bold">Previous Payment Submission Rejected</p>
          <p className="mt-1">
            UTR <span className="font-mono font-semibold">{payment.utrNumber}</span> could not be verified.
            {payment.adminNote ? ` Reason: ${payment.adminNote}` : ''} Please submit a new valid UTR and payment screenshot below.
          </p>
        </div>
      )}

      {paymentStatus !== 'pending' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Step 1: Official Admin UPI QR */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-4">
            <div>
              <p className="font-mono text-xs text-[#A87C1E]">Step 01 · Scan &amp; Pay</p>
              <h3 className="mt-1 text-base font-bold text-[#0B162C]">Official UPI Payment — ₹{paymentConfig.courseFee}</h3>
            </div>

            {paymentConfig.hasQrImage && paymentConfig.qrImageUrl ? (
              <div className="space-y-3">
                <div className="flex justify-center rounded-lg border border-slate-200 bg-[#F8FAFC] p-4">
                  <img
                    src={paymentConfig.qrImageUrl}
                    alt="Official LEARNHUB UPI payment QR code"
                    referrerPolicy="no-referrer"
                    className="max-h-64 rounded object-contain"
                  />
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    Payee: <span className="font-semibold text-[#0B162C]">{paymentConfig.accountName}</span>
                  </p>
                  {paymentConfig.upiId && (
                    <p>
                      UPI ID: <span className="font-mono font-semibold text-[#0B162C]">{paymentConfig.upiId}</span>
                    </p>
                  )}
                  <p className="pt-1 leading-relaxed">{paymentConfig.instructions}</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
                <QrCode className="h-9 w-9 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-[#0B162C]">UPI QR Code Not Uploaded Yet</p>
                <p className="mt-1 text-xs text-slate-600">
                  The course administrator has not uploaded the official UPI QR image in Payment Settings yet. Please check back soon.
                </p>
              </div>
            )}
          </div>

          {/* Step 2: UTR & Screenshot Submission */}
          <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-5">
            <div>
              <p className="font-mono text-xs text-[#A87C1E]">Step 02 · Submit Proof</p>
              <h3 className="mt-1 text-base font-bold text-[#0B162C]">Submit UTR Number &amp; Payment Screenshot</h3>
              <p className="mt-1 text-xs text-slate-500">
                Duplicate UTR reference numbers are blocked automatically on the server.
              </p>
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}
            {success && (
              <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{success}</span>
              </div>
            )}

            <div>
              <label htmlFor="payment-utr" className="block text-xs font-semibold text-slate-700">
                UTR / Transaction Reference Number
              </label>
              <input
                id="payment-utr"
                type="text"
                required
                disabled={!paymentConfig.hasQrImage}
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="e.g., 432198765432"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-[#0B162C] disabled:bg-slate-100"
              />
            </div>

            <div>
              <label htmlFor="payment-screenshot" className="block text-xs font-semibold text-slate-700">
                Payment Screenshot (PNG, JPG, or WEBP)
              </label>
              <input
                id="payment-screenshot"
                type="file"
                required
                disabled={!paymentConfig.hasQrImage}
                accept=".png,.jpg,.jpeg,.webp"
                onChange={(e) => setScreenshot(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[#0B162C] file:px-3.5 py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#122240] disabled:opacity-50"
              />
            </div>

            <button
              type="submit"
              disabled={!paymentConfig.hasQrImage || submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Submitting...' : 'Submit Payment for Verification'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
