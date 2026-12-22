import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';
import {
  Activity, ArrowUpRight, BarChart3, Bell, BookOpen, CalendarCheck,
  CalendarDays, Check, CheckCircle2, ChevronDown, CircleDollarSign, Clock3, Download,
  GraduationCap, LayoutDashboard, LogOut, Menu, MessageCircle, Pencil, Plus,
  Receipt, RotateCcw, Search, Settings, ShieldCheck, Users, Wallet, X,
} from 'lucide-react';
import {
  AppData, AttendanceStatus, Fee, Student, StudentStatus, TuitionClass, balanceFor,
  createDemoData, currency, dateForMonth, feeFor, initials, loadDemoData, monthKey,
  paidFor, shortMonth, statusFor, today,
} from './model';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

const env = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env;
const supabaseUrl = env.VITE_SUPABASE_URL;
const supabaseKey = env.VITE_SUPABASE_ANON_KEY;
const db = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard }, { label: 'Students', icon: Users },
  { label: 'Attendance', icon: CalendarCheck }, { label: 'Classes & Fees', icon: BookOpen },
  { label: 'Fee Management', icon: Receipt }, { label: 'Dues', icon: Wallet },
  { label: 'Analytics', icon: BarChart3 }, { label: 'Notifications', icon: Bell },
  { label: 'Settings', icon: Settings },
];
type Page = typeof navItems[number]['label'];
const blankStudent = { full_name: '', student_code: '', class_id: '', guardian_name: '', guardian_phone: '', school_name: '', board: '', address: '', monthly_fee_override: '', admitted_on: '', notes: '' };
const paymentColors = ['#7157ee', '#20a88a', '#f3ad52', '#ea7187'];
const DEFAULT_TEACHER_NAME = 'Sandeep Tiwari';
const DEFAULT_TEACHER_PHONE = '8299259407';

function App() {
  const [data, setData] = useState<AppData>(() => db ? { classes: [], students: [], fees: [], payments: [], sessions: [], attendance: [], reminders: [] } : loadDemoData());
  const [page, setPage] = useState<Page>('Dashboard');
  const [query, setQuery] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [studentModal, setStudentModal] = useState(false);
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentForm, setStudentForm] = useState(blankStudent);
  const [payTarget, setPayTarget] = useState<Fee | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [className, setClassName] = useState('');
  const [classFee, setClassFee] = useState('1200');
  const [month, setMonth] = useState(monthKey());
  const [selectedDate, setSelectedDate] = useState(today());
  const [selectedClass, setSelectedClass] = useState('');
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, AttendanceStatus>>({});
  const [attendanceRemarks, setAttendanceRemarks] = useState<Record<string, string>>({});
  const [filterClass, setFilterClass] = useState('All classes');
  const [filterStatus, setFilterStatus] = useState('All statuses');
  const [toast, setToast] = useState('');
  const [teacherName, setTeacherName] = useState(DEFAULT_TEACHER_NAME);
  const [teacherPhone, setTeacherPhone] = useState(DEFAULT_TEACHER_PHONE);
  const [authReady, setAuthReady] = useState(!db);
  const [user, setUser] = useState<User | null>(null);
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [loginPhone, setLoginPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  useEffect(() => { if (!db) localStorage.setItem('eduledger-demo-v2', JSON.stringify(data)); }, [data]);
  useEffect(() => {
    if (!db) {
      const savedName = localStorage.getItem('eduledger-teacher-name');
      const savedPhone = localStorage.getItem('eduledger-teacher-phone');
      const nextName = savedName && savedName !== 'Teacher Admin' ? savedName : DEFAULT_TEACHER_NAME;
      const nextPhone = savedPhone || DEFAULT_TEACHER_PHONE;
      setTeacherName(nextName);
      setTeacherPhone(nextPhone);
      localStorage.setItem('eduledger-teacher-name', nextName);
      localStorage.setItem('eduledger-teacher-phone', nextPhone);
    }
  }, []);
  useEffect(() => {
    if (!db) return;
    let active = true;
    const checkTeacher = async (nextUser: User | null) => {
      if (!nextUser) { if (active) { setUser(null); setAuthorized(false); setAuthReady(true); } return; }
      const { data: teacher, error } = await db.from('edu_teachers').select('id,full_name,phone').eq('id', nextUser.id).maybeSingle();
      if (!active) return;
      if (error || !teacher) { await db.auth.signOut(); setUser(null); setAuthorized(false); setAuthError('This account is not on the teacher allowlist. Ask the administrator to add it.'); setAuthReady(true); return; }
      setUser(nextUser); setAuthorized(true); setTeacherName(teacher.full_name || 'Teacher Admin'); setTeacherPhone(teacher.phone || ''); setAuthReady(true);
    };
    db.auth.getSession().then(({ data: session }) => checkTeacher(session.session?.user ?? null));
    const { data: listener } = db.auth.onAuthStateChange((_event, session) => { void checkTeacher(session?.user ?? null); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  const refresh = async () => {
    if (!db || !user) return;
    const [classes, students, fees, payments, sessions, attendance, reminders] = await Promise.all([
      db.from('edu_classes').select('*').order('name'), db.from('edu_students').select('*').order('full_name'),
      db.from('edu_monthly_fees').select('*').order('fee_month', { ascending: false }), db.from('edu_payments').select('*'),
      db.from('edu_attendance_sessions').select('*').order('attendance_date', { ascending: false }),
      db.from('edu_attendance_records').select('*'), db.from('edu_reminder_logs').select('*').order('prepared_at', { ascending: false }),
    ]);
    const errors = [classes, students, fees, payments, sessions, attendance, reminders].filter(x => x.error);
    if (errors.length) { notify(`Unable to load records: ${errors[0].error?.message ?? 'database error'}`); return; }
    const nextStudents = (students.data ?? []) as Student[];
    const nextFees = ((fees.data ?? []) as Fee[]).filter(fee => {
      const student = nextStudents.find(row => row.id === fee.student_id);
      return !student?.admitted_on || student.admitted_on.slice(0, 7) <= fee.fee_month.slice(0, 7);
    });
    setData({ classes: (classes.data ?? []) as TuitionClass[], students: nextStudents, fees: nextFees, payments: (payments.data ?? []) as AppData['payments'], sessions: (sessions.data ?? []) as AppData['sessions'], attendance: (attendance.data ?? []) as AppData['attendance'], reminders: (reminders.data ?? []) as AppData['reminders'] });
  };
  useEffect(() => { if (authorized && db && user) void refresh(); }, [authorized, user]);
  useEffect(() => { if (data.classes.length && !selectedClass) setSelectedClass(data.classes[0].id); }, [data.classes, selectedClass]);
  useEffect(() => {
    const session = data.sessions.find(s => s.class_id === selectedClass && s.attendance_date === selectedDate);
    const rows = session ? data.attendance.filter(a => a.session_id === session.id) : [];
    const next: Record<string, AttendanceStatus> = {};
    const nextRemarks: Record<string, string> = {};
    rows.forEach(a => { next[a.student_id] = a.status; if (a.remarks) nextRemarks[a.student_id] = a.remarks; });
    setAttendanceDraft(next);
    setAttendanceRemarks(nextRemarks);
  }, [selectedClass, selectedDate, data.sessions, data.attendance, data.students]);

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3200); };
  const live = Boolean(db);
  const monthFees = data.fees.filter(f => f.fee_month.slice(0, 7) === month.slice(0, 7));
  const monthExpected = monthFees.reduce((sum, f) => sum + (f.waived ? 0 : Number(f.amount_due)), 0);
  const monthCollected = monthFees.reduce((sum, f) => sum + paidFor(f, data.payments), 0);
  const monthOutstanding = monthFees.reduce((sum, f) => sum + balanceFor(f, data.payments), 0);
  const monthOverdue = monthFees.filter(f => statusFor(f, data.payments) === 'Overdue').reduce((sum, f) => sum + balanceFor(f, data.payments), 0);
  const todaySessions = data.sessions.filter(s => s.attendance_date === today());
  const todayRecords = data.attendance.filter(a => todaySessions.some(s => s.id === a.session_id));
  const presentToday = todayRecords.filter(a => a.status === 'Present' || a.status === 'Late').length;
  const countableToday = todayRecords.filter(a => a.status !== 'On Leave').length;
  const attendancePercent = countableToday ? Math.round((presentToday / countableToday) * 100) : 0;

  function audit(action: string, entityType: string, entityId: string, details: Record<string, unknown> = {}) {
    if (db && user) void db.from('edu_audit_logs').insert({ teacher_id: user.id, action, entity_type: entityType, entity_id: entityId, details });
  }
  function openAddStudent() {
    setEditingStudent(null);
    const firstClass = data.classes[0];
    setStudentForm({ ...blankStudent, class_id: firstClass?.id ?? '', monthly_fee_override: firstClass ? String(firstClass.monthly_fee) : '' });
    setStudentModal(true);
  }
  function openEditStudent(student: Student) {
    setEditingStudent(student); setStudentForm({ full_name: student.full_name, student_code: student.student_code, class_id: student.class_id, guardian_name: student.guardian_name || '', guardian_phone: student.guardian_phone || '', school_name: student.school_name || '', board: student.board || '', address: student.address || '', monthly_fee_override: student.monthly_fee_override?.toString() || String(feeFor(student, data.classes)), admitted_on: student.admitted_on, notes: student.notes || '' }); setStudentModal(true);
  }
  async function saveStudent(event: FormEvent) {
    event.preventDefault();
    const record = { full_name: studentForm.full_name.trim(), student_code: studentForm.student_code.trim() || `EL-${String(Date.now()).slice(-6)}`, class_id: studentForm.class_id, guardian_name: studentForm.guardian_name, guardian_phone: studentForm.guardian_phone, school_name: studentForm.school_name, board: studentForm.board, address: studentForm.address, monthly_fee_override: studentForm.monthly_fee_override ? Number(studentForm.monthly_fee_override) : null, admitted_on: studentForm.admitted_on, status: editingStudent?.status ?? 'Active', notes: studentForm.notes };
    if (db && user) {
      const request = editingStudent ? db.from('edu_students').update(record).eq('id', editingStudent.id).select().single() : db.from('edu_students').insert({ ...record, teacher_id: user.id }).select().single();
      const { error } = await request;
      if (error) { notify(`Could not save student: ${error.message}`); return; }
      await refresh();
    } else if (editingStudent) setData(d => ({ ...d, students: d.students.map(s => s.id === editingStudent.id ? { ...s, ...record } : s) }));
    else setData(d => ({ ...d, students: [...d.students, { ...record, id: `student-${Date.now()}` } as Student] }));
    audit(editingStudent ? 'student.updated' : 'student.created', 'student', editingStudent?.id ?? 'new', { student_code: record.student_code });
    setStudentModal(false); notify(editingStudent ? 'Student details updated' : 'Student added to your roster');
  }
  async function changeStudentStatus(student: Student, status: StudentStatus) {
    const record = { status, left_on: status === 'Left Tuition' ? today() : null };
    if (db) { const { error } = await db.from('edu_students').update(record).eq('id', student.id); if (error) { notify(error.message); return; } await refresh(); }
    else setData(d => ({ ...d, students: d.students.map(s => s.id === student.id ? { ...s, ...record } : s) }));
    audit(`student.${status.toLowerCase().replace(/ /g, '_')}`, 'student', student.id); notify(`${student.full_name} marked ${status.toLowerCase()}`);
  }
  async function addClass(event: FormEvent) {
    event.preventDefault(); const name = className.trim(); if (!name) return;
    const record = { name, monthly_fee: Number(classFee) || 0 };
    if (db && user) { const { error } = await db.from('edu_classes').insert({ ...record, teacher_id: user.id }); if (error) { notify(`Could not add class: ${error.message}`); return; } await refresh(); }
    else setData(d => ({ ...d, classes: [...d.classes, { ...record, id: `class-${Date.now()}` }] }));
    setClassName(''); notify(`${name} added`);
  }
  async function changeClassFee(row: TuitionClass) {
    const value = window.prompt(`Monthly fee for ${row.name}`, String(row.monthly_fee)); if (value === null || !Number.isFinite(Number(value))) return;
    if (db) { const { error } = await db.from('edu_classes').update({ monthly_fee: Number(value) }).eq('id', row.id); if (error) { notify(error.message); return; } await refresh(); }
    else setData(d => ({ ...d, classes: d.classes.map(c => c.id === row.id ? { ...c, monthly_fee: Number(value) } : c) }));
    audit('class.fee_updated', 'class', row.id, { monthly_fee: Number(value) }); notify('Class fee updated');
  }
  async function renameClass(row: TuitionClass) {
    const name = window.prompt('Class name', row.name)?.trim(); if (!name || name === row.name) return;
    if (db) { const { error } = await db.from('edu_classes').update({ name }).eq('id', row.id); if (error) { notify(`Could not rename class: ${error.message}`); return; } await refresh(); }
    else setData(d => ({ ...d, classes: d.classes.map(c => c.id === row.id ? { ...c, name } : c) }));
    audit('class.renamed', 'class', row.id, { old_name: row.name, name }); notify('Class renamed');
  }
  async function generateFees() {
    const missing = data.students.filter(s => s.status === 'Active' && s.admitted_on && s.admitted_on.slice(0, 7) <= month.slice(0, 7) && !data.fees.some(f => f.student_id === s.id && f.fee_month.slice(0, 7) === month.slice(0, 7)));
    if (!missing.length) { notify('All active students already have a fee record for this month'); return; }
    const rows = missing.map(s => ({ teacher_id: user?.id, student_id: s.id, fee_month: `${month.slice(0, 7)}-01`, amount_due: feeFor(s, data.classes), due_date: `${month.slice(0, 7)}-10`, waived: false }));
    if (db) { const { error } = await db.from('edu_monthly_fees').upsert(rows, { onConflict: 'teacher_id,student_id,fee_month' }); if (error) { notify(`Could not generate fees: ${error.message}`); return; } await refresh(); }
    else setData(d => ({ ...d, fees: [...d.fees, ...rows.map((r, i) => ({ ...r, id: `fee-new-${Date.now()}-${i}` })) as Fee[]] }));
    audit('fees.generated', 'monthly_fee', 'batch', { month, count: missing.length }); notify(`Generated ${missing.length} monthly fee records`);
  }
  async function savePayment(event: FormEvent) {
    event.preventDefault(); if (!payTarget || Number(payAmount) <= 0) return;
    const payment = { fee_record_id: payTarget.id, amount: Number(payAmount), method: payMethod, paid_on: today() };
    if (db && user) { const { error } = await db.from('edu_payments').insert({ ...payment, teacher_id: user.id }).select().single(); if (error) { notify(`Could not record payment: ${error.message}`); return; } await refresh(); }
    else setData(d => ({ ...d, payments: [...d.payments, { ...payment, id: `payment-${Date.now()}` }] }));
    audit('payment.recorded', 'monthly_fee', payTarget.id, { amount: Number(payAmount), method: payMethod });
    setPayTarget(null); setPayAmount(''); notify('Payment recorded');
  }
  async function waiveFee(fee: Fee) {
    const reason = fee.waived ? null : window.prompt('Reason for the fee waiver (saved in the audit history)')?.trim();
    if (!fee.waived && !reason) return;
    const change = { waived: !fee.waived, waiver_reason: reason };
    if (db) { const { error } = await db.from('edu_monthly_fees').update(change).eq('id', fee.id); if (error) { notify(`Could not update waiver: ${error.message}`); return; } await refresh(); }
    else setData(d => ({ ...d, fees: d.fees.map(f => f.id === fee.id ? { ...f, ...change } : f) }));
    audit(fee.waived ? 'fee.waiver_removed' : 'fee.waived', 'monthly_fee', fee.id, { reason }); notify(fee.waived ? 'Fee waiver removed' : 'Fee waived');
  }
  async function adjustFee(fee: Fee) {
    const amount = window.prompt('Adjusted fee amount (₹)', String(fee.amount_due)); if (amount === null || !Number.isFinite(Number(amount)) || Number(amount) < 0) return;
    const reason = window.prompt('Reason for this fee adjustment')?.trim(); if (!reason) return;
    const change = { amount_due: Number(amount), notes: [fee.notes, `Adjustment: ${reason}`].filter(Boolean).join(' · ') };
    if (db) { const { error } = await db.from('edu_monthly_fees').update(change).eq('id', fee.id); if (error) { notify(`Could not adjust fee: ${error.message}`); return; } await refresh(); }
    else setData(d => ({ ...d, fees: d.fees.map(f => f.id === fee.id ? { ...f, ...change } : f) }));
    audit('fee.adjusted', 'monthly_fee', fee.id, { previous_amount: fee.amount_due, adjusted_amount: Number(amount), reason }); notify('Fee adjustment saved');
  }
  async function saveAttendance() {
    const students = data.students.filter(s => s.status === 'Active' && s.class_id === selectedClass);
    if (students.some(s => !attendanceDraft[s.id])) { notify('Mark every student, or use “Mark all present”, before saving.'); return; }
    const currentSession = data.sessions.find(s => s.class_id === selectedClass && s.attendance_date === selectedDate);
    let sessionId = currentSession?.id ?? `session-${Date.now()}`;
    if (db && user) {
      const { data: session, error } = await db.from('edu_attendance_sessions').upsert({ teacher_id: user.id, class_id: selectedClass, attendance_date: selectedDate, session_name: 'Regular class' }, { onConflict: 'teacher_id,class_id,attendance_date,session_name' }).select().single();
      if (error || !session) { notify(`Could not save session: ${error?.message}`); return; }
      sessionId = session.id;
      const rows = students.map(s => ({ teacher_id: user.id, session_id: sessionId, student_id: s.id, status: attendanceDraft[s.id]!, remarks: attendanceRemarks[s.id] ?? '' }));
      const { error: recordError } = await db.from('edu_attendance_records').upsert(rows, { onConflict: 'session_id,student_id' });
      if (recordError) { notify(`Could not save attendance: ${recordError.message}`); return; }
      await refresh();
    } else {
      setData(d => {
        const sessions = currentSession ? d.sessions : [...d.sessions, { id: sessionId, class_id: selectedClass, attendance_date: selectedDate, session_name: 'Regular class' }];
        const attendance = d.attendance.filter(a => a.session_id !== sessionId).concat(students.map(s => ({ id: `att-${sessionId}-${s.id}`, session_id: sessionId, student_id: s.id, status: attendanceDraft[s.id]!, remarks: attendanceRemarks[s.id] ?? '' })));
        return { ...d, sessions, attendance };
      });
    }
    audit('attendance.saved', 'attendance_session', sessionId, { date: selectedDate, class_id: selectedClass }); notify('Attendance saved for the class');
  }
  function setAllAttendance(status: AttendanceStatus | null) {
    const rows = data.students.filter(s => s.status === 'Active' && s.class_id === selectedClass);
    setAttendanceDraft(status ? Object.fromEntries(rows.map(s => [s.id, status])) : {});
  }
  function exportCsv(kind: 'students' | 'fees' | 'attendance') {
    let headers: string[], rows: (string | number)[][];
    if (kind === 'students') { headers = ['Student ID', 'Name', 'Class', 'Guardian', 'Phone', 'Monthly fee', 'Status']; rows = data.students.map(s => [s.student_code, s.full_name, data.classes.find(c => c.id === s.class_id)?.name ?? '', s.guardian_name, s.guardian_phone, feeFor(s, data.classes), s.status]); }
    else if (kind === 'attendance') { headers = ['Date', 'Class', 'Student', 'Status', 'Remarks']; rows = data.attendance.map(a => { const ses = data.sessions.find(s => s.id === a.session_id); const student = data.students.find(s => s.id === a.student_id); return [ses?.attendance_date ?? '', data.classes.find(c => c.id === ses?.class_id)?.name ?? '', student?.full_name ?? '', a.status, a.remarks ?? '']; }); }
    else { headers = ['Month', 'Student', 'Class', 'Amount due', 'Paid', 'Balance', 'Status']; rows = data.fees.map(f => { const s = data.students.find(x => x.id === f.student_id); return [f.fee_month, s?.full_name ?? '', data.classes.find(c => c.id === s?.class_id)?.name ?? '', f.amount_due, paidFor(f, data.payments), balanceFor(f, data.payments), statusFor(f, data.payments)]; }); }
    const csv = [headers, ...rows].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = `eduledger-${kind}-${today()}.csv`; a.click(); URL.revokeObjectURL(url); notify('CSV downloaded');
  }
  async function sendReminder(student: Student, fee: Fee, kind = 'Fee due') {
    const amount = fee.amount_due, balance = balanceFor(fee, data.payments), feeMonth = new Date(`${fee.fee_month.slice(0, 7)}-02`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const message = `Hello ${student.guardian_name || 'there'}, this is a reminder regarding the tuition fee of ${student.full_name} for ${feeMonth}. The total fee is ${currency(amount)}, and the outstanding balance is ${currency(balance)}. Kindly complete the payment. Thank you.`;
    const phone = student.guardian_phone.replace(/\D/g, '');
    if (!phone) { notify('Add a guardian phone number to prepare this reminder'); return; }
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    const entry = { id: `reminder-${Date.now()}`, student_id: student.id, fee_id: fee.id, prepared_at: new Date().toISOString(), kind };
    if (db && user) { const { error } = await db.from('edu_reminder_logs').insert({ teacher_id: user.id, student_id: student.id, fee_id: fee.id, prepared_at: entry.prepared_at, kind }); if (error) { notify(`Could not log reminder: ${error.message}`); return; } }
    setData(d => ({ ...d, reminders: [entry, ...d.reminders] })); notify('WhatsApp reminder prepared in a new tab');
  }
  async function sendOtp(event: FormEvent) {
    event.preventDefault(); if (!db) return;
    setLoginBusy(true); setAuthError(''); const { error } = await db.auth.signInWithOtp({ phone: loginPhone, options: { shouldCreateUser: false } });
    setLoginBusy(false); if (error) setAuthError(error.message); else { setOtpSent(true); notify('Verification code sent'); }
  }
  async function verifyOtp(event: FormEvent) {
    event.preventDefault(); if (!db) return;
    setLoginBusy(true); setAuthError(''); const { error } = await db.auth.verifyOtp({ phone: loginPhone, token: otp, type: 'sms' }); setLoginBusy(false); if (error) setAuthError(error.message);
  }
  async function logout() { if (db) await db.auth.signOut(); setAuthorized(false); setUser(null); }
  async function saveTeacherProfile() {
    if (db && user) { const { error } = await db.from('edu_teachers').update({ full_name: teacherName.trim() }).eq('id', user.id); if (error) { notify(`Could not save profile: ${error.message}`); return; } }
    else { localStorage.setItem('eduledger-teacher-name', teacherName.trim()); localStorage.setItem('eduledger-teacher-phone', teacherPhone.trim()); }
    setTeacherName(teacherName.trim() || DEFAULT_TEACHER_NAME); notify('Teacher profile saved');
  }

  if (live && (!authReady || !authorized)) return <LoginScreen authReady={authReady} otpSent={otpSent} phone={loginPhone} setPhone={setLoginPhone} otp={otp} setOtp={setOtp} busy={loginBusy} error={authError} sendOtp={sendOtp} verifyOtp={verifyOtp}/>;
  const pageTitle = page === 'Dashboard' ? `Good morning, ${teacherName.split(' ')[0]}` : page;
  return <div className="app-shell">
    <aside className={`sidebar ${mobileMenu ? 'is-open' : ''}`}>
      <div className="brand-lockup"><div className="brand-mark"><GraduationCap size={21}/></div><div><b>EduLedger</b><small>TEACHER STUDIO</small></div><button className="mobile-close icon-button" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={18}/></button></div>
      <div className="workspace-chip"><div className="workspace-dot">B</div><div><b>Bright Future</b><small>Tuition workspace</small></div><ChevronDown size={14}/></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav>{navItems.map(item => <button key={item.label} onClick={() => { setPage(item.label); setMobileMenu(false); }} className={`nav-link ${page === item.label ? 'selected' : ''}`}><item.icon size={18}/><span>{item.label}</span>{item.label === 'Attendance' && <i className="nav-new">NEW</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="safe-note"><div className="safe-icon"><ShieldCheck size={17}/></div><div><b>Teacher-only workspace</b><span>Private records, safely organized.</span></div></div><div className="profile-row"><div className="profile-avatar">{initials(teacherName)}</div><div className="profile-label"><b>{teacherName}</b><span>Teacher · Admin</span></div><button className="icon-button logout-button" onClick={logout} title="Log out"><LogOut size={16}/></button></div></div>
    </aside>
    {mobileMenu && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileMenu(false)}/>}
    <main className="main-area">
      <header className="topbar"><button className="icon-button menu-trigger" aria-label="Open navigation" onClick={() => setMobileMenu(true)}><Menu size={20}/></button><div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>{page}</strong></div><div className="topbar-tools"><span className={`mode-pill ${live ? 'live-mode' : ''}`}><span/>{live ? 'Protected account' : 'Sample workspace'}</span><button className="icon-button notification-trigger" onClick={() => setPage('Notifications')} aria-label="Notifications"><Bell size={18}/><i/></button><div className="topbar-avatar">{initials(teacherName)}</div></div></header>
      <div className="page-wrap">
        {!live && <div className="demo-banner"><span><Activity size={15}/><b>Sample workspace</b><em>These records are examples saved in this browser. Configure Supabase to enable teacher sign-in and protected shared records.</em></span><button onClick={() => setPage('Settings')}>View setup <ArrowUpRight size={14}/></button></div>}
        <div className="page-heading"><div><div className="overline">{page === 'Dashboard' ? new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase() : 'EDULEDGER · TEACHER WORKSPACE'}</div><h1>{pageTitle}</h1><p>{pageSubtitle(page)}</p></div>{page === 'Dashboard' ? <button className="button primary-button" onClick={openAddStudent}><Plus size={17}/> Add student</button> : null}</div>
        {page === 'Dashboard' && <Dashboard data={data} month={month} setMonth={setMonth} monthExpected={monthExpected} monthCollected={monthCollected} monthOutstanding={monthOutstanding} monthOverdue={monthOverdue} presentToday={presentToday} countableToday={countableToday} attendancePercent={attendancePercent} go={setPage} onReminder={sendReminder} onAttendance={() => { setPage('Attendance'); setSelectedDate(today()); }}/>} 
        {page === 'Students' && <StudentsPage data={data} query={query} setQuery={setQuery} filterClass={filterClass} setFilterClass={setFilterClass} filterStatus={filterStatus} setFilterStatus={setFilterStatus} onAdd={openAddStudent} onEdit={openEditStudent} onView={setViewingStudent} onStatus={changeStudentStatus} onExport={() => exportCsv('students')}/>}
        {page === 'Attendance' && <AttendancePage data={data} selectedDate={selectedDate} setSelectedDate={setSelectedDate} selectedClass={selectedClass} setSelectedClass={setSelectedClass} draft={attendanceDraft} setDraft={setAttendanceDraft} remarks={attendanceRemarks} setRemarks={setAttendanceRemarks} onAll={setAllAttendance} onSave={saveAttendance} onExport={() => exportCsv('attendance')}/>}
        {page === 'Classes & Fees' && <ClassesPage data={data} name={className} setName={setClassName} fee={classFee} setFee={setClassFee} onAdd={addClass} onEditFee={changeClassFee} onRename={renameClass}/>}
        {page === 'Fee Management' && <FeePage data={data} month={month} setMonth={setMonth} onGenerate={generateFees} onPay={fee => { setPayTarget(fee); setPayAmount(String(balanceFor(fee, data.payments))); }} onWaive={waiveFee} onAdjust={adjustFee} onReminder={sendReminder} onExport={() => exportCsv('fees')}/>}
        {page === 'Dues' && <DuesPage data={data} onPay={fee => { setPayTarget(fee); setPayAmount(String(balanceFor(fee, data.payments))); }} onWaive={waiveFee} onReminder={sendReminder}/>}
        {page === 'Analytics' && <AnalyticsPage data={data}/>}
        {page === 'Notifications' && <NotificationsPage data={data} onAttendance={() => setPage('Attendance')} onDues={() => setPage('Dues')}/>}
        {page === 'Settings' && <SettingsPage live={live} teacherName={teacherName} setTeacherName={setTeacherName} teacherPhone={teacherPhone} setTeacherPhone={setTeacherPhone} onSave={saveTeacherProfile}/>}
        <div className="page-footer"><span>EduLedger · Teacher workspace</span><span><ShieldCheck size={13}/> Student records are visible to the teacher only</span></div>
      </div>
    </main>
    {viewingStudent && <Modal title="Student profile" onClose={() => setViewingStudent(null)}><StudentProfile data={data} student={viewingStudent} onAttendanceDate={date => { setSelectedDate(date); setSelectedClass(viewingStudent.class_id); setViewingStudent(null); setPage('Attendance'); }}/></Modal>}
    {studentModal && <Modal title={editingStudent ? 'Edit student profile' : 'Add a student'} onClose={() => setStudentModal(false)}><form className="student-form" onSubmit={saveStudent}>
      <div className="student-form-intro wide-field"><div><span className="student-form-kicker">{editingStudent ? 'UPDATE PROFILE' : 'NEW STUDENT'}</span><p>Start with the essentials, then add any details that help you teach better.</p></div><div className="student-progress" aria-label="Student details flow"><span className="is-active"><b>1</b>Name</span><span><b>2</b>Class</span><span><b>3</b>Fee</span><span><b>4</b>Contact</span><span><b>5</b>School</span><span><b>6</b>Address</span></div></div>
      <section className="student-form-section student-form-name wide-field"><div className="student-section-heading"><span>01</span><div><b>Student name</b><small>The one detail we always need</small></div><em>Required</em></div><label>Full name<input required autoFocus value={studentForm.full_name} onChange={e => setStudentForm({ ...studentForm, full_name: e.target.value })} placeholder="e.g. Aanya Sharma"/></label></section>
      <section className="student-form-section student-form-tuition wide-field"><div className="student-section-heading"><span>02–03</span><div><b>Class, monthly fee and start date</b><small>Choose a class, confirm tuition, then set when billing begins</small></div><em>Required</em></div><div className="form-grid"><label>Class<select required value={studentForm.class_id} onChange={e => { const nextClass = data.classes.find(c => c.id === e.target.value); setStudentForm({ ...studentForm, class_id: e.target.value, monthly_fee_override: nextClass ? String(nextClass.monthly_fee) : studentForm.monthly_fee_override }); }}>{data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Monthly fee (₹)<input required type="number" min="0" value={studentForm.monthly_fee_override} onChange={e => setStudentForm({ ...studentForm, monthly_fee_override: e.target.value })} placeholder="Enter monthly fee"/></label><label>Admission date<input required type="date" value={studentForm.admitted_on} onChange={e => setStudentForm({ ...studentForm, admitted_on: e.target.value })}/></label></div></section>
      <section className="student-form-section student-form-contact wide-field"><div className="student-section-heading"><span>04</span><div><b>Contact number</b><small>Useful for teacher-prepared reminders</small></div><em className="optional-tag">Optional</em></div><div className="form-grid"><label>Guardian / contact number<input type="tel" value={studentForm.guardian_phone} onChange={e => setStudentForm({ ...studentForm, guardian_phone: e.target.value })} placeholder="e.g. 98765 43210"/></label><label>Guardian name<input value={studentForm.guardian_name} onChange={e => setStudentForm({ ...studentForm, guardian_name: e.target.value })} placeholder="Parent or guardian"/></label></div></section>
      <section className="student-form-section student-form-school wide-field"><div className="student-section-heading"><span>05</span><div><b>School and board</b><small>Keep the academic context handy</small></div><em className="optional-tag">Optional</em></div><div className="form-grid"><label>School name<input value={studentForm.school_name} onChange={e => setStudentForm({ ...studentForm, school_name: e.target.value })} placeholder="School name"/></label><label>Board<select value={studentForm.board} onChange={e => setStudentForm({ ...studentForm, board: e.target.value })}><option value="">Select board</option><option>CBSE</option><option>ICSE</option><option>UP Board</option></select></label></div></section>
      <section className="student-form-section student-form-address wide-field"><div className="student-section-heading"><span>06</span><div><b>Address</b><small>Optional notes for your records</small></div><em className="optional-tag">Optional</em></div><label>Home address<textarea rows={2} value={studentForm.address} onChange={e => setStudentForm({ ...studentForm, address: e.target.value })} placeholder="House, street, locality"/></label></section>
      <details className="student-more-details wide-field"><summary>More optional details</summary><div className="form-grid"><label>Student ID<input value={studentForm.student_code} onChange={e => setStudentForm({ ...studentForm, student_code: e.target.value })} placeholder="Auto-generated if blank"/></label><label className="wide-field">Internal notes<textarea rows={2} value={studentForm.notes} onChange={e => setStudentForm({ ...studentForm, notes: e.target.value })} placeholder="Optional notes for your records"/></label></div></details>
      <div className="modal-actions wide-field"><button type="button" className="button ghost-button" onClick={() => setStudentModal(false)}>Cancel</button><button className="button primary-button student-save-button" type="submit"><Check size={16}/>{editingStudent ? 'Save changes' : 'Save student'}</button></div>
    </form></Modal>}
    {payTarget && <Modal title="Record a payment" onClose={() => setPayTarget(null)}><form className="form-grid" onSubmit={savePayment}><div className="payment-context wide-field"><div className="student-avatar small-avatar">{initials(data.students.find(s => s.id === payTarget.student_id)?.full_name ?? '')}</div><div><b>{data.students.find(s => s.id === payTarget.student_id)?.full_name}</b><span>{new Date(`${payTarget.fee_month.slice(0, 7)}-02`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} tuition fee · {currency(balanceFor(payTarget, data.payments))} outstanding</span></div></div><label>Amount received (₹)<input type="number" min="1" max={balanceFor(payTarget, data.payments)} required value={payAmount} onChange={e => setPayAmount(e.target.value)}/></label><label>Payment method<select value={payMethod} onChange={e => setPayMethod(e.target.value)}><option>UPI</option><option>Cash</option><option>Bank transfer</option><option>Other</option></select></label><div className="modal-actions wide-field"><button type="button" className="button ghost-button" onClick={() => setPayTarget(null)}>Cancel</button><button className="button primary-button" type="submit"><CircleDollarSign size={16}/> Save payment</button></div></form></Modal>}
    {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
  </div>;
}

function pageSubtitle(page: Page) {
  const copy: Record<Page, string> = { Dashboard: 'Your tuition business, thoughtfully in view.', Students: 'Keep every student profile and class in one tidy place.', Attendance: 'A quick, calm check-in for every class session.', 'Classes & Fees': 'Set class rates and see each class at a glance.', 'Fee Management': 'Track monthly fees and record payments as they arrive.', Dues: 'Know what is outstanding and follow up with care.', Analytics: 'Understand the rhythm of your classes and collections.', Notifications: 'A quiet place for teacher reminders and follow-ups.', Settings: 'Tune your workspace to the way you teach.' }; return copy[page];
}

function LoginScreen(props: { authReady: boolean; otpSent: boolean; phone: string; setPhone: (s: string) => void; otp: string; setOtp: (s: string) => void; busy: boolean; error: string; sendOtp: (e: FormEvent) => void; verifyOtp: (e: FormEvent) => void }) {
  return <div className="login-page"><div className="login-art"><div className="login-brand"><div className="brand-mark"><GraduationCap size={21}/></div><b>EduLedger</b></div><div className="login-art-content"><div className="login-spark">✦</div><h1>A little more clarity<br/>in every class.</h1><p>Your students, attendance and fees together in one calm workspace.</p><div className="art-stat"><div><span>ACTIVE STUDENTS</span><b>All in one view</b></div><div><span>DAILY ATTENDANCE</span><b>Mark in seconds</b></div></div></div><span className="login-art-footer">PRIVATE BY DESIGN · FOR TEACHERS</span></div><div className="login-form-side"><div className="login-form-wrap"><div className="login-mobile-brand"><div className="brand-mark"><GraduationCap size={20}/></div><b>EduLedger</b></div><div className="login-kicker"><ShieldCheck size={15}/> TEACHER ACCESS ONLY</div><h2>{!props.authReady ? 'Checking your session…' : props.otpSent ? 'Enter your code' : 'Welcome back'}</h2><p>{props.otpSent ? `We sent a verification code to ${props.phone}.` : 'Sign in with your registered teacher phone number.'}</p>{props.error && <div className="login-error">{props.error}</div>}
      {props.otpSent ? <form onSubmit={props.verifyOtp}><label>One-time code<input autoFocus required inputMode="numeric" value={props.otp} onChange={e => props.setOtp(e.target.value)} placeholder="6-digit code"/></label><button className="button primary-button login-submit" disabled={props.busy}>{props.busy ? 'Verifying…' : 'Verify and continue'}<ArrowUpRight size={16}/></button><button type="button" className="text-button" onClick={() => props.setPhone(props.phone)}>Use a different number</button></form> : <form onSubmit={props.sendOtp}><label>Teacher phone number<input autoFocus required type="tel" value={props.phone} onChange={e => props.setPhone(e.target.value)} placeholder="+91 98765 43210"/></label><button className="button primary-button login-submit" disabled={props.busy || !props.authReady}>{props.busy ? 'Sending code…' : 'Send secure login code'}<ArrowUpRight size={16}/></button></form>}
      <div className="login-security"><ShieldCheck size={16}/><span>Only approved teacher accounts can access student records. Public registration is disabled.</span></div><small className="login-help">Authentication uses the phone OTP provider configured in Supabase.</small>
    </div></div></div>;
}

function Kpi(props: { label: string; value: string; note: string; tone: string; icon: ReactNode; href?: () => void }) {
  return <button className={`kpi-card ${props.tone}`} onClick={props.href} style={{ cursor: props.href ? 'pointer' : 'default' }}><div className="kpi-top"><span>{props.label}</span><div className="kpi-icon">{props.icon}</div></div><strong>{props.value}</strong><small>{props.note}</small></button>;
}
function PanelHeading({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) { return <div className="panel-heading"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{action}</div>; }
function Dashboard(props: { data: AppData; month: string; setMonth: (v: string) => void; monthExpected: number; monthCollected: number; monthOutstanding: number; monthOverdue: number; presentToday: number; countableToday: number; attendancePercent: number; go: (p: Page) => void; onReminder: (s: Student, f: Fee, k?: string) => void; onAttendance: () => void }) {
  const active = props.data.students.filter(s => s.status === 'Active').length;
  const paidCount = props.data.fees.filter(f => f.fee_month.slice(0, 7) === props.month.slice(0, 7) && statusFor(f, props.data.payments) === 'Paid').length;
  const absent = props.data.attendance.filter(a => { const session = props.data.sessions.find(s => s.id === a.session_id); return session?.attendance_date === today() && a.status === 'Absent'; }).length;
  const chart = Array.from({ length: 6 }, (_, i) => {
    const key = dateForMonth(i - 5); const rows = props.data.fees.filter(f => f.fee_month.slice(0, 7) === key.slice(0, 7));
    return { month: shortMonth(key), collected: rows.reduce((sum, f) => sum + paidFor(f, props.data.payments), 0), expected: rows.reduce((sum, f) => sum + (f.waived ? 0 : f.amount_due), 0) };
  });
  const distribution = props.data.classes.map(c => ({ name: c.name, count: props.data.students.filter(s => s.class_id === c.id && s.status === 'Active').length, fee: props.data.students.filter(s => s.class_id === c.id && s.status === 'Active').reduce((sum, s) => sum + feeFor(s, props.data.classes), 0) })).filter(c => c.count);
  const dueRows = props.data.fees.filter(f => f.fee_month.slice(0, 7) === props.month.slice(0, 7) && balanceFor(f, props.data.payments) > 0).sort((a, b) => b.due_date.localeCompare(a.due_date)).slice(0, 5);
  const todayClassRows = props.data.classes.map(c => { const session = props.data.sessions.find(s => s.class_id === c.id && s.attendance_date === today()); const records = session ? props.data.attendance.filter(a => a.session_id === session.id) : []; return { name: c.name.replace('Class ', 'Cl. '), present: records.filter(a => a.status === 'Present' || a.status === 'Late').length, absent: records.filter(a => a.status === 'Absent').length }; });
  return <>
    <div className="kpi-grid"><Kpi label="Active students" value={String(active)} note={`${props.data.students.length - active} archived`} tone="violet" icon={<Users size={18}/>} href={() => props.go('Students')}/><Kpi label="Collected this month" value={currency(props.monthCollected)} note={`${paidCount} fees fully settled`} tone="mint" icon={<CircleDollarSign size={18}/>} href={() => props.go('Fee Management')}/><Kpi label="Outstanding dues" value={currency(props.monthOutstanding)} note={`${currency(props.monthOverdue)} overdue`} tone="amber" icon={<Wallet size={18}/>} href={() => props.go('Dues')}/><Kpi label="Present today" value={props.countableToday ? `${props.attendancePercent}%` : '—'} note={`${props.presentToday} present · ${absent} absent`} tone="blue" icon={<CalendarCheck size={18}/>} href={props.onAttendance}/></div>
    <div className="dashboard-grid"><section className="panel revenue-panel"><PanelHeading title="Fee collection" detail="Monthly collection against expected fees" action={<input aria-label="Select fee month" type="month" value={props.month.slice(0, 7)} onChange={e => props.setMonth(`${e.target.value}-01`)}/>} /><div className="chart-legend"><span><i className="legend-dot purple"/> Collected</span><span><i className="legend-dot light-purple"/> Expected</span></div><div className="chart-area"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{ top: 14, right: 6, bottom: 0, left: -20 }}><defs><linearGradient id="collectedGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#755af3" stopOpacity={.24}/><stop offset="95%" stopColor="#755af3" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf0f6" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#9aa4b3', fontSize: 11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fill: '#a2aab7', fontSize: 10 }} tickFormatter={v => v >= 1000 ? `${v / 1000}k` : String(v)}/><Tooltip formatter={(v: number) => currency(v)} contentStyle={{ border: '1px solid #eceef4', borderRadius: 11, boxShadow: '0 8px 30px #3331', fontSize: 12 }}/><Area dataKey="expected" type="monotone" stroke="#c7bcff" strokeDasharray="4 4" strokeWidth={2} fill="none"/><Area dataKey="collected" type="monotone" stroke="#775cf4" strokeWidth={3} fill="url(#collectedGradient)" activeDot={{ r: 5, fill: '#775cf4', stroke: 'white', strokeWidth: 3 }}/></AreaChart></ResponsiveContainer></div><div className="revenue-summary"><div><span>Collected</span><b>{currency(props.monthCollected)}</b></div><div><span>Expected</span><b>{currency(props.monthExpected)}</b></div><div><span>Collection rate</span><b>{props.monthExpected ? `${Math.round(props.monthCollected / props.monthExpected * 100)}%` : '—'}</b></div></div></section>
      <section className="panel attendance-panel"><PanelHeading title="Today’s attendance" detail="A quick view across your classes" action={<button className="small-link" onClick={props.onAttendance}>Open attendance <ArrowUpRight size={14}/></button>}/><div className="attendance-hero"><div className="attendance-ring" style={{ '--percent': `${props.attendancePercent}%` } as CSSProperties}><div><b>{props.countableToday ? `${props.attendancePercent}%` : '—'}</b><small>present</small></div></div><div className="attendance-counts"><div><i className="count-mark present-mark"/><span>Present & late</span><b>{props.presentToday}</b></div><div><i className="count-mark absent-mark"/><span>Absent</span><b>{absent}</b></div><div><i className="count-mark leave-mark"/><span>Sessions marked</span><b>{props.data.sessions.filter(s => s.attendance_date === today()).length}</b></div></div></div><div className="class-mini-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={todayClassRows} barGap={3} margin={{ top: 7, right: 1, bottom: 0, left: -28 }}><CartesianGrid stroke="#f0f1f6" vertical={false}/><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9da5b1', fontSize: 10 }}/><YAxis axisLine={false} tickLine={false} tick={{ fill: '#a7afba', fontSize: 9 }}/><Tooltip cursor={{ fill: '#f5f4ff' }} contentStyle={{ border: '1px solid #eceef4', borderRadius: 9, fontSize: 11 }}/><Bar dataKey="present" fill="#3bbb99" radius={[5, 5, 1, 1]}/><Bar dataKey="absent" fill="#f08d94" radius={[5, 5, 1, 1]}/></BarChart></ResponsiveContainer></div></section>
    </div>
    <div className="dashboard-grid lower-grid"><section className="panel class-panel"><PanelHeading title="Students by class" detail="Active students across your tuition groups" action={<button className="small-link" onClick={() => props.go('Classes & Fees')}>Manage classes <ArrowUpRight size={14}/></button>}/><div className="distribution-list">{distribution.map((c, i) => <div className="distribution-row" key={c.name}><span className={`class-color c${i % 5}`}>{c.name.replace('Class ', '')}</span><div className="distribution-main"><b>{c.name}</b><div className="meter"><i style={{ width: `${Math.max(5, c.count / Math.max(1, active) * 100)}%` }}/></div></div><span className="distribution-count">{c.count} <small>students</small></span><b className="distribution-fee">{currency(c.fee)}</b></div>)}</div><button className="inline-action" onClick={() => props.go('Students')}><Users size={15}/> View all students <ArrowUpRight size={14}/></button></section>
      <section className="panel due-panel"><PanelHeading title="Needs a follow-up" detail="Outstanding balances this month" action={<button className="small-link" onClick={() => props.go('Dues')}>See all dues <ArrowUpRight size={14}/></button>}/>{dueRows.length ? <div className="due-list">{dueRows.map(f => { const s = props.data.students.find(x => x.id === f.student_id); if (!s) return null; const status = statusFor(f, props.data.payments); return <div className="due-row" key={f.id}><div className="student-avatar">{initials(s.full_name)}</div><div className="due-student"><b>{s.full_name}</b><span>{props.data.classes.find(c => c.id === s.class_id)?.name}</span></div><div className="due-amount"><b>{currency(balanceFor(f, props.data.payments))}</b><span className={`status-text ${status.toLowerCase()}`}>{status === 'Overdue' ? 'Past due' : 'Due soon'}</span></div><button className="icon-action" title="Prepare WhatsApp reminder" onClick={() => props.onReminder(s, f)}><MessageCircle size={16}/></button></div>; })}</div> : <EmptyState icon={<CheckCircle2 size={21}/>} title="All caught up" copy="No fee balances need attention for this month."/>}</section>
    </div>
    <div className="quick-links"><span>QUICK ACTIONS</span><button onClick={props.onAttendance}><CalendarCheck size={17}/> Mark attendance</button><button onClick={() => props.go('Fee Management')}><Receipt size={17}/> Manage monthly fees</button><button onClick={() => props.go('Analytics')}><BarChart3 size={17}/> Review analytics</button></div>
  </>;
}

function EmptyState({ icon, title, copy, action }: { icon: ReactNode; title: string; copy: string; action?: ReactNode }) { return <div className="empty-state"><div>{icon}</div><b>{title}</b><p>{copy}</p>{action}</div>; }
function StudentsPage(props: { data: AppData; query: string; setQuery: (s: string) => void; filterClass: string; setFilterClass: (s: string) => void; filterStatus: string; setFilterStatus: (s: string) => void; onAdd: () => void; onEdit: (s: Student) => void; onView: (s: Student) => void; onStatus: (s: Student, st: StudentStatus) => void; onExport: () => void }) {
  const rows = props.data.students.filter(s => `${s.full_name} ${s.student_code} ${s.guardian_name} ${s.guardian_phone}`.toLowerCase().includes(props.query.toLowerCase()) && (props.filterClass === 'All classes' || s.class_id === props.filterClass) && (props.filterStatus === 'All statuses' || s.status === props.filterStatus));
  return <><div className="section-toolbar"><div className="toolbar-search"><Search size={16}/><input value={props.query} onChange={e => props.setQuery(e.target.value)} placeholder="Search students, ID or guardian"/></div><select value={props.filterClass} onChange={e => props.setFilterClass(e.target.value)}><option>All classes</option>{props.data.classes.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select><select value={props.filterStatus} onChange={e => props.setFilterStatus(e.target.value)}><option>All statuses</option><option>Active</option><option>Inactive</option><option>Left Tuition</option></select><button className="button ghost-button" onClick={props.onExport}><Download size={15}/> Export CSV</button><button className="button primary-button" onClick={props.onAdd}><Plus size={16}/> Add student</button></div>
    <section className="panel table-panel"><PanelHeading title="Student directory" detail={`${rows.length} profiles · ${props.data.students.filter(s => s.status === 'Active').length} active students`}/><div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>CLASS</th><th>GUARDIAN CONTACT</th><th>MONTHLY FEE</th><th>STATUS</th><th/></tr></thead><tbody>{rows.map(s => <tr key={s.id}><td><button className="student-name-link" onClick={() => props.onView(s)}><span className="student-avatar">{initials(s.full_name)}</span><span><b>{s.full_name}</b><small>{s.student_code}</small></span></button></td><td><span className="class-pill">{props.data.classes.find(c => c.id === s.class_id)?.name ?? '—'}</span></td><td><div className="contact-cell"><b>{s.guardian_name || 'Not added'}</b><span>{s.guardian_phone || 'No phone recorded'}</span></div></td><td><b className="table-currency">{currency(feeFor(s, props.data.classes))}</b><span className="muted-line">per month</span></td><td><span className={`state-pill state-${s.status === 'Active' ? 'active' : s.status === 'Inactive' ? 'inactive' : 'left'}`}><i/>{s.status}</span></td><td><div className="row-actions"><button className="icon-action" title="Edit student" onClick={() => props.onEdit(s)}><Pencil size={15}/></button><select aria-label={`Change status for ${s.full_name}`} value={s.status} onChange={e => props.onStatus(s, e.target.value as StudentStatus)}><option>Active</option><option>Inactive</option><option>Left Tuition</option></select></div></td></tr>)}</tbody></table></div>{rows.length === 0 && <EmptyState icon={<Users size={21}/>} title="No students match" copy="Try a different search or add a student to your roster." action={<button className="button primary-button" onClick={props.onAdd}><Plus size={15}/> Add student</button>}/>}<div className="table-foot"><span>Student history stays available when a student leaves.</span><span><ShieldCheck size={13}/> Teacher-managed profiles</span></div></section></>;
}

function StudentProfile({ data, student, onAttendanceDate }: { data: AppData; student: Student; onAttendanceDate: (date: string) => void }) {
  const records = data.attendance.filter(a => a.student_id === student.id).map(a => ({ record: a, session: data.sessions.find(s => s.id === a.session_id) })).filter(x => x.session);
  const countable = records.filter(x => x.record.status !== 'On Leave').length;
  const attended = records.filter(x => x.record.status === 'Present' || x.record.status === 'Late').length;
  const attendancePercent = countable ? Math.round(attended / countable * 100) : 0;
  const fees = data.fees.filter(f => f.student_id === student.id).sort((a, b) => b.fee_month.localeCompare(a.fee_month)).slice(0, 5);
  const chart = Array.from({ length: 6 }, (_, i) => {
    const key = dateForMonth(i - 5); const rows = records.filter(x => x.session?.attendance_date.slice(0, 7) === key.slice(0, 7));
    const sessions = rows.filter(x => x.record.status !== 'On Leave');
    return { month: shortMonth(key), percent: sessions.length ? Math.round(sessions.filter(x => x.record.status === 'Present' || x.record.status === 'Late').length / sessions.length * 100) : 0 };
  });
  const now = new Date(); const year = now.getFullYear(); const currentMonth = now.getMonth();
  const firstWeekday = new Date(year, currentMonth, 1).getDay(); const days = new Date(year, currentMonth + 1, 0).getDate();
  const dateStatus = new Map(records.map(x => [x.session?.attendance_date, x.record.status]));
  return <div className="student-profile-content">
    <div className="student-profile-hero"><div className="profile-avatar profile-hero-avatar">{initials(student.full_name)}</div><div><h3>{student.full_name}</h3><span>{student.student_code} · {data.classes.find(c => c.id === student.class_id)?.name ?? 'Unassigned'}</span><span className={`state-pill state-${student.status === 'Active' ? 'active' : student.status === 'Inactive' ? 'inactive' : 'left'}`}><i/>{student.status}</span></div><div className="profile-fee"><small>MONTHLY FEE</small><b>{currency(feeFor(student, data.classes))}</b></div></div>
    <div className="student-profile-stats"><div><span>ATTENDANCE</span><b>{countable ? `${attendancePercent}%` : '—'}</b></div><div><span>PRESENT + LATE</span><b>{attended}</b></div><div><span>ABSENT</span><b>{records.filter(x => x.record.status === 'Absent').length}</b></div><div><span>ON LEAVE</span><b>{records.filter(x => x.record.status === 'On Leave').length}</b></div></div>
    <div className="profile-detail-grid"><section className="profile-detail-card"><div className="profile-detail-heading"><b>Monthly attendance</b><span>Countable sessions only</span></div><div className="profile-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{ left: -28, right: 5, top: 8, bottom: 0 }}><CartesianGrid stroke="#f0eff6" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#9d9bab' }}/><YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 8, fill: '#aaa8b6' }}/><Tooltip formatter={(value: number) => `${value}%`}/><Bar dataKey="percent" fill="#25b28e" radius={[4, 4, 0, 0]} barSize={18}/></BarChart></ResponsiveContainer></div></section><section className="profile-detail-card"><div className="profile-detail-heading"><b>{now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b><span>Attendance calendar</span></div><div className="calendar-grid"><div className="calendar-weekdays">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={`${d}-${i}`}>{d}</span>)}</div><div className="calendar-days">{Array.from({ length: firstWeekday }, (_, i) => <i key={`blank-${i}`}/>)}{Array.from({ length: days }, (_, i) => { const date = `${year}-${String(currentMonth + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`; const status = dateStatus.get(date); return <button key={date} className={`calendar-day ${status ? `calendar-${status.toLowerCase().replace(' ', '-')}` : 'calendar-none'}`} title={`${date}${status ? ` · ${status}` : ' · No attendance recorded'}`} onClick={() => onAttendanceDate(date)}>{i + 1}</button>; })}</div></div><div className="calendar-legend"><span><i className="calendar-present"/> Present</span><span><i className="calendar-absent"/> Absent</span><span><i className="calendar-late"/> Late</span><span><i className="calendar-leave"/> Leave</span></div></section></div>
    <section className="profile-fee-history"><div className="profile-detail-heading"><b>Recent fee history</b><span>{fees.length} latest records</span></div>{fees.length ? fees.map(f => <div className="profile-fee-row" key={f.id}><span>{new Date(`${f.fee_month.slice(0, 7)}-02`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span><b>{currency(f.amount_due)}</b><span>Paid {currency(paidFor(f, data.payments))}</span><FeeBadge status={statusFor(f, data.payments)}/></div>) : <div className="profile-no-history">No fee records yet.</div>}</section>
    <div className="profile-detail-footer"><span>{student.guardian_name ? `Guardian · ${student.guardian_name}` : 'Guardian details not added'}{student.guardian_phone ? ` · ${student.guardian_phone}` : ''}{student.school_name ? ` · ${student.school_name}` : ''}{student.board ? ` · ${student.board}` : ''}</span><button className="button ghost-button tiny-button" onClick={() => onAttendanceDate(today())}><CalendarCheck size={13}/> Open attendance</button></div>
  </div>;
}

function AttendancePage(props: { data: AppData; selectedDate: string; setSelectedDate: (s: string) => void; selectedClass: string; setSelectedClass: (s: string) => void; draft: Record<string, AttendanceStatus>; setDraft: (r: Record<string, AttendanceStatus>) => void; remarks: Record<string, string>; setRemarks: (r: Record<string, string>) => void; onAll: (s: AttendanceStatus | null) => void; onSave: () => void; onExport: () => void }) {
  const students = props.data.students.filter(s => s.status === 'Active' && s.class_id === props.selectedClass);
  const marked = students.filter(s => props.draft[s.id]); const count = (status: AttendanceStatus) => students.filter(s => props.draft[s.id] === status).length;
  const classesWithSession = props.data.sessions.filter(s => s.attendance_date === props.selectedDate);
  const prior = props.data.sessions.find(s => s.class_id === props.selectedClass && s.attendance_date === props.selectedDate);
  const statusValues: AttendanceStatus[] = ['Present', 'Absent', 'Late', 'On Leave'];
  const history = props.data.sessions.filter(s => s.class_id === props.selectedClass).sort((a, b) => b.attendance_date.localeCompare(a.attendance_date)).slice(0, 8);
  return <><div className="attendance-summary"><div><span>ACTIVE IN CLASS</span><b>{students.length}</b><i className="summary-icon violet-icon"><Users size={17}/></i></div><div><span>PRESENT + LATE</span><b>{count('Present') + count('Late')}</b><i className="summary-icon mint-icon"><CheckCircle2 size={17}/></i></div><div><span>ABSENT TODAY</span><b>{count('Absent')}</b><i className="summary-icon rose-icon"><Clock3 size={17}/></i></div><div><span>ON LEAVE</span><b>{count('On Leave')}</b><i className="summary-icon amber-icon"><CalendarDays size={17}/></i></div></div>
    <section className="panel attendance-workspace"><div className="attendance-toolbar"><div><h2>Daily roll call</h2><p>Choose a class and mark each student in a few taps.</p></div><div className="attendance-selects"><label><span>CLASS</span><select value={props.selectedClass} onChange={e => props.setSelectedClass(e.target.value)}>{props.data.classes.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label><label><span>DATE</span><input type="date" value={props.selectedDate} onChange={e => props.setSelectedDate(e.target.value)}/></label></div></div><div className="attendance-actions"><div className="quick-mark"><button onClick={() => props.onAll('Present')}><Check size={14}/> Mark all present</button><button onClick={() => props.onAll('Absent')}><X size={14}/> Mark all absent</button><button onClick={() => props.onAll(null)}><RotateCcw size={14}/> Reset</button></div><div className="attendance-actions-right"><span>{marked.length} of {students.length} marked</span><button className="button ghost-button" onClick={props.onExport}><Download size={14}/> Export</button><button className="button ghost-button print-action" onClick={() => window.print()}>Print</button><button className="button primary-button" onClick={props.onSave}><Check size={15}/> Save attendance</button></div></div><div className="attendance-table"><div className="attendance-head"><span>STUDENT</span><span>STATUS</span><span>REMARKS</span></div>{students.map(s => <div className="attendance-row" key={s.id}><div className="table-student"><div className="student-avatar">{initials(s.full_name)}</div><div><b>{s.full_name}</b><span>{s.student_code}</span></div></div><div className="attendance-status-options">{statusValues.map(status => <button key={status} className={`attendance-choice ${props.draft[s.id] === status ? `choice-${status.toLowerCase().replace(' ', '-')}` : ''}`} title={status} aria-label={`${s.full_name}: ${status}`} onClick={() => props.setDraft({ ...props.draft, [s.id]: status })}><i/>{status}</button>)}</div><input className="remark-input" value={props.remarks[s.id] ?? ''} onChange={e => props.setRemarks({ ...props.remarks, [s.id]: e.target.value })} placeholder="Add note…"/></div>)}{!students.length && <EmptyState icon={<Users size={21}/>} title="No active students in this class" copy="Add an active student to start taking attendance."/>}</div><div className="attendance-bottom"><span>{prior ? <><CheckCircle2 size={14}/> Saved for {props.selectedDate}</> : <><Clock3 size={14}/> Not saved yet</>} · {classesWithSession.length} of {props.data.classes.length} classes have a session on this date</span><button onClick={props.onSave} className="button primary-button"><Check size={15}/> Save class attendance</button></div></section>
    <section className="panel table-panel attendance-history"><PanelHeading title="Recent class history" detail={`${props.data.classes.find(c => c.id === props.selectedClass)?.name ?? 'Class'} · latest saved sessions`} /><div className="table-scroll"><table><thead><tr><th>DATE</th><th>STUDENTS MARKED</th><th>PRESENT + LATE</th><th>ABSENT</th><th>ON LEAVE</th><th>ATTENDANCE</th><th/></tr></thead><tbody>{history.map(session => { const records = props.data.attendance.filter(a => a.session_id === session.id); const countable = records.filter(a => a.status !== 'On Leave').length; const attended = records.filter(a => a.status === 'Present' || a.status === 'Late').length; const percent = countable ? Math.round(attended / countable * 100) : 0; return <tr key={session.id}><td>{new Date(`${session.attendance_date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</td><td>{records.length}</td><td className="mint-text">{attended}</td><td>{records.filter(a => a.status === 'Absent').length}</td><td>{records.filter(a => a.status === 'On Leave').length}</td><td><b>{percent}%</b></td><td><button className="button ghost-button tiny-button" onClick={() => props.setSelectedDate(session.attendance_date)}>View date</button></td></tr>; })}</tbody></table></div>{!history.length && <EmptyState icon={<CalendarDays size={20}/>} title="No saved sessions yet" copy="Save today's roll call and sessions will appear here."/>}</section>
    <div className="attendance-tip"><div><CalendarCheck size={17}/></div><span><b>Attendance percentage</b> counts Present and Late sessions. On Leave is excluded from countable sessions.</span></div>
  </>;
}

function ClassesPage(props: { data: AppData; name: string; setName: (s: string) => void; fee: string; setFee: (s: string) => void; onAdd: (e: FormEvent) => void; onEditFee: (c: TuitionClass) => void; onRename: (c: TuitionClass) => void }) {
  return <><div className="class-overview-grid">{props.data.classes.map((c, i) => { const members = props.data.students.filter(s => s.class_id === c.id && s.status === 'Active'); return <article className="class-card" key={c.id}><div className={`class-card-top card-tone-${i % 5}`}><div className="class-card-badge"><GraduationCap size={19}/></div><div className="card-actions"><button className="light-icon-button" onClick={() => props.onRename(c)} title="Rename class"><Pencil size={14}/></button><button className="light-icon-button" onClick={() => props.onEditFee(c)} title="Edit monthly fee"><CircleDollarSign size={15}/></button></div></div><div className="class-card-body"><div className="class-card-title"><h2>{c.name}</h2><span>{members.length} active</span></div><div className="class-card-rate"><span>Monthly class fee</span><b>{currency(c.monthly_fee)}</b></div><div className="class-avatar-row">{members.slice(0, 4).map(s => <div title={s.full_name} key={s.id} className="student-avatar tiny-avatar">{initials(s.full_name)}</div>)}{members.length > 4 && <span>+{members.length - 4}</span>}{!members.length && <small>No active students yet</small>}</div></div></article>; })}<form className="add-class-card" onSubmit={props.onAdd}><div className="add-class-icon"><Plus size={18}/></div><h2>Create a class</h2><p>Set a default monthly fee. Student overrides can be added in each profile.</p><label>Class name<input required value={props.name} onChange={e => props.setName(e.target.value)} placeholder="e.g. Class 11"/></label><label>Monthly fee (₹)<input type="number" min="0" value={props.fee} onChange={e => props.setFee(e.target.value)}/></label><button className="button primary-button"><Plus size={15}/> Add class</button></form></div>
    <section className="panel table-panel class-fee-table"><PanelHeading title="Class fee structure" detail="Class rates are used as the default when a monthly fee is generated."/><div className="table-scroll"><table><thead><tr><th>CLASS</th><th>ACTIVE STUDENTS</th><th>EXPECTED MONTHLY</th><th>INDIVIDUAL OVERRIDES</th><th/></tr></thead><tbody>{props.data.classes.map(c => { const members = props.data.students.filter(s => s.class_id === c.id && s.status === 'Active'); const expected = members.reduce((sum, s) => sum + feeFor(s, props.data.classes), 0); return <tr key={c.id}><td><span className="class-pill">{c.name}</span></td><td>{members.length}</td><td><b>{currency(expected)}</b></td><td>{members.filter(s => s.monthly_fee_override !== null).length}</td><td><div className="row-actions"><button className="button ghost-button tiny-button" onClick={() => props.onRename(c)}><Pencil size={13}/> Rename</button><button className="button ghost-button tiny-button" onClick={() => props.onEditFee(c)}><CircleDollarSign size={13}/> Edit rate</button></div></td></tr>; })}</tbody></table></div></section></>;
}

function FeePage(props: { data: AppData; month: string; setMonth: (s: string) => void; onGenerate: () => void; onPay: (f: Fee) => void; onWaive: (f: Fee) => void; onAdjust: (f: Fee) => void; onReminder: (s: Student, f: Fee, k?: string) => void; onExport: () => void }) {
  const key = props.month.slice(0, 7); const fees = props.data.fees.filter(f => f.fee_month.slice(0, 7) === key); const students = props.data.students.filter(s => s.status === 'Active' && s.admitted_on && s.admitted_on.slice(0, 7) <= key);
  return <><div className="fee-toolbar"><div className="month-picker"><CalendarDays size={16}/><input type="month" value={key} onChange={e => props.setMonth(`${e.target.value}-01`)}/></div><div className="fee-toolbar-actions"><button className="button ghost-button" onClick={props.onExport}><Download size={15}/> Export CSV</button><button className="button primary-button" onClick={props.onGenerate}><Plus size={15}/> Generate missing fees</button></div></div><div className="fee-kpis"><div><span>MONTHLY RECORDS</span><b>{fees.length}<small> / {students.length} active</small></b></div><div><span>EXPECTED</span><b>{currency(fees.reduce((s, f) => s + (f.waived ? 0 : f.amount_due), 0))}</b></div><div><span>COLLECTED</span><b className="mint-text">{currency(fees.reduce((s, f) => s + paidFor(f, props.data.payments), 0))}</b></div><div><span>REMAINING</span><b className="amber-text">{currency(fees.reduce((s, f) => s + balanceFor(f, props.data.payments), 0))}</b></div></div>
    <section className="panel table-panel"><PanelHeading title="Monthly fee ledger" detail="Record manual payments, partial payments and teacher-prepared reminders."/><div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>FEE MONTH</th><th>FEE AMOUNT</th><th>PAID</th><th>BALANCE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{students.map(s => { const f = fees.find(x => x.student_id === s.id); if (!f) return <tr key={s.id}><td><div className="table-student"><div className="student-avatar">{initials(s.full_name)}</div><div><b>{s.full_name}</b><span>{props.data.classes.find(c => c.id === s.class_id)?.name}</span></div></div></td><td>{new Date(`${key}-02`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</td><td>{currency(feeFor(s, props.data.classes))}</td><td>—</td><td>—</td><td><span className="state-pill state-inactive"><i/>Not generated</span></td><td><button className="button ghost-button tiny-button" onClick={props.onGenerate}><Plus size={13}/> Generate</button></td></tr>; const status = statusFor(f, props.data.payments); return <tr key={s.id}><td><div className="table-student"><div className="student-avatar">{initials(s.full_name)}</div><div><b>{s.full_name}</b><span>{props.data.classes.find(c => c.id === s.class_id)?.name}</span></div></div></td><td>{new Date(`${key}-02`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</td><td>{currency(f.amount_due)}</td><td>{currency(paidFor(f, props.data.payments))}</td><td><b className={balanceFor(f, props.data.payments) ? 'amber-text' : 'mint-text'}>{currency(balanceFor(f, props.data.payments))}</b></td><td><FeeBadge status={status}/></td><td><div className="ledger-actions">{balanceFor(f, props.data.payments) > 0 && <button className="button tiny-button collect-button" onClick={() => props.onPay(f)}><Plus size={13}/> Payment</button>}<button className="icon-action" title="Adjust fee amount" onClick={() => props.onAdjust(f)}><Pencil size={14}/></button><button className="icon-action" title="Waive or restore fee" onClick={() => props.onWaive(f)}><CircleDollarSign size={14}/></button>{balanceFor(f, props.data.payments) > 0 && <button className="icon-action" title="Prepare WhatsApp reminder" onClick={() => props.onReminder(s, f)}><MessageCircle size={15}/></button>}</div></td></tr>; })}</tbody></table></div>{!students.length && <EmptyState icon={<Receipt size={21}/>} title="No active students" copy="Add students to create monthly fee records."/>}<div className="table-foot"><span>Payment entries are recorded manually by the teacher.</span><span>No online checkout or payment proof uploads</span></div></section></>;
}
function FeeBadge({ status }: { status: string }) { const cls = status === 'Paid' ? 'paid' : status === 'Partial' ? 'partial' : status === 'Overdue' ? 'overdue' : status === 'Waived' ? 'waived' : 'unpaid'; return <span className={`fee-badge fee-${cls}`}><i/>{status}</span>; }

function DuesPage(props: { data: AppData; onPay: (f: Fee) => void; onWaive: (f: Fee) => void; onReminder: (s: Student, f: Fee, k?: string) => void }) {
  const dues = props.data.fees.filter(f => balanceFor(f, props.data.payments) > 0 && !f.waived).sort((a, b) => a.due_date.localeCompare(b.due_date)); const total = dues.reduce((s, f) => s + balanceFor(f, props.data.payments), 0); const overdue = dues.filter(f => statusFor(f, props.data.payments) === 'Overdue');
  const byClass = props.data.classes.map(c => ({ ...c, total: dues.filter(f => props.data.students.find(s => s.id === f.student_id)?.class_id === c.id).reduce((s, f) => s + balanceFor(f, props.data.payments), 0) })).filter(c => c.total);
  return <><div className="dues-overview"><div className="dues-total"><div><span>TOTAL OUTSTANDING</span><b>{currency(total)}</b><small>Across {dues.length} fee records</small></div><div className="dues-total-icon"><Wallet size={22}/></div></div><div className="dues-stat"><span>PAST DUE</span><b>{currency(overdue.reduce((s, f) => s + balanceFor(f, props.data.payments), 0))}</b><small>{overdue.length} overdue fees</small></div><div className="dues-stat"><span>PARTIALLY PAID</span><b>{dues.filter(f => paidFor(f, props.data.payments) > 0).length}</b><small>With payment received</small></div></div><div className="dues-grid"><section className="panel table-panel"><PanelHeading title="Outstanding balances" detail="Follow up with a manual payment entry or open a WhatsApp reminder."/><div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>MONTH</th><th>CLASS</th><th>OUTSTANDING</th><th>DUE DATE</th><th>STATUS</th><th/></tr></thead><tbody>{dues.map(f => { const s = props.data.students.find(x => x.id === f.student_id); if (!s) return null; const status = statusFor(f, props.data.payments); return <tr key={f.id}><td><div className="table-student"><div className="student-avatar">{initials(s.full_name)}</div><div><b>{s.full_name}</b><span>{s.student_code}</span></div></div></td><td>{new Date(`${f.fee_month.slice(0, 7)}-02`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</td><td>{props.data.classes.find(c => c.id === s.class_id)?.name}</td><td><b className="amber-text">{currency(balanceFor(f, props.data.payments))}</b></td><td>{new Date(`${f.due_date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td><td><FeeBadge status={status}/></td><td><div className="ledger-actions"><button className="button tiny-button collect-button" onClick={() => props.onPay(f)}>Record payment</button><button className="icon-action" title="WhatsApp reminder" onClick={() => props.onReminder(s, f, status === 'Overdue' ? 'Overdue fee' : 'Fee due')}><MessageCircle size={15}/></button><button className="icon-action" title="Waive fee" onClick={() => props.onWaive(f)}><CircleDollarSign size={14}/></button></div></td></tr>; })}</tbody></table></div>{!dues.length && <EmptyState icon={<CheckCircle2 size={21}/>} title="No outstanding dues" copy="All recorded fee balances are settled."/>}</section><section className="panel class-dues-panel"><PanelHeading title="Dues by class" detail="Outstanding balance per group"/>{byClass.length ? byClass.map((c, i) => <div className="class-due-row" key={c.id}><span className={`class-color c${i % 5}`}>{c.name.replace('Class ', '')}</span><div><b>{c.name}</b><div className="meter"><i style={{ width: `${Math.max(6, c.total / Math.max(1, total) * 100)}%` }}/></div></div><strong>{currency(c.total)}</strong></div>) : <EmptyState icon={<Wallet size={19}/>} title="Nothing due" copy="Balances will appear here when fees are outstanding."/>}</section></div></>;
}

function AnalyticsPage({ data }: { data: AppData }) {
  const trend = Array.from({ length: 12 }, (_, i) => { const key = dateForMonth(i - 11); const rows = data.fees.filter(f => f.fee_month.slice(0, 7) === key.slice(0, 7)); return { month: shortMonth(key), collected: rows.reduce((s, f) => s + paidFor(f, data.payments), 0), expected: rows.reduce((s, f) => s + (f.waived ? 0 : f.amount_due), 0) }; });
  const attendanceTrend = Array.from({ length: 6 }, (_, i) => { const key = dateForMonth(i - 5); const sessions = data.sessions.filter(s => s.attendance_date.slice(0, 7) === key.slice(0, 7)); const rows = data.attendance.filter(a => sessions.some(s => s.id === a.session_id) && a.status !== 'On Leave'); return { month: shortMonth(key), percent: rows.length ? Math.round(rows.filter(a => a.status === 'Present' || a.status === 'Late').length / rows.length * 100) : 0 }; });
  const classData = data.classes.map(c => { const studentIds = data.students.filter(s => s.class_id === c.id && s.status === 'Active').map(s => s.id); const records = data.attendance.filter(a => studentIds.includes(a.student_id) && a.status !== 'On Leave'); return { name: c.name, count: studentIds.length, attendance: records.length ? Math.round(records.filter(a => a.status === 'Present' || a.status === 'Late').length / records.length * 100) : 0 }; });
  const methods = ['UPI', 'Cash', 'Bank transfer', 'Other'].map(method => ({ name: method, value: data.payments.filter(p => p.method === method).reduce((s, p) => s + p.amount, 0) })).filter(x => x.value);
  const joined = Array.from({ length: 6 }, (_, i) => { const key = dateForMonth(i - 5); return { month: shortMonth(key), students: data.students.filter(s => s.admitted_on.slice(0, 7) === key.slice(0, 7)).length }; });
  const totalCollected = data.payments.reduce((s, p) => s + Number(p.amount), 0); const totalExpected = data.fees.reduce((s, f) => s + (f.waived ? 0 : Number(f.amount_due)), 0);
  return <><div className="analytics-kpis"><div><span>FEES COLLECTED</span><b>{currency(totalCollected)}</b><small>Across recorded fee months</small></div><div><span>EXPECTED FEES</span><b>{currency(totalExpected)}</b><small>{data.fees.length} fee records</small></div><div><span>ACTIVE STUDENTS</span><b>{data.students.filter(s => s.status === 'Active').length}</b><small>{data.students.filter(s => s.status === 'Left Tuition').length} left tuition</small></div><div><span>ATTENDANCE RECORDS</span><b>{data.attendance.length}</b><small>Present, absent, late and leave</small></div></div><div className="analytics-grid"><section className="panel analytics-wide"><PanelHeading title="Collection trend" detail="Recorded payments compared to generated monthly fees"/><div className="analytics-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}><CartesianGrid stroke="#edf0f6" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9aa4b3' }}/><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9aa4b3' }}/><Tooltip formatter={(v: number) => currency(v)} contentStyle={{ borderRadius: 10, border: '1px solid #eceef4' }}/><Line dataKey="expected" stroke="#bdb2fc" strokeWidth={2} strokeDasharray="5 4" dot={false}/><Line dataKey="collected" stroke="#755cf2" strokeWidth={3} dot={{ r: 3, fill: '#755cf2', stroke: 'white', strokeWidth: 2 }}/></LineChart></ResponsiveContainer></div></section><section className="panel"><PanelHeading title="Attendance trend" detail="Present + Late · leave excluded"/><div className="analytics-chart short-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={attendanceTrend} margin={{ left: -21, right: 7, top: 10, bottom: 0 }}><CartesianGrid stroke="#f0f1f6" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#a1a8b4' }}/><YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 8, fill: '#a1a8b4' }}/><Tooltip formatter={(v: number) => `${v}%`}/><Line dataKey="percent" stroke="#20aa88" strokeWidth={3} dot={{ r: 3, fill: '#20aa88', stroke: 'white', strokeWidth: 2 }}/></LineChart></ResponsiveContainer></div></section><section className="panel"><PanelHeading title="Attendance by class" detail="Based on recorded countable sessions"/><div className="analytics-chart short-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={classData} layout="vertical" margin={{ left: -12, right: 15, top: 4, bottom: 0 }}><CartesianGrid stroke="#f0f1f6" horizontal={false}/><XAxis type="number" domain={[0, 100]} tick={{ fontSize: 9, fill: '#a1a8b4' }} axisLine={false} tickLine={false}/><YAxis type="category" dataKey="name" width={57} tick={{ fontSize: 9, fill: '#8e98a5' }} axisLine={false} tickLine={false}/><Tooltip formatter={(v: number) => `${v}%`}/><Bar dataKey="attendance" fill="#21b38c" radius={[0, 6, 6, 0]} barSize={14}/></BarChart></ResponsiveContainer></div></section><section className="panel"><PanelHeading title="Payment methods" detail="Payment mix from recorded receipts"/>{methods.length ? <div className="payment-mix"><div className="donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={methods} dataKey="value" nameKey="name" innerRadius="65%" outerRadius="90%" paddingAngle={4} stroke="none">{methods.map((x, i) => <Cell key={x.name} fill={paymentColors[i % paymentColors.length]}/>)}</Pie><Tooltip formatter={(v: number) => currency(v)}/></PieChart></ResponsiveContainer><div className="donut-center"><b>{methods.length}</b><span>methods</span></div></div><div className="method-legend">{methods.map((x, i) => <div key={x.name}><span><i style={{ background: paymentColors[i % paymentColors.length] }}/>{x.name}</span><b>{currency(x.value)}</b></div>)}</div></div> : <EmptyState icon={<CircleDollarSign size={18}/>} title="No payments recorded" copy="Payment method mix will appear here."/>}</section><section className="panel"><PanelHeading title="Student growth" detail="Admissions recorded by month"/><div className="analytics-chart short-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={joined} margin={{ left: -23, right: 5, top: 8, bottom: 0 }}><CartesianGrid stroke="#f0f1f6" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#a1a8b4' }}/><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#a1a8b4' }}/><Tooltip/><Bar dataKey="students" fill="#f2a94f" radius={[5, 5, 0, 0]} barSize={25}/></BarChart></ResponsiveContainer></div></section></div></>;
}

function NotificationsPage({ data, onAttendance, onDues }: { data: AppData; onAttendance: () => void; onDues: () => void }) {
  const noToday = !data.sessions.some(s => s.attendance_date === today()); const overdue = data.fees.filter(f => statusFor(f, data.payments) === 'Overdue').length;
  return <><div className="notification-summary"><div><div className="notification-summary-icon purple-icon"><CalendarCheck size={18}/></div><div><b>{noToday ? 'Attendance not marked today' : 'Attendance is underway'}</b><span>{noToday ? 'You have not saved any class attendance for today.' : `${data.sessions.filter(s => s.attendance_date === today()).length} class sessions have attendance saved today.`}</span></div><button className="button ghost-button tiny-button" onClick={onAttendance}>{noToday ? 'Mark attendance' : 'Review'}</button></div><div><div className="notification-summary-icon amber-icon"><Wallet size={18}/></div><div><b>{overdue ? `${overdue} fee records overdue` : 'No overdue fee records'}</b><span>{overdue ? 'Review outstanding balances and follow up when convenient.' : 'Your overdue ledger is clear.'}</span></div><button className="button ghost-button tiny-button" onClick={onDues}>View dues</button></div></div><section className="panel table-panel"><PanelHeading title="Reminder history" detail="Teacher-prepared WhatsApp reminder activity"/>{data.reminders.length ? <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>REMINDER</th><th>FEE PERIOD</th><th>PREPARED</th></tr></thead><tbody>{data.reminders.map(r => { const s = data.students.find(x => x.id === r.student_id); const f = data.fees.find(x => x.id === r.fee_id); return <tr key={r.id}><td><div className="table-student"><div className="student-avatar">{initials(s?.full_name ?? '')}</div><div><b>{s?.full_name}</b><span>{s?.guardian_phone}</span></div></div></td><td><span className="reminder-label"><MessageCircle size={14}/>{r.kind}</span></td><td>{f ? new Date(`${f.fee_month.slice(0, 7)}-02`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : '—'}</td><td>{new Date(r.prepared_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td></tr>; })}</tbody></table></div> : <EmptyState icon={<Bell size={20}/>} title="No reminders yet" copy="Reminders are prepared by the teacher from the fee or dues pages."/>}</section><div className="notification-note"><ShieldCheck size={16}/><span>EduLedger does not send guardian notifications automatically. WhatsApp reminders open a message for the teacher to review and send.</span></div></>;
}

function SettingsPage(props: { live: boolean; teacherName: string; setTeacherName: (s: string) => void; teacherPhone: string; setTeacherPhone: (s: string) => void; onSave: () => void }) {
  return <div className="settings-layout"><section className="panel settings-panel"><PanelHeading title="Teacher profile" detail="Contact details kept for your private workspace."/><div className="settings-form"><div className="settings-profile"><div className="profile-avatar large-profile">{initials(props.teacherName)}</div><div><b>{props.teacherName}</b><span>Teacher administrator</span></div></div><label>Teacher name<input value={props.teacherName} onChange={e => props.setTeacherName(e.target.value)}/></label><label>Registered phone<input value={props.teacherPhone} onChange={e => props.setTeacherPhone(e.target.value)} placeholder="Phone verified through Supabase Auth" disabled={props.live}/></label><label>Tuition center<input defaultValue="Bright Future Academy"/></label><label>Currency<select defaultValue="INR"><option value="INR">Indian Rupee (₹)</option></select></label><div className="settings-message"><CheckCircle2 size={16}/><span>Fee payments are entered manually. No online checkout, QR payment or proof upload is enabled.</span></div><div className="wide-field"><button className="button primary-button" onClick={props.onSave}><Check size={15}/> Save teacher profile</button></div></div></section><section className="panel settings-panel"><PanelHeading title="Workspace & privacy" detail="Your teacher-only access and record preferences."/><div className="privacy-list"><div><div className="privacy-icon"><ShieldCheck size={17}/></div><div><b>Teacher-only access</b><span>{props.live ? 'Phone OTP and teacher allowlist are enabled.' : 'Set Supabase credentials and an approved teacher account to enable login.'}</span></div><span className={`privacy-status ${props.live ? 'enabled' : ''}`}>{props.live ? 'Enabled' : 'Setup needed'}</span></div><div><div className="privacy-icon"><CalendarCheck size={17}/></div><div><b>Attendance policy</b><span>Present and Late count as attended. On Leave is excluded.</span></div><span className="privacy-status enabled">Default</span></div><div><div className="privacy-icon"><MessageCircle size={17}/></div><div><b>WhatsApp reminders</b><span>Teacher reviews each message and sends it manually.</span></div><span className="privacy-status enabled">Manual</span></div></div></section><section className="panel setup-panel"><div className="setup-icon"><Activity size={18}/></div><div><h2>{props.live ? 'Supabase connection configured' : 'Connect your private database'}</h2><p>{props.live ? 'Supabase is configured for OTP authentication and persistent teacher records. Confirm the schema has been applied before using live records.' : 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your deployment environment, then apply supabase/schema.sql. Phone OTP must be enabled in Supabase Auth.'}</p><div className="setup-env"><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_ANON_KEY</code></div></div></section></div>;
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) { return <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><section className="modal-card"><div className="modal-heading"><div><span>EDULEDGER · PRIVATE RECORD</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19}/></button></div>{children}</section></div>; }

export default App;

