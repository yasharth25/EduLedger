import test from 'node:test';
import assert from 'node:assert/strict';
import { balanceFor, feeFor, paidFor, statusFor } from '../src/model.ts';

const fee = { id: 'fee-1', student_id: 'student-1', fee_month: '2026-12-01', amount_due: 2000, due_date: '2026-12-10', waived: false };
const payments = [
  { id: 'payment-1', fee_record_id: 'fee-1', amount: 500, method: 'Cash', paid_on: '2026-12-01' },
  { id: 'payment-2', fee_record_id: 'fee-1', amount: 700, method: 'UPI', paid_on: '2026-12-02' },
];

test('multiple payments accumulate and leave the correct balance', () => {
  assert.equal(paidFor(fee, payments), 1200);
  assert.equal(balanceFor(fee, payments), 800);
  assert.equal(statusFor(fee, payments), 'Partial');
});

test('an unpaid fee becomes overdue after its due date', () => {
  const oldFee = { ...fee, due_date: '2000-01-10' };
  assert.equal(statusFor(oldFee, []), 'Overdue');
});

test('waived fees have no remaining balance and show the waived status', () => {
  const waived = { ...fee, waived: true, waiver_reason: 'Scholarship' };
  assert.equal(balanceFor(waived, payments), 0);
  assert.equal(statusFor(waived, payments), 'Waived');
});

test('individual fee overrides take precedence over the class default', () => {
  const classes = [{ id: 'class-a', name: 'Class 10', monthly_fee: 2000 }];
  assert.equal(feeFor({ class_id: 'class-a', monthly_fee_override: 1700 }, classes), 1700);
  assert.equal(feeFor({ class_id: 'class-a', monthly_fee_override: null }, classes), 2000);
});

