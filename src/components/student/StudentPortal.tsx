import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Calendar, Home, LayoutDashboard, LogOut, Menu, RefreshCw, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type {
  AuthUser,
  StudentAvailableSlot,
  StudentBookingItem,
  StudentDashboardResponse,
  StudentModule,
} from '../../types/api';
import { StudentBookingsPanel } from './StudentBookingsPanel';
import { StudentLessonWorkspace } from './StudentLessonWorkspace';
import { StudentPaymentGate } from './StudentPaymentGate';

type StudentTab = 'dashboard' | 'courses' | 'bookings';

interface StudentPortalProps {
  user: AuthUser;
  onLogout: () => void;
  onViewPublicSite: () => void;
}

export function StudentPortal({ user, onLogout, onViewPublicSite }: StudentPortalProps) {
  const [tab, setTab] = useState<StudentTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<StudentDashboardResponse | null>(null);
  const [modules, setModules] = useState<StudentModule[]>([]);
  const [availableSlots, setAvailableSlots] = useState<StudentAvailableSlot[]>([]);
  const [myBookings, setMyBookings] = useState<StudentBookingItem[]>([]);

  const loadPortalData = useCallback(async () => {
    setError(null);
    try {
      const dash = await apiRequest<StudentDashboardResponse>('/api/student/dashboard');
      setDashboard(dash);

      if (dash.paymentStatus === 'approved') {
        const [courseRes, bookingRes] = await Promise.all([
          apiRequest<{ modules: StudentModule[] }>('/api/student/courses'),
          apiRequest<{ availableSlots: StudentAvailableSlot[]; myBookings: StudentBookingItem[] }>(
            '/api/student/bookings'
          ),
        ]);
        setModules(courseRes.modules);
        setAvailableSlots(bookingRes.availableSlots);
        setMyBookings(bookingRes.myBookings);
      } else {
        setModules([]);
        setAvailableSlots([]);
        setMyBookings([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  const isApproved = dashboard?.paymentStatus === 'approved';

  const navItems: Array<{ id: StudentTab; label: string; icon: typeof LayoutDashboard; locked?: boolean }> = [
    { id: 'dashboard', label: 'My Dashboard', icon: LayoutDashboard },
    { id: 'courses', label: 'Course Modules', icon: BookOpen, locked: !isApproved },
    { id: 'bookings', label: 'Doubt Sessions', icon: Calendar, locked: !isApproved },
  ];

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0B162C]">
      {/* Student Sidebar — Zero Admin Controls */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-[#0B162C] text-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-6">
          <span className="font-display text-base font-extrabold tracking-tight text-white">LEARNHUB</span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close student navigation"
            className="text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-white/10 px-6 py-4">
          <p className="text-xs font-semibold text-[#DFB753]">Student Portal</p>
          <p className="mt-0.5 truncate text-sm font-medium text-white">{user.fullName}</p>
          <p className="truncate text-xs text-slate-400">{user.email}</p>
        </div>

        <nav aria-label="Student portal navigation" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.locked}
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : item.locked
                    ? 'cursor-not-allowed text-slate-500'
                    : 'cursor-pointer text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {item.locked && <span className="text-[11px] text-slate-500">Locked</span>}
              </button>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onViewPublicSite}
            className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2 text-sm text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Course Overview
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2 text-sm text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open student navigation"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-[#0B162C] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-sm font-semibold text-slate-600">
              Student Portal <span aria-hidden="true">/</span>{' '}
              <span className="text-[#0B162C]">{navItems.find((n) => n.id === tab)?.label}</span>
            </h1>
          </div>

          <button
            type="button"
            onClick={() => loadPortalData()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B162C] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh Status
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {error && (
            <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading || !dashboard ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading your personal portal...</div>
          ) : !isApproved ? (
            <StudentPaymentGate dashboard={dashboard} onSubmitted={loadPortalData} />
          ) : (
            <>
              {tab === 'dashboard' && dashboard.progress && (
                <div className="space-y-8">
                  <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
                    <div>
                      <p className="text-xs font-semibold text-emerald-700">Enrolment Verified &amp; Active</p>
                      <h2 className="mt-1 text-2xl font-bold text-[#0B162C]">
                        Welcome back, {dashboard.student.fullName}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('courses')}
                      className="rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
                    >
                      Continue Learning
                    </button>
                  </div>

                  {/* Personal Progress Cards */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Overall Course Progress</p>
                      <p className="mt-2 font-mono text-3xl font-bold text-[#0B162C] tabular-nums">
                        {dashboard.progress.percent}%
                      </p>
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full bg-[#2563EB] transition-all"
                          style={{ width: `${dashboard.progress.percent}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-slate-500 tabular-nums">
                        {dashboard.progress.completedLessons} of {dashboard.progress.totalLessons} lessons completed
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Assignments Submitted</p>
                      <p className="mt-2 font-mono text-3xl font-bold text-[#0B162C] tabular-nums">
                        {dashboard.progress.submittedAssignments}
                      </p>
                      <p className="mt-2 text-xs text-slate-500">Tracked per lesson with instructor notes</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Active Doubt Sessions</p>
                      <p className="mt-2 font-mono text-3xl font-bold text-[#0B162C] tabular-nums">
                        {dashboard.progress.activeBookings}
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('bookings')}
                        className="mt-2 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Schedule or view sessions
                      </button>
                    </div>
                  </div>

                  {/* Quick Module Summary */}
                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#0B162C]">Published Course Modules</h3>
                      <button
                        type="button"
                        onClick={() => setTab('courses')}
                        className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Open All Lessons
                      </button>
                    </div>
                    {modules.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">
                        Published modules will appear here as soon as the instructor publishes them.
                      </p>
                    ) : (
                      <div className="mt-4 divide-y divide-slate-200">
                        {modules.map((mod, idx) => {
                          const done = mod.lessons.filter((l) => l.completed).length;
                          return (
                            <div key={mod.id} className="flex items-center justify-between gap-4 py-3.5">
                              <div>
                                <p className="text-sm font-semibold text-[#0B162C]">
                                  <span className="mr-2 font-mono text-xs text-[#A87C1E]">
                                    {String(idx + 1).padStart(2, '0')}.
                                  </span>
                                  {mod.title}
                                </p>
                                {mod.description && <p className="mt-0.5 text-xs text-slate-500">{mod.description}</p>}
                              </div>
                              <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums shrink-0">
                                {done}/{mod.lessons.length} done
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'courses' && <StudentLessonWorkspace modules={modules} onReload={loadPortalData} />}

              {tab === 'bookings' && (
                <StudentBookingsPanel
                  availableSlots={availableSlots}
                  myBookings={myBookings}
                  onReload={loadPortalData}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
