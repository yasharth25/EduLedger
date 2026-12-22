export type StudentStatus = 'Active' | 'Inactive' | 'Left Tuition';
export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'On Leave';
export type FeeStatus = 'Paid' | 'Partial' | 'Unpaid' | 'Overdue' | 'Waived';

export type TuitionClass = { id: string; name: string; monthly_fee: number };
export type Student = {
  id: string; student_code: string; full_name: string; class_id: string;
  guardian_name: string; guardian_phone: string; alternate_phone?: string;
  address?: string; school_name?: string; board?: string; monthly_fee_override: number | null;
  admitted_on: string; left_on?: string | null; status: StudentStatus; notes?: string;
};
export type Fee = { id: string; student_id: string; fee_month: string; amount_due: number; due_date: string; waived: boolean; waiver_reason?: string | null; notes?: string | null };
export type Payment = { id: string; fee_record_id: string; amount: number; method: string; paid_on: string; note?: string };
export type AttendanceSession = { id: string; class_id: string; attendance_date: string; session_name?: string };
export type AttendanceRecord = { id: string; session_id: string; student_id: string; status: AttendanceStatus; remarks?: string };
export type ReminderLog = { id: string; student_id: string; fee_id: string; prepared_at: string; kind: string };
export type AppData = { classes: TuitionClass[]; students: Student[]; fees: Fee[]; payments: Payment[]; sessions: AttendanceSession[]; attendance: AttendanceRecord[]; reminders: ReminderLog[] };

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
export const dateForMonth = (offset: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); return monthKey(d); };
export const shortMonth = (value: string) => new Date(`${value.slice(0, 7)}-02T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });
export const currency = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;
export const feeFor = (s: Student, classes: TuitionClass[]) => s.monthly_fee_override ?? classes.find(c => c.id === s.class_id)?.monthly_fee ?? 0;
export const paidFor = (fee: Fee, payments: Payment[]) => payments.filter(p => p.fee_record_id === fee.id).reduce((sum, p) => sum + Number(p.amount), 0);
export const balanceFor = (fee: Fee, payments: Payment[]) => fee.waived ? 0 : Math.max(0, Number(fee.amount_due) - paidFor(fee, payments));
export const statusFor = (fee: Fee, payments: Payment[]): FeeStatus => {
  if (fee.waived) return 'Waived';
  const paid = paidFor(fee, payments);
  if (paid >= fee.amount_due) return 'Paid';
  if (paid > 0) return 'Partial';
  if (fee.due_date < today()) return 'Overdue';
  return 'Unpaid';
};
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();

export const createDemoData = (): AppData => {
  const classes: TuitionClass[] = [
    { id: 'class-1', name: 'Class 1', monthly_fee: 500 }, { id: 'class-2', name: 'Class 2', monthly_fee: 600 },
    { id: 'class-3', name: 'Class 3', monthly_fee: 700 }, { id: 'class-4', name: 'Class 4', monthly_fee: 800 },
    { id: 'class-5', name: 'Class 5', monthly_fee: 850 }, { id: 'class-6', name: 'Class 6', monthly_fee: 900 },
    { id: 'class-7', name: 'Class 7', monthly_fee: 1100 },
    { id: 'class-8', name: 'Class 8', monthly_fee: 1300 }, { id: 'class-9', name: 'Class 9', monthly_fee: 1600 },
    { id: 'class-10', name: 'Class 10', monthly_fee: 2000 },
  ];
  const rows = [
    ['Aarav Sharma', 'class-10', 'Rohit Sharma', '9876543210', 2000], ['Ananya Verma', 'class-9', 'Neha Verma', '9876543211', 1600],
    ['Kabir Singh', 'class-8', 'Amit Singh', '9876543212', 1300], ['Isha Gupta', 'class-10', 'Pooja Gupta', '9876543213', 2000],
    ['Reyansh Patel', 'class-7', 'Kunal Patel', '9876543214', 1100], ['Myra Iyer', 'class-9', 'Deepa Iyer', '9876543215', 1600],
    ['Vivaan Rao', 'class-8', 'Sanjay Rao', '9876543216', 1300], ['Saanvi Das', 'class-6', 'Ritu Das', '9876543217', 900],
  ] as const;
  const students: Student[] = rows.map((r, i) => ({ id: `student-${i + 1}`, student_code: `EL-${String(i + 1001)}`, full_name: r[0], class_id: r[1], guardian_name: r[2], guardian_phone: r[3], monthly_fee_override: null, admitted_on: dateForMonth(-i - 1), status: 'Active' }));
  const fees: Fee[] = [], payments: Payment[] = [];
  for (let m = -5; m <= 0; m++) {
    const key = dateForMonth(m);
    students.forEach((s, i) => {
      if (m < -3 && i > 5) return;
      if (key.slice(0, 7) < s.admitted_on.slice(0, 7)) return;
      const amount = feeFor(s, classes);
      const fee: Fee = { id: `fee-${m + 5}-${i}`, student_id: s.id, fee_month: key, amount_due: amount, due_date: `${key.slice(0, 7)}-10`, waived: false };
      fees.push(fee);
      if (m < 0 || i % 4 === 0) {
        const paid = m === 0 && i === 1 ? Math.round(amount * .55) : m === 0 && i === 2 ? 0 : amount;
        if (paid) payments.push({ id: `payment-${m + 5}-${i}`, fee_record_id: fee.id, amount: paid, method: i % 3 === 0 ? 'UPI' : 'Cash', paid_on: `${key.slice(0, 7)}-${String(Math.min(10 + i, 26)).padStart(2, '0')}` });
      }
    });
  }
  const sessions: AttendanceSession[] = [];
  const attendance: AttendanceRecord[] = [];
  for (let day = 0; day < 12; day++) {
    const date = new Date(); date.setDate(date.getDate() - day);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    classes.forEach((c, classIndex) => {
      const members = students.filter(s => s.class_id === c.id && s.status === 'Active');
      if (!members.length) return;
      const session: AttendanceSession = { id: `session-${day}-${classIndex}`, class_id: c.id, attendance_date: key };
      sessions.push(session);
      members.forEach((s, i) => attendance.push({ id: `att-${day}-${classIndex}-${i}`, session_id: session.id, student_id: s.id, status: (i + day + classIndex) % 10 === 0 ? 'Absent' : (i + day) % 11 === 0 ? 'Late' : 'Present' }));
    });
  }
  return { classes, students, fees, payments, sessions, attendance, reminders: [] };
};

export const loadDemoData = (): AppData => {
  try {
    const value = localStorage.getItem('eduledger-demo-v2');
    if (value) {
      const saved = JSON.parse(value) as Partial<AppData>;
      const base = createDemoData();
      const savedClasses = Array.isArray(saved.classes) ? saved.classes : [];
      const classes = [
        ...base.classes.map(baseClass => savedClasses.find(savedClass => savedClass.id === baseClass.id) ?? baseClass),
        ...savedClasses.filter(savedClass => !base.classes.some(baseClass => baseClass.id === savedClass.id)),
      ];
      const students = Array.isArray(saved.students) ? saved.students : base.students;
      const fees = (Array.isArray(saved.fees) ? saved.fees : base.fees).filter(fee => {
        const student = students.find(row => row.id === fee.student_id);
        return !student?.admitted_on || student.admitted_on.slice(0, 7) <= fee.fee_month.slice(0, 7);
      });
      return { ...base, ...saved, classes, students, fees };
    }
  } catch { /* start with the local sample workspace if its saved copy is invalid */ }
  return createDemoData();
};

