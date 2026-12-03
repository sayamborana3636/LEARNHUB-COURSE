import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Lock,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser, PublicOverviewResponse } from '../types/api';

const HERO_IMG = '/src/assets/images/hero_learnhub_studio_1796297959091.jpg';
const MENTOR_IMG = '/src/assets/images/mentor_session_showcase_1796297957455.jpg';
const MATERIALS_IMG = '/src/assets/images/course_materials_craft_1796297959175.jpg';

interface PublicWebsiteProps {
  overview: PublicOverviewResponse | null;
  loading: boolean;
  user: AuthUser | null;
  onNavigateRegister: () => void;
  onNavigateStudentLogin: () => void;
  onNavigateAdminLogin: () => void;
  onEnterPortal: () => void;
}

export function PublicWebsite({
  overview,
  loading,
  user,
  onNavigateRegister,
  onNavigateStudentLogin,
  onNavigateAdminLogin,
  onEnterPortal,
}: PublicWebsiteProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const fee = overview?.courseFee ?? 500;

  const primaryCtaLabel = user
    ? user.role === 'admin'
      ? 'Admin Panel'
      : 'Student Portal'
    : 'Enrol Now';

  const handlePrimaryCta = () => {
    if (user) {
      onEnterPortal();
    } else {
      onNavigateRegister();
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B162C]">
      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="font-display text-lg font-extrabold tracking-tight text-[#0B162C] whitespace-nowrap shrink-0"
          >
            LEARNHUB
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a href="#course-details" className="hover:text-[#0B162C] transition-colors whitespace-nowrap shrink-0">
              Course Details
            </a>
            <a href="#curriculum" className="hover:text-[#0B162C] transition-colors whitespace-nowrap shrink-0">
              Curriculum
            </a>
            <a href="#enrolment" className="hover:text-[#0B162C] transition-colors whitespace-nowrap shrink-0">
              Enrolment
            </a>
            <a href="#doubt-sessions" className="hover:text-[#0B162C] transition-colors whitespace-nowrap shrink-0">
              Doubt Sessions
            </a>
            {!user && (
              <button
                type="button"
                onClick={onNavigateStudentLogin}
                className="hover:text-[#0B162C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Student Login
              </button>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="rounded-lg bg-[#0B162C] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#122240] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {primaryCtaLabel}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-[#0B162C] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-3 text-sm font-medium text-slate-700">
              <a
                href="#course-details"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#0B162C]"
              >
                Course Details
              </a>
              <a
                href="#curriculum"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#0B162C]"
              >
                Curriculum
              </a>
              <a
                href="#enrolment"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#0B162C]"
              >
                Enrolment
              </a>
              <a
                href="#doubt-sessions"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#0B162C]"
              >
                Doubt Sessions
              </a>
              {!user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigateStudentLogin();
                  }}
                  className="py-1.5 text-left text-[#2563EB] font-semibold"
                >
                  Student Login
                </button>
              )}
            </nav>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero Section — Dark Navy Authority */}
        <section className="bg-[#0B162C] text-white">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="text-xs font-medium tracking-wide text-[#DFB753]">
                  Guided Online Course Program · Mentor-Led Learning
                </p>
                <h1 className="mt-4 text-balance text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]">
                  Structured online learning with direct mentor accountability.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
                  Learn through curated concept modules, demo recordings, downloadable reference decks,
                  copyable practice prompts, graded assignments, and scheduled 1-on-1 or small-group doubt-clearing sessions.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={handlePrimaryCta}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
                  >
                    {user ? primaryCtaLabel : `Register & Enrol — ₹${fee}`}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={onNavigateStudentLogin}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-white/10 whitespace-nowrap cursor-pointer"
                    >
                      Existing Student Sign In
                    </button>
                  )}
                </div>

                <p className="mt-6 text-xs text-slate-400">
                  Verified UPI payment · Manual enrolment approval · Private student workspace
                </p>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-white/10 bg-[#122240]">
                  <img
                    src={HERO_IMG}
                    alt="LEARNHUB modern executive study workspace with laptop slides and notebooks"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060D1C]/75 via-transparent to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
                    <span className="font-medium text-white">LEARNHUB Student Workspace</span>
                    <span className="font-mono text-[#DFB753]">
                      {loading ? 'Loading curriculum...' : 'Verified Course Access'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width Key Program Metrics Strip Below Hero Split */}
            <div className="mt-12 grid grid-cols-1 gap-6 border-t border-white/10 pt-8 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-400">Course Fee</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">₹{fee}</p>
                <p className="mt-0.5 text-xs text-slate-400">One-time course fee</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Doubt Clearing</p>
                <p className="mt-1 font-display text-2xl font-semibold text-white">1-on-1 &amp; 3–5</p>
                <p className="mt-0.5 text-xs text-slate-400">Fixed slots &amp; flexible requests</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Published Content</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                  {overview?.publishedModuleCount ?? 0} Modules
                </p>
                <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                  {overview?.publishedLessonCount ?? 0} published lessons live
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Course Details & Learning Architecture */}
        <section id="course-details" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#A87C1E]">Course Details</p>
            <h2 className="mt-2 text-balance text-3xl font-bold tracking-tight text-[#0B162C] sm:text-4xl">
              Everything required to master concepts and apply them in practice.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Every approved student receives a dedicated personal workspace containing structured lessons,
              verified downloadable files, practice prompts ready to copy, and direct progress tracking.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Editorial numbered capabilities */}
            <div className="divide-y divide-slate-200 border-y border-slate-200 lg:col-span-7">
              <div className="py-6">
                <h3 className="text-lg font-semibold text-[#0B162C]">01. Concept Learning &amp; Demo Recordings</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Study clear written concept breakdowns paired with instructor-uploaded MP4 demo recordings streamed securely inside your student portal.
                </p>
              </div>
              <div className="py-6">
                <h3 className="text-lg font-semibold text-[#0B162C]">02. Downloadable PDFs, Presentations &amp; Documents</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Preview or download course PDFs, PPT/PPTX slide decks, DOC/DOCX worksheets, and reference diagrams attached directly to each lesson.
                </p>
              </div>
              <div className="py-6">
                <h3 className="text-lg font-semibold text-[#0B162C]">03. Copyable Practice Prompts &amp; Assignments</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Copy curated practice prompts in one click, submit written or file-based lesson assignments, and receive instructor feedback with tracked completion progress.
                </p>
              </div>
              <div className="py-6">
                <h3 className="text-lg font-semibold text-[#0B162C]">04. Protected Course Access</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Course files, recordings, and doubt-session schedules stay locked on the server until your ₹500 UPI transaction is manually verified by the administrator.
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
              <img
                src={MATERIALS_IMG}
                alt="Organized navy workbook, architectural notes, and laptop on alabaster desk"
                referrerPolicy="no-referrer"
                className="h-64 w-full object-cover lg:h-72"
              />
              <div className="p-6">
                <h3 className="text-base font-semibold text-[#0B162C]">Supported Study Formats</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Instructors publish lessons directly through the LEARNHUB Studio with native support for PDF notes,
                  PowerPoint decks, Word handouts, high-resolution diagrams, and MP4 walkthrough videos.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-500">
                  <span>PDF</span>
                  <span aria-hidden="true">·</span>
                  <span>PPT / PPTX</span>
                  <span aria-hidden="true">·</span>
                  <span>DOC / DOCX</span>
                  <span aria-hidden="true">·</span>
                  <span>MP4 Video</span>
                  <span aria-hidden="true">·</span>
                  <span>Images</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Live Published Curriculum Outline */}
        <section id="curriculum" className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#A87C1E]">Course Syllabus</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0B162C]">
                  Published Modules &amp; Lessons
                </h2>
              </div>
              <p className="text-sm text-slate-500 tabular-nums">
                {overview?.publishedModuleCount ?? 0} published modules · {overview?.publishedLessonCount ?? 0} lessons
              </p>
            </div>

            {overview && overview.curriculum.length > 0 ? (
              <div className="mt-10 divide-y divide-slate-200 border-y border-slate-200">
                {overview.curriculum.map((mod, idx) => (
                  <div key={mod.id} className="py-6">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
                      <h3 className="text-lg font-semibold text-[#0B162C]">
                        <span className="mr-2 font-mono text-sm text-[#A87C1E]">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        {mod.title}
                      </h3>
                      <span className="text-xs font-mono text-slate-500 tabular-nums">
                        {mod.lessons.length} {mod.lessons.length === 1 ? 'lesson' : 'lessons'}
                      </span>
                    </div>
                    {mod.description && (
                      <p className="mt-1.5 max-w-3xl text-sm text-slate-600">{mod.description}</p>
                    )}
                    {mod.lessons.length > 0 && (
                      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {mod.lessons.map((lesson, lIdx) => (
                          <li
                            key={lesson.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-[#F8FAFC] px-4 py-2.5 text-sm"
                          >
                            <span className="flex items-center gap-2.5 text-slate-800 min-w-0">
                              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                              <span className="truncate">
                                {lIdx + 1}. {lesson.title}
                              </span>
                            </span>
                            <span className="text-xs text-slate-500 tabular-nums shrink-0">
                              {lesson.material_count} {lesson.material_count === 1 ? 'file' : 'files'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-8 rounded-xl border border-slate-200 bg-[#F8FAFC] p-8">
                <div className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0B162C] text-[#DFB753]">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0B162C]">
                      Curriculum modules are being prepared by the instructor
                    </h3>
                    <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
                      Modules, lesson notes, demo videos, downloadable decks, and practice prompts appear here automatically as soon as the course administrator publishes them from the private Admin Studio.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Section 4: Doubt-Clearing Sessions */}
        <section id="doubt-sessions" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-6">
              <img
                src={MENTOR_IMG}
                alt="Small group doubt-clearing session with mentor guiding learners around table"
                referrerPolicy="no-referrer"
                className="h-full min-h-[280px] w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-[#A87C1E]">Live Guidance</p>
              <h2 className="mt-2 text-balance text-3xl font-bold tracking-tight text-[#0B162C]">
                Doubt-clearing sessions built around your schedule.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                Approved students can book live doubt-clearing sessions directly from the portal with built-in conflict checks that prevent double booking.
              </p>

              <dl className="mt-8 space-y-5 border-t border-slate-200 pt-6">
                <div className="flex items-start gap-3">
                  <Users className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-semibold text-[#0B162C]">Individual 1-on-1 &amp; Small Group (3–5 Students)</dt>
                    <dd className="mt-1 text-sm text-slate-600">
                      Reserve a private 1-on-1 review or join a focused 3–5 student group slot for peer discussion.
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Calendar className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-semibold text-[#0B162C]">Fixed Time Slots &amp; Flexible Requests</dt>
                    <dd className="mt-1 text-sm text-slate-600">
                      Pick from open instructor time slots for instant confirmation or propose a flexible window when you need targeted help.
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-semibold text-[#0B162C]">Calendar Invites &amp; Google Meet Links</dt>
                    <dd className="mt-1 text-sm text-slate-600">
                      Every confirmed session includes a downloadable .ics invite, Google Calendar link, and meeting URL once scheduled.
                    </dd>
                  </div>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* Section 5: Course Fee & Enrolment Process */}
        <section id="enrolment" className="bg-[#0B162C] text-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold tracking-wide text-[#DFB753]">Transparent Enrolment</p>
                <h2 className="mt-2 text-balance text-3xl font-bold tracking-tight text-white">
                  ₹{fee} complete course access. Verified UPI enrolment.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-slate-300">
                  Register your student account, complete the ₹{fee} UPI transfer, and receive full access to published lessons, recordings, and doubt-clearing sessions once manually verified.
                </p>

                <div className="mt-8 rounded-xl border border-white/15 bg-[#122240] p-6">
                  <div className="flex items-baseline justify-between border-b border-white/10 pb-4">
                    <span className="text-sm text-slate-300">Course Enrolment Fee</span>
                    <span className="font-mono text-3xl font-bold text-white tabular-nums">₹{fee}</span>
                  </div>

                  <ul className="mt-6 space-y-2.5 text-sm text-slate-200">
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 shrink-0 text-[#DFB753]" aria-hidden="true" />
                      <span>All published course modules &amp; concept notes</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 shrink-0 text-[#DFB753]" aria-hidden="true" />
                      <span>Demo video recordings &amp; downloadable PDFs/PPTs</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 shrink-0 text-[#DFB753]" aria-hidden="true" />
                      <span>Copyable practice prompts &amp; assignment reviews</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 shrink-0 text-[#DFB753]" aria-hidden="true" />
                      <span>Individual &amp; 3–5 student group doubt sessions</span>
                    </li>
                  </ul>

                  <button
                    type="button"
                    onClick={handlePrimaryCta}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    {user ? primaryCtaLabel : 'Create Student Account'}
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-center lg:col-span-7 lg:pl-8">
                <h3 className="text-lg font-semibold text-white">How Verified UPI Enrolment Works</h3>
                <ol className="mt-6 space-y-6 border-l border-white/15 pl-6">
                  <li>
                    <p className="font-mono text-xs text-[#DFB753]">Step 01</p>
                    <p className="mt-1 text-base font-semibold text-white">Register your personal student account</p>
                    <p className="mt-1 text-sm text-slate-300">
                      Sign up with your name, email address, and password to open your personal LEARNHUB enrolment dashboard.
                    </p>
                  </li>
                  <li>
                    <p className="font-mono text-xs text-[#DFB753]">Step 02</p>
                    <p className="mt-1 text-base font-semibold text-white">Scan the official UPI QR code and pay ₹{fee}</p>
                    <p className="mt-1 text-sm text-slate-300">
                      Inside your dashboard, scan the instructor&apos;s uploaded UPI QR code using any UPI app and complete the ₹{fee} payment.
                    </p>
                  </li>
                  <li>
                    <p className="font-mono text-xs text-[#DFB753]">Step 03</p>
                    <p className="mt-1 text-base font-semibold text-white">Submit your UTR number &amp; payment screenshot</p>
                    <p className="mt-1 text-sm text-slate-300">
                      Enter your unique UTR / transaction reference number and upload your payment screenshot. Duplicate UTR numbers are automatically rejected.
                    </p>
                  </li>
                  <li>
                    <p className="font-mono text-xs text-[#DFB753]">Step 04</p>
                    <p className="mt-1 text-base font-semibold text-white">Manual verification unlocks full course access</p>
                    <p className="mt-1 text-sm text-slate-300">
                      Once the administrator verifies your transaction against their bank statement, your portal unlocks all published lessons and session bookings.
                    </p>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p className="font-display text-sm font-bold tracking-tight text-[#0B162C]">LEARNHUB</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Online Course Management Platform
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-500">
            <a href="#course-details" className="hover:text-[#0B162C]">
              Course Details
            </a>
            <a href="#enrolment" className="hover:text-[#0B162C]">
              Fee &amp; Enrolment
            </a>
            <button
              type="button"
              onClick={onNavigateStudentLogin}
              className="hover:text-[#0B162C] cursor-pointer"
            >
              Student Login
            </button>
            <button
              type="button"
              onClick={onNavigateAdminLogin}
              className="text-slate-400 hover:text-[#0B162C] cursor-pointer"
            >
              Admin Access
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
