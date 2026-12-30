import type { ReadingType, WeightUnit } from '../types/domain';
import { roundMoney } from './utils';

export function convertFromKg(kg: number, targetUnit: WeightUnit): number {
  const safe = Number.isFinite(kg) ? kg : 0;
  if (targetUnit === 'MT') return Math.round((safe / 1000) * 1000) / 1000;
  if (targetUnit === 'qtl') return Math.round((safe / 100) * 100) / 100;
  return Math.round(safe);
}

export function convertToKg(value: number, unit: WeightUnit): number {
  const safe = Number.isFinite(value) ? value : 0;
  if (unit === 'MT') return Math.round(safe * 1000);
  if (unit === 'qtl') return Math.round(safe * 100);
  return Math.round(safe);
}

export function formatWeight(kg: number | undefined, unit: WeightUnit = 'kg'): string {
  if (kg === undefined || !Number.isFinite(kg)) return '—';
  const converted = convertFromKg(kg, unit);
  const decimals = unit === 'MT' ? 3 : unit === 'qtl' ? 2 : 0;
  return `${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(converted)} ${unit}`;
}

export interface NetWeightCalculationResult {
  valid: boolean;
  error?: string;
  grossKg: number;
  tareKg: number;
  netKg: number;
  explanation: string;
  discrepancyFlag: boolean;
  discrepancyReason?: string;
}

export function calculateNetWeight(params: {
  readingType: ReadingType;
  firstReadingKg: number;
  secondReadingKg: number;
  maxGrossKg?: number;
  defaultTareKg?: number;
  tolerancePercent?: number;
}): NetWeightCalculationResult {
  const {
    readingType,
    firstReadingKg,
    secondReadingKg,
    maxGrossKg = 80000,
    defaultTareKg,
    tolerancePercent = 5,
  } = params;

  if (!Number.isFinite(firstReadingKg) || firstReadingKg < 0) {
    return {
      valid: false,
      error: 'First reading must be a nonnegative number.',
      grossKg: 0,
      tareKg: 0,
      netKg: 0,
      explanation: 'Invalid first reading.',
      discrepancyFlag: false,
    };
  }
  if (!Number.isFinite(secondReadingKg) || secondReadingKg < 0) {
    return {
      valid: false,
      error: 'Second reading must be a nonnegative number.',
      grossKg: 0,
      tareKg: 0,
      netKg: 0,
      explanation: 'Invalid second reading.',
      discrepancyFlag: false,
    };
  }

  const grossKg = readingType === 'gross_first' ? firstReadingKg : secondReadingKg;
  const tareKg = readingType === 'gross_first' ? secondReadingKg : firstReadingKg;

  if (grossKg < tareKg) {
    return {
      valid: false,
      error: `Gross weight (${grossKg.toLocaleString('en-IN')} kg) must be greater than or equal to Tare weight (${tareKg.toLocaleString('en-IN')} kg). Check declared sequence (${readingType === 'gross_first' ? 'Gross First' : 'Tare First'}).`,
      grossKg,
      tareKg,
      netKg: 0,
      explanation: `Sequence conflict: Gross (${grossKg} kg) < Tare (${tareKg} kg).`,
      discrepancyFlag: true,
      discrepancyReason: 'Gross less than Tare',
    };
  }

  if (grossKg > maxGrossKg) {
    return {
      valid: false,
      error: `Gross weight (${grossKg.toLocaleString('en-IN')} kg) exceeds configured vehicle/bridge capacity (${maxGrossKg.toLocaleString('en-IN')} kg).`,
      grossKg,
      tareKg,
      netKg: grossKg - tareKg,
      explanation: 'Capacity bound exceeded.',
      discrepancyFlag: true,
      discrepancyReason: 'Exceeds max capacity',
    };
  }

  const netKg = Math.round(grossKg - tareKg);
  const sequenceLabel =
    readingType === 'gross_first'
      ? 'Gross First (1st = Gross, 2nd = Tare)'
      : 'Tare First (1st = Tare, 2nd = Gross)';
  const explanation = `${sequenceLabel}: Net = Gross (${grossKg.toLocaleString('en-IN')} kg) − Tare (${tareKg.toLocaleString('en-IN')} kg) = ${netKg.toLocaleString('en-IN')} kg (${convertFromKg(netKg, 'MT').toFixed(3)} MT).`;

  let discrepancyFlag = false;
  let discrepancyReason: string | undefined;

  if (defaultTareKg && defaultTareKg > 0) {
    const variancePct = (Math.abs(tareKg - defaultTareKg) / defaultTareKg) * 100;
    if (variancePct > tolerancePercent) {
      discrepancyFlag = true;
      discrepancyReason = `Recorded tare (${tareKg.toLocaleString('en-IN')} kg) differs from reference tare (${defaultTareKg.toLocaleString('en-IN')} kg) by ${variancePct.toFixed(1)}% (tolerance: ${tolerancePercent}%).`;
    }
  }

  if (!discrepancyFlag && netKg === 0) {
    discrepancyFlag = true;
    discrepancyReason = 'Zero net weight recorded (Gross equals Tare). Supervisor review recommended.';
  }

  return {
    valid: true,
    grossKg,
    tareKg,
    netKg,
    explanation,
    discrepancyFlag,
    discrepancyReason,
  };
}

export interface SlipChargeResult {
  subtotalInr: number;
  discountInr: number;
  taxableInr: number;
  taxAmountInr: number;
  totalChargeInr: number;
}

export function calculateSlipCharge(params: {
  netKg: number;
  rateMode: 'per_weighment' | 'per_mt';
  rateInr: number;
  discountInr?: number;
  taxRatePercent?: number;
}): SlipChargeResult {
  const { netKg, rateMode, rateInr, discountInr = 0, taxRatePercent = 0 } = params;
  const qty = rateMode === 'per_mt' ? Math.max(0, netKg) / 1000 : 1;
  const subtotalInr = roundMoney(qty * Math.max(0, rateInr));
  const safeDiscount = Math.min(subtotalInr, Math.max(0, roundMoney(discountInr)));
  const taxableInr = roundMoney(subtotalInr - safeDiscount);
  const taxAmountInr = roundMoney((taxableInr * Math.max(0, taxRatePercent)) / 100);
  const totalChargeInr = roundMoney(taxableInr + taxAmountInr);

  return { subtotalInr, discountInr: safeDiscount, taxableInr, taxAmountInr, totalChargeInr };
}

export function calculateShiftVariance(params: {
  openingCountInr: number;
  cashCollectedInr: number;
  adjustmentsDeltaInr?: number;
  countedCashInr: number;
}): { expectedCashInr: number; varianceInr: number } {
  const { openingCountInr, cashCollectedInr, adjustmentsDeltaInr = 0, countedCashInr } = params;
  const expectedCashInr = roundMoney(openingCountInr + cashCollectedInr + adjustmentsDeltaInr);
  const varianceInr = roundMoney(countedCashInr - expectedCashInr);
  return { expectedCashInr, varianceInr };
}
