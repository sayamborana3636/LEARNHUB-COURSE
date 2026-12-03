import type {
  BookingMode,
  BookingStatus,
  PaymentStatus,
  PracticePrompt,
  PublishStatus,
  SessionType,
  UserRole,
} from '../lib/domain';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  paymentStatus?: PaymentStatus;
}

export interface PublicCurriculumModule {
  id: string;
  title: string;
  description: string;
  sort_order: number;
  lessons: Array<{
    id: string;
    module_id: string;
    title: string;
    sort_order: number;
    material_count: number;
  }>;
}

export interface PublicOverviewResponse {
  courseFee: number;
  maxCapacity: number;
  approvedCount: number;
  seatsRemaining: number;
  isCohortFull: boolean;
  upiConfigured: boolean;
  publishedModuleCount: number;
  publishedLessonCount: number;
  curriculum: PublicCurriculumModule[];
}

export interface AdminAuthStatus {
  adminEmail: string;
  needsFirstRunSetup: boolean;
  envOverrideActive: boolean;
}

export interface CourseMaterial {
  id: string;
  category: 'demo_video' | 'pdf_notes' | 'presentation' | 'document' | 'image' | 'other';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface StudentAssignmentRecord {
  id: string;
  lesson_id: string;
  lesson_title?: string;
  submission_text: string;
  file_id: string | null;
  file_name: string | null;
  status: 'submitted' | 'reviewed';
  instructor_feedback: string;
  submitted_at: string;
  reviewed_at: string | null;
}

export interface StudentLesson {
  id: string;
  moduleId: string;
  title: string;
  conceptNotes: string;
  practicePrompts: PracticePrompt[];
  assignmentPrompt: string;
  sortOrder: number;
  completed: boolean;
  completedAt: string | null;
  materials: CourseMaterial[];
  assignment: StudentAssignmentRecord | null;
}

export interface StudentModule {
  id: string;
  title: string;
  description: string;
  sortOrder: number;
  lessons: StudentLesson[];
}

export interface StudentDashboardResponse {
  student: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    createdAt: string;
  };
  paymentStatus: PaymentStatus;
  payment: {
    id: string;
    amount: number;
    utrNumber: string;
    screenshotFileId: string;
    screenshotName: string | null;
    status: 'pending' | 'approved' | 'rejected';
    adminNote: string;
    submittedAt: string;
    reviewedAt: string | null;
  } | null;
  paymentConfig: {
    courseFee: number;
    maxCapacity: number;
    approvedCount: number;
    seatsRemaining: number;
    isCohortFull: boolean;
    upiId: string;
    accountName: string;
    instructions: string;
    hasQrImage: boolean;
    qrImageUrl: string | null;
  };
  progress: {
    completedLessons: number;
    totalLessons: number;
    percent: number;
    submittedAssignments: number;
    activeBookings: number;
  } | null;
}

export interface StudentAvailableSlot {
  id: string;
  title: string;
  sessionType: SessionType;
  slotDate: string;
  startTime: string;
  endTime: string;
  maxStudents: number;
  bookedCount: number;
  spotsLeft: number;
  alreadyBooked: boolean;
  notes: string;
}

export interface StudentBookingItem {
  id: string;
  slotId: string | null;
  title: string;
  bookingMode: BookingMode;
  sessionType: SessionType;
  date: string;
  startTime: string;
  endTime: string;
  topic: string;
  status: BookingStatus;
  meetLink: string;
  adminNote: string;
  createdAt: string;
}

export interface AdminOverviewResponse {
  metrics: {
    totalStudents: number;
    approvedStudents: number;
    maxCapacity: number;
    seatsRemaining: number;
    pendingPayments: number;
    totalRevenue: number;
    courseFee: number;
    totalModules: number;
    publishedModules: number;
    totalLessons: number;
    publishedLessons: number;
    activeBookings: number;
    pendingFlexRequests: number;
    averageProgress: number;
    upiQrConfigured: boolean;
  };
  moduleBreakdown: Array<{
    id: string;
    title: string;
    status: PublishStatus;
    lesson_count: number;
    completions: number;
  }>;
}

export interface AdminStudentRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
  paymentStatus: PaymentStatus;
  payment: {
    id: string;
    amount: number;
    utrNumber: string;
    screenshotFileId: string;
    screenshotName: string | null;
    status: 'pending' | 'approved' | 'rejected';
    adminNote: string;
    submittedAt: string;
    reviewedAt: string | null;
  } | null;
  progress: {
    completedLessons: number;
    totalLessons: number;
    percent: number;
  };
  assignments: StudentAssignmentRecord[];
}

export interface AdminLesson {
  id: string;
  moduleId: string;
  title: string;
  conceptNotes: string;
  practicePrompts: PracticePrompt[];
  assignmentPrompt: string;
  sortOrder: number;
  status: PublishStatus;
  createdAt: string;
  updatedAt: string;
  materials: CourseMaterial[];
}

export interface AdminModule {
  id: string;
  title: string;
  description: string;
  sortOrder: number;
  status: PublishStatus;
  createdAt: string;
  updatedAt: string;
  lessons: AdminLesson[];
}

export interface AdminPaymentSettings {
  courseFee: number;
  maxCapacity: number;
  upiId: string;
  accountName: string;
  instructions: string;
  hasQrImage: boolean;
  qrImageUrl: string | null;
  updatedAt: string;
}

export interface AdminSlot {
  id: string;
  title: string;
  sessionType: SessionType;
  slotDate: string;
  startTime: string;
  endTime: string;
  maxStudents: number;
  bookedCount: number;
  meetLink: string;
  notes: string;
  status: string;
  createdAt: string;
}

export interface AdminBooking {
  id: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  slotId: string | null;
  title: string;
  bookingMode: BookingMode;
  sessionType: SessionType;
  date: string;
  startTime: string;
  endTime: string;
  topic: string;
  status: BookingStatus;
  meetLink: string;
  adminNote: string;
  createdAt: string;
}
