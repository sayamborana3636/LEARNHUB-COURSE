import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { COURSE_FEE_INR, MAX_APPROVED_STUDENTS } from '../src/lib/domain';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'learnhub.db');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_credentials (
    id TEXT PRIMARY KEY CHECK (id = 'primary'),
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    claimed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payment_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    course_fee INTEGER NOT NULL DEFAULT 500,
    max_capacity INTEGER NOT NULL DEFAULT 50,
    upi_id TEXT NOT NULL DEFAULT '',
    account_name TEXT NOT NULL DEFAULT 'LEARNHUB',
    instructions TEXT NOT NULL DEFAULT 'Scan the official UPI QR code, pay exactly ₹500, then submit your 12-digit UTR / transaction reference number along with your payment screenshot for manual verification.',
    qr_file_id TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT,
    lesson_id TEXT,
    purpose TEXT NOT NULL CHECK (purpose IN ('course_material', 'upi_qr', 'payment_screenshot', 'assignment_submission')),
    category TEXT NOT NULL DEFAULT 'other',
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL DEFAULT 500,
    utr_number TEXT NOT NULL UNIQUE,
    screenshot_file_id TEXT NOT NULL REFERENCES files(id),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT NOT NULL DEFAULT '',
    submitted_at TEXT NOT NULL,
    reviewed_at TEXT,
    reviewed_by TEXT
  );

  CREATE TABLE IF NOT EXISTS modules (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY,
    module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    concept_notes TEXT NOT NULL DEFAULT '',
    practice_prompts_json TEXT NOT NULL DEFAULT '[]',
    assignment_prompt TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS lesson_progress (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    completed_at TEXT NOT NULL,
    PRIMARY KEY (user_id, lesson_id)
  );

  CREATE TABLE IF NOT EXISTS assignments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    submission_text TEXT NOT NULL DEFAULT '',
    file_id TEXT REFERENCES files(id),
    status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed')),
    instructor_feedback TEXT NOT NULL DEFAULT '',
    submitted_at TEXT NOT NULL,
    reviewed_at TEXT,
    UNIQUE(user_id, lesson_id)
  );

  CREATE TABLE IF NOT EXISTS session_slots (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    session_type TEXT NOT NULL CHECK (session_type IN ('individual', 'group')),
    slot_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    max_students INTEGER NOT NULL,
    meet_link TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'cancelled')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS session_bookings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slot_id TEXT REFERENCES session_slots(id) ON DELETE SET NULL,
    booking_mode TEXT NOT NULL CHECK (booking_mode IN ('fixed', 'flexible')),
    session_type TEXT NOT NULL CHECK (session_type IN ('individual', 'group')),
    requested_date TEXT NOT NULL,
    requested_start_time TEXT NOT NULL,
    requested_end_time TEXT NOT NULL,
    topic TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'pending', 'declined', 'cancelled')),
    meet_link TEXT NOT NULL DEFAULT '',
    admin_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
`);

const nowIso = new Date().toISOString();
db.prepare(
  `INSERT OR IGNORE INTO payment_settings (id, course_fee, max_capacity, upi_id, account_name, instructions, qr_file_id, updated_at)
   VALUES (1, ?, ?, '', 'LEARNHUB', ?, NULL, ?)`
).run(
  COURSE_FEE_INR,
  MAX_APPROVED_STUDENTS,
  'Scan the official UPI QR code, pay exactly ₹500, then submit your UTR / transaction reference number along with your payment screenshot for manual verification.',
  nowIso
);

export function resolveSafeUploadPath(storedName: string): string {
  const safeBase = path.basename(storedName);
  const resolved = path.resolve(UPLOAD_DIR, safeBase);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid file storage path');
  }
  return resolved;
}

export function getApprovedEnrolmentCount(): number {
  const row = db
    .prepare(`SELECT COUNT(DISTINCT user_id) AS cnt FROM payments WHERE status = 'approved'`)
    .get() as { cnt: number };
  return row?.cnt ?? 0;
}

export function isStudentApproved(userId: string): boolean {
  const row = db
    .prepare(`SELECT 1 AS ok FROM payments WHERE user_id = ? AND status = 'approved' LIMIT 1`)
    .get(userId) as { ok?: number } | undefined;
  return Boolean(row?.ok);
}

export function getLatestPaymentForUser(userId: string) {
  return db
    .prepare(
      `SELECT p.*, f.original_name AS screenshot_name
       FROM payments p
       LEFT JOIN files f ON f.id = p.screenshot_file_id
       WHERE p.user_id = ?
       ORDER BY p.submitted_at DESC
       LIMIT 1`
    )
    .get(userId) as
    | {
        id: string;
        user_id: string;
        amount: number;
        utr_number: string;
        screenshot_file_id: string;
        screenshot_name: string | null;
        status: 'pending' | 'approved' | 'rejected';
        admin_note: string;
        submitted_at: string;
        reviewed_at: string | null;
      }
    | undefined;
}
