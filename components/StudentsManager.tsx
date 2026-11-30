'use client';

import { Fragment, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { StudentProgressSummary } from '@/lib/studentProgress';
import { ProgressBar, StudentProgressDetails, progressLabels, activityDate } from '@/components/StudentProgressView';
import { BrowserConnectionBadge, useBrowserConnections } from '@/components/BrowserConnections';

type Student = { id: string; full_name: string; display_name: string; email: string; created_at: string; access_mode?: 'full' | 'trial'; trial_expires_at?: string | null };
type Course = { id: string; title: string };
type Enrollment = { student_id: string; course_id: string };

export default function StudentsManager({
  trialReady,
  initialStudents,
  courses,
  initialEnrollments,
  progressByStudent,
  progressError,
}: {
  trialReady: boolean;
  initialStudents: Student[];
  courses: Course[];
  initialEnrollments: Enrollment[];
  progressByStudent: Record<string, StudentProgressSummary>;
  progressError: string | null;
}) {
  const router = useRouter();
  const browserPresence = useBrowserConnections();
  const [search, setSearch] = useState('');
  const [progressFilter, setProgressFilter] = useState('all');
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [savingEnrollment, setSavingEnrollment] = useState(false);
  const [enrollmentError, setEnrollmentError] = useState<string | null>(null);
  const [students, setStudents] = useState(initialStudents);
  const [enrollments, setEnrollments] = useState(initialEnrollments);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingStudentId, setDeletingStudentId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [savingStudentEdit, setSavingStudentEdit] = useState(false);
  const [studentEditError, setStudentEditError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    displayName: '',
    email: '',
    password: '',
  });

  const [form, setForm] = useState({
    fullName: '',
    displayName: '',
    email: '',
    password: '',
    courseIds: [] as string[],
    accessMode: 'full' as 'full' | 'trial',
  });

  function isEnrolled(studentId: string, courseId: string) {
    return enrollments.some((e) => e.student_id === studentId && e.course_id === courseId);
  }

  async function toggleEnrollment(studentId: string, courseId: string) {
    if (savingEnrollment) return;
    const enrolled = isEnrolled(studentId, courseId);
    const previous = enrollments;
    setSavingEnrollment(true);
    setEnrollmentError(null);
    setEnrollments(current => enrolled
      ? current.filter(e => !(e.student_id === studentId && e.course_id === courseId))
      : [...current, { student_id: studentId, course_id: courseId }]);
    try {
      const response = await fetch('/api/admin/enrollments', {
        method: enrolled ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, courseId }),
      });
      if (!response.ok) throw new Error('تعذر تحديث الوصول للدورة');
      router.refresh();
    } catch {
      setEnrollments(previous);
      setEnrollmentError('تعذر تحديث الوصول للدورة. حاول مرة أخرى.');
    } finally {
      setSavingEnrollment(false);
    }
  }

  async function upgradeTrial(studentId: string, courseId: string) {
    if(savingEnrollment)return;
    if(!window.confirm('تفعيل الوصول الكامل وإلغاء الحذف التلقائي لهذا الحساب؟'))return;
    setSavingEnrollment(true);setEnrollmentError(null);
    try {
      const res=await fetch('/api/admin/enrollments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({studentId,courseId})});
      if(!res.ok)throw new Error('Upgrade failed');
      setStudents(current=>current.map(student=>student.id===studentId?{...student,access_mode:'full',trial_expires_at:null}:student));
      router.refresh();
    }catch{setEnrollmentError('تعذرت ترقية الحساب. حاول من جديد.');}finally{setSavingEnrollment(false);}
  }
  function startEditingStudent(student: Student) {
    setEditingStudentId(student.id);
    setStudentEditError(null);
    setEditForm({
      fullName: student.full_name ?? '',
      displayName: student.display_name ?? '',
      email: student.email ?? '',
      password: '',
    });
  }

  function cancelEditingStudent() {
    setEditingStudentId(null);
    setStudentEditError(null);
    setEditForm({ fullName: '', displayName: '', email: '', password: '' });
  }

  async function saveStudentEdit(studentId: string) {
    if (savingStudentEdit) return;
    if (!editForm.fullName.trim() || !editForm.email.trim()) {
      setStudentEditError('الاسم والبريد الإلكتروني مطلوبان');
      return;
    }

    setSavingStudentEdit(true);
    setStudentEditError(null);

    const res = await fetch('/api/admin/students', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId,
        fullName: editForm.fullName,
        displayName: editForm.displayName,
        email: editForm.email,
        password: editForm.password || undefined,
      }),
    });

    const data = await res.json();
    setSavingStudentEdit(false);

    if (!res.ok) {
      setStudentEditError(data.error ?? 'تعذر حفظ تعديلات الطالب');
      return;
    }

    setStudents((current) =>
      current.map((student) => (student.id === studentId ? { ...student, ...data.student } : student))
    );
    cancelEditingStudent();
    router.refresh();
  }

  async function removeStudent(student: Student) {
    if (deletingStudentId) return;
    if (!window.confirm(`هل أنت متأكد من حذف الطالب "${student.full_name}"؟`)) return;

    setDeleteError(null);
    setDeletingStudentId(student.id);

    const res = await fetch('/api/admin/students', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: student.id }),
    });
    const data = await res.json();
    setDeletingStudentId(null);

    if (!res.ok) {
      setDeleteError(data.error ?? 'تعذر حذف الطالب');
      return;
    }

    setStudents((current) => current.filter((s) => s.id !== student.id));
    setEnrollments((current) => current.filter((e) => e.student_id !== student.id));
    router.refresh();
  }

  async function submitNewStudent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const res = await fetch('/api/admin/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setSaving(false);

    if (!res.ok) {
      setError(data.error ?? 'حدث خطأ');
      return;
    }

    setShowForm(false);
    setForm({ fullName: '', displayName: '', email: '', password: '', courseIds: [], accessMode: 'full' });
    router.refresh();
    setStudents([
      { id: data.studentId, full_name: form.fullName, display_name: form.displayName || form.fullName, email: form.email, created_at: new Date().toISOString(), access_mode: form.accessMode, trial_expires_at: data.expiresAt ?? null },
      ...students,
    ]);
    setEnrollments([
      ...enrollments,
      ...form.courseIds.map((courseId) => ({ student_id: data.studentId, course_id: courseId })),
    ]);
  }

  const query = search.trim().toLocaleLowerCase();
  const visibleStudents = students.filter(student => {
    const matchesName = !query || [student.full_name, student.display_name, student.email]
      .some(value => (value ?? '').toLocaleLowerCase().includes(query));
    const summary = progressByStudent[student.id];
    const matchesProgress = progressFilter === 'all' ||
      (progressFilter === 'follow_up' && summary?.needsFollowUp) ||
      (progressFilter === 'not_started' && summary && summary.total > 0 && summary.completed === 0) ||
      (progressFilter === 'complete' && summary?.status === 'complete') ||
      (progressFilter === 'in_progress' && summary && summary.completed > 0 && summary.completed < summary.total);
    return matchesName && matchesProgress;
  });
  const followUpCount = students.filter(student => progressByStudent[student.id]?.needsFollowUp).length;
  const completedCount = students.filter(student => progressByStudent[student.id]?.status === 'complete').length;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <p className="text-muted text-sm">{students.length} طالب</p>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'إلغاء' : '+ إضافة طالب'}
        </button>
      </div>

      {progressError && <p role="alert" className="mb-5 rounded-xl border border-gold/30 bg-gold/10 p-4 text-sm text-gold">{progressError}</p>}
      {!progressError && <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[['إجمالي الطلاب', students.length], ['قد يحتاجون متابعة', followUpCount], ['أكملوا الدروس', completedCount]].map(([label, value]) => (
          <div key={label} className="card px-5 py-4"><p className="text-xs text-muted mb-2">{label}</p>
            <p className="text-2xl font-bold text-gold">{value}</p></div>
        ))}
      </div>}
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_220px]">
        <div><label htmlFor="student-search" className="block text-xs text-muted mb-2">البحث عن طالب</label>
          <input id="student-search" type="search" value={search} onChange={event => setSearch(event.target.value)}
            placeholder="الاسم أو البريد الإلكتروني" className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm" /></div>
        <div><label htmlFor="student-progress-filter" className="block text-xs text-muted mb-2">تصفية التقدم</label>
          <select id="student-progress-filter" value={progressFilter} onChange={event => setProgressFilter(event.target.value)}
            disabled={!!progressError} className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm">
            <option value="all">جميع الطلاب</option><option value="follow_up">قد يحتاجون متابعة</option>
            <option value="not_started">لم يُكملوا درسًا بعد</option><option value="in_progress">بدأوا الدورة</option>
            <option value="complete">أكملوا الدروس</option>
          </select></div>
      </div>
      <p className="mb-4 text-xs text-muted leading-6">
        إشارة المتابعة: أسبوع دون نشاط مسجّل أو دون إكمال درس، للدورات غير المكتملة.
        إكمال الدروس ليس تقييمًا للفهم؛ إجابات الاختبار الذاتي غير محفوظة.
      </p>
      <p className="mb-4 text-xs text-muted">عرض {visibleStudents.length} من {students.length} طالب</p>
      {enrollmentError && <p role="alert" className="mb-4 text-sm text-red-400">{enrollmentError}</p>}

      {showForm && (
        <form onSubmit={submitNewStudent} className="card p-7 mb-8 text-right">
          <div className="grid sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs text-muted mb-2">الاسم الكامل</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full bg-white/[0.02] border border-border rounded-lg px-4 py-3 text-[15px] focus:outline-none focus:border-gold"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-2">الاسم المعروض (اختياري)</label>
              <input
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                placeholder="سيظهر هذا في صفحة المجتمع"
                className="w-full bg-white/[0.02] border border-border rounded-lg px-4 py-3 text-[15px] focus:outline-none focus:border-gold"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-2">البريد الإلكتروني</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full bg-white/[0.02] border border-border rounded-lg px-4 py-3 text-[15px] focus:outline-none focus:border-gold"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-2">كلمة المرور المبدئية</label>
              <input
                required
                minLength={6}
                maxLength={128}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full bg-white/[0.02] border border-border rounded-lg px-4 py-3 text-[15px] focus:outline-none focus:border-gold"
              />
            </div>
          </div>

          <label className="block text-xs text-muted mb-2">منح الوصول للدورات</label>
          <div className="flex flex-wrap gap-2 mb-5">
            {courses.map((c) => {
              const checked = form.courseIds.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={`px-4 py-2 rounded-lg border text-sm cursor-pointer transition ${
                    checked ? 'border-gold bg-[rgba(8, 102, 255,0.08)] text-gold' : 'border-border text-muted'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="hidden"
                    checked={checked}
                    onChange={() =>
                      setForm({
                        ...form,
                        courseIds: checked ? form.courseIds.filter((id) => id !== c.id) : form.accessMode==='trial' ? [c.id] : [...form.courseIds, c.id],
                      })
                    }
                  />
                  {c.title}
                </label>
              );
            })}
          </div>

          <fieldset className="mb-5"><legend className="text-xs text-muted mb-2">نوع الوصول</legend>
            <div className="flex flex-wrap gap-2">{(['full','trial'] as const).map(mode => <button key={mode} type="button" aria-pressed={form.accessMode===mode}
              disabled={mode==='trial' && !trialReady} onClick={() => setForm({...form,accessMode:mode,courseIds:mode==='trial'?form.courseIds.slice(0,1):form.courseIds})}
              className={`px-4 py-2 rounded-lg border text-sm disabled:opacity-40 ${form.accessMode===mode?'border-gold bg-gold/10 text-gold':'border-border text-muted'}`}>
              {mode==='full'?'وصول كامل':'تجربة 7 أيام'}</button>)}</div>
            {!trialReady && <p className="text-xs text-muted mt-2">التجربة متاحة بعد تفعيل إعداداتها الآمنة في قاعدة البيانات.</p>}
            {form.accessMode==='trial' && <p className="text-xs text-muted mt-2">الوحدة الأولى فقط. يُحذف الحساب تلقائياً بعد 7 أيام إلا إذا رقّيته إلى وصول كامل.</p>}
          </fieldset>
          {error && <p className="text-sm text-red-400 mb-4">{error}</p>}

          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'جارٍ الحفظ...' : 'حفظ وإنشاء الحساب'}
          </button>
        </form>
      )}

      {deleteError && <p className="text-sm text-red-400 mb-4">{deleteError}</p>}
      {studentEditError && <p className="text-sm text-red-400 mb-4">{studentEditError}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[960px] text-sm">
          <thead>
            <tr className="border-b border-border text-muted text-xs">
              <th className="text-right p-4 font-medium">الاسم</th>
              {courses.map((c) => (
                <th key={c.id} className="text-center p-4 font-medium">
                  {c.title}
                </th>
              ))}
              <th className="text-right p-4 font-medium">إجمالي المتصفحات</th>
              <th className="text-right p-4 font-medium">التقدم في الدروس</th>
              <th className="text-right p-4 font-medium">النشاط والمتابعة</th>
              <th className="text-center p-4 font-medium">إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {visibleStudents.map((s) => (
              <Fragment key={s.id}>
              <tr className="border-b border-border last:border-0">
                <td className="p-4">
                  <div className="font-medium">{s.full_name}</div>
                  {s.access_mode==='trial' && <div className="text-xs text-gold mt-2">تجربة 7 أيام
                    {s.trial_expires_at && <p className="text-muted mt-1">حذف تلقائي: {new Date(s.trial_expires_at).toLocaleString('ar-DZ',{timeZone:'Africa/Algiers'})}</p>}
                  </div>}
                  <div className="text-muted2 text-xs">{s.display_name}</div>
                  <div className="text-muted2 text-[11px] mt-1" dir="ltr">{s.email || '—'}</div>
                </td>
                {courses.map((c) => (
                  <td key={c.id} className="text-center p-4">
                    {s.access_mode==='trial' && isEnrolled(s.id,c.id) && <button type="button" disabled={savingEnrollment} onClick={()=>upgradeTrial(s.id,c.id)} className="block text-xs rounded-lg border border-gold/30 text-gold px-3 py-2 mb-2 mx-auto">فعّل الوصول الكامل</button>}
                    <button
                      onClick={() => toggleEnrollment(s.id, c.id)}
                      disabled={savingEnrollment || s.access_mode==='trial'}
                      aria-label={(isEnrolled(s.id, c.id) ? 'إلغاء الوصول إلى ' : 'منح الوصول إلى ') + c.title + ' للطالب ' + s.full_name}
                      className={`w-6 h-6 rounded-md border transition ${
                        isEnrolled(s.id, c.id) ? 'bg-gold border-gold text-white' : 'border-border'
                      }`}
                    >
                      {isEnrolled(s.id, c.id) ? '✓' : ''}
                    </button>
                  </td>
                ))}
                <td className="p-4"><BrowserConnectionBadge count={browserPresence.connections[s.id]||0} status={browserPresence.status}/></td>
                <td className="p-4 min-w-[180px]">
                  {progressByStudent[s.id] ? <div>
                    <div className="mb-2 flex justify-between gap-2">
                      <span className="font-bold">{progressByStudent[s.id].percent}%</span>
                      <span className="text-xs text-muted">{progressByStudent[s.id].completed} / {progressByStudent[s.id].total} درس</span>
                    </div>
                    <ProgressBar percent={progressByStudent[s.id].percent} label={'تقدم ' + s.full_name} />
                    <p className="mt-2 text-xs text-muted">{Math.max(0, progressByStudent[s.id].total - progressByStudent[s.id].completed)} درس متبقٍ</p>
                    <button type="button" aria-expanded={expandedStudentId === s.id} aria-controls={'progress-' + s.id}
                      onClick={() => setExpandedStudentId(expandedStudentId === s.id ? null : s.id)}
                      className="mt-3 text-xs font-semibold text-gold underline underline-offset-4">
                      {expandedStudentId === s.id ? 'إخفاء التفاصيل' : 'عرض تفاصيل التقدم'}
                    </button>
                  </div> : <span className="text-xs text-muted">بيانات التقدم غير متوفرة</span>}
                </td>
                <td className="p-4 min-w-[190px]">
                  {progressByStudent[s.id] && <div>
                    <span className={progressByStudent[s.id].needsFollowUp
                      ? 'inline-flex rounded-lg border border-gold/30 bg-gold/10 px-2 py-1 text-xs text-gold'
                      : 'inline-flex rounded-lg border border-border px-2 py-1 text-xs text-muted'}>
                      {s.access_mode === 'trial' && progressByStudent[s.id].status === 'complete'
                        ? 'أكمل دروس التجربة'
                        : progressLabels[progressByStudent[s.id].status]}
                    </span>
                    <p className="mt-3 text-[11px] text-muted">آخر نشاط مسجّل</p>
                    <p className="mt-1 text-xs">{activityDate(progressByStudent[s.id].lastActivityAt)}</p>
                  </div>}
                </td>
                <td className="text-center p-4">
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEditingStudent(s)}
                      className="rounded-lg border border-gold/30 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold/[0.08] transition"
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStudent(s)}
                      disabled={deletingStudentId === s.id}
                      className="rounded-lg border border-red-400/30 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-400/10 disabled:opacity-50"
                    >
                      {deletingStudentId === s.id ? 'جارٍ الحذف...' : 'حذف الطالب'}
                    </button>
                  </div>
                </td>
              </tr>
              {expandedStudentId === s.id && progressByStudent[s.id] && (
                <tr id={'progress-' + s.id} className="border-b border-border bg-white/[0.015]">
                  <td colSpan={courses.length + 5} className="p-5">
                    <StudentProgressDetails summary={progressByStudent[s.id]} />
                  </td>
                </tr>
              )}
              {editingStudentId === s.id && (
                <tr className="border-b border-border bg-white/[0.015]">
                  <td colSpan={courses.length + 5} className="p-4 sm:p-5">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-muted mb-2">الاسم الكامل</label>
                        <input
                          value={editForm.fullName}
                          onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                          className="w-full bg-white/[0.02] border border-border rounded-lg px-4 py-3 text-[14px] focus:outline-none focus:border-gold"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-muted mb-2">الاسم المعروض</label>
                        <input
                          value={editForm.displayName}
                          onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })}
                          className="w-full bg-white/[0.02] border border-border rounded-lg px-4 py-3 text-[14px] focus:outline-none focus:border-gold"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-muted mb-2">البريد الإلكتروني للدخول</label>
                        <input
                          type="email"
                          dir="ltr"
                          value={editForm.email}
                          onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                          className="w-full bg-white/[0.02] border border-border rounded-lg px-4 py-3 text-[14px] focus:outline-none focus:border-gold"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-muted mb-2">كلمة مرور جديدة (اختياري)</label>
                        <input
                          type="text"
                          dir="ltr"
                          minLength={6}
                          maxLength={128}
                          value={editForm.password}
                          onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                          placeholder="اتركها فارغة إذا لا تريد تغييرها"
                          className="w-full bg-white/[0.02] border border-border rounded-lg px-4 py-3 text-[14px] focus:outline-none focus:border-gold"
                        />
                        <p className="text-[11px] text-muted2 mt-1.5">لا يمكن عرض كلمة المرور الحالية، لكن يمكنك تعيين كلمة مرور جديدة للطالب.</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 mt-4">
                      <button
                        type="button"
                        onClick={cancelEditingStudent}
                        disabled={savingStudentEdit}
                        className="btn-ghost !py-2 !px-4 text-xs"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={() => saveStudentEdit(s.id)}
                        disabled={savingStudentEdit}
                        className="btn-primary !py-2 !px-4 text-xs"
                      >
                        {savingStudentEdit ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
                      </button>
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
            {visibleStudents.length === 0 && <tr><td colSpan={courses.length + 4} className="p-8 text-center text-muted">
              لا يوجد طلاب يطابقون البحث أو التصفية.
            </td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
