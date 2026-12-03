export const MAX_APPROVED_STUDENTS = 50;
export const COURSE_FEE_INR = 500;
export const DEFAULT_ADMIN_EMAIL = 'sayamborana3636@gmail.com';

export type UserRole = 'student' | 'admin';
export type PaymentStatus = 'not_submitted' | 'pending' | 'approved' | 'rejected';
export type PublishStatus = 'draft' | 'published';
export type SessionType = 'individual' | 'group';
export type BookingMode = 'fixed' | 'flexible';
export type BookingStatus = 'confirmed' | 'pending' | 'declined' | 'cancelled';

export interface PracticePrompt {
  id: string;
  title: string;
  prompt: string;
}

export interface ValidationResult<T = string> {
  valid: boolean;
  value?: T;
  error?: string;
}

export function canApproveEnrolment(currentApprovedCount: number, maxCapacity = MAX_APPROVED_STUDENTS): boolean {
  return Number.isInteger(currentApprovedCount) && currentApprovedCount >= 0 && currentApprovedCount < maxCapacity;
}

export function getSeatsRemaining(currentApprovedCount: number, maxCapacity = MAX_APPROVED_STUDENTS): number {
  return Math.max(0, maxCapacity - Math.max(0, currentApprovedCount));
}

export function normalizeAndValidateUtr(raw: string): ValidationResult<string> {
  const trimmed = raw.trim().replace(/\s+/g, '').toUpperCase();
  if (!trimmed) {
    return { valid: false, error: 'UTR / Transaction Reference number is required.' };
  }
  if (trimmed.length < 8 || trimmed.length > 35) {
    return { valid: false, error: 'UTR / Reference number must be between 8 and 35 characters.' };
  }
  if (!/^[A-Z0-9_-]+$/.test(trimmed)) {
    return { valid: false, error: 'UTR / Reference number may only contain letters, numbers, hyphens, or underscores.' };
  }
  return { valid: true, value: trimmed };
}

export function validateEmail(raw: string): ValidationResult<string> {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { valid: false, error: 'Enter a valid email address.' };
  }
  return { valid: true, value: normalized };
}

export function validateSafeUrl(raw: string): ValidationResult<string> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: '' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, error: 'Link must start with https:// or http://.' };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return { valid: false, error: 'Enter a valid URL (for example, https://meet.google.com/abc-defg-hij).' };
  }
}

export interface SlotValidationInput {
  sessionType: SessionType;
  maxStudents?: number;
  slotDate: string;
  startTime: string;
  endTime: string;
}

export function validateSessionSlot(input: SlotValidationInput): ValidationResult<{ maxStudents: number }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.slotDate)) {
    return { valid: false, error: 'Select a valid date (YYYY-MM-DD).' };
  }
  if (!/^\d{2}:\d{2}$/.test(input.startTime) || !/^\d{2}:\d{2}$/.test(input.endTime)) {
    return { valid: false, error: 'Enter valid start and end times (HH:MM).' };
  }
  if (input.startTime >= input.endTime) {
    return { valid: false, error: 'End time must be later than start time.' };
  }
  if (input.sessionType === 'individual') {
    return { valid: true, value: { maxStudents: 1 } };
  }
  const cap = Number(input.maxStudents ?? 4);
  if (!Number.isInteger(cap) || cap < 3 || cap > 5) {
    return { valid: false, error: 'Group sessions must allow between 3 and 5 students.' };
  }
  return { valid: true, value: { maxStudents: cap } };
}

export function hasTimeOverlap(
  dateA: string,
  startA: string,
  endA: string,
  dateB: string,
  startB: string,
  endB: string
): boolean {
  if (dateA !== dateB) return false;
  return startA < endB && startB < endA;
}

export interface SlotBookingCheckInput {
  slot: {
    id: string;
    status: string;
    slotDate: string;
    startTime: string;
    endTime: string;
    maxStudents: number;
  };
  slotActiveBookings: Array<{ userId: string }>;
  studentId: string;
  studentActiveBookings: Array<{
    slotId?: string | null;
    date: string;
    startTime: string;
    endTime: string;
  }>;
}

export function canBookFixedSlot(input: SlotBookingCheckInput): ValidationResult<true> {
  if (input.slot.status !== 'open') {
    return { valid: false, error: 'This session slot is no longer open for booking.' };
  }
  if (input.slotActiveBookings.some((b) => b.userId === input.studentId)) {
    return { valid: false, error: 'You have already booked this session slot.' };
  }
  if (input.slotActiveBookings.length >= input.slot.maxStudents) {
    return { valid: false, error: 'This session slot is already full.' };
  }
  const conflict = input.studentActiveBookings.find((b) =>
    hasTimeOverlap(
      input.slot.slotDate,
      input.slot.startTime,
      input.slot.endTime,
      b.date,
      b.startTime,
      b.endTime
    )
  );
  if (conflict) {
    return {
      valid: false,
      error: `You already have another session booked on ${conflict.date} between ${conflict.startTime} and ${conflict.endTime}.`,
    };
  }
  return { valid: true, value: true };
}

export function calculateProgressPercent(completedCount: number, totalLessons: number): number {
  if (totalLessons <= 0 || completedCount <= 0) return 0;
  return Math.min(100, Math.round((completedCount / totalLessons) * 100));
}

export const ALLOWED_COURSE_EXTENSIONS = new Set([
  '.pdf',
  '.ppt',
  '.pptx',
  '.doc',
  '.docx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.mp4',
  '.webm',
  '.mov',
  '.m4v',
]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

export function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  if (idx <= 0) return '';
  return filename.slice(idx).toLowerCase();
}

export function inferMaterialCategory(filename: string, mimeType: string): 'demo_video' | 'pdf_notes' | 'presentation' | 'document' | 'image' | 'other' {
  const ext = getExtension(filename);
  const mime = mimeType.toLowerCase();
  if (['.mp4', '.webm', '.mov', '.m4v'].includes(ext) || mime.startsWith('video/')) return 'demo_video';
  if (ext === '.pdf' || mime === 'application/pdf') return 'pdf_notes';
  if (['.ppt', '.pptx'].includes(ext) || mime.includes('presentation') || mime.includes('powerpoint')) return 'presentation';
  if (['.doc', '.docx'].includes(ext) || mime.includes('wordprocessingml') || mime === 'application/msword') return 'document';
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext) || mime.startsWith('image/')) return 'image';
  return 'other';
}

export function validateCourseUploadFile(filename: string, sizeBytes: number, maxBytes = 250 * 1024 * 1024): ValidationResult<string> {
  const ext = getExtension(filename);
  if (!ALLOWED_COURSE_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: 'Unsupported file type. Allowed formats: PDF, PPT, PPTX, DOC, DOCX, PNG, JPG, WEBP, GIF, MP4, WEBM, MOV, M4V.',
    };
  }
  if (sizeBytes <= 0) {
    return { valid: false, error: 'Uploaded file is empty.' };
  }
  if (sizeBytes > maxBytes) {
    return { valid: false, error: 'File exceeds maximum upload size limit (250 MB).' };
  }
  return { valid: true, value: ext };
}

export function validateImageUploadFile(filename: string, sizeBytes: number, maxBytes = 10 * 1024 * 1024): ValidationResult<string> {
  const ext = getExtension(filename);
  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return { valid: false, error: 'Please upload a PNG, JPG, or WEBP image.' };
  }
  if (sizeBytes <= 0) {
    return { valid: false, error: 'Uploaded image is empty.' };
  }
  if (sizeBytes > maxBytes) {
    return { valid: false, error: 'Image must be 10 MB or smaller.' };
  }
  return { valid: true, value: ext };
}

export interface CalendarEventInput {
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  description?: string;
  meetLink?: string;
}

function toCompactDateTime(date: string, time: string): string {
  return `${date.replace(/-/g, '')}T${time.replace(/:/g, '')}00`;
}

export function buildGoogleCalendarUrl(event: CalendarEventInput): string {
  const dates = `${toCompactDateTime(event.date, event.startTime)}/${toCompactDateTime(event.date, event.endTime)}`;
  const detailsParts = [event.description?.trim() || 'LEARNHUB Doubt-Clearing Session'];
  if (event.meetLink) {
    detailsParts.push(`Meeting Link: ${event.meetLink}`);
  }
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates,
    details: detailsParts.join('\n\n'),
    location: event.meetLink || 'Online — LEARNHUB',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildIcsContent(event: CalendarEventInput): string {
  const escapeIcs = (value: string) =>
    value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const dtStart = toCompactDateTime(event.date, event.startTime);
  const dtEnd = toCompactDateTime(event.date, event.endTime);
  const uid = `learnhub-${dtStart}-${Math.abs(event.title.length * 31)}@learnhub.local`;
  const description = [event.description || 'LEARNHUB Doubt-Clearing Session', event.meetLink ? `Join: ${event.meetLink}` : '']
    .filter(Boolean)
    .join('\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LEARNHUB//Session Booking//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    `LOCATION:${escapeIcs(event.meetLink || 'Online — LEARNHUB')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
