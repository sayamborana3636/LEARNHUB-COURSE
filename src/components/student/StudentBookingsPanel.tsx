import { useState, type FormEvent } from 'react';
import { Calendar, ExternalLink, Video } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { buildGoogleCalendarUrl, buildIcsContent, type SessionType } from '../../lib/domain';
import type { StudentAvailableSlot, StudentBookingItem } from '../../types/api';

interface StudentBookingsPanelProps {
  availableSlots: StudentAvailableSlot[];
  myBookings: StudentBookingItem[];
  onReload: () => Promise<void>;
}

export function StudentBookingsPanel({ availableSlots, myBookings, onReload }: StudentBookingsPanelProps) {
  const [slotTopics, setSlotTopics] = useState<Record<string, string>>({});
  const [flexType, setFlexType] = useState<SessionType>('individual');
  const [flexDate, setFlexDate] = useState('2026-12-16');
  const [flexStart, setFlexStart] = useState('18:00');
  const [flexEnd, setFlexEnd] = useState('18:45');
  const [flexTopic, setFlexTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleBookFixedSlot = async (slot: StudentAvailableSlot) => {
    const topic = (slotTopics[slot.id] || '').trim();
    if (topic.length < 3) {
      setError('Enter a brief doubt or topic before booking this slot.');
      return;
    }
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/student/bookings', {
        method: 'POST',
        body: JSON.stringify({
          bookingMode: 'fixed',
          slotId: slot.id,
          topic,
        }),
      });
      setSlotTopics((prev) => ({ ...prev, [slot.id]: '' }));
      await onReload();
      setMessage(`Confirmed your booking for "${slot.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to book slot.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitFlexible = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/student/bookings', {
        method: 'POST',
        body: JSON.stringify({
          bookingMode: 'flexible',
          sessionType: flexType,
          requestedDate: flexDate,
          requestedStartTime: flexStart,
          requestedEndTime: flexEnd,
          topic: flexTopic,
        }),
      });
      setFlexTopic('');
      await onReload();
      setMessage('Flexible doubt-clearing session request sent to the instructor.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest(`/api/student/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: 'POST' });
      await onReload();
      setMessage('Booking cancelled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel booking.');
    } finally {
      setBusy(false);
    }
  };

  const downloadIcs = (b: StudentBookingItem) => {
    const content = buildIcsContent({
      title: `LEARNHUB — ${b.title}`,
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
    a.download = `learnhub-${b.date}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h2 className="text-xl font-bold text-[#0B162C]">Doubt-Clearing Session Booking</h2>
        <p className="mt-1 text-sm text-slate-600">
          Book an open fixed time slot (1-on-1 or 3–5 student group) or request a flexible time window. Double bookings and time overlaps are automatically prevented.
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
        {/* Available Fixed Time Slots */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#0B162C]">Available Fixed Time Slots</h3>
            <p className="mt-0.5 text-xs text-slate-500">Instant confirmation while seats remain open.</p>
          </div>

          {availableSlots.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              No fixed time slots are currently open. Submit a flexible session request on the right.
            </p>
          ) : (
            <div className="space-y-3">
              {availableSlots.map((slot) => (
                <div key={slot.id} className="rounded-lg border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0B162C]">{slot.title}</p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                        {slot.slotDate} · {slot.startTime}–{slot.endTime} ·{' '}
                        {slot.sessionType === 'group' ? `Group (${slot.bookedCount}/${slot.maxStudents} booked)` : 'Individual 1-on-1'}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#A87C1E] tabular-nums">
                      {slot.alreadyBooked
                        ? 'Booked by you'
                        : slot.spotsLeft === 0
                        ? 'Full'
                        : `${slot.spotsLeft} ${slot.spotsLeft === 1 ? 'spot' : 'spots'} left`}
                    </span>
                  </div>

                  {!slot.alreadyBooked && slot.spotsLeft > 0 && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={slotTopics[slot.id] ?? ''}
                        onChange={(e) => setSlotTopics((prev) => ({ ...prev, [slot.id]: e.target.value }))}
                        aria-label={`Doubt topic for ${slot.title}`}
                        placeholder="What doubt or lesson topic do you want to discuss?"
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B162C]"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleBookFixedSlot(slot)}
                        className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        Book Slot
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Flexible Session Request Form */}
        <form onSubmit={handleSubmitFlexible} className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#0B162C]">Request a Flexible Session</h3>
            <p className="mt-0.5 text-xs text-slate-500">Propose a preferred date and time for instructor confirmation.</p>
          </div>

          <div>
            <label htmlFor="flex-type" className="block text-xs font-semibold text-slate-700">
              Session Preference
            </label>
            <select
              id="flex-type"
              value={flexType}
              onChange={(e) => setFlexType(e.target.value as SessionType)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B162C]"
            >
              <option value="individual">Individual (1-on-1)</option>
              <option value="group">Group Session (3–5 students)</option>
            </select>
          </div>

          <div>
            <label htmlFor="flex-date" className="block text-xs font-semibold text-slate-700">
              Preferred Date
            </label>
            <input
              id="flex-date"
              type="date"
              required
              value={flexDate}
              onChange={(e) => setFlexDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-[#0B162C]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="flex-start" className="block text-xs font-semibold text-slate-700">
                Start Time
              </label>
              <input
                id="flex-start"
                type="time"
                required
                value={flexStart}
                onChange={(e) => setFlexStart(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-[#0B162C]"
              />
            </div>
            <div>
              <label htmlFor="flex-end" className="block text-xs font-semibold text-slate-700">
                End Time
              </label>
              <input
                id="flex-end"
                type="time"
                required
                value={flexEnd}
                onChange={(e) => setFlexEnd(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-[#0B162C]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="flex-topic" className="block text-xs font-semibold text-slate-700">
              Doubt / Topic Details
            </label>
            <textarea
              id="flex-topic"
              rows={3}
              required
              value={flexTopic}
              onChange={(e) => setFlexTopic(e.target.value)}
              placeholder="Specify the module, concept, or assignment question you need help with..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B162C]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-[#0B162C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#122240] disabled:opacity-50 cursor-pointer"
          >
            Submit Flexible Request
          </button>
        </form>
      </div>

      {/* My Bookings */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-bold text-[#0B162C]">My Scheduled &amp; Requested Sessions</h3>
        {myBookings.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">You have not booked any doubt-clearing sessions yet.</p>
        ) : (
          <div className="mt-4 divide-y divide-slate-200">
            {myBookings.map((b) => (
              <div key={b.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-bold text-[#0B162C]">
                    {b.title} ·{' '}
                    <span
                      className={
                        b.status === 'confirmed'
                          ? 'text-emerald-700'
                          : b.status === 'pending'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }
                    >
                      {b.status.charAt(0).toUpperCase() + b.status.slice(1)}
                    </span>
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                    {b.date} · {b.startTime}–{b.endTime} · {b.sessionType === 'group' ? 'Group' : '1-on-1'}
                  </p>
                  <p className="mt-1 text-xs text-slate-700">Topic: {b.topic}</p>
                  {b.adminNote && <p className="mt-1 text-xs text-slate-500">Instructor note: {b.adminNote}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {b.status === 'confirmed' && b.meetLink && (
                    <a
                      href={b.meetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
                    >
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                      Join Google Meet
                    </a>
                  )}
                  {b.status === 'confirmed' && (
                    <>
                      <a
                        href={buildGoogleCalendarUrl({
                          title: `LEARNHUB — ${b.title}`,
                          date: b.date,
                          startTime: b.startTime,
                          endTime: b.endTime,
                          description: b.topic,
                          meetLink: b.meetLink,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0B162C] hover:bg-slate-50 whitespace-nowrap"
                      >
                        Google Calendar
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => downloadIcs(b)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        .ics
                      </button>
                    </>
                  )}
                  {(b.status === 'confirmed' || b.status === 'pending') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCancelBooking(b.id)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
