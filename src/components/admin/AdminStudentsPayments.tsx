import { useState } from 'react';
import { CheckCircle2, Eye, Search, XCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { AdminStudentRecord } from '../../types/api';
import { FilePreviewModal } from '../FilePreviewModal';

interface AdminStudentsPaymentsProps {
  students: AdminStudentRecord[];
  approvedCount: number;
  onReload: () => Promise<void>;
}

export function AdminStudentsPayments({
  students,
  approvedCount,
  onReload,
}: AdminStudentsPaymentsProps) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'not_submitted'>('all');
  const [query, setQuery] = useState('');
  const [noteByPayment, setNoteByPayment] = useState<Record<string, string>>({});
  const [feedbackByAssignment, setFeedbackByAssignment] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<{ id: string; name: string; mime: string } | null>(null);

  const filtered = students.filter((student) => {
    const matchesStatus = filter === 'all' || student.paymentStatus === filter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      student.fullName.toLowerCase().includes(q) ||
      student.email.toLowerCase().includes(q) ||
      (student.payment?.utrNumber.toLowerCase().includes(q) ?? false);
    return matchesStatus && matchesQuery;
  });

  const handleReviewPayment = async (paymentId: string, decision: 'approved' | 'rejected') => {
    setError(null);
    setMessage(null);
    setBusyId(paymentId);
    try {
      await apiRequest(`/api/admin/payments/${encodeURIComponent(paymentId)}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          adminNote: noteByPayment[paymentId] || '',
        }),
      });
      await onReload();
      setMessage(
        decision === 'approved'
          ? 'Payment approved. Course access is now unlocked for this student.'
          : 'Payment marked as rejected. The student can submit a corrected UTR and screenshot.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review payment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewAssignment = async (assignmentId: string) => {
    setError(null);
    setMessage(null);
    setBusyId(assignmentId);
    try {
      await apiRequest(`/api/admin/assignments/${encodeURIComponent(assignmentId)}/review`, {
        method: 'POST',
        body: JSON.stringify({ feedback: feedbackByAssignment[assignmentId] || 'Reviewed by instructor.' }),
      });
      await onReload();
      setMessage('Assignment feedback saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save feedback.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-bold text-[#0B162C]">Students, Payments &amp; Progress</h2>
          <p className="mt-1 text-sm text-slate-600">
            Verify submitted ₹500 UPI UTR references and screenshots, track lesson completion, and review assignments.
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-sm font-bold text-[#0B162C] tabular-nums">
            {approvedCount} Approved Students
          </p>
          <p className="text-xs text-slate-500">Verified enrolments</p>
        </div>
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

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {(['all', 'pending', 'approved', 'rejected', 'not_submitted'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab ? 'bg-white text-[#0B162C] shadow-xs' : 'text-slate-600 hover:text-[#0B162C]'
              }`}
            >
              {tab === 'all'
                ? 'All'
                : tab === 'not_submitted'
                ? 'Unpaid'
                : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search students or UTR"
            placeholder="Search name, email, or UTR..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0B162C]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No students match the current filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((student) => (
            <div key={student.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
                <div>
                  <h3 className="text-base font-bold text-[#0B162C]">{student.fullName}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {student.email}
                    {student.phone ? ` · ${student.phone}` : ''}
                    {' · Registered '}
                    {new Date(student.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-6 text-xs">
                  <div>
                    <p className="text-slate-500">Enrolment Status</p>
                    <p
                      className={`mt-0.5 font-semibold ${
                        student.paymentStatus === 'approved'
                          ? 'text-emerald-700'
                          : student.paymentStatus === 'pending'
                          ? 'text-amber-700'
                          : student.paymentStatus === 'rejected'
                          ? 'text-red-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {student.paymentStatus === 'approved'
                        ? 'Approved'
                        : student.paymentStatus === 'pending'
                        ? 'Pending Verification'
                        : student.paymentStatus === 'rejected'
                        ? 'Rejected'
                        : 'Payment Not Submitted'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Course Progress</p>
                    <p className="mt-0.5 font-mono font-semibold text-[#0B162C] tabular-nums">
                      {student.progress.percent}% ({student.progress.completedLessons}/{student.progress.totalLessons})
                    </p>
                  </div>
                </div>
              </div>

              {/* Payment Verification Details */}
              {student.payment ? (
                <div className="mt-4 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
                  <div className="space-y-1.5 text-sm">
                    <p className="text-xs text-slate-500">
                      UTR Reference:{' '}
                      <span className="font-mono font-semibold text-[#0B162C]">{student.payment.utrNumber}</span>
                      {' · Amount: '}
                      <span className="font-mono font-semibold text-[#0B162C] tabular-nums">₹{student.payment.amount}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewFile({
                          id: student.payment!.screenshotFileId,
                          name: student.payment!.screenshotName || 'payment-screenshot.png',
                          mime: 'image/png',
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Inspect Payment Screenshot
                    </button>
                    {student.payment.adminNote && (
                      <p className="text-xs text-slate-600">Note: {student.payment.adminNote}</p>
                    )}
                  </div>

                  {student.payment.status !== 'approved' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={noteByPayment[student.payment.id] ?? ''}
                        onChange={(e) =>
                          setNoteByPayment((prev) => ({ ...prev, [student.payment!.id]: e.target.value }))
                        }
                        aria-label={`Verification note for ${student.fullName}`}
                        placeholder="Verification note (optional)"
                        className="w-52 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-[#0B162C]"
                      />
                      <button
                        type="button"
                        disabled={busyId === student.payment.id}
                        onClick={() => handleReviewPayment(student.payment!.id, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve Payment
                      </button>
                      <button
                        type="button"
                        disabled={busyId === student.payment.id}
                        onClick={() => handleReviewPayment(student.payment!.id, 'rejected')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  Student has registered an account but has not submitted a UTR reference or screenshot yet.
                </p>
              )}

              {/* Student Assignment Submissions */}
              {student.assignments.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold text-slate-700">
                    Submitted Assignments ({student.assignments.length})
                  </p>
                  <div className="mt-2 space-y-2">
                    {student.assignments.map((asg) => (
                      <div key={asg.id} className="rounded-lg bg-slate-50 p-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#0B162C]">{asg.lesson_title || 'Lesson Assignment'}</span>
                          <span className={asg.status === 'reviewed' ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                            {asg.status === 'reviewed' ? 'Reviewed' : 'Submitted'}
                          </span>
                        </div>
                        {asg.submission_text && <p className="text-slate-700 whitespace-pre-wrap">{asg.submission_text}</p>}
                        {asg.file_id && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFile({
                                id: asg.file_id!,
                                name: asg.file_name || 'assignment-file',
                                mime: '',
                              })
                            }
                            className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            View Attachment ({asg.file_name})
                          </button>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={feedbackByAssignment[asg.id] ?? asg.instructor_feedback ?? ''}
                            onChange={(e) =>
                              setFeedbackByAssignment((prev) => ({ ...prev, [asg.id]: e.target.value }))
                            }
                            aria-label={`Instructor feedback for ${student.fullName}`}
                            placeholder="Write instructor feedback..."
                            className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0B162C]"
                          />
                          <button
                            type="button"
                            disabled={busyId === asg.id}
                            onClick={() => handleReviewAssignment(asg.id)}
                            className="rounded bg-[#0B162C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#122240] cursor-pointer"
                          >
                            Save Feedback
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {previewFile && (
        <FilePreviewModal
          fileId={previewFile.id}
          fileName={previewFile.name}
          mimeType={previewFile.mime}
          onClose={() => setPreviewFile(null)}
        />
      )}
    </div>
  );
}
