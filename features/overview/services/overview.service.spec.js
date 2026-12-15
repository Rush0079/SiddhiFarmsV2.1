import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWeeklyVelocity,
  computeStatusDistribution,
  DayLabels,
  getReservationActivityPaymentMeta,
  ReservationPaymentLabels,
} from '../models/overview.model.js';

describe('getReservationActivityPaymentMeta', () => {
  it('marks partially paid bookings with exact paid and pending balances', () => {
    const meta = getReservationActivityPaymentMeta({
      id: 'SFR-98E006E6',
      name: 'Kakade Megha Rajendra',
      amount: 950,
      total_amount: 950,
      paid_amount: 500,
      pending_amount: 450,
      payment_status: 'advance',
      paid: true,
      status: 'confirmed',
    });

    assert.equal(meta.variant, 'partial');
    assert.equal(meta.badgeLabel, ReservationPaymentLabels.PARTIAL);
    assert.equal(meta.totalAmount, 950);
    assert.equal(meta.paidSoFar, 500);
    assert.equal(meta.remainingBalance, 450);
    assert.equal(meta.paidFormatted, '₹500');
    assert.equal(meta.pendingFormatted, '₹450');
    assert.equal(meta.totalFormatted, '₹950');
  });

  it('infers paid amount from legacy advance records missing paid_amount', () => {
    const meta = getReservationActivityPaymentMeta({
      amount: 950,
      total_amount: 950,
      pending_amount: 450,
      paid: true,
      status: 'confirmed',
    });

    assert.equal(meta.variant, 'partial');
    assert.equal(meta.paidSoFar, 500);
    assert.equal(meta.remainingBalance, 450);
  });

  it('shows Fully Paid once remaining balance settles to zero', () => {
    const settled = getReservationActivityPaymentMeta({
      amount: 950,
      total_amount: 950,
      paid_amount: 950,
      pending_amount: 0,
      payment_status: 'full',
      paid: true,
      status: 'confirmed',
    });
    assert.equal(settled.variant, 'full');
    assert.equal(settled.badgeLabel, ReservationPaymentLabels.FULL);
    assert.equal(settled.paidSoFar, 950);
    assert.equal(settled.remainingBalance, 0);

    const legacyPaid = getReservationActivityPaymentMeta({
      amount: 4750,
      total_amount: 4750,
      paid: true,
      status: 'confirmed',
    });
    assert.equal(legacyPaid.variant, 'full');
    assert.equal(legacyPaid.badgeLabel, ReservationPaymentLabels.FULL);
    assert.equal(legacyPaid.totalFormatted, '₹4,750');
  });

  it('shows Pending Payment for unpaid bookings and Cancelled for cancelled rows', () => {
    const unpaid = getReservationActivityPaymentMeta({
      amount: 1900,
      total_amount: 1900,
      paid_amount: 0,
      pending_amount: 1900,
      paid: false,
      status: 'pending',
    });
    assert.equal(unpaid.variant, 'unpaid');
    assert.equal(unpaid.badgeLabel, ReservationPaymentLabels.UNPAID);
    assert.equal(unpaid.totalFormatted, '₹1,900');

    const cancelled = getReservationActivityPaymentMeta({
      amount: 2000,
      total_amount: 2000,
      paid_amount: 500,
      pending_amount: 1500,
      paid: true,
      status: 'cancelled',
    });
    assert.equal(cancelled.variant, 'cancelled');
    assert.equal(cancelled.badgeLabel, ReservationPaymentLabels.CANCELLED);
  });

  it('handles zero and missing boundary inputs safely', () => {
    const emptyUnpaid = getReservationActivityPaymentMeta(null);
    assert.equal(emptyUnpaid.variant, 'unpaid');
    assert.equal(emptyUnpaid.totalAmount, 0);

    const zeroPaid = getReservationActivityPaymentMeta({ amount: 0, paid: true });
    assert.equal(zeroPaid.variant, 'full');
    assert.equal(zeroPaid.badgeLabel, ReservationPaymentLabels.FULL);
  });
});

describe('Overview Feature Model Suite', () => {
  it('computeWeeklyVelocity creates data points for each day of week', () => {
    const velocity = computeWeeklyVelocity([]);
    assert.equal(velocity.length, DayLabels.length);
    assert.equal(velocity[0].revenue, 0);
  });

  it('computeStatusDistribution segments bookings into confirmed, pending, and cancelled', () => {
    const mockBookings = [
      { id: 1, paid: true, status: 'confirmed' },
      { id: 2, paid: false, status: 'pending' },
      { id: 3, status: 'cancelled' }
    ];
    const distribution = computeStatusDistribution(mockBookings);
    assert.equal(distribution[0].value, 1);
    assert.equal(distribution[1].value, 1);
    assert.equal(distribution[2].value, 1);
  });
});
