import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Send,
} from 'lucide-react';
import { apiRequest, getProtectedFileUrls } from '../../lib/api';
import { formatFileSize } from '../../lib/domain';
import type { CourseMaterial, StudentLesson, StudentModule } from '../../types/api';
import { FilePreviewModal } from '../FilePreviewModal';

interface StudentLessonWorkspaceProps {
  modules: StudentModule[];
  onReload: () => Promise<void>;
}

export function StudentLessonWorkspace({ modules, onReload }: StudentLessonWorkspaceProps) {
  const allLessons = modules.flatMap((m) => m.lessons);
  const [selectedLessonId, setSelectedLessonId] = useState<string>(allLessons[0]?.id ?? '');
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<CourseMaterial | null>(null);
  const [assignmentText, setAssignmentText] = useState('');
  const [assignmentFile, setAssignmentFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedLessonId && allLessons[0]) {
      setSelectedLessonId(allLessons[0].id);
    }
  }, [allLessons, selectedLessonId]);

  const activeLesson: StudentLesson | null = allLessons.find((l) => l.id === selectedLessonId) ?? allLessons[0] ?? null;

  useEffect(() => {
    setAssignmentText(activeLesson?.assignment?.submission_text ?? '');
    setAssignmentFile(null);
    setStatusMessage(null);
    setError(null);
  }, [activeLesson?.id]);

  const handleToggleComplete = async () => {
    if (!activeLesson) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest('/api/student/progress', {
        method: 'POST',
        body: JSON.stringify({ lessonId: activeLesson.id, completed: !activeLesson.completed }),
      });
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update progress.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPrompt = async (id: string, promptText: string) => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedPromptId(id);
      setTimeout(() => setCopiedPromptId((cur) => (cur === id ? null : cur)), 2000);
    } catch {
      setError('Clipboard copy was blocked by your browser. You can still select and copy the text manually.');
    }
  };

  const handleDirectDownload = async (material: CourseMaterial) => {
    setError(null);
    try {
      const urls = await getProtectedFileUrls(material.id);
      const a = document.createElement('a');
      a.href = urls.downloadUrl;
      a.download = material.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleSubmitAssignment = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeLesson) return;
    setError(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('lessonId', activeLesson.id);
      formData.append('submissionText', assignmentText);
      if (assignmentFile) {
        formData.append('file', assignmentFile);
      }
      await apiRequest('/api/student/assignments', {
        method: 'POST',
        body: formData,
      });
      setAssignmentFile(null);
      setFileInputKey((k) => k + 1);
      setStatusMessage('Assignment submitted for instructor review.');
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit assignment.');
    } finally {
      setBusy(false);
    }
  };

  if (modules.length === 0 || allLessons.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <h2 className="text-lg font-bold text-[#0B162C]">Your Enrolment Is Approved</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
          Your course access is unlocked. Published modules, demo recordings, PDFs, presentations, and practice prompts will appear here as soon as the instructor publishes them.
        </p>
      </div>
    );
  }

  const demoVideos = activeLesson?.materials.filter((m) => m.category === 'demo_video') ?? [];
  const otherMaterials = activeLesson?.materials.filter((m) => m.category !== 'demo_video') ?? [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Module & Lesson Navigator */}
      <div className="space-y-4 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
        {modules.map((mod, mIdx) => (
          <div key={mod.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
              <p className="text-xs font-mono text-[#A87C1E]">Module {String(mIdx + 1).padStart(2, '0')}</p>
              <h3 className="text-sm font-bold text-[#0B162C]">{mod.title}</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {mod.lessons.map((lesson, lIdx) => {
                const isSelected = activeLesson?.id === lesson.id;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setSelectedLessonId(lesson.id)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#2563EB]/10 text-[#0B162C]' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {lesson.completed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {lIdx + 1}. {lesson.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {lesson.materials.length} files · {lesson.practicePrompts.length} prompts
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Main Lesson Content Stage */}
      {activeLesson && (
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-bold text-[#0B162C]">{activeLesson.title}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {activeLesson.completed ? 'Completed' : 'In progress'}
                  {' · '}
                  <span className="tabular-nums">{activeLesson.materials.length} study materials</span>
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleToggleComplete}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeLesson.completed
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'border border-slate-300 bg-white text-[#0B162C] hover:bg-slate-50'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {activeLesson.completed ? 'Lesson Completed' : 'Mark as Complete'}
              </button>
            </div>

            {error && (
              <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Concept Learning */}
            <div className="mt-6">
              <h3 className="text-sm font-bold text-[#0B162C]">Concept Learning</h3>
              {activeLesson.conceptNotes ? (
                <div className="mt-2.5 max-w-none whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {activeLesson.conceptNotes}
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-500">No written concept notes added for this lesson yet.</p>
              )}
            </div>

            {/* Demo Recordings */}
            {demoVideos.length > 0 && (
              <div className="mt-8 border-t border-slate-200 pt-6">
                <h3 className="text-sm font-bold text-[#0B162C]">Demo Recordings</h3>
                <div className="mt-3 space-y-2.5">
                  {demoVideos.map((video) => (
                    <div
                      key={video.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#0B162C] px-4 py-3.5 text-white"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Film className="h-5 w-5 shrink-0 text-[#DFB753]" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{video.originalName}</p>
                          <p className="text-xs text-slate-300 tabular-nums">{formatFileSize(video.sizeBytes)}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewFile(video)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Watch Recording
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Downloadable PDFs, Presentations, Docs & Images */}
            {otherMaterials.length > 0 && (
              <div className="mt-8 border-t border-slate-200 pt-6">
                <h3 className="text-sm font-bold text-[#0B162C]">Downloadable PDFs, Presentations &amp; Files</h3>
                <ul className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200">
                  {otherMaterials.map((mat) => (
                    <li key={mat.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="flex min-w-0 items-center gap-3">
                        {mat.category === 'image' ? (
                          <ImageIcon className="h-4 w-4 shrink-0 text-[#A87C1E]" aria-hidden="true" />
                        ) : (
                          <FileText className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#0B162C]">{mat.originalName}</p>
                          <p className="text-xs text-slate-500 tabular-nums">{formatFileSize(mat.sizeBytes)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(mat)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDirectDownload(mat)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#0B162C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#122240] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Copyable Practice Prompts */}
            {activeLesson.practicePrompts.length > 0 && (
              <div className="mt-8 border-t border-slate-200 pt-6">
                <h3 className="text-sm font-bold text-[#0B162C]">Copyable Practice Prompts</h3>
                <div className="mt-3 space-y-3">
                  {activeLesson.practicePrompts.map((p) => (
                    <div key={p.id} className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-bold text-[#0B162C]">{p.title}</p>
                        <button
                          type="button"
                          onClick={() => handleCopyPrompt(p.id, p.prompt)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B162C] hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                        >
                          {copiedPromptId === p.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copy Prompt
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="mt-2.5 whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800">
                        {p.prompt}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Assignment Submission Box */}
          <form onSubmit={handleSubmitAssignment} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0B162C]">Lesson Assignment Submission</h3>
                {activeLesson.assignmentPrompt ? (
                  <p className="mt-1 text-sm text-slate-600">{activeLesson.assignmentPrompt}</p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">Submit your practice response or upload a completed file for review.</p>
                )}
              </div>
              {activeLesson.assignment && (
                <span
                  className={`text-xs font-semibold ${
                    activeLesson.assignment.status === 'reviewed' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {activeLesson.assignment.status === 'reviewed' ? 'Reviewed' : 'Submitted'}
                </span>
              )}
            </div>

            {statusMessage && (
              <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
                {statusMessage}
              </div>
            )}

            {activeLesson.assignment?.instructor_feedback && (
              <div className="rounded-lg border border-[#C99A2E]/35 bg-[#FAF3E0] p-4 text-sm text-[#0B162C]">
                <p className="text-xs font-bold text-[#A87C1E]">Instructor Feedback</p>
                <p className="mt-1">{activeLesson.assignment.instructor_feedback}</p>
              </div>
            )}

            <div>
              <label htmlFor="assignment-response" className="block text-xs font-semibold text-slate-700">
                Your Written Response / Notes
              </label>
              <textarea
                id="assignment-response"
                rows={4}
                value={assignmentText}
                onChange={(e) => setAssignmentText(e.target.value)}
                placeholder="Write your assignment answer, reflections, or link to your work..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B162C]"
              />
            </div>

            <div>
              <label htmlFor="assignment-file" className="block text-xs font-semibold text-slate-700">
                Attach File (optional — PDF, DOC/DOCX, PPT/PPTX, Image, or Video)
              </label>
              <input
                key={fileInputKey}
                id="assignment-file"
                type="file"
                accept=".pdf,.ppt,.pptx,.doc,.docx,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov"
                onChange={(e) => setAssignmentFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[#0B162C] file:px-3 py-1.5 file:text-xs file:font-semibold file:text-white"
              />
              {activeLesson.assignment?.file_name && (
                <p className="mt-1 text-xs text-slate-500">
                  Previously uploaded: <span className="font-medium text-[#0B162C]">{activeLesson.assignment.file_name}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B162C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#122240] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {activeLesson.assignment ? 'Update Assignment Submission' : 'Submit Assignment'}
            </button>
          </form>
        </div>
      )}

      {previewFile && (
        <FilePreviewModal
          fileId={previewFile.id}
          fileName={previewFile.originalName}
          mimeType={previewFile.mimeType}
          sizeBytes={previewFile.sizeBytes}
          onClose={() => setPreviewFile(null)}
        />
      )}
    </div>
  );
}
