import type { DatabaseState } from '../types/domain';

export const STORAGE_KEY = 'leo_weighbridge_db_v1';
export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Repository interface designed so a real production HTTP/REST or GraphQL
 * backend adapter can replace LocalStorage without redesigning pages or components.
 */
export interface WeighBridgeRepository {
  load(): DatabaseState | null;
  save(state: DatabaseState): void;
  clear(): void;
}

export const localStorageRepository: WeighBridgeRepository = {
  load(): DatabaseState | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DatabaseState;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tickets) || !parsed.settings) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  },
  save(state: DatabaseState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('Failed to persist LEO WeighBridge state to LocalStorage:', err);
    }
  },
  clear(): void {
    window.localStorage.removeItem(STORAGE_KEY);
  },
};

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  data?: DatabaseState;
}

export function validateBackupPayload(rawJson: string): BackupValidationResult {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, errors: ['Invalid JSON file. Could not parse backup contents.'] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, errors: ['Backup payload must be a JSON object.'] };
  }

  const candidate = parsed as Partial<DatabaseState>;

  const requiredArrays: Array<keyof DatabaseState> = [
    'branches',
    'customers',
    'materials',
    'vehicles',
    'tickets',
    'slips',
    'shifts',
    'ledger',
    'communications',
    'auditLogs',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(candidate[key])) {
      errors.push(`Missing or invalid collection: "${key}".`);
    }
  }

  if (!candidate.settings || typeof candidate.settings !== 'object') {
    errors.push('Missing or invalid "settings" object.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Referential integrity checks
  const branchIds = new Set((candidate.branches ?? []).map((b) => b.id));
  const customerIds = new Set((candidate.customers ?? []).map((c) => c.id));
  const vehicleIds = new Set((candidate.vehicles ?? []).map((v) => v.id));

  for (const ticket of candidate.tickets ?? []) {
    if (!branchIds.has(ticket.branchId)) {
      errors.push(`Ticket ${ticket.ticketId} references unknown branchId "${ticket.branchId}".`);
    }
    if (!customerIds.has(ticket.customerId)) {
      errors.push(`Ticket ${ticket.ticketId} references unknown customerId "${ticket.customerId}".`);
    }
    if (!vehicleIds.has(ticket.vehicleId)) {
      errors.push(`Ticket ${ticket.ticketId} references unknown vehicleId "${ticket.vehicleId}".`);
    }
  }

  if (errors.length > 10) {
    return {
      valid: false,
      errors: [...errors.slice(0, 10), `...and ${errors.length - 10} more integrity error(s).`],
    };
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    data: {
      ...(candidate as DatabaseState),
      schemaVersion: candidate.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    },
  };
}
