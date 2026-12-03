import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_APPROVED_STUDENTS,
  canApproveEnrolment,
  getSeatsRemaining,
  normalizeAndValidateUtr,
  validateSessionSlot,
  canBookFixedSlot,
  validateSafeUrl,
  calculateProgressPercent,
  validateCourseUploadFile,
  buildIcsContent,
  buildGoogleCalendarUrl,
} from './domain';

test('enrolment capacity enforces strict 50-student limit', () => {
  assert.equal(MAX_APPROVED_STUDENTS, 50);
  assert.equal(canApproveEnrolment(0), true);
  assert.equal(canApproveEnrolment(49), true);
  assert.equal(canApproveEnrolment(50), false);
  assert.equal(canApproveEnrolment(51), false);
  assert.equal(getSeatsRemaining(49), 1);
  assert.equal(getSeatsRemaining(50), 0);
  assert.equal(getSeatsRemaining(55), 0);
});

test('UTR validation normalizes and rejects invalid inputs', () => {
  const valid = normalizeAndValidateUtr('  4123 9876 5432 ');
  assert.equal(valid.valid, true);
  assert.equal(valid.value, '412398765432');

  assert.equal(normalizeAndValidateUtr('').valid, false);
  assert.equal(normalizeAndValidateUtr('12345').valid, false);
  assert.equal(normalizeAndValidateUtr('UTR@12345678!').valid, false);
});

test('session slot validation enforces individual=1 and group=3..5', () => {
  const indiv = validateSessionSlot({
    sessionType: 'individual',
    maxStudents: 5,
    slotDate: '2026-12-10',
    startTime: '18:00',
    endTime: '18:45',
  });
  assert.equal(indiv.valid, true);
  assert.equal(indiv.value?.maxStudents, 1);

  const grpOk = validateSessionSlot({
    sessionType: 'group',
    maxStudents: 4,
    slotDate: '2026-12-10',
    startTime: '19:00',
    endTime: '20:00',
  });
  assert.equal(grpOk.valid, true);
  assert.equal(grpOk.value?.maxStudents, 4);

  const grpTooSmall = validateSessionSlot({
    sessionType: 'group',
    maxStudents: 2,
    slotDate: '2026-12-10',
    startTime: '19:00',
    endTime: '20:00',
  });
  assert.equal(grpTooSmall.valid, false);

  const grpTooLarge = validateSessionSlot({
    sessionType: 'group',
    maxStudents: 6,
    slotDate: '2026-12-10',
    startTime: '19:00',
    endTime: '20:00',
  });
  assert.equal(grpTooLarge.valid, false);

  const badTimes = validateSessionSlot({
    sessionType: 'individual',
    slotDate: '2026-12-10',
    startTime: '19:00',
    endTime: '18:30',
  });
  assert.equal(badTimes.valid, false);
});

test('canBookFixedSlot prevents duplicate, over-capacity, and overlapping bookings', () => {
  const slot = {
    id: 'slot-1',
    status: 'open',
    slotDate: '2026-12-15',
    startTime: '18:00',
    endTime: '19:00',
    maxStudents: 3,
  };

  assert.equal(
    canBookFixedSlot({
      slot,
      slotActiveBookings: [{ userId: 'u1' }, { userId: 'u2' }],
      studentId: 'u3',
      studentActiveBookings: [],
    }).valid,
    true
  );

  // Duplicate booking in same slot
  assert.equal(
    canBookFixedSlot({
      slot,
      slotActiveBookings: [{ userId: 'u1' }],
      studentId: 'u1',
      studentActiveBookings: [],
    }).valid,
    false
  );

  // Over capacity
  assert.equal(
    canBookFixedSlot({
      slot,
      slotActiveBookings: [{ userId: 'u1' }, { userId: 'u2' }, { userId: 'u3' }],
      studentId: 'u4',
      studentActiveBookings: [],
    }).valid,
    false
  );

  // Overlapping time window on same date
  assert.equal(
    canBookFixedSlot({
      slot,
      slotActiveBookings: [],
      studentId: 'u5',
      studentActiveBookings: [
        { slotId: 'slot-other', date: '2026-12-15', startTime: '18:30', endTime: '19:30' },
      ],
    }).valid,
    false
  );
});

test('URL validation blocks unsafe schemes and allows https Meet links', () => {
  assert.equal(validateSafeUrl('https://meet.google.com/abc-defg-hij').valid, true);
  assert.equal(validateSafeUrl('javascript:alert(1)').valid, false);
  assert.equal(validateSafeUrl('data:text/html,hi').valid, false);
});

test('course file upload validation allows PDF, PPTX, DOCX, images, MP4 and rejects executables', () => {
  assert.equal(validateCourseUploadFile('module1.pdf', 1024).valid, true);
  assert.equal(validateCourseUploadFile('slides.pptx', 2048).valid, true);
  assert.equal(validateCourseUploadFile('workbook.docx', 2048).valid, true);
  assert.equal(validateCourseUploadFile('diagram.png', 2048).valid, true);
  assert.equal(validateCourseUploadFile('demo.mp4', 1024 * 1024).valid, true);
  assert.equal(validateCourseUploadFile('payload.exe', 1024).valid, false);
  assert.equal(validateCourseUploadFile('script.html', 1024).valid, false);
});

test('progress percent and calendar invite builders return valid output', () => {
  assert.equal(calculateProgressPercent(0, 0), 0);
  assert.equal(calculateProgressPercent(3, 6), 50);
  assert.equal(calculateProgressPercent(6, 6), 100);

  const ics = buildIcsContent({
    title: 'Group Doubt Clearing',
    date: '2026-12-18',
    startTime: '17:00',
    endTime: '18:00',
    meetLink: 'https://meet.google.com/xyz-abcd-efg',
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART:20261218T170000'));
  assert.ok(ics.includes('https://meet.google.com/xyz-abcd-efg'));

  const gcal = buildGoogleCalendarUrl({
    title: 'Group Doubt Clearing',
    date: '2026-12-18',
    startTime: '17:00',
    endTime: '18:00',
  });
  assert.ok(gcal.startsWith('https://calendar.google.com/calendar/render?'));
});
