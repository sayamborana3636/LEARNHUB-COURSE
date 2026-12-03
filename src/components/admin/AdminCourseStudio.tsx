import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatFileSize, type PracticePrompt, type PublishStatus } from '../../lib/domain';
import type { AdminLesson, AdminModule, CourseMaterial } from '../../types/api';
import { FilePreviewModal } from '../FilePreviewModal';

interface AdminCourseStudioProps {
  modules: AdminModule[];
  onReload: () => Promise<void>;
}

export function AdminCourseStudio({ modules, onReload }: AdminCourseStudioProps) {
  const [selectedModuleId, setSelectedModuleId] = useState<string>(modules[0]?.id ?? '');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // New module form
  const [showNewModule, setShowNewModule] = useState(false);
  const [newModTitle, setNewModTitle] = useState('');
  const [newModDesc, setNewModDesc] = useState('');

  // Lesson editor state
  const [lessonTitle, setLessonTitle] = useState('');
  const [conceptNotes, setConceptNotes] = useState('');
  const [assignmentPrompt, setAssignmentPrompt] = useState('');
  const [lessonStatus, setLessonStatus] = useState<PublishStatus>('draft');
  const [prompts, setPrompts] = useState<PracticePrompt[]>([]);
  const [creatingLesson, setCreatingLesson] = useState(false);

  // File upload state
  const [uploadCategory, setUploadCategory] = useState<CourseMaterial['category']>('pdf_notes');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadInputKey, setUploadInputKey] = useState(0);
  const [previewFile, setPreviewFile] = useState<CourseMaterial | null>(null);

  const activeModule = modules.find((m) => m.id === selectedModuleId) ?? modules[0] ?? null;
  const activeLesson: AdminLesson | null =
    !creatingLesson && activeModule
      ? activeModule.lessons.find((l) => l.id === selectedLessonId) ?? null
      : null;

  const openLessonEditor = (lesson: AdminLesson) => {
    setCreatingLesson(false);
    setSelectedModuleId(lesson.moduleId);
    setSelectedLessonId(lesson.id);
    setLessonTitle(lesson.title);
    setConceptNotes(lesson.conceptNotes);
    setAssignmentPrompt(lesson.assignmentPrompt);
    setLessonStatus(lesson.status);
    setPrompts(lesson.practicePrompts.length ? lesson.practicePrompts : []);
    setError(null);
    setMessage(null);
  };

  const startNewLesson = (moduleId: string) => {
    setSelectedModuleId(moduleId);
    setSelectedLessonId('');
    setCreatingLesson(true);
    setLessonTitle('');
    setConceptNotes('');
    setAssignmentPrompt('');
    setLessonStatus('draft');
    setPrompts([]);
    setError(null);
    setMessage(null);
  };

  const handleCreateModule = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const created = await apiRequest<{ id: string }>('/api/admin/modules', {
        method: 'POST',
        body: JSON.stringify({ title: newModTitle, description: newModDesc, status: 'draft' }),
      });
      setNewModTitle('');
      setNewModDesc('');
      setShowNewModule(false);
      await onReload();
      setSelectedModuleId(created.id);
      setMessage('Module created as draft.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create module.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleModuleStatus = async (mod: AdminModule) => {
    setError(null);
    setBusy(true);
    try {
      const nextStatus: PublishStatus = mod.status === 'published' ? 'draft' : 'published';
      await apiRequest(`/api/admin/modules/${encodeURIComponent(mod.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      await onReload();
      setMessage(`Module "${mod.title}" is now ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update module.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteModule = async (mod: AdminModule) => {
    setError(null);
    setBusy(true);
    try {
      await apiRequest(`/api/admin/modules/${encodeURIComponent(mod.id)}`, { method: 'DELETE' });
      if (selectedModuleId === mod.id) {
        setSelectedModuleId('');
        setSelectedLessonId('');
      }
      await onReload();
      setMessage(`Deleted module "${mod.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete module.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLesson = async (statusOverride?: PublishStatus) => {
    if (!activeModule) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    const targetStatus = statusOverride ?? lessonStatus;
    try {
      if (creatingLesson) {
        const created = await apiRequest<{ id: string }>('/api/admin/lessons', {
          method: 'POST',
          body: JSON.stringify({
            moduleId: activeModule.id,
            title: lessonTitle,
            conceptNotes,
            practicePrompts: prompts,
            assignmentPrompt,
            status: targetStatus,
          }),
        });
        setCreatingLesson(false);
        setSelectedLessonId(created.id);
        setLessonStatus(targetStatus);
        await onReload();
        setMessage(`Lesson created and saved as ${targetStatus}. You can now attach PDF, video, slides, or documents.`);
      } else if (activeLesson) {
        await apiRequest(`/api/admin/lessons/${encodeURIComponent(activeLesson.id)}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: lessonTitle,
            conceptNotes,
            practicePrompts: prompts,
            assignmentPrompt,
            status: targetStatus,
          }),
        });
        setLessonStatus(targetStatus);
        await onReload();
        setMessage(`Lesson saved (${targetStatus}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save lesson.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLesson = async (lesson: AdminLesson) => {
    setError(null);
    setBusy(true);
    try {
      await apiRequest(`/api/admin/lessons/${encodeURIComponent(lesson.id)}`, { method: 'DELETE' });
      if (selectedLessonId === lesson.id) setSelectedLessonId('');
      await onReload();
      setMessage(`Deleted lesson "${lesson.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete lesson.');
    } finally {
      setBusy(false);
    }
  };

  const handleReorderLesson = async (mod: AdminModule, index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= mod.lessons.length) return;
    const ids = mod.lessons.map((l) => l.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIndex, 0, moved);

    setError(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/lessons/reorder', {
        method: 'POST',
        body: JSON.stringify({ moduleId: mod.id, lessonIds: ids }),
      });
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder lessons.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadMaterial = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeLesson || !uploadFile) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('category', uploadCategory);
      await apiRequest(`/api/admin/lessons/${encodeURIComponent(activeLesson.id)}/files`, {
        method: 'POST',
        body: formData,
      });
      setUploadFile(null);
      setUploadInputKey((k) => k + 1);
      await onReload();
      setMessage(`Uploaded "${uploadFile.name}" successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFile = async (file: CourseMaterial) => {
    setError(null);
    setBusy(true);
    try {
      await apiRequest(`/api/admin/files/${encodeURIComponent(file.id)}`, { method: 'DELETE' });
      await onReload();
      setMessage(`Removed file "${file.originalName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete file.');
    } finally {
      setBusy(false);
    }
  };

  const addPromptRow = () => {
    setPrompts((prev) => [
      ...prev,
      { id: crypto.randomUUID(), title: `Practice Prompt ${prev.length + 1}`, prompt: '' },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-[#0B162C]">Course Content Studio</h2>
          <p className="mt-1 text-sm text-slate-600">
            Create modules and lessons, upload PDF, PPT/PPTX, DOC/DOCX, images, and MP4 videos, reorder lessons, save drafts, and publish.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewModule((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B162C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#122240] whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Module
        </button>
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

      {showNewModule && (
        <form onSubmit={handleCreateModule} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0B162C]">Create Course Module</h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="new-module-title" className="block text-xs font-semibold text-slate-700">
                Module Title
              </label>
              <input
                id="new-module-title"
                type="text"
                required
                value={newModTitle}
                onChange={(e) => setNewModTitle(e.target.value)}
                placeholder="Module 1: Core Foundations"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B162C]"
              />
            </div>
            <div>
              <label htmlFor="new-module-desc" className="block text-xs font-semibold text-slate-700">
                Short Summary
              </label>
              <input
                id="new-module-desc"
                type="text"
                value={newModDesc}
                onChange={(e) => setNewModDesc(e.target.value)}
                placeholder="What learners will master in this module"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B162C]"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              Create Module
            </button>
            <button
              type="button"
              onClick={() => setShowNewModule(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Modules & Lessons Tree */}
        <div className="space-y-4 lg:sticky lg:top-24 lg:col-span-5 lg:self-start">
          {modules.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-base font-semibold text-[#0B162C]">No course modules yet</p>
              <p className="mt-1.5 text-sm text-slate-600">
                Create your first module to begin organizing lessons and uploading study materials.
              </p>
              <button
                type="button"
                onClick={() => setShowNewModule(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create First Module
              </button>
            </div>
          ) : (
            modules.map((mod, mIdx) => {
              const isSelected = activeModule?.id === mod.id;
              return (
                <div
                  key={mod.id}
                  className={`rounded-xl border bg-white transition-colors ${
                    isSelected ? 'border-[#2563EB]' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
                    <button
                      type="button"
                      onClick={() => setSelectedModuleId(mod.id)}
                      className="min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-sm font-bold text-[#0B162C]">
                        <span className="mr-1.5 font-mono text-xs text-[#A87C1E]">
                          {String(mIdx + 1).padStart(2, '0')}.
                        </span>
                        {mod.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className={mod.status === 'published' ? 'font-semibold text-emerald-700' : 'text-amber-700'}>
                          {mod.status === 'published' ? 'Published' : 'Draft'}
                        </span>
                        {' · '}
                        <span className="tabular-nums">{mod.lessons.length} lessons</span>
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleStatus(mod)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        {mod.status === 'published' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteModule(mod)}
                        aria-label={`Delete module ${mod.title}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="p-3 space-y-1.5">
                    {mod.lessons.length === 0 ? (
                      <p className="px-2 py-2 text-xs text-slate-500">No lessons in this module yet.</p>
                    ) : (
                      mod.lessons.map((lesson, lIdx) => (
                        <div
                          key={lesson.id}
                          className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${
                            activeLesson?.id === lesson.id
                              ? 'bg-[#2563EB]/10 text-[#0B162C]'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openLessonEditor(lesson)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <p className="truncate font-medium">
                              {lIdx + 1}. {lesson.title}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              {lesson.status === 'published' ? 'Published' : 'Draft'} · {lesson.materials.length} files ·{' '}
                              {lesson.practicePrompts.length} prompts
                            </p>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={lIdx === 0 || busy}
                              onClick={() => handleReorderLesson(mod, lIdx, -1)}
                              aria-label={`Move ${lesson.title} up`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-500 hover:bg-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={lIdx === mod.lessons.length - 1 || busy}
                              onClick={() => handleReorderLesson(mod, lIdx, 1)}
                              aria-label={`Move ${lesson.title} down`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-500 hover:bg-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLesson(lesson)}
                              aria-label={`Delete lesson ${lesson.title}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}

                    <button
                      type="button"
                      onClick={() => startNewLesson(mod.id)}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 py-2 text-xs font-semibold text-slate-600 hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Lesson to Module
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Column: Lesson Editor & File Upload System */}
        <div className="lg:col-span-7">
          {!activeModule ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Create or select a module on the left to build lessons and upload materials.
            </div>
          ) : !creatingLesson && !activeLesson ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-base font-semibold text-[#0B162C]">Select a lesson to edit or create a new one</p>
              <p className="mt-1 text-sm text-slate-500">
                Active module: <span className="font-medium text-[#0B162C]">{activeModule.title}</span>
              </p>
              <button
                type="button"
                onClick={() => startNewLesson(activeModule.id)}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Lesson
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-base font-bold text-[#0B162C]">
                    {creatingLesson ? `New Lesson in ${activeModule.title}` : `Edit Lesson`}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Current state: <span className="font-semibold text-[#0B162C]">{lessonStatus}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !lessonTitle.trim()}
                    onClick={() => handleSaveLesson('draft')}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={busy || !lessonTitle.trim()}
                    onClick={() => handleSaveLesson('published')}
                    className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    Save &amp; Publish
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="lesson-title-input" className="block text-xs font-semibold text-slate-700">
                    Lesson Title
                  </label>
                  <input
                    id="lesson-title-input"
                    type="text"
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    placeholder="Lesson 1: Architecture Fundamentals"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B162C]"
                  />
                </div>

                <div>
                  <label htmlFor="lesson-concept-notes" className="block text-xs font-semibold text-slate-700">
                    Concept Learning Notes
                  </label>
                  <textarea
                    id="lesson-concept-notes"
                    rows={5}
                    value={conceptNotes}
                    onChange={(e) => setConceptNotes(e.target.value)}
                    placeholder="Write clear concept explanations, key takeaways, and structured study notes for students..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B162C]"
                  />
                </div>

                {/* Copyable Practice Prompts Builder */}
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold text-slate-700">Copyable Practice Prompts</h4>
                      <p className="text-xs text-slate-500">Students can copy these prompts with one click inside their portal.</p>
                    </div>
                    <button
                      type="button"
                      onClick={addPromptRow}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Prompt
                    </button>
                  </div>

                  {prompts.map((item, idx) => (
                    <div key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => {
                            const next = [...prompts];
                            next[idx] = { ...next[idx], title: e.target.value };
                            setPrompts(next);
                          }}
                          aria-label={`Prompt ${idx + 1} title`}
                          placeholder="Prompt title"
                          className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B162C]"
                        />
                        <button
                          type="button"
                          onClick={() => setPrompts((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Remove prompt ${idx + 1}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={item.prompt}
                        onChange={(e) => {
                          const next = [...prompts];
                          next[idx] = { ...next[idx], prompt: e.target.value };
                          setPrompts(next);
                        }}
                        aria-label={`Prompt ${idx + 1} content`}
                        placeholder="Enter exact copyable practice prompt text..."
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800"
                      />
                    </div>
                  ))}
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <label htmlFor="lesson-assignment-prompt" className="block text-xs font-semibold text-slate-700">
                    Assignment Instructions (optional)
                  </label>
                  <textarea
                    id="lesson-assignment-prompt"
                    rows={2}
                    value={assignmentPrompt}
                    onChange={(e) => setAssignmentPrompt(e.target.value)}
                    placeholder="Describe what students should submit for this lesson..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B162C]"
                  />
                </div>
              </div>

              {/* File Upload Section (active once lesson is created) */}
              {activeLesson ? (
                <div className="border-t border-slate-200 pt-5 space-y-4">
                  <div>
                    <h4 className="text-sm font-bold text-[#0B162C]">Attached Course Files &amp; Recordings</h4>
                    <p className="text-xs text-slate-500">
                      Upload PDF, PPT, PPTX, DOC, DOCX, PNG/JPG/WEBP images, or MP4/WEBM/MOV videos. Files are secured on the server.
                    </p>
                  </div>

                  <form
                    onSubmit={handleUploadMaterial}
                    className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-4">
                      <label htmlFor="upload-category" className="block text-xs font-semibold text-slate-700">
                        Material Type
                      </label>
                      <select
                        id="upload-category"
                        value={uploadCategory}
                        onChange={(e) => setUploadCategory(e.target.value as CourseMaterial['category'])}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-[#0B162C]"
                      >
                        <option value="demo_video">Demo Video (MP4 / WebM / MOV)</option>
                        <option value="pdf_notes">PDF Notes</option>
                        <option value="presentation">Presentation (PPT / PPTX)</option>
                        <option value="document">Document (DOC / DOCX)</option>
                        <option value="image">Diagram / Image</option>
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label htmlFor="course-material-file" className="block text-xs font-semibold text-slate-700">
                        Select File
                      </label>
                      <input
                        key={uploadInputKey}
                        id="course-material-file"
                        type="file"
                        accept=".pdf,.ppt,.pptx,.doc,.docx,.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mov,.m4v"
                        onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                        className="mt-1 block w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-[#0B162C] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#122240]"
                      />
                    </div>
                    <div className="flex items-end sm:col-span-3">
                      <button
                        type="submit"
                        disabled={!uploadFile || busy}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B162C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#122240] disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        Upload
                      </button>
                    </div>
                  </form>

                  {activeLesson.materials.length > 0 ? (
                    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                      {activeLesson.materials.map((mat) => (
                        <li key={mat.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                          <div className="flex min-w-0 items-center gap-3">
                            {mat.category === 'demo_video' ? (
                              <Film className="h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
                            ) : mat.category === 'image' ? (
                              <ImageIcon className="h-4 w-4 shrink-0 text-[#A87C1E]" aria-hidden="true" />
                            ) : (
                              <FileText className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#0B162C]">{mat.originalName}</p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {mat.category.replace('_', ' ')} · {formatFileSize(mat.sizeBytes)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewFile(mat)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFile(mat)}
                              aria-label={`Delete file ${mat.originalName}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500">No files attached to this lesson yet.</p>
                  )}
                </div>
              ) : (
                <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">
                  Save this lesson as a draft or publish it first to enable file and video uploads.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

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
