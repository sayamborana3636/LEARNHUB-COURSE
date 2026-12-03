import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  CreditCard,
  Download,
  Home,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, downloadAdminCsvReport } from '../../lib/api';
import type {
  AdminBooking,
  AdminModule,
  AdminOverviewResponse,
  AdminPaymentSettings as PaymentSettingsDto,
  AdminSlot,
  AdminStudentRecord,
  AuthUser,
} from '../../types/api';
import { AdminBookingsPanel } from './AdminBookingsPanel';
import { AdminCourseStudio } from './AdminCourseStudio';
import { AdminPaymentSettings } from './AdminPaymentSettings';
import { AdminStudentsPayments } from './AdminStudentsPayments';

type AdminTab = 'overview' | 'students' | 'content' | 'payments' | 'bookings';

interface AdminDashboardProps {
  user: AuthUser;
  onLogout: () => void;
  onViewPublicSite: () => void;
}

export function AdminDashboard({ user, onLogout, onViewPublicSite }: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [students, setStudents] = useState<AdminStudentRecord[]>([]);
  const [modules, setModules] = useState<AdminModule[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettingsDto | null>(null);
  const [slots, setSlots] = useState<AdminSlot[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);

  const loadAllAdminData = useCallback(async () => {
    setError(null);
    try {
      const [ov, st, md, ps, bk] = await Promise.all([
        apiRequest<AdminOverviewResponse>('/api/admin/overview'),
        apiRequest<{ students: AdminStudentRecord[] }>('/api/admin/students'),
        apiRequest<{ modules: AdminModule[] }>('/api/admin/modules'),
        apiRequest<PaymentSettingsDto>('/api/admin/payment-settings'),
        apiRequest<{ slots: AdminSlot[]; bookings: AdminBooking[] }>('/api/admin/bookings'),
      ]);
      setOverview(ov);
      setStudents(st.students);
      setModules(md.modules);
      setPaymentSettings(ps);
      setSlots(bk.slots);
      setBookings(bk.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3; count?: number }> = [
    { id: 'overview', label: 'Overview & Analytics', icon: BarChart3 },
    { id: 'students', label: 'Students & Payments', icon: Users, count: overview?.metrics.pendingPayments || undefined },
    { id: 'content', label: 'Course Studio', icon: BookOpen },
    { id: 'payments', label: 'UPI Payment Settings', icon: CreditCard },
    { id: 'bookings', label: 'Doubt Sessions', icon: Calendar, count: overview?.metrics.pendingFlexRequests || undefined },
  ];

  const metrics = overview?.metrics;

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0B162C]">
      {/* Dark Navy Sidebar */}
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
            aria-label="Close admin sidebar"
            className="text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-white/10 px-6 py-4">
          <p className="text-xs font-semibold text-[#DFB753]">Private Admin Panel</p>
          <p className="mt-0.5 truncate text-xs text-slate-300 font-mono">{user.email}</p>
        </div>

        <nav aria-label="Admin sections" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {item.count ? (
                  <span className="font-mono text-xs text-[#DFB753] tabular-nums">{item.count}</span>
                ) : null}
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
            Public Website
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

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin navigation"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-[#0B162C] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-sm font-semibold text-slate-600">
              Admin Panel <span aria-hidden="true">/</span>{' '}
              <span className="text-[#0B162C]">{navItems.find((n) => n.id === tab)?.label}</span>
            </h1>
          </div>

          <button
            type="button"
            onClick={() => downloadAdminCsvReport().catch(() => setError('Unable to export CSV report.'))}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B162C] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV Report
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {error && (
            <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading administrator workspace...</div>
          ) : (
            <>
              {tab === 'overview' && metrics && (
                <div className="space-y-8">
                  <div className="border-b border-slate-200 pb-5">
                    <h2 className="text-xl font-bold text-[#0B162C]">Course Overview &amp; Reports</h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Real-time student enrolments, verified revenue, student completion rates, and setup checklist.
                    </p>
                  </div>

                  {/* Setup Alert if UPI QR not uploaded */}
                  {!metrics.upiQrConfigured && (
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#C99A2E]/40 bg-[#FAF3E0] p-5 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-sm font-bold text-[#0B162C]">Action Required: Upload Your UPI QR Code</p>
                        <p className="mt-0.5 text-xs text-slate-700">
                          Students cannot submit ₹500 payments until you upload your real UPI QR image in Payment Settings.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('payments')}
                        className="rounded-lg bg-[#0B162C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#122240] whitespace-nowrap cursor-pointer"
                      >
                        Upload UPI QR
                      </button>
                    </div>
                  )}

                  {/* KPI Grid */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Approved Students</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B162C] tabular-nums">
                        {metrics.approvedStudents}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {metrics.totalStudents} registered accounts
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Verified Revenue</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B162C] tabular-nums">
                        ₹{metrics.totalRevenue.toLocaleString('en-IN')}
                      </p>
                      <p className="mt-1 text-xs text-amber-700 tabular-nums">
                        {metrics.pendingPayments} pending verification
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Published Curriculum</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B162C] tabular-nums">
                        {metrics.publishedLessons} Lessons
                      </p>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {metrics.publishedModules} of {metrics.totalModules} modules live
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Average Progress</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B162C] tabular-nums">
                        {metrics.averageProgress}%
                      </p>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {metrics.activeBookings} active doubt bookings
                      </p>
                    </div>
                  </div>

                  {/* Module Analytics Table */}
                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <h3 className="text-base font-bold text-[#0B162C]">Module Progress Breakdown</h3>
                    {overview && overview.moduleBreakdown.length > 0 ? (
                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2.5 font-semibold">Module</th>
                              <th className="py-2.5 font-semibold">Status</th>
                              <th className="py-2.5 text-right font-semibold">Lessons</th>
                              <th className="py-2.5 text-right font-semibold">Completions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {overview.moduleBreakdown.map((row) => (
                              <tr key={row.id}>
                                <td className="py-3 font-medium text-[#0B162C]">{row.title}</td>
                                <td className="py-3 text-xs">
                                  <span className={row.status === 'published' ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                                    {row.status === 'published' ? 'Published' : 'Draft'}
                                  </span>
                                </td>
                                <td className="py-3 text-right font-mono tabular-nums text-slate-700">{row.lesson_count}</td>
                                <td className="py-3 text-right font-mono tabular-nums text-slate-700">{row.completions}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-lg bg-slate-50 p-4 sm:flex-row sm:items-center">
                        <p className="text-sm text-slate-600">No modules created yet. Start building your curriculum in Course Studio.</p>
                        <button
                          type="button"
                          onClick={() => setTab('content')}
                          className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
                        >
                          Open Course Studio
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'students' && (
                <AdminStudentsPayments
                  students={students}
                  approvedCount={metrics?.approvedStudents ?? 0}
                  onReload={loadAllAdminData}
                />
              )}

              {tab === 'content' && <AdminCourseStudio modules={modules} onReload={loadAllAdminData} />}

              {tab === 'payments' && <AdminPaymentSettings settings={paymentSettings} onReload={loadAllAdminData} />}

              {tab === 'bookings' && <AdminBookingsPanel slots={slots} bookings={bookings} onReload={loadAllAdminData} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
