import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import {
  COURSE_FEE_INR,
  MAX_APPROVED_STUDENTS,
  calculateProgressPercent,
  canApproveEnrolment,
  canBookFixedSlot,
  getExtension,
  getSeatsRemaining,
  hasTimeOverlap,
  inferMaterialCategory,
  normalizeAndValidateUtr,
  validateCourseUploadFile,
  validateEmail,
  validateImageUploadFile,
  validateSafeUrl,
  validateSessionSlot,
  type PracticePrompt,
} from './src/lib/domain';
import {
  db,
  UPLOAD_DIR,
  getApprovedEnrolmentCount,
  getLatestPaymentForUser,
  isStudentApproved,
  resolveSafeUploadPath,
} from './server/db';
import {
  type AuthenticatedRequest,
  extractBearerToken,
  getClaimedAdminCredential,
  getConfiguredAdminEmail,
  hasEnvAdminPasscode,
  hashPassword,
  requireAdmin,
  requireApprovedStudent,
  requireAuth,
  requireStudent,
  signFileTicket,
  signSessionToken,
  verifyAdminPassword,
  verifyFileTicket,
  verifyPassword,
  verifySessionToken,
} from './server/auth';

dotenv.config();

const app = express();
app.use(express.json({ limit: '5mb' }));

// Reject overly permissive origins; keep API same-origin friendly
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = getExtension(file.originalname) || '.bin';
    const safeExt = /^[.a-z0-9]{1,10}$/.test(ext) ? ext : '.bin';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const uploadCourseFile = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024 },
});

const uploadImageFile = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

function cleanupUploadedFile(file?: Express.Multer.File) {
  if (!file) return;
  try {
    const safePath = resolveSafeUploadPath(file.filename);
    if (fs.existsSync(safePath)) fs.unlinkSync(safePath);
  } catch {
    // ignore cleanup failure
  }
}

function parsePrompts(raw: string): PracticePrompt[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.title === 'string' && typeof item.prompt === 'string')
      .map((item) => ({
        id: typeof item.id === 'string' && item.id ? item.id : crypto.randomUUID(),
        title: item.title.trim(),
        prompt: item.prompt.trim(),
      }));
  } catch {
    return [];
  }
}

function sanitizePromptsInput(input: unknown): PracticePrompt[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((item) => item && typeof (item as PracticePrompt).prompt === 'string' && (item as PracticePrompt).prompt.trim().length > 0)
    .slice(0, 20)
    .map((item, idx) => {
      const p = item as PracticePrompt;
      return {
        id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : crypto.randomUUID(),
        title: typeof p.title === 'string' && p.title.trim() ? p.title.trim().slice(0, 120) : `Practice Prompt ${idx + 1}`,
        prompt: p.prompt.trim().slice(0, 8000),
      };
    });
}

// ============================================================================
// PUBLIC ENDPOINTS
// ============================================================================

app.get('/api/public/overview', (_req: Request, res: Response) => {
  const approvedCount = getApprovedEnrolmentCount();
  const settings = db.prepare(`SELECT * FROM payment_settings WHERE id = 1`).get() as {
    course_fee: number;
    max_capacity: number;
    upi_id: string;
    account_name: string;
    instructions: string;
    qr_file_id: string | null;
  };

  const modules = db
    .prepare(
      `SELECT id, title, description, sort_order
       FROM modules
       WHERE status = 'published'
       ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{ id: string; title: string; description: string; sort_order: number }>;

  const lessons = db
    .prepare(
      `SELECT l.id, l.module_id, l.title, l.sort_order,
              (SELECT COUNT(*) FROM files f WHERE f.lesson_id = l.id AND f.purpose = 'course_material') AS material_count
       FROM lessons l
       INNER JOIN modules m ON m.id = l.module_id
       WHERE l.status = 'published' AND m.status = 'published'
       ORDER BY l.sort_order ASC, l.created_at ASC`
    )
    .all() as Array<{ id: string; module_id: string; title: string; sort_order: number; material_count: number }>;

  const curriculum = modules.map((mod) => ({
    ...mod,
    lessons: lessons.filter((l) => l.module_id === mod.id),
  }));

  res.json({
    courseFee: settings?.course_fee ?? COURSE_FEE_INR,
    maxCapacity: settings?.max_capacity ?? MAX_APPROVED_STUDENTS,
    approvedCount,
    seatsRemaining: getSeatsRemaining(approvedCount, settings?.max_capacity ?? MAX_APPROVED_STUDENTS),
    isCohortFull: !canApproveEnrolment(approvedCount, settings?.max_capacity ?? MAX_APPROVED_STUDENTS),
    upiConfigured: Boolean(settings?.qr_file_id),
    publishedModuleCount: modules.length,
    publishedLessonCount: lessons.length,
    curriculum,
  });
});

// Serves ONLY the active UPI QR image explicitly configured by Admin
app.get('/api/public/upi-qr', (_req: Request, res: Response) => {
  const settings = db.prepare(`SELECT qr_file_id FROM payment_settings WHERE id = 1`).get() as { qr_file_id: string | null } | undefined;
  if (!settings?.qr_file_id) {
    res.status(404).json({ error: 'UPI QR image has not been uploaded by the administrator yet.' });
    return;
  }
  const file = db
    .prepare(`SELECT * FROM files WHERE id = ? AND purpose = 'upi_qr'`)
    .get(settings.qr_file_id) as { stored_name: string; mime_type: string; original_name: string } | undefined;
  if (!file) {
    res.status(404).json({ error: 'UPI QR file not found.' });
    return;
  }
  try {
    const filePath = resolveSafeUploadPath(file.stored_name);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'UPI QR file missing from storage.' });
      return;
    }
    res.setHeader('Content-Type', file.mime_type);
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(filePath).pipe(res);
  } catch {
    res.status(500).json({ error: 'Failed to serve UPI QR image.' });
  }
});

// ============================================================================
// AUTHENTICATION ENDPOINTS (STUDENT + PRIVATE ADMIN)
// ============================================================================

app.post('/api/auth/register', (req: Request, res: Response) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 24) : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const emailCheck = validateEmail(typeof req.body?.email === 'string' ? req.body.email : '');

  if (fullName.length < 2 || fullName.length > 100) {
    res.status(400).json({ error: 'Enter your full name (2 to 100 characters).' });
    return;
  }
  if (!emailCheck.valid || !emailCheck.value) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }
  if (emailCheck.value === getConfiguredAdminEmail()) {
    res.status(400).json({ error: 'This email is reserved for the course administrator. Use Admin Access to sign in.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(emailCheck.value);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
    return;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const passwordHash = hashPassword(password);

  // Strictly hardcode role='student' so self-registration can never acquire admin rights
  db.prepare(
    `INSERT INTO users (id, full_name, email, phone, password_hash, role, created_at)
     VALUES (?, ?, ?, ?, ?, 'student', ?)`
  ).run(id, fullName, emailCheck.value, phone, passwordHash, createdAt);

  const token = signSessionToken({
    sub: id,
    email: emailCheck.value,
    name: fullName,
    role: 'student',
  });

  res.status(201).json({
    token,
    user: {
      id,
      fullName,
      email: emailCheck.value,
      phone,
      role: 'student',
      paymentStatus: 'not_submitted',
    },
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const emailCheck = validateEmail(typeof req.body?.email === 'string' ? req.body.email : '');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!emailCheck.valid || !emailCheck.value || !password) {
    res.status(400).json({ error: 'Enter your email address and password.' });
    return;
  }

  const user = db
    .prepare(`SELECT id, full_name, email, phone, password_hash, role FROM users WHERE email = ? AND role = 'student'`)
    .get(emailCheck.value) as
    | { id: string; full_name: string; email: string; phone: string; password_hash: string; role: 'student' }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const latestPayment = getLatestPaymentForUser(user.id);
  const token = signSessionToken({
    sub: user.id,
    email: user.email,
    name: user.full_name,
    role: 'student',
  });

  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone,
      role: 'student',
      paymentStatus: latestPayment?.status ?? 'not_submitted',
    },
  });
});

app.get('/api/auth/admin/status', (_req: Request, res: Response) => {
  const envConfigured = hasEnvAdminPasscode();
  const claimed = Boolean(getClaimedAdminCredential());
  res.json({
    adminEmail: getConfiguredAdminEmail(),
    needsFirstRunSetup: !envConfigured && !claimed,
    envOverrideActive: envConfigured,
  });
});

app.post('/api/auth/admin/claim', (req: Request, res: Response) => {
  if (hasEnvAdminPasscode()) {
    res.status(409).json({ error: 'Administrator password is already managed by server configuration.' });
    return;
  }
  const emailCheck = validateEmail(typeof req.body?.email === 'string' ? req.body.email : '');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  const configuredEmail = getConfiguredAdminEmail();
  if (!emailCheck.valid || emailCheck.value !== configuredEmail) {
    res.status(403).json({ error: `Only the authorized administrator email (${configuredEmail}) can claim admin access.` });
    return;
  }
  if (password.length < 10 || password.length > 128) {
    res.status(400).json({ error: 'Choose a strong administrator password of at least 10 characters.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Password confirmation does not match.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const claimedAt = new Date().toISOString();

  // Atomic one-time claim; INSERT OR IGNORE ensures concurrent requests cannot overwrite
  const result = db
    .prepare(
      `INSERT OR IGNORE INTO admin_credentials (id, email, password_hash, claimed_at)
       VALUES ('primary', ?, ?, ?)`
    )
    .run(configuredEmail, passwordHash, claimedAt);

  if (result.changes === 0) {
    res.status(409).json({ error: 'Administrator credentials have already been claimed. Please sign in.' });
    return;
  }

  const token = signSessionToken({
    sub: 'admin-primary',
    email: configuredEmail,
    name: 'Course Administrator',
    role: 'admin',
  });

  res.status(201).json({
    token,
    user: {
      id: 'admin-primary',
      fullName: 'Course Administrator',
      email: configuredEmail,
      role: 'admin',
    },
  });
});

app.post('/api/auth/admin/login', (req: Request, res: Response) => {
  const emailCheck = validateEmail(typeof req.body?.email === 'string' ? req.body.email : '');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const configuredEmail = getConfiguredAdminEmail();

  if (!emailCheck.valid || emailCheck.value !== configuredEmail) {
    res.status(403).json({ error: 'Unauthorized administrator email address.' });
    return;
  }
  if (!hasEnvAdminPasscode() && !getClaimedAdminCredential()) {
    res.status(400).json({ error: 'Complete one-time administrator password setup first.' });
    return;
  }
  if (!verifyAdminPassword(password)) {
    res.status(401).json({ error: 'Invalid administrator password.' });
    return;
  }

  const token = signSessionToken({
    sub: 'admin-primary',
    email: configuredEmail,
    name: 'Course Administrator',
    role: 'admin',
  });

  res.json({
    token,
    user: {
      id: 'admin-primary',
      fullName: 'Course Administrator',
      email: configuredEmail,
      role: 'admin',
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  if (user.role === 'admin') {
    res.json({
      user: {
        id: user.sub,
        fullName: user.name,
        email: user.email,
        role: 'admin',
      },
    });
    return;
  }

  const dbUser = db
    .prepare(`SELECT id, full_name, email, phone, role FROM users WHERE id = ?`)
    .get(user.sub) as { id: string; full_name: string; email: string; phone: string; role: 'student' } | undefined;
  if (!dbUser) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  const latestPayment = getLatestPaymentForUser(dbUser.id);
  res.json({
    user: {
      id: dbUser.id,
      fullName: dbUser.full_name,
      email: dbUser.email,
      phone: dbUser.phone,
      role: 'student',
      paymentStatus: latestPayment?.status ?? 'not_submitted',
    },
  });
});

// ============================================================================
// SECURE FILE TICKET & STREAMING ENDPOINTS
// ============================================================================

function authorizeFileAccess(
  file: {
    id: string;
    owner_user_id: string | null;
    lesson_id: string | null;
    purpose: string;
  },
  actor: { sub: string; role: 'student' | 'admin' }
): boolean {
  if (actor.role === 'admin') return true;
  if (file.purpose === 'upi_qr') return true;
  if (file.purpose === 'payment_screenshot' || file.purpose === 'assignment_submission') {
    return file.owner_user_id === actor.sub;
  }
  if (file.purpose === 'course_material') {
    if (!isStudentApproved(actor.sub)) return false;
    if (!file.lesson_id) return false;
    const lesson = db
      .prepare(
        `SELECT l.status AS l_status, m.status AS m_status
         FROM lessons l INNER JOIN modules m ON m.id = l.module_id
         WHERE l.id = ?`
      )
      .get(file.lesson_id) as { l_status: string; m_status: string } | undefined;
    return lesson?.l_status === 'published' && lesson?.m_status === 'published';
  }
  return false;
}

app.post('/api/files/:id/ticket', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const file = db.prepare(`SELECT * FROM files WHERE id = ?`).get(req.params.id) as
    | { id: string; owner_user_id: string | null; lesson_id: string | null; purpose: string }
    | undefined;
  if (!file) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const actor = req.user!;
  if (!authorizeFileAccess(file, { sub: actor.sub, role: actor.role })) {
    res.status(403).json({ error: 'You do not have permission to access this file.' });
    return;
  }
  const ticket = signFileTicket(file.id, actor.sub, actor.role, 600);
  res.json({
    url: `/api/files/${encodeURIComponent(file.id)}?ticket=${encodeURIComponent(ticket)}`,
    downloadUrl: `/api/files/${encodeURIComponent(file.id)}?ticket=${encodeURIComponent(ticket)}&download=1`,
  });
});

app.get('/api/files/:id', (req: Request, res: Response) => {
  const fileId = req.params.id;
  const file = db.prepare(`SELECT * FROM files WHERE id = ?`).get(fileId) as
    | {
        id: string;
        owner_user_id: string | null;
        lesson_id: string | null;
        purpose: string;
        original_name: string;
        stored_name: string;
        mime_type: string;
        size_bytes: number;
      }
    | undefined;

  if (!file) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }

  let actor: { sub: string; role: 'student' | 'admin' } | null = null;
  const bearer = extractBearerToken(req);
  if (bearer) {
    const payload = verifySessionToken(bearer);
    if (payload) actor = { sub: payload.sub, role: payload.role };
  }
  if (!actor && typeof req.query.ticket === 'string') {
    const ticketPayload = verifyFileTicket(req.query.ticket, file.id);
    if (ticketPayload) actor = { sub: ticketPayload.sub, role: ticketPayload.role };
  }

  if (!actor || !authorizeFileAccess(file, actor)) {
    res.status(403).json({ error: 'Unauthorized file access.' });
    return;
  }

  let filePath: string;
  try {
    filePath = resolveSafeUploadPath(file.stored_name);
  } catch {
    res.status(400).json({ error: 'Invalid file path.' });
    return;
  }

  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File missing on server storage.' });
    return;
  }

  const stat = fs.statSync(filePath);
  const isDownload = req.query.download === '1';
  const safeName = file.original_name.replace(/[\r\n"]/g, '_');

  res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Accept-Ranges', 'bytes');
  if (isDownload) {
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  } else {
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  }

  const range = req.headers.range;
  if (range && !isDownload) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.status(416).end();
      return;
    }
    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Number.parseInt(match[2], 10) : stat.size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || end >= stat.size) {
      res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
    res.setHeader('Content-Length', end - start + 1);
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', stat.size);
  fs.createReadStream(filePath).pipe(res);
});

// ============================================================================
// STUDENT PORTAL ENDPOINTS (STRICTLY SCOPED TO req.user.sub)
// ============================================================================

app.get('/api/student/dashboard', requireStudent, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const user = db
    .prepare(`SELECT id, full_name, email, phone, created_at FROM users WHERE id = ?`)
    .get(userId) as { id: string; full_name: string; email: string; phone: string; created_at: string };

  const settings = db.prepare(`SELECT * FROM payment_settings WHERE id = 1`).get() as {
    course_fee: number;
    max_capacity: number;
    upi_id: string;
    account_name: string;
    instructions: string;
    qr_file_id: string | null;
  };

  const approvedCount = getApprovedEnrolmentCount();
  const latestPayment = getLatestPaymentForUser(userId);
  const isApproved = latestPayment?.status === 'approved';

  const publishedLessonCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM lessons l INNER JOIN modules m ON m.id = l.module_id
         WHERE l.status = 'published' AND m.status = 'published'`
      )
      .get() as { cnt: number }
  ).cnt;

  const completedCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM lesson_progress lp
         INNER JOIN lessons l ON l.id = lp.lesson_id
         INNER JOIN modules m ON m.id = l.module_id
         WHERE lp.user_id = ? AND l.status = 'published' AND m.status = 'published'`
      )
      .get(userId) as { cnt: number }
  ).cnt;

  const assignmentCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM assignments WHERE user_id = ?`).get(userId) as { cnt: number }
  ).cnt;

  const upcomingBookingsCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM session_bookings
         WHERE user_id = ? AND status IN ('confirmed', 'pending')`
      )
      .get(userId) as { cnt: number }
  ).cnt;

  res.json({
    student: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone,
      createdAt: user.created_at,
    },
    paymentStatus: latestPayment?.status ?? 'not_submitted',
    payment: latestPayment
      ? {
          id: latestPayment.id,
          amount: latestPayment.amount,
          utrNumber: latestPayment.utr_number,
          screenshotFileId: latestPayment.screenshot_file_id,
          screenshotName: latestPayment.screenshot_name,
          status: latestPayment.status,
          adminNote: latestPayment.admin_note,
          submittedAt: latestPayment.submitted_at,
          reviewedAt: latestPayment.reviewed_at,
        }
      : null,
    paymentConfig: {
      courseFee: settings.course_fee,
      maxCapacity: settings.max_capacity,
      approvedCount,
      seatsRemaining: getSeatsRemaining(approvedCount, settings.max_capacity),
      isCohortFull: !canApproveEnrolment(approvedCount, settings.max_capacity),
      upiId: settings.upi_id,
      accountName: settings.account_name,
      instructions: settings.instructions,
      hasQrImage: Boolean(settings.qr_file_id),
      qrImageUrl: settings.qr_file_id ? `/api/public/upi-qr?v=${encodeURIComponent(settings.qr_file_id)}` : null,
    },
    progress: isApproved
      ? {
          completedLessons: completedCount,
          totalLessons: publishedLessonCount,
          percent: calculateProgressPercent(completedCount, publishedLessonCount),
          submittedAssignments: assignmentCount,
          activeBookings: upcomingBookingsCount,
        }
      : null,
  });
});

app.post(
  '/api/student/payment',
  requireStudent,
  uploadImageFile.single('screenshot'),
  (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.sub;
    const file = req.file;

    try {
      const settings = db.prepare(`SELECT qr_file_id, max_capacity, course_fee FROM payment_settings WHERE id = 1`).get() as {
        qr_file_id: string | null;
        max_capacity: number;
        course_fee: number;
      };

      if (!settings?.qr_file_id) {
        cleanupUploadedFile(file);
        res.status(400).json({
          error: 'UPI payment QR code has not been uploaded by the administrator yet. Please check back shortly.',
        });
        return;
      }

      const existingActive = db
        .prepare(`SELECT status FROM payments WHERE user_id = ? AND status IN ('pending', 'approved') LIMIT 1`)
        .get(userId) as { status: string } | undefined;

      if (existingActive?.status === 'approved') {
        cleanupUploadedFile(file);
        res.status(409).json({ error: 'Your enrolment payment is already approved.' });
        return;
      }
      if (existingActive?.status === 'pending') {
        cleanupUploadedFile(file);
        res.status(409).json({ error: 'You already have a payment submission pending administrator verification.' });
        return;
      }

      const utrCheck = normalizeAndValidateUtr(typeof req.body?.utrNumber === 'string' ? req.body.utrNumber : '');
      if (!utrCheck.valid || !utrCheck.value) {
        cleanupUploadedFile(file);
        res.status(400).json({ error: utrCheck.error });
        return;
      }

      if (!file) {
        res.status(400).json({ error: 'Payment screenshot image (PNG, JPG, or WEBP) is required.' });
        return;
      }

      const imgCheck = validateImageUploadFile(file.originalname, file.size);
      if (!imgCheck.valid) {
        cleanupUploadedFile(file);
        res.status(400).json({ error: imgCheck.error });
        return;
      }

      const duplicateUtr = db
        .prepare(`SELECT id FROM payments WHERE UPPER(utr_number) = ?`)
        .get(utrCheck.value);
      if (duplicateUtr) {
        cleanupUploadedFile(file);
        res.status(409).json({
          error: 'This UTR / transaction reference number has already been submitted. Duplicate UTR submissions are blocked.',
        });
        return;
      }

      const fileId = crypto.randomUUID();
      const paymentId = crypto.randomUUID();
      const now = new Date().toISOString();

      const insertTx = db.transaction(() => {
        db.prepare(
          `INSERT INTO files (id, owner_user_id, lesson_id, purpose, category, original_name, stored_name, mime_type, size_bytes, created_at)
           VALUES (?, ?, NULL, 'payment_screenshot', 'image', ?, ?, ?, ?, ?)`
        ).run(fileId, userId, file.originalname, file.filename, file.mimetype, file.size, now);

        db.prepare(
          `INSERT INTO payments (id, user_id, amount, utr_number, screenshot_file_id, status, admin_note, submitted_at)
           VALUES (?, ?, ?, ?, ?, 'pending', '', ?)`
        ).run(paymentId, userId, settings.course_fee, utrCheck.value, fileId, now);
      });

      insertTx();
      res.status(201).json({
        id: paymentId,
        utrNumber: utrCheck.value,
        status: 'pending',
        submittedAt: now,
      });
    } catch (err: unknown) {
      cleanupUploadedFile(file);
      const message = err instanceof Error && err.message.includes('UNIQUE')
        ? 'This UTR / transaction reference number has already been submitted.'
        : 'Unable to submit payment proof. Please try again.';
      res.status(409).json({ error: message });
    }
  }
);

app.get('/api/student/courses', requireApprovedStudent, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;

  const modules = db
    .prepare(
      `SELECT id, title, description, sort_order
       FROM modules
       WHERE status = 'published'
       ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{ id: string; title: string; description: string; sort_order: number }>;

  const lessons = db
    .prepare(
      `SELECT l.id, l.module_id, l.title, l.concept_notes, l.practice_prompts_json, l.assignment_prompt, l.sort_order
       FROM lessons l
       INNER JOIN modules m ON m.id = l.module_id
       WHERE l.status = 'published' AND m.status = 'published'
       ORDER BY l.sort_order ASC, l.created_at ASC`
    )
    .all() as Array<{
    id: string;
    module_id: string;
    title: string;
    concept_notes: string;
    practice_prompts_json: string;
    assignment_prompt: string;
    sort_order: number;
  }>;

  const files = db
    .prepare(
      `SELECT f.id, f.lesson_id, f.category, f.original_name, f.mime_type, f.size_bytes, f.created_at
       FROM files f
       INNER JOIN lessons l ON l.id = f.lesson_id
       INNER JOIN modules m ON m.id = l.module_id
       WHERE f.purpose = 'course_material' AND l.status = 'published' AND m.status = 'published'
       ORDER BY f.created_at ASC`
    )
    .all() as Array<{
    id: string;
    lesson_id: string;
    category: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }>;

  const completedRows = db
    .prepare(`SELECT lesson_id, completed_at FROM lesson_progress WHERE user_id = ?`)
    .all(userId) as Array<{ lesson_id: string; completed_at: string }>;
  const completedMap = new Map(completedRows.map((r) => [r.lesson_id, r.completed_at]));

  const assignmentRows = db
    .prepare(
      `SELECT a.id, a.lesson_id, a.submission_text, a.file_id, a.status, a.instructor_feedback, a.submitted_at, a.reviewed_at,
              f.original_name AS file_name
       FROM assignments a
       LEFT JOIN files f ON f.id = a.file_id
       WHERE a.user_id = ?`
    )
    .all(userId) as Array<{
    id: string;
    lesson_id: string;
    submission_text: string;
    file_id: string | null;
    file_name: string | null;
    status: string;
    instructor_feedback: string;
    submitted_at: string;
    reviewed_at: string | null;
  }>;
  const assignmentMap = new Map(assignmentRows.map((a) => [a.lesson_id, a]));

  const result = modules.map((mod) => ({
    id: mod.id,
    title: mod.title,
    description: mod.description,
    sortOrder: mod.sort_order,
    lessons: lessons
      .filter((l) => l.module_id === mod.id)
      .map((lesson) => ({
        id: lesson.id,
        moduleId: lesson.module_id,
        title: lesson.title,
        conceptNotes: lesson.concept_notes,
        practicePrompts: parsePrompts(lesson.practice_prompts_json),
        assignmentPrompt: lesson.assignment_prompt,
        sortOrder: lesson.sort_order,
        completed: completedMap.has(lesson.id),
        completedAt: completedMap.get(lesson.id) ?? null,
        materials: files
          .filter((f) => f.lesson_id === lesson.id)
          .map((f) => ({
            id: f.id,
            category: f.category,
            originalName: f.original_name,
            mimeType: f.mime_type,
            sizeBytes: f.size_bytes,
            createdAt: f.created_at,
          })),
        assignment: assignmentMap.get(lesson.id) ?? null,
      })),
  }));

  res.json({ modules: result });
});

app.post('/api/student/progress', requireApprovedStudent, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId : '';
  const completed = Boolean(req.body?.completed);

  const published = db
    .prepare(
      `SELECT l.id FROM lessons l INNER JOIN modules m ON m.id = l.module_id
       WHERE l.id = ? AND l.status = 'published' AND m.status = 'published'`
    )
    .get(lessonId);

  if (!published) {
    res.status(404).json({ error: 'Published lesson not found.' });
    return;
  }

  if (completed) {
    db.prepare(
      `INSERT OR REPLACE INTO lesson_progress (user_id, lesson_id, completed_at) VALUES (?, ?, ?)`
    ).run(userId, lessonId, new Date().toISOString());
  } else {
    db.prepare(`DELETE FROM lesson_progress WHERE user_id = ? AND lesson_id = ?`).run(userId, lessonId);
  }

  res.json({ lessonId, completed });
});

app.post(
  '/api/student/assignments',
  requireApprovedStudent,
  uploadCourseFile.single('file'),
  (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.sub;
    const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId : '';
    const submissionText = typeof req.body?.submissionText === 'string' ? req.body.submissionText.trim().slice(0, 10000) : '';
    const file = req.file;

    const published = db
      .prepare(
        `SELECT l.id FROM lessons l INNER JOIN modules m ON m.id = l.module_id
         WHERE l.id = ? AND l.status = 'published' AND m.status = 'published'`
      )
      .get(lessonId);

    if (!published) {
      cleanupUploadedFile(file);
      res.status(404).json({ error: 'Published lesson not found.' });
      return;
    }

    if (!submissionText && !file) {
      res.status(400).json({ error: 'Provide written assignment notes or attach an assignment file.' });
      return;
    }

    let fileId: string | null = null;
    const now = new Date().toISOString();

    if (file) {
      const check = validateCourseUploadFile(file.originalname, file.size, 50 * 1024 * 1024);
      if (!check.valid) {
        cleanupUploadedFile(file);
        res.status(400).json({ error: check.error });
        return;
      }
      fileId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO files (id, owner_user_id, lesson_id, purpose, category, original_name, stored_name, mime_type, size_bytes, created_at)
         VALUES (?, ?, ?, 'assignment_submission', ?, ?, ?, ?, ?, ?)`
      ).run(
        fileId,
        userId,
        lessonId,
        inferMaterialCategory(file.originalname, file.mimetype),
        file.originalname,
        file.filename,
        file.mimetype,
        file.size,
        now
      );
    }

    const existing = db
      .prepare(`SELECT id, file_id FROM assignments WHERE user_id = ? AND lesson_id = ?`)
      .get(userId, lessonId) as { id: string; file_id: string | null } | undefined;

    if (existing) {
      db.prepare(
        `UPDATE assignments
         SET submission_text = ?, file_id = COALESCE(?, file_id), status = 'submitted', submitted_at = ?
         WHERE id = ?`
      ).run(submissionText, fileId, now, existing.id);
      res.json({ id: existing.id, status: 'submitted', submittedAt: now });
    } else {
      const id = crypto.randomUUID();
      db.prepare(
        `INSERT INTO assignments (id, user_id, lesson_id, submission_text, file_id, status, instructor_feedback, submitted_at)
         VALUES (?, ?, ?, ?, ?, 'submitted', '', ?)`
      ).run(id, userId, lessonId, submissionText, fileId, now);
      res.status(201).json({ id, status: 'submitted', submittedAt: now });
    }
  }
);

app.get('/api/student/bookings', requireApprovedStudent, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;

  const slots = db
    .prepare(
      `SELECT s.*,
              (SELECT COUNT(*) FROM session_bookings sb WHERE sb.slot_id = s.id AND sb.status IN ('confirmed', 'pending')) AS booked_count,
              (SELECT COUNT(*) FROM session_bookings sb WHERE sb.slot_id = s.id AND sb.user_id = ? AND sb.status IN ('confirmed', 'pending')) AS user_booked
       FROM session_slots s
       WHERE s.status = 'open'
       ORDER BY s.slot_date ASC, s.start_time ASC`
    )
    .all(userId) as Array<{
    id: string;
    title: string;
    session_type: 'individual' | 'group';
    slot_date: string;
    start_time: string;
    end_time: string;
    max_students: number;
    meet_link: string;
    notes: string;
    status: string;
    booked_count: number;
    user_booked: number;
  }>;

  const myBookings = db
    .prepare(
      `SELECT b.*, s.title AS slot_title
       FROM session_bookings b
       LEFT JOIN session_slots s ON s.id = b.slot_id
       WHERE b.user_id = ?
       ORDER BY b.requested_date ASC, b.requested_start_time ASC`
    )
    .all(userId) as Array<{
    id: string;
    slot_id: string | null;
    slot_title: string | null;
    booking_mode: 'fixed' | 'flexible';
    session_type: 'individual' | 'group';
    requested_date: string;
    requested_start_time: string;
    requested_end_time: string;
    topic: string;
    status: string;
    meet_link: string;
    admin_note: string;
    created_at: string;
  }>;

  res.json({
    availableSlots: slots.map((s) => ({
      id: s.id,
      title: s.title,
      sessionType: s.session_type,
      slotDate: s.slot_date,
      startTime: s.start_time,
      endTime: s.end_time,
      maxStudents: s.max_students,
      bookedCount: s.booked_count,
      spotsLeft: Math.max(0, s.max_students - s.booked_count),
      alreadyBooked: s.user_booked > 0,
      notes: s.notes,
    })),
    myBookings: myBookings.map((b) => ({
      id: b.id,
      slotId: b.slot_id,
      title: b.slot_title || (b.session_type === 'group' ? 'Group Doubt Session' : '1-on-1 Doubt Session'),
      bookingMode: b.booking_mode,
      sessionType: b.session_type,
      date: b.requested_date,
      startTime: b.requested_start_time,
      endTime: b.requested_end_time,
      topic: b.topic,
      status: b.status,
      meetLink: b.status === 'confirmed' ? b.meet_link : '',
      adminNote: b.admin_note,
      createdAt: b.created_at,
    })),
  });
});

app.post('/api/student/bookings', requireApprovedStudent, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const bookingMode = req.body?.bookingMode === 'flexible' ? 'flexible' : 'fixed';
  const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 500) : '';

  if (topic.length < 3) {
    res.status(400).json({ error: 'Briefly describe the topic or doubt you want covered (at least 3 characters).' });
    return;
  }

  if (bookingMode === 'fixed') {
    const slotId = typeof req.body?.slotId === 'string' ? req.body.slotId : '';
    const bookFixedTx = db.transaction(() => {
      const slot = db.prepare(`SELECT * FROM session_slots WHERE id = ?`).get(slotId) as
        | {
            id: string;
            session_type: 'individual' | 'group';
            slot_date: string;
            start_time: string;
            end_time: string;
            max_students: number;
            meet_link: string;
            status: string;
          }
        | undefined;
      if (!slot) {
        return { ok: false as const, status: 404, error: 'Selected session slot not found.' };
      }

      const slotActive = db
        .prepare(`SELECT user_id AS userId FROM session_bookings WHERE slot_id = ? AND status IN ('confirmed', 'pending')`)
        .all(slot.id) as Array<{ userId: string }>;

      const studentActive = db
        .prepare(
          `SELECT slot_id AS slotId, requested_date AS date, requested_start_time AS startTime, requested_end_time AS endTime
           FROM session_bookings
           WHERE user_id = ? AND status IN ('confirmed', 'pending')`
        )
        .all(userId) as Array<{ slotId: string | null; date: string; startTime: string; endTime: string }>;

      const check = canBookFixedSlot({
        slot: {
          id: slot.id,
          status: slot.status,
          slotDate: slot.slot_date,
          startTime: slot.start_time,
          endTime: slot.end_time,
          maxStudents: slot.max_students,
        },
        slotActiveBookings: slotActive,
        studentId: userId,
        studentActiveBookings: studentActive,
      });

      if (!check.valid) {
        return { ok: false as const, status: 409, error: check.error || 'Unable to book slot.' };
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO session_bookings
         (id, user_id, slot_id, booking_mode, session_type, requested_date, requested_start_time, requested_end_time, topic, status, meet_link, admin_note, created_at)
         VALUES (?, ?, ?, 'fixed', ?, ?, ?, ?, ?, 'confirmed', ?, '', ?)`
      ).run(id, userId, slot.id, slot.session_type, slot.slot_date, slot.start_time, slot.end_time, topic, slot.meet_link, now);

      return { ok: true as const, id };
    });

    const outcome = bookFixedTx();
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.status(201).json({ id: outcome.id, status: 'confirmed' });
    return;
  }

  // Flexible request
  const sessionType = req.body?.sessionType === 'group' ? 'group' : 'individual';
  const requestedDate = typeof req.body?.requestedDate === 'string' ? req.body.requestedDate : '';
  const requestedStartTime = typeof req.body?.requestedStartTime === 'string' ? req.body.requestedStartTime : '';
  const requestedEndTime = typeof req.body?.requestedEndTime === 'string' ? req.body.requestedEndTime : '';

  const slotCheck = validateSessionSlot({
    sessionType,
    maxStudents: sessionType === 'group' ? 4 : 1,
    slotDate: requestedDate,
    startTime: requestedStartTime,
    endTime: requestedEndTime,
  });
  if (!slotCheck.valid) {
    res.status(400).json({ error: slotCheck.error });
    return;
  }

  const flexTx = db.transaction(() => {
    const studentActive = db
      .prepare(
        `SELECT requested_date AS date, requested_start_time AS startTime, requested_end_time AS endTime
         FROM session_bookings
         WHERE user_id = ? AND status IN ('confirmed', 'pending')`
      )
      .all(userId) as Array<{ date: string; startTime: string; endTime: string }>;

    const conflict = studentActive.find((b) =>
      hasTimeOverlap(requestedDate, requestedStartTime, requestedEndTime, b.date, b.startTime, b.endTime)
    );
    if (conflict) {
      return {
        ok: false as const,
        status: 409,
        error: `You already have a booking overlapping ${conflict.date} ${conflict.startTime}–${conflict.endTime}.`,
      };
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO session_bookings
       (id, user_id, slot_id, booking_mode, session_type, requested_date, requested_start_time, requested_end_time, topic, status, meet_link, admin_note, created_at)
       VALUES (?, ?, NULL, 'flexible', ?, ?, ?, ?, ?, 'pending', '', '', ?)`
    ).run(id, userId, sessionType, requestedDate, requestedStartTime, requestedEndTime, topic, now);

    return { ok: true as const, id };
  });

  const outcome = flexTx();
  if (!outcome.ok) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  res.status(201).json({ id: outcome.id, status: 'pending' });
});

app.post('/api/student/bookings/:id/cancel', requireApprovedStudent, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const result = db
    .prepare(`UPDATE session_bookings SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status IN ('confirmed', 'pending')`)
    .run(req.params.id, userId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Active booking not found.' });
    return;
  }
  res.json({ id: req.params.id, status: 'cancelled' });
});

// ============================================================================
// PRIVATE ADMIN PANEL ENDPOINTS (STRICTLY requireAdmin)
// ============================================================================

app.get('/api/admin/overview', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const settings = db.prepare(`SELECT * FROM payment_settings WHERE id = 1`).get() as {
    course_fee: number;
    max_capacity: number;
    upi_id: string;
    account_name: string;
    instructions: string;
    qr_file_id: string | null;
  };

  const totalStudents = (db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'student'`).get() as { cnt: number }).cnt;
  const approvedStudents = getApprovedEnrolmentCount();
  const pendingPayments = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM payments WHERE status = 'pending'`).get() as { cnt: number }
  ).cnt;
  const totalRevenue = (
    db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'approved'`).get() as { total: number }
  ).total;
  const moduleCounts = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published FROM modules`
    )
    .get() as { total: number; published: number | null };
  const lessonCounts = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published FROM lessons`
    )
    .get() as { total: number; published: number | null };
  const activeBookings = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM session_bookings WHERE status IN ('confirmed', 'pending')`).get() as { cnt: number }
  ).cnt;
  const pendingFlexRequests = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM session_bookings WHERE booking_mode = 'flexible' AND status = 'pending'`).get() as { cnt: number }
  ).cnt;

  const publishedLessons = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM lessons l INNER JOIN modules m ON m.id = l.module_id
         WHERE l.status = 'published' AND m.status = 'published'`
      )
      .get() as { cnt: number }
  ).cnt;

  const totalCompletions = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM lesson_progress lp
         INNER JOIN payments p ON p.user_id = lp.user_id AND p.status = 'approved'
         INNER JOIN lessons l ON l.id = lp.lesson_id AND l.status = 'published'
         INNER JOIN modules m ON m.id = l.module_id AND m.status = 'published'`
      )
      .get() as { cnt: number }
  ).cnt;

  const averageProgress =
    approvedStudents > 0 && publishedLessons > 0
      ? Math.min(100, Math.round((totalCompletions / (approvedStudents * publishedLessons)) * 100))
      : 0;

  const moduleBreakdown = db
    .prepare(
      `SELECT m.id, m.title, m.status,
              (SELECT COUNT(*) FROM lessons l WHERE l.module_id = m.id) AS lesson_count,
              (SELECT COUNT(*) FROM lesson_progress lp INNER JOIN lessons l ON l.id = lp.lesson_id WHERE l.module_id = m.id) AS completions
       FROM modules m
       ORDER BY m.sort_order ASC, m.created_at ASC`
    )
    .all();

  res.json({
    metrics: {
      totalStudents,
      approvedStudents,
      maxCapacity: settings.max_capacity,
      seatsRemaining: getSeatsRemaining(approvedStudents, settings.max_capacity),
      pendingPayments,
      totalRevenue,
      courseFee: settings.course_fee,
      totalModules: moduleCounts.total,
      publishedModules: moduleCounts.published ?? 0,
      totalLessons: lessonCounts.total,
      publishedLessons: lessonCounts.published ?? 0,
      activeBookings,
      pendingFlexRequests,
      averageProgress,
      upiQrConfigured: Boolean(settings.qr_file_id),
    },
    moduleBreakdown,
  });
});

app.get('/api/admin/students', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const publishedLessons = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM lessons l INNER JOIN modules m ON m.id = l.module_id
         WHERE l.status = 'published' AND m.status = 'published'`
      )
      .get() as { cnt: number }
  ).cnt;

  const students = db
    .prepare(`SELECT id, full_name, email, phone, created_at FROM users WHERE role = 'student' ORDER BY created_at DESC`)
    .all() as Array<{ id: string; full_name: string; email: string; phone: string; created_at: string }>;

  const result = students.map((student) => {
    const latestPayment = getLatestPaymentForUser(student.id);
    const completedLessons = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM lesson_progress lp
           INNER JOIN lessons l ON l.id = lp.lesson_id
           INNER JOIN modules m ON m.id = l.module_id
           WHERE lp.user_id = ? AND l.status = 'published' AND m.status = 'published'`
        )
        .get(student.id) as { cnt: number }
    ).cnt;

    const assignments = db
      .prepare(
        `SELECT a.id, a.lesson_id, l.title AS lesson_title, a.submission_text, a.file_id, f.original_name AS file_name,
                a.status, a.instructor_feedback, a.submitted_at, a.reviewed_at
         FROM assignments a
         INNER JOIN lessons l ON l.id = a.lesson_id
         LEFT JOIN files f ON f.id = a.file_id
         WHERE a.user_id = ?
         ORDER BY a.submitted_at DESC`
      )
      .all(student.id);

    return {
      id: student.id,
      fullName: student.full_name,
      email: student.email,
      phone: student.phone,
      createdAt: student.created_at,
      paymentStatus: latestPayment?.status ?? 'not_submitted',
      payment: latestPayment
        ? {
            id: latestPayment.id,
            amount: latestPayment.amount,
            utrNumber: latestPayment.utr_number,
            screenshotFileId: latestPayment.screenshot_file_id,
            screenshotName: latestPayment.screenshot_name,
            status: latestPayment.status,
            adminNote: latestPayment.admin_note,
            submittedAt: latestPayment.submitted_at,
            reviewedAt: latestPayment.reviewed_at,
          }
        : null,
      progress: {
        completedLessons,
        totalLessons: publishedLessons,
        percent: calculateProgressPercent(completedLessons, publishedLessons),
      },
      assignments,
    };
  });

  res.json({ students: result });
});

app.post('/api/admin/payments/:id/review', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const paymentId = req.params.id;
  const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : null;
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 500) : '';

  if (!decision) {
    res.status(400).json({ error: 'Decision must be "approved" or "rejected".' });
    return;
  }

  const reviewTx = db.transaction(() => {
    const payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId) as
      | { id: string; user_id: string; status: string }
      | undefined;

    if (!payment) {
      return { ok: false as const, status: 404, error: 'Payment record not found.' };
    }
    if (payment.status === 'approved' && decision === 'approved') {
      return { ok: true as const, alreadyApproved: true };
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE payments SET status = ?, admin_note = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?`
    ).run(decision, adminNote, now, req.user!.email, paymentId);

    return { ok: true as const, alreadyApproved: false };
  });

  const outcome = reviewTx();
  if (!outcome.ok) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  res.json({
    id: paymentId,
    status: decision,
    approvedCount: getApprovedEnrolmentCount(),
  });
});

app.get('/api/admin/payment-settings', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const settings = db.prepare(`SELECT * FROM payment_settings WHERE id = 1`).get() as {
    course_fee: number;
    max_capacity: number;
    upi_id: string;
    account_name: string;
    instructions: string;
    qr_file_id: string | null;
    updated_at: string;
  };
  res.json({
    courseFee: settings.course_fee,
    maxCapacity: settings.max_capacity,
    upiId: settings.upi_id,
    accountName: settings.account_name,
    instructions: settings.instructions,
    hasQrImage: Boolean(settings.qr_file_id),
    qrImageUrl: settings.qr_file_id ? `/api/public/upi-qr?v=${encodeURIComponent(settings.qr_file_id)}` : null,
    updatedAt: settings.updated_at,
  });
});

app.put('/api/admin/payment-settings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const upiId = typeof req.body?.upiId === 'string' ? req.body.upiId.trim().slice(0, 120) : '';
  const accountName = typeof req.body?.accountName === 'string' ? req.body.accountName.trim().slice(0, 120) : 'LEARNHUB';
  const instructions = typeof req.body?.instructions === 'string' ? req.body.instructions.trim().slice(0, 1000) : '';
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE payment_settings SET upi_id = ?, account_name = ?, instructions = ?, updated_at = ? WHERE id = 1`
  ).run(upiId, accountName || 'LEARNHUB', instructions, now);

  res.json({ ok: true, updatedAt: now });
});

app.post(
  '/api/admin/payment-settings/qr',
  requireAdmin,
  uploadImageFile.single('qrImage'),
  (req: AuthenticatedRequest, res: Response) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Select a UPI QR image file (PNG, JPG, or WEBP).' });
      return;
    }

    const check = validateImageUploadFile(file.originalname, file.size);
    if (!check.valid) {
      cleanupUploadedFile(file);
      res.status(400).json({ error: check.error });
      return;
    }

    const fileId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare(
        `INSERT INTO files (id, owner_user_id, lesson_id, purpose, category, original_name, stored_name, mime_type, size_bytes, created_at)
         VALUES (?, ?, NULL, 'upi_qr', 'image', ?, ?, ?, ?, ?)`
      ).run(fileId, req.user!.sub, file.originalname, file.filename, file.mimetype, file.size, now);

      db.prepare(`UPDATE payment_settings SET qr_file_id = ?, updated_at = ? WHERE id = 1`).run(fileId, now);
    })();

    res.status(201).json({
      qrFileId: fileId,
      qrImageUrl: `/api/public/upi-qr?v=${encodeURIComponent(fileId)}`,
    });
  }
);

app.delete('/api/admin/payment-settings/qr', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const now = new Date().toISOString();
  db.prepare(`UPDATE payment_settings SET qr_file_id = NULL, updated_at = ? WHERE id = 1`).run(now);
  res.json({ ok: true });
});

// ---- Course Content Studio (Modules, Lessons, Reordering, Draft/Publish, Uploads) ----

app.get('/api/admin/modules', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const modules = db.prepare(`SELECT * FROM modules ORDER BY sort_order ASC, created_at ASC`).all() as Array<{
    id: string;
    title: string;
    description: string;
    sort_order: number;
    status: 'draft' | 'published';
    created_at: string;
    updated_at: string;
  }>;

  const lessons = db.prepare(`SELECT * FROM lessons ORDER BY sort_order ASC, created_at ASC`).all() as Array<{
    id: string;
    module_id: string;
    title: string;
    concept_notes: string;
    practice_prompts_json: string;
    assignment_prompt: string;
    sort_order: number;
    status: 'draft' | 'published';
    created_at: string;
    updated_at: string;
  }>;

  const files = db
    .prepare(`SELECT * FROM files WHERE purpose = 'course_material' ORDER BY created_at ASC`)
    .all() as Array<{
    id: string;
    lesson_id: string;
    category: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }>;

  res.json({
    modules: modules.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      sortOrder: m.sort_order,
      status: m.status,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
      lessons: lessons
        .filter((l) => l.module_id === m.id)
        .map((l) => ({
          id: l.id,
          moduleId: l.module_id,
          title: l.title,
          conceptNotes: l.concept_notes,
          practicePrompts: parsePrompts(l.practice_prompts_json),
          assignmentPrompt: l.assignment_prompt,
          sortOrder: l.sort_order,
          status: l.status,
          createdAt: l.created_at,
          updatedAt: l.updated_at,
          materials: files
            .filter((f) => f.lesson_id === l.id)
            .map((f) => ({
              id: f.id,
              category: f.category,
              originalName: f.original_name,
              mimeType: f.mime_type,
              sizeBytes: f.size_bytes,
              createdAt: f.created_at,
            })),
        })),
    })),
  });
});

app.post('/api/admin/modules', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : '';
  const status = req.body?.status === 'published' ? 'published' : 'draft';

  if (title.length < 2) {
    res.status(400).json({ error: 'Module title must be at least 2 characters.' });
    return;
  }

  const maxSort = (db.prepare(`SELECT COALESCE(MAX(sort_order), -1) AS mx FROM modules`).get() as { mx: number }).mx;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO modules (id, title, description, sort_order, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, title, description, maxSort + 1, status, now, now);

  res.status(201).json({ id, title, description, sortOrder: maxSort + 1, status });
});

app.put('/api/admin/modules/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.prepare(`SELECT * FROM modules WHERE id = ?`).get(req.params.id) as
    | { id: string; title: string; description: string; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Module not found.' });
    return;
  }

  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : existing.title;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : existing.description;
  const status = req.body?.status === 'published' ? 'published' : req.body?.status === 'draft' ? 'draft' : existing.status;

  if (title.length < 2) {
    res.status(400).json({ error: 'Module title must be at least 2 characters.' });
    return;
  }

  db.prepare(`UPDATE modules SET title = ?, description = ?, status = ?, updated_at = ? WHERE id = ?`).run(
    title,
    description,
    status,
    new Date().toISOString(),
    req.params.id
  );
  res.json({ id: req.params.id, title, description, status });
});

app.delete('/api/admin/modules/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const result = db.prepare(`DELETE FROM modules WHERE id = ?`).run(req.params.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Module not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/admin/lessons', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const moduleId = typeof req.body?.moduleId === 'string' ? req.body.moduleId : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : '';
  const conceptNotes = typeof req.body?.conceptNotes === 'string' ? req.body.conceptNotes.trim().slice(0, 20000) : '';
  const assignmentPrompt = typeof req.body?.assignmentPrompt === 'string' ? req.body.assignmentPrompt.trim().slice(0, 5000) : '';
  const status = req.body?.status === 'published' ? 'published' : 'draft';
  const prompts = sanitizePromptsInput(req.body?.practicePrompts);

  if (!db.prepare(`SELECT id FROM modules WHERE id = ?`).get(moduleId)) {
    res.status(404).json({ error: 'Parent module not found.' });
    return;
  }
  if (title.length < 2) {
    res.status(400).json({ error: 'Lesson title must be at least 2 characters.' });
    return;
  }

  const maxSort = (
    db.prepare(`SELECT COALESCE(MAX(sort_order), -1) AS mx FROM lessons WHERE module_id = ?`).get(moduleId) as { mx: number }
  ).mx;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO lessons (id, module_id, title, concept_notes, practice_prompts_json, assignment_prompt, sort_order, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, moduleId, title, conceptNotes, JSON.stringify(prompts), assignmentPrompt, maxSort + 1, status, now, now);

  res.status(201).json({ id, moduleId, title, status, sortOrder: maxSort + 1 });
});

app.put('/api/admin/lessons/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.prepare(`SELECT * FROM lessons WHERE id = ?`).get(req.params.id) as
    | {
        id: string;
        title: string;
        concept_notes: string;
        practice_prompts_json: string;
        assignment_prompt: string;
        status: string;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Lesson not found.' });
    return;
  }

  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : existing.title;
  const conceptNotes = typeof req.body?.conceptNotes === 'string' ? req.body.conceptNotes.trim().slice(0, 20000) : existing.concept_notes;
  const assignmentPrompt =
    typeof req.body?.assignmentPrompt === 'string' ? req.body.assignmentPrompt.trim().slice(0, 5000) : existing.assignment_prompt;
  const status = req.body?.status === 'published' ? 'published' : req.body?.status === 'draft' ? 'draft' : existing.status;
  const promptsJson =
    req.body?.practicePrompts !== undefined
      ? JSON.stringify(sanitizePromptsInput(req.body.practicePrompts))
      : existing.practice_prompts_json;

  if (title.length < 2) {
    res.status(400).json({ error: 'Lesson title must be at least 2 characters.' });
    return;
  }

  db.prepare(
    `UPDATE lessons
     SET title = ?, concept_notes = ?, practice_prompts_json = ?, assignment_prompt = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).run(title, conceptNotes, promptsJson, assignmentPrompt, status, new Date().toISOString(), req.params.id);

  res.json({ id: req.params.id, title, status });
});

app.post('/api/admin/lessons/reorder', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const moduleId = typeof req.body?.moduleId === 'string' ? req.body.moduleId : '';
  const orderedIds = Array.isArray(req.body?.lessonIds) ? req.body.lessonIds.filter((id: unknown) => typeof id === 'string') : [];

  if (!moduleId || orderedIds.length === 0) {
    res.status(400).json({ error: 'Provide moduleId and ordered lessonIds.' });
    return;
  }

  const reorderTx = db.transaction(() => {
    const stmt = db.prepare(`UPDATE lessons SET sort_order = ?, updated_at = ? WHERE id = ? AND module_id = ?`);
    const now = new Date().toISOString();
    orderedIds.forEach((lessonId: string, index: number) => {
      stmt.run(index, now, lessonId, moduleId);
    });
  });

  reorderTx();
  res.json({ ok: true });
});

app.delete('/api/admin/lessons/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const result = db.prepare(`DELETE FROM lessons WHERE id = ?`).run(req.params.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Lesson not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post(
  '/api/admin/lessons/:lessonId/files',
  requireAdmin,
  uploadCourseFile.single('file'),
  (req: AuthenticatedRequest, res: Response) => {
    const lessonId = req.params.lessonId;
    const file = req.file;

    const lesson = db.prepare(`SELECT id FROM lessons WHERE id = ?`).get(lessonId);
    if (!lesson) {
      cleanupUploadedFile(file);
      res.status(404).json({ error: 'Lesson not found.' });
      return;
    }

    if (!file) {
      res.status(400).json({ error: 'Choose a course material file to upload.' });
      return;
    }

    const check = validateCourseUploadFile(file.originalname, file.size);
    if (!check.valid) {
      cleanupUploadedFile(file);
      res.status(400).json({ error: check.error });
      return;
    }

    const requestedCategory = typeof req.body?.category === 'string' ? req.body.category : '';
    const allowedCats = new Set(['demo_video', 'pdf_notes', 'presentation', 'document', 'image', 'other']);
    const category = allowedCats.has(requestedCategory)
      ? requestedCategory
      : inferMaterialCategory(file.originalname, file.mimetype);

    const fileId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO files (id, owner_user_id, lesson_id, purpose, category, original_name, stored_name, mime_type, size_bytes, created_at)
       VALUES (?, ?, ?, 'course_material', ?, ?, ?, ?, ?, ?)`
    ).run(fileId, req.user!.sub, lessonId, category, file.originalname, file.filename, file.mimetype, file.size, now);

    res.status(201).json({
      id: fileId,
      lessonId,
      category,
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      createdAt: now,
    });
  }
);

app.delete('/api/admin/files/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const file = db
    .prepare(`SELECT id, stored_name FROM files WHERE id = ? AND purpose = 'course_material'`)
    .get(req.params.id) as { id: string; stored_name: string } | undefined;

  if (!file) {
    res.status(404).json({ error: 'Course material file not found.' });
    return;
  }

  db.prepare(`DELETE FROM files WHERE id = ?`).run(file.id);
  try {
    const filePath = resolveSafeUploadPath(file.stored_name);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore unlink failure
  }
  res.json({ ok: true });
});

// ---- Admin Assignments Review ----

app.post('/api/admin/assignments/:id/review', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim().slice(0, 2000) : '';
  const now = new Date().toISOString();
  const result = db
    .prepare(`UPDATE assignments SET status = 'reviewed', instructor_feedback = ?, reviewed_at = ? WHERE id = ?`)
    .run(feedback, now, req.params.id);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Assignment submission not found.' });
    return;
  }
  res.json({ id: req.params.id, status: 'reviewed', feedback, reviewedAt: now });
});

// ---- Admin Session Slots & Bookings Management ----

app.get('/api/admin/bookings', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const slots = db
    .prepare(
      `SELECT s.*,
              (SELECT COUNT(*) FROM session_bookings sb WHERE sb.slot_id = s.id AND sb.status IN ('confirmed', 'pending')) AS booked_count
       FROM session_slots s
       ORDER BY s.slot_date ASC, s.start_time ASC`
    )
    .all() as Array<{
    id: string;
    title: string;
    session_type: 'individual' | 'group';
    slot_date: string;
    start_time: string;
    end_time: string;
    max_students: number;
    meet_link: string;
    notes: string;
    status: string;
    booked_count: number;
    created_at: string;
  }>;

  const bookings = db
    .prepare(
      `SELECT b.*, u.full_name AS student_name, u.email AS student_email, s.title AS slot_title
       FROM session_bookings b
       INNER JOIN users u ON u.id = b.user_id
       LEFT JOIN session_slots s ON s.id = b.slot_id
       ORDER BY b.requested_date ASC, b.requested_start_time ASC`
    )
    .all() as Array<{
    id: string;
    user_id: string;
    student_name: string;
    student_email: string;
    slot_id: string | null;
    slot_title: string | null;
    booking_mode: 'fixed' | 'flexible';
    session_type: 'individual' | 'group';
    requested_date: string;
    requested_start_time: string;
    requested_end_time: string;
    topic: string;
    status: string;
    meet_link: string;
    admin_note: string;
    created_at: string;
  }>;

  res.json({
    slots: slots.map((s) => ({
      id: s.id,
      title: s.title,
      sessionType: s.session_type,
      slotDate: s.slot_date,
      startTime: s.start_time,
      endTime: s.end_time,
      maxStudents: s.max_students,
      bookedCount: s.booked_count,
      meetLink: s.meet_link,
      notes: s.notes,
      status: s.status,
      createdAt: s.created_at,
    })),
    bookings: bookings.map((b) => ({
      id: b.id,
      userId: b.user_id,
      studentName: b.student_name,
      studentEmail: b.student_email,
      slotId: b.slot_id,
      title: b.slot_title || (b.session_type === 'group' ? 'Group Doubt Request' : '1-on-1 Doubt Request'),
      bookingMode: b.booking_mode,
      sessionType: b.session_type,
      date: b.requested_date,
      startTime: b.requested_start_time,
      endTime: b.requested_end_time,
      topic: b.topic,
      status: b.status,
      meetLink: b.meet_link,
      adminNote: b.admin_note,
      createdAt: b.created_at,
    })),
  });
});

app.post('/api/admin/slots', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
  const sessionType = req.body?.sessionType === 'group' ? 'group' : 'individual';
  const slotDate = typeof req.body?.slotDate === 'string' ? req.body.slotDate : '';
  const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : '';
  const endTime = typeof req.body?.endTime === 'string' ? req.body.endTime : '';
  const maxStudents = req.body?.maxStudents !== undefined ? Number(req.body.maxStudents) : undefined;
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
  const meetUrlCheck = validateSafeUrl(typeof req.body?.meetLink === 'string' ? req.body.meetLink : '');

  if (title.length < 3) {
    res.status(400).json({ error: 'Slot title must be at least 3 characters.' });
    return;
  }
  if (!meetUrlCheck.valid) {
    res.status(400).json({ error: meetUrlCheck.error });
    return;
  }

  const slotCheck = validateSessionSlot({
    sessionType,
    maxStudents,
    slotDate,
    startTime,
    endTime,
  });
  if (!slotCheck.valid || !slotCheck.value) {
    res.status(400).json({ error: slotCheck.error });
    return;
  }

  // Prevent instructor overlapping open slots
  const existingSlots = db
    .prepare(`SELECT slot_date, start_time, end_time FROM session_slots WHERE status = 'open' AND slot_date = ?`)
    .all(slotDate) as Array<{ slot_date: string; start_time: string; end_time: string }>;

  const overlap = existingSlots.find((s) => hasTimeOverlap(slotDate, startTime, endTime, s.slot_date, s.start_time, s.end_time));
  if (overlap) {
    res.status(409).json({
      error: `Another open slot already exists on ${overlap.slot_date} from ${overlap.start_time} to ${overlap.end_time}.`,
    });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO session_slots (id, title, session_type, slot_date, start_time, end_time, max_students, meet_link, notes, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(id, title, sessionType, slotDate, startTime, endTime, slotCheck.value.maxStudents, meetUrlCheck.value || '', notes, now);

  res.status(201).json({ id, title, sessionType, maxStudents: slotCheck.value.maxStudents });
});

app.delete('/api/admin/slots/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const result = db.prepare(`UPDATE session_slots SET status = 'cancelled' WHERE id = ?`).run(req.params.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Slot not found.' });
    return;
  }
  res.json({ ok: true });
});

app.put('/api/admin/bookings/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const booking = db.prepare(`SELECT * FROM session_bookings WHERE id = ?`).get(req.params.id) as
    | {
        id: string;
        booking_mode: string;
        requested_date: string;
        requested_start_time: string;
        requested_end_time: string;
        status: string;
        meet_link: string;
        admin_note: string;
      }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  const nextStatus =
    req.body?.status === 'confirmed' || req.body?.status === 'declined' || req.body?.status === 'cancelled'
      ? req.body.status
      : booking.status;
  const meetUrlCheck = validateSafeUrl(typeof req.body?.meetLink === 'string' ? req.body.meetLink : booking.meet_link);
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 500) : booking.admin_note;

  if (!meetUrlCheck.valid) {
    res.status(400).json({ error: meetUrlCheck.error });
    return;
  }

  if (nextStatus === 'confirmed' && booking.booking_mode === 'flexible') {
    const conflicts = db
      .prepare(
        `SELECT requested_date, requested_start_time, requested_end_time
         FROM session_bookings
         WHERE id != ? AND status = 'confirmed' AND requested_date = ?`
      )
      .all(booking.id, booking.requested_date) as Array<{
      requested_date: string;
      requested_start_time: string;
      requested_end_time: string;
    }>;

    const overlap = conflicts.find((c) =>
      hasTimeOverlap(
        booking.requested_date,
        booking.requested_start_time,
        booking.requested_end_time,
        c.requested_date,
        c.requested_start_time,
        c.requested_end_time
      )
    );
    if (overlap) {
      res.status(409).json({
        error: `Cannot confirm: another confirmed session overlaps ${overlap.requested_date} ${overlap.requested_start_time}–${overlap.requested_end_time}.`,
      });
      return;
    }
  }

  db.prepare(`UPDATE session_bookings SET status = ?, meet_link = ?, admin_note = ? WHERE id = ?`).run(
    nextStatus,
    meetUrlCheck.value || '',
    adminNote,
    booking.id
  );

  res.json({ id: booking.id, status: nextStatus, meetLink: meetUrlCheck.value || '', adminNote });
});

app.get('/api/admin/reports/csv', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT u.full_name, u.email, u.phone, u.created_at,
              COALESCE(p.status, 'not_submitted') AS payment_status,
              COALESCE(p.utr_number, '') AS utr_number,
              COALESCE(p.amount, 0) AS amount,
              (SELECT COUNT(*) FROM lesson_progress lp WHERE lp.user_id = u.id) AS completed_lessons
       FROM users u
       LEFT JOIN payments p ON p.id = (
         SELECT p2.id FROM payments p2 WHERE p2.user_id = u.id ORDER BY p2.submitted_at DESC LIMIT 1
       )
       WHERE u.role = 'student'
       ORDER BY u.created_at DESC`
    )
    .all() as Array<{
    full_name: string;
    email: string;
    phone: string;
    created_at: string;
    payment_status: string;
    utr_number: string;
    amount: number;
    completed_lessons: number;
  }>;

  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const header = ['Full Name', 'Email', 'Phone', 'Registered At', 'Payment Status', 'UTR Reference', 'Amount (INR)', 'Completed Lessons'].join(',');
  const lines = rows.map((r) =>
    [r.full_name, r.email, r.phone, r.created_at, r.payment_status, r.utr_number, r.amount, r.completed_lessons].map(esc).join(',')
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="learnhub-enrolment-report.csv"');
  res.send([header, ...lines].join('\n'));
});

// Handle multer / JSON errors gracefully
app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Internal server error.' });
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING ON PORT 3000
// ============================================================================

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`LEARNHUB server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
