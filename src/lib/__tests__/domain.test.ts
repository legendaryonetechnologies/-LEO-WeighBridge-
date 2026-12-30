import { describe, it, expect } from 'vitest';
import {
  calculateNetWeight,
  calculateShiftVariance,
  calculateSlipCharge,
  convertFromKg,
  convertToKg,
} from '../calculations';
import { validateBackupPayload } from '../storage';
import { createSeedData } from '../../data/seedData';
import { runLocalAssistant } from '../assistant';
import { hasPermission } from '../permissions';

describe('LEO WeighBridge domain calculations', () => {
  it('converts between kg, MT, and qtl accurately', () => {
    expect(convertFromKg(21350, 'MT')).toBe(21.35);
    expect(convertFromKg(9550, 'qtl')).toBe(95.5);
    expect(convertToKg(21.35, 'MT')).toBe(21350);
    expect(convertToKg(95.5, 'qtl')).toBe(9550);
  });

  it('calculates net weight for gross_first and tare_first sequences', () => {
    const grossFirst = calculateNetWeight({
      readingType: 'gross_first',
      firstReadingKg: 32600,
      secondReadingKg: 11250,
      defaultTareKg: 11200,
      tolerancePercent: 5,
    });
    expect(grossFirst.valid).toBe(true);
    expect(grossFirst.grossKg).toBe(32600);
    expect(grossFirst.tareKg).toBe(11250);
    expect(grossFirst.netKg).toBe(21350);
    expect(grossFirst.discrepancyFlag).toBe(false);

    const tareFirst = calculateNetWeight({
      readingType: 'tare_first',
      firstReadingKg: 14900,
      secondReadingKg: 46800,
      defaultTareKg: 14800,
      tolerancePercent: 5,
    });
    expect(tareFirst.valid).toBe(true);
    expect(tareFirst.grossKg).toBe(46800);
    expect(tareFirst.tareKg).toBe(14900);
    expect(tareFirst.netKg).toBe(31900);
  });

  it('rejects negative readings and gross < tare', () => {
    expect(
      calculateNetWeight({ readingType: 'gross_first', firstReadingKg: -100, secondReadingKg: 50 }).valid
    ).toBe(false);

    const inverted = calculateNetWeight({
      readingType: 'gross_first',
      firstReadingKg: 10000,
      secondReadingKg: 25000,
    });
    expect(inverted.valid).toBe(false);
    expect(inverted.error).toContain('Gross weight');
  });

  it('flags discrepancy when tare exceeds reference tolerance', () => {
    const flagged = calculateNetWeight({
      readingType: 'gross_first',
      firstReadingKg: 26400,
      secondReadingKg: 10850,
      defaultTareKg: 9800,
      tolerancePercent: 5,
    });
    expect(flagged.valid).toBe(true);
    expect(flagged.discrepancyFlag).toBe(true);
  });

  it('calculates slip charges with discount and GST-style tax rounding', () => {
    const flat = calculateSlipCharge({
      netKg: 21350,
      rateMode: 'per_weighment',
      rateInr: 250,
      taxRatePercent: 18,
    });
    expect(flat.subtotalInr).toBe(250);
    expect(flat.taxAmountInr).toBe(45);
    expect(flat.totalChargeInr).toBe(295);

    const perMt = calculateSlipCharge({
      netKg: 20000,
      rateMode: 'per_mt',
      rateInr: 20,
      discountInr: 50,
      taxRatePercent: 18,
    });
    expect(perMt.subtotalInr).toBe(400);
    expect(perMt.taxableInr).toBe(350);
    expect(perMt.taxAmountInr).toBe(63);
    expect(perMt.totalChargeInr).toBe(413);
  });

  it('calculates shift expected cash and variance', () => {
    const res = calculateShiftVariance({
      openingCountInr: 2000,
      cashCollectedInr: 590,
      countedCashInr: 2540,
    });
    expect(res.expectedCashInr).toBe(2590);
    expect(res.varianceInr).toBe(-50);
  });
});

describe('Backup integrity, RBAC and Local Assistant', () => {
  it('validates a legitimate seed backup and rejects corrupted JSON', () => {
    const seed = createSeedData();
    const ok = validateBackupPayload(JSON.stringify(seed));
    expect(ok.valid).toBe(true);

    const bad = validateBackupPayload('{invalid');
    expect(bad.valid).toBe(false);

    const brokenRef = structuredClone(seed);
    brokenRef.tickets[0].customerId = 'missing-customer-id';
    const refCheck = validateBackupPayload(JSON.stringify(brokenRef));
    expect(refCheck.valid).toBe(false);
  });

  it('enforces role-based permissions accurately', () => {
    expect(hasPermission('super_admin', 'settings', 'configure')).toBe(true);
    expect(hasPermission('gate_clerk', 'accounts', 'view')).toBe(false);
    expect(hasPermission('weighbridge_operator', 'slips', 'approve')).toBe(false);
    expect(hasPermission('supervisor', 'shifts', 'approve')).toBe(true);
  });

  it('local assistant answers from stored records and abstains on unknown queries', () => {
    const seed = createSeedData();
    const pendingRes = runLocalAssistant('How many tickets are pending second reading?', seed);
    expect(pendingRes.abstained).toBeFalsy();
    expect(pendingRes.metrics[0].value).toBe(
      String(seed.tickets.filter((t) => t.status === 'pending_second_reading').length)
    );

    const unknown = runLocalAssistant('What will the stock market do tomorrow?', seed);
    expect(unknown.abstained).toBe(true);
  });
});
