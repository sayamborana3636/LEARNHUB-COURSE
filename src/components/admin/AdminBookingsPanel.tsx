import { useState, type FormEvent } from 'react';
import { Calendar, Check, ExternalLink, Plus, Trash2, Video } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { buildGoogleCalendarUrl, buildIcsContent, type SessionType } from '../../lib/domain';
import type { AdminBooking, AdminSlot } from '../../types/api';

interface AdminBookingsPanelProps {
  slots: AdminSlot[];
  bookings: AdminBooking[];
  onReload: () => Promise<void>;
}

export function AdminBookingsPanel({ slots, bookings, onReload }: AdminBookingsPanelProps) {
  const [title, setTitle] = useState('');
  const [sessionType, setSessionType] = useState<SessionType>('group');
  const [maxStudents, setMaxStudents] = useState(4);
  const [slotDate, setSlotDate] = useState('2026-12-15');
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('19:00');
  const [meetLink, setMeetLink] = useState('');
  const [notes, setNotes] = useState('');

  const [meetDraftByBooking, setMeetDraftByBooking] = useState<Record<string, string>>({});
  const [noteDraftByBooking, setNoteDraftByBooking] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleCreateSlot = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/slots', {
        method: 'POST',
        body: JSON.stringify({
          title,
          sessionType,
          maxStudents: sessionType === 'individual' ? 1 : maxStudents,
          slotDate,
          startTime,
          endTime,
          meetLink,
          notes,
        }),
      });
      setTitle('');
      setMeetLink('');
      setNotes('');
      await onReload();
      setMessage('Session time slot published for students.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create slot.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelSlot = async (slotId: string) => {
    setError(null);
    setBusy(true);
    try {
      await apiRequest(`/api/admin/slots/${encodeURIComponent(slotId)}`, { method: 'DELETE' });
      await onReload();
      setMessage('Time slot closed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to close slot.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateBooking = async (booking: AdminBooking, status: 'confirmed' | 'declined') => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest(`/api/admin/bookings/${encodeURIComponent(booking.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          status,
          meetLink: meetDraftByBooking[booking.id] ?? booking.meetLink,
          adminNote: noteDraftByBooking[booking.id] ?? booking.adminNote,
        }),
      });
      await onReload();
      setMessage(`Booking marked as ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update booking.');
    } finally {
      setBusy(false);
    }
  };

  const downloadIcs = (b: AdminBooking) => {
    const content = buildIcsContent({
      title: `${b.title} — ${b.studentName}`,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      description: b.topic,
      meetLink: b.meetLink,
    });
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `learnhub-session-${b.date}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h2 className="text-xl font-bold text-[#0B162C]">Doubt-Clearing Sessions &amp; Calendar</h2>
        <p className="mt-1 text-sm text-slate-600">
          Publish fixed individual (1-on-1) or small-group (3–5 students) slots, approve flexible requests without overlaps, and attach Google Meet links.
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

      {/* Google Calendar & Meet Integration Readiness */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/10 text-[#2563EB]">
              <Video className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0B162C]">Google Calendar &amp; Google Meet Integration</h3>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-600">
                Active now: Attach any Google Meet link to slots or bookings, export .ics calendar files, or open pre-filled Google Calendar events in one click. Direct Google Workspace automatic Meet/Calendar creation can be connected anytime once you approve Google account access.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-semibold text-[#A87C1E] whitespace-nowrap">
            Calendar Links Active · API Ready
          </span>
        </div>
      </div>

      {/* Create Fixed Time Slot Form */}
      <form onSubmit={handleCreateSlot} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h3 className="text-base font-bold text-[#0B162C]">Publish Fixed Time Slot</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="slot-title" className="block text-xs font-semibold text-slate-700">
              Session Title
            </label>
            <input
              id="slot-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Module 1 Group Doubt Clearing"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B162C]"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="slot-type" className="block text-xs font-semibold text-slate-700">
              Format
            </label>
            <select
              id="slot-type"
              value={sessionType}
              onChange={(e) => setSessionType(e.target.value as SessionType)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B162C]"
            >
              <option value="group">Group Session (3–5 students)</option>
              <option value="individual">Individual 1-on-1 (1 student)</option>
            </select>
          </div>
          {sessionType === 'group' && (
            <div className="md:col-span-3">
              <label htmlFor="slot-capacity" className="block text-xs font-semibold text-slate-700">
                Group Size (3–5)
              </label>
              <select
                id="slot-capacity"
                value={maxStudents}
                onChange={(e) => setMaxStudents(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B162C]"
              >
                <option value={3}>3 students</option>
                <option value={4}>4 students</option>
                <option value={5}>5 students</option>
              </select>
            </div>
          )}

          <div className="md:col-span-3">
            <label htmlFor="slot-date" className="block text-xs font-semibold text-slate-700">
              Date
            </label>
            <input
              id="slot-date"
              type="date"
              required
              value={slotDate}
              onChange={(e) => setSlotDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#0B162C]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="slot-start" className="block text-xs font-semibold text-slate-700">
              Start Time
            </label>
            <input
              id="slot-start"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#0B162C]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="slot-end" className="block text-xs font-semibold text-slate-700">
              End Time
            </label>
            <input
              id="slot-end"
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#0B162C]"
            />
          </div>
          <div className="md:col-span-5">
            <label htmlFor="slot-meet-link" className="block text-xs font-semibold text-slate-700">
              Google Meet URL (optional)
            </label>
            <input
              id="slot-meet-link"
              type="url"
              value={meetLink}
              onChange={(e) => setMeetLink(e.target.value)}
              placeholder="https://meet.google.com/abc-defg-hij"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B162C]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B162C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#122240] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Publish Time Slot
        </button>
      </form>

      {/* Active Fixed Slots List */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-bold text-[#0B162C]">Published Fixed Time Slots</h3>
        {slots.filter((s) => s.status === 'open').length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No open fixed slots published yet.</p>
        ) : (
          <div className="mt-4 divide-y divide-slate-200">
            {slots
              .filter((s) => s.status === 'open')
              .map((slot) => (
                <div key={slot.id} className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-sm font-semibold text-[#0B162C]">{slot.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      {slot.slotDate} · {slot.startTime}–{slot.endTime} ·{' '}
                      {slot.sessionType === 'group' ? `Group (${slot.bookedCount}/${slot.maxStudents})` : `1-on-1 (${slot.bookedCount}/1)`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {slot.meetLink && (
                      <a
                        href={slot.meetLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        Meet Link
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCancelSlot(slot.id)}
                      aria-label={`Close slot ${slot.title}`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Close
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Student Bookings & Flexible Requests */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-bold text-[#0B162C]">Student Bookings &amp; Flexible Requests</h3>
        {bookings.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No session bookings submitted by students yet.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {bookings.map((b) => (
              <div key={b.id} className="rounded-lg border border-slate-200 p-4 space-y-3">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-sm font-bold text-[#0B162C]">
                      {b.title} · <span className="font-normal text-slate-600">{b.studentName} ({b.studentEmail})</span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      {b.date} · {b.startTime}–{b.endTime} · {b.bookingMode === 'fixed' ? 'Fixed Slot' : 'Flexible Request'} ·{' '}
                      {b.sessionType === 'group' ? 'Group' : 'Individual'}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-700">Topic: {b.topic}</p>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      b.status === 'confirmed'
                        ? 'text-emerald-700'
                        : b.status === 'pending'
                        ? 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {b.status.charAt(0).toUpperCase() + b.status.slice(1)}
                  </span>
                </div>

                {b.status !== 'cancelled' && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <input
                      type="url"
                      value={meetDraftByBooking[b.id] ?? b.meetLink}
                      onChange={(e) => setMeetDraftByBooking((prev) => ({ ...prev, [b.id]: e.target.value }))}
                      aria-label={`Google Meet link for ${b.studentName}`}
                      placeholder="https://meet.google.com/..."
                      className="min-w-[220px] flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs text-[#0B162C]"
                    />
                    <input
                      type="text"
                      value={noteDraftByBooking[b.id] ?? b.adminNote}
                      onChange={(e) => setNoteDraftByBooking((prev) => ({ ...prev, [b.id]: e.target.value }))}
                      aria-label={`Session note for ${b.studentName}`}
                      placeholder="Note for student (optional)"
                      className="min-w-[180px] flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs text-[#0B162C]"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUpdateBooking(b, 'confirmed')}
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {b.status === 'confirmed' ? 'Update Link' : 'Confirm'}
                    </button>
                    {b.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUpdateBooking(b, 'declined')}
                        className="rounded border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                      >
                        Decline
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => downloadIcs(b)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      .ics
                    </button>
                    <a
                      href={buildGoogleCalendarUrl({
                        title: `${b.title} — ${b.studentName}`,
                        date: b.date,
                        startTime: b.startTime,
                        endTime: b.endTime,
                        description: b.topic,
                        meetLink: b.meetLink,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Google Calendar
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
