-- EduLedger teacher-only schema. Existing legacy tables are left in place so a
-- migration never discards historical financial records. The application uses
-- only the edu_* tables below; see the README for the legacy access lockdown.
create extension if not exists pgcrypto;

create table if not exists public.edu_teachers (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text not null unique,
  whatsapp_phone text,
  tuition_center text,
  address text,
  currency_code text not null default 'INR' check (currency_code = 'INR'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.edu_classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  name text not null,
  monthly_fee integer not null default 0 check (monthly_fee >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, name),
  unique (teacher_id, id)
);

create table if not exists public.edu_students (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  class_id uuid not null,
  student_code text not null,
  full_name text not null,
  school_name text,
  board text check (board is null or board in ('CBSE', 'ICSE', 'UP Board')),
  guardian_name text,
  guardian_phone text,
  alternate_phone text,
  address text,
  monthly_fee_override integer check (monthly_fee_override >= 0),
  admitted_on date not null default current_date,
  left_on date,
  status text not null default 'Active' check (status in ('Active', 'Inactive', 'Left Tuition')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, student_code),
  unique (teacher_id, id),
  foreign key (teacher_id, class_id) references public.edu_classes(teacher_id, id) on delete restrict,
  check ((status = 'Left Tuition' and left_on is not null) or status <> 'Left Tuition')
);

create table if not exists public.edu_monthly_fees (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  student_id uuid not null,
  fee_month date not null,
  amount_due integer not null check (amount_due >= 0),
  due_date date not null,
  waived boolean not null default false,
  waiver_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, student_id, fee_month),
  unique (teacher_id, id),
  foreign key (teacher_id, student_id) references public.edu_students(teacher_id, id) on delete restrict,
  check (date_trunc('month', fee_month)::date = fee_month),
  check (not waived or length(trim(coalesce(waiver_reason, ''))) > 0)
);

create table if not exists public.edu_payments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  fee_record_id uuid not null,
  amount integer not null check (amount > 0),
  method text not null check (method in ('UPI', 'Cash', 'Bank transfer', 'Other')),
  paid_on date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  foreign key (teacher_id, fee_record_id) references public.edu_monthly_fees(teacher_id, id) on delete restrict
);

create table if not exists public.edu_attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  class_id uuid not null,
  attendance_date date not null,
  session_name text not null default 'Regular class',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, class_id, attendance_date, session_name),
  unique (teacher_id, id),
  foreign key (teacher_id, class_id) references public.edu_classes(teacher_id, id) on delete restrict
);

create table if not exists public.edu_attendance_records (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  session_id uuid not null,
  student_id uuid not null,
  status text not null check (status in ('Present', 'Absent', 'Late', 'On Leave')),
  remarks text,
  marked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, student_id),
  foreign key (teacher_id, session_id) references public.edu_attendance_sessions(teacher_id, id) on delete restrict,
  foreign key (teacher_id, student_id) references public.edu_students(teacher_id, id) on delete restrict
);

create table if not exists public.edu_reminder_settings (
  teacher_id uuid primary key references public.edu_teachers(id) on delete cascade,
  fee_reminder_template text,
  attendance_reminder_enabled boolean not null default false,
  low_attendance_threshold integer not null default 75 check (low_attendance_threshold between 0 and 100),
  updated_at timestamptz not null default now()
);

create table if not exists public.edu_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  student_id uuid not null,
  fee_id uuid not null,
  kind text not null,
  prepared_at timestamptz not null default now(),
  foreign key (teacher_id, student_id) references public.edu_students(teacher_id, id) on delete restrict,
  foreign key (teacher_id, fee_id) references public.edu_monthly_fees(teacher_id, id) on delete restrict
);

create table if not exists public.edu_notifications (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.edu_audit_logs (
  id bigint generated always as identity primary key,
  teacher_id uuid not null references public.edu_teachers(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists edu_students_teacher_status_idx on public.edu_students (teacher_id, status, class_id);
create index if not exists edu_fees_teacher_month_idx on public.edu_monthly_fees (teacher_id, fee_month, due_date);
create index if not exists edu_payments_teacher_fee_idx on public.edu_payments (teacher_id, fee_record_id);
create index if not exists edu_sessions_teacher_date_idx on public.edu_attendance_sessions (teacher_id, attendance_date desc, class_id);
create index if not exists edu_attendance_teacher_student_idx on public.edu_attendance_records (teacher_id, student_id, session_id);
create index if not exists edu_reminders_teacher_prepared_idx on public.edu_reminder_logs (teacher_id, prepared_at desc);

create or replace function public.edu_is_teacher()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.edu_teachers t where t.id = auth.uid()) $$;

alter table public.edu_teachers enable row level security;
alter table public.edu_classes enable row level security;
alter table public.edu_students enable row level security;
alter table public.edu_monthly_fees enable row level security;
alter table public.edu_payments enable row level security;
alter table public.edu_attendance_sessions enable row level security;
alter table public.edu_attendance_records enable row level security;
alter table public.edu_reminder_settings enable row level security;
alter table public.edu_reminder_logs enable row level security;
alter table public.edu_notifications enable row level security;
alter table public.edu_audit_logs enable row level security;

drop policy if exists edu_teacher_self on public.edu_teachers;
create policy edu_teacher_self on public.edu_teachers for select to authenticated using (id = auth.uid());
drop policy if exists edu_teacher_update_own_profile on public.edu_teachers;
create policy edu_teacher_update_own_profile on public.edu_teachers for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['edu_classes','edu_students','edu_monthly_fees','edu_payments','edu_attendance_sessions','edu_attendance_records','edu_reminder_settings','edu_reminder_logs','edu_notifications','edu_audit_logs'] loop
    execute format('drop policy if exists %I on public.%I', t || '_teacher_all', t);
    execute format('drop policy if exists %I on public.%I', t || '_teacher_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_teacher_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_teacher_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_teacher_delete', t);
    execute format('create policy %I on public.%I for select to authenticated using (teacher_id = (select auth.uid()) and (select public.edu_is_teacher()))', t || '_teacher_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (teacher_id = (select auth.uid()) and (select public.edu_is_teacher()))', t || '_teacher_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (teacher_id = (select auth.uid()) and (select public.edu_is_teacher())) with check (teacher_id = (select auth.uid()) and (select public.edu_is_teacher()))', t || '_teacher_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (teacher_id = (select auth.uid()) and (select public.edu_is_teacher()))', t || '_teacher_delete', t);
  end loop;
end $$;

grant select, update on public.edu_teachers to authenticated;
grant select, insert, update, delete on public.edu_classes, public.edu_students,
  public.edu_monthly_fees, public.edu_payments, public.edu_attendance_sessions,
  public.edu_attendance_records, public.edu_reminder_settings,
  public.edu_reminder_logs, public.edu_notifications, public.edu_audit_logs
  to authenticated;
revoke all on public.edu_teachers, public.edu_classes, public.edu_students,
  public.edu_monthly_fees, public.edu_payments, public.edu_attendance_sessions,
  public.edu_attendance_records, public.edu_reminder_settings,
  public.edu_reminder_logs, public.edu_notifications, public.edu_audit_logs
  from anon;

create or replace function public.edu_guard_payment_total()
returns trigger language plpgsql security definer set search_path = public
as $$
declare fee_total integer; is_waived boolean; already_paid integer;
begin
  select amount_due, waived into fee_total, is_waived
    from public.edu_monthly_fees
    where id = new.fee_record_id and teacher_id = new.teacher_id
    for update;
  if not found then raise exception 'Fee record not found for this teacher'; end if;
  if is_waived then raise exception 'Payments cannot be added to a waived fee'; end if;
  select coalesce(sum(amount), 0) into already_paid
    from public.edu_payments
    where fee_record_id = new.fee_record_id and (tg_op = 'INSERT' or id <> new.id);
  if already_paid + new.amount > fee_total then raise exception 'Payment exceeds remaining fee balance'; end if;
  return new;
end $$;

drop trigger if exists edu_payments_guard_total on public.edu_payments;
create trigger edu_payments_guard_total before insert or update of amount, fee_record_id
on public.edu_payments for each row execute function public.edu_guard_payment_total();

create or replace function public.edu_guard_fee_adjustment()
returns trigger language plpgsql security definer set search_path = public
as $$
declare already_paid integer;
begin
  if new.amount_due <> old.amount_due then
    select coalesce(sum(amount), 0) into already_paid from public.edu_payments where fee_record_id = new.id;
    if new.amount_due < already_paid then raise exception 'Adjusted fee cannot be lower than payments already recorded'; end if;
  end if;
  return new;
end $$;

drop trigger if exists edu_monthly_fees_guard_adjustment on public.edu_monthly_fees;
create trigger edu_monthly_fees_guard_adjustment before update of amount_due
on public.edu_monthly_fees for each row execute function public.edu_guard_fee_adjustment();

-- Lock down the old starter's guardian-facing API policies without dropping
-- any data. RLS remains enabled on the legacy tables, with no browser access.
do $$
declare item text; table_name text; policy_name text;
begin
  foreach item in array array[
    'teacher_admin:teacher_self_read',
    'guardians:guardian_self_read',
    'classes:teacher_classes_all',
    'students:teacher_students_all', 'students:guardian_linked_student_read',
    'fee_records:teacher_fee_all', 'fee_records:guardian_linked_fee_read',
    'payments:teacher_payment_all', 'payments:guardian_payment_read',
    'audit_logs:teacher_audit_read', 'audit_logs:teacher_audit_insert'
  ] loop
    table_name := split_part(item, ':', 1);
    policy_name := split_part(item, ':', 2);
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format('drop policy if exists %I on public.%I', policy_name, table_name);
    end if;
  end loop;
end $$;

-- A new phone account cannot be created through the app. Provision the teacher's
-- Auth user and edu_teachers row privately before enabling the deployment.
-- Never place a service-role key in the browser or this repository.

