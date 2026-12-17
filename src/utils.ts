/**
 * Utility functions for Hubsys Tasks UI
 */

/**
 * Removes (HID:XXXX) or (HID-XXXX) suffix from member or user names.
 * e.g. "Łukasz Skowroński (HID:9406292598)" -> "Łukasz Skowroński"
 */
export function formatMemberName(name?: string | null): string {
  if (!name) return '';
  return name.replace(/\s*\([Hh][Ii][Dd][:\-]\s*[^)]+\)/g, '').trim();
}

export interface DeadlineInfo {
  label: string;
  isOverdue: boolean;
  isUrgent: boolean; // < 24h
  daysRemaining: number;
  formattedDate: string;
}

export function parseDeadline(dateStr?: string | null): DeadlineInfo | null {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  if (isNaN(target.getTime())) return null;

  const now = new Date();
  const diffMs = target.getTime() - now.getTime();
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const isOverdue = diffMs < 0;

  // Firefox safe date formatting (INF-36)
  const formattedDate = target.toLocaleDateString('pl-PL', {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  let label = '';
  if (isOverdue) {
    const absDays = Math.abs(diffDays);
    const absHours = Math.abs(diffHours);
    if (absDays > 1) label = `Opóźnione o ${absDays}d`;
    else if (absHours >= 1) label = `Opóźnione o ${absHours}h`;
    else label = 'Po terminie';
  } else {
    if (diffDays === 0) {
      if (diffHours <= 1) label = 'Mniej niż godzina!';
      else label = `Zostało ${diffHours}h`;
    } else if (diffDays === 1) {
      label = 'Jutro deadline';
    } else {
      label = `Zostało ${diffDays} dni`;
    }
  }

  return {
    label,
    isOverdue,
    isUrgent: !isOverdue && diffHours <= 24,
    daysRemaining: diffDays,
    formattedDate,
  };
}
