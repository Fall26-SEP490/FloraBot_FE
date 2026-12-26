import type {
  TaskAssignmentPayload,
  TaskEvidenceAttempt,
  TaskReassignAttempt,
} from './task-management.types';

export function restoreEvidenceAttempt(key: string): TaskEvidenceAttempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null') as TaskEvidenceAttempt | null;
    return value &&
      typeof value.id === 'string' &&
      Number.isInteger(value.version) &&
      typeof value.reference === 'string' &&
      value.reference.startsWith('evidence:v1:')
      ? value
      : null;
  } catch {
    return null;
  }
}

export function restoreReassignAttempt(key: string): TaskReassignAttempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null') as TaskReassignAttempt | null;
    return value &&
      Number.isInteger(value.version) &&
      typeof value.assigneeId === 'string' &&
      typeof value.reason === 'string'
      ? value
      : null;
  } catch {
    return null;
  }
}

export function restoreAssignmentPayload(key: string): TaskAssignmentPayload | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null') as TaskAssignmentPayload | null;
    return value &&
      typeof value.id === 'string' &&
      typeof value.assigneeId === 'string' &&
      typeof value.kioskId === 'string' &&
      typeof value.instructions === 'string' &&
      ['INCIDENT', 'DELIVERY'].includes(value.kind)
      ? value
      : null;
  } catch {
    return null;
  }
}

export function getEvidenceStorageKey(
  actorId?: string,
  scopeKey?: string,
  taskId?: string,
): string {
  return `florabot-staff-evidence:${actorId ?? 'none'}:${scopeKey}:${taskId}`;
}

export function getReassignStorageKey(
  role?: string,
  actorId?: string,
  scopeKey?: string,
  taskId?: string,
): string {
  return `florabot-staff-reassign:${role ?? 'none'}:${actorId ?? 'none'}:${scopeKey}:${taskId}`;
}

export function getAssignmentStorageKey(
  actorId?: string,
  role?: string,
  scopeKey?: string,
): string {
  return `florabot-task-assign:${actorId ?? 'none'}:${role ?? 'none'}:${scopeKey}`;
}

/** Same short ticket code in the incident list and in its panels. */
export function incidentCode(id: string): string {
  return `SC-${id.slice(-6).toUpperCase()}`;
}

/** Short "12:50 · 9/12" form; the year is added only when it is not the current one. */
export function formatTaskShortDate(value: string, now = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
  const year = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
  }).format(now);
  const date = `${Number(parts.day)}/${Number(parts.month)}${parts.year === year ? '' : `/${parts.year}`}`;
  return `${parts.hour}:${parts.minute} · ${date}`;
}

export function formatTaskDate(value: string): string {
  return new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}
