import { AuthUser, OrganizationRole, OrganizationSummary } from './types';

/**
 * Removes (HID:XXXX) or (HID-XXXX) suffix from member or user names.
 */
export function formatMemberName(name?: string | null): string {
  if (!name) return '';
  return name.replace(/\s*\([Hh][Ii][Dd][:\-]\s*[^)]+\)/g, '').trim();
}

/**
 * Firefox-safe date formatting (INF-36: never pass dateStyle/timeStyle).
 */
export function formatShortDate(dateInput?: string | number | Date | null): string {
  if (dateInput === null || dateInput === undefined || dateInput === '') return '—';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pl-PL', {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  });
}

/**
 * Firefox-safe date + time formatting (INF-36: never pass dateStyle/timeStyle).
 */
export function formatShortDateTime(dateInput?: string | number | Date | null): string {
  if (dateInput === null || dateInput === undefined || dateInput === '') return '—';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('pl-PL', {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatEstimate(minutes?: number | null): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) return '—';
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function toDateTimeLocalValue(dateStr?: string | null): string {
  if (!dateStr) return '';
  const normalized = dateStr.trim().replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(normalized)) {
    return normalized.substring(0, 16);
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function getEffectiveRole(
  user: AuthUser | null,
  activeOrganization: OrganizationSummary | null,
): OrganizationRole | 'lead' | null {
  if (!user) return null;
  if (user.is_superadmin) return 'owner';
  if (activeOrganization?.role) return activeOrganization.role;
  if (user.role === 'owner' || user.role === 'admin' || user.role === 'member' || user.role === 'viewer' || user.role === 'lead') {
    return user.role;
  }
  return 'member';
}

export function canUserWrite(
  user: AuthUser | null,
  activeOrganization: OrganizationSummary | null,
  openMode = false,
): boolean {
  if (openMode && !user) return true;
  const role = getEffectiveRole(user, activeOrganization);
  return role !== null && role !== 'viewer';
}

export function canUserManage(
  user: AuthUser | null,
  activeOrganization: OrganizationSummary | null,
  openMode = false,
): boolean {
  if (openMode && !user) return true;
  const role = getEffectiveRole(user, activeOrganization);
  return role === 'owner' || role === 'admin' || role === 'lead';
}

export interface DeadlineInfo {
  label: string;
  isOverdue: boolean;
  isUrgent: boolean;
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

  const formattedDate = formatShortDateTime(target);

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

export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_state: 'Sesja logowania wygasła lub stan żądania był nieprawidłowy. Spróbuj ponownie.',
  provider_not_allowed: 'Wybrany dostawca logowania nie jest dozwolony w tym trybie aplikacji.',
  provider_not_configured: 'Wybrany dostawca logowania nie został jeszcze skonfigurowany.',
  provider_access_denied: 'Logowanie zostało anulowane u dostawcy tożsamości.',
  unverified_email_conflict: 'Konto z tym adresem e-mail już istnieje. Zaloguj się poprzednią metodą i połącz dostawcę w profilu.',
  identity_already_linked: 'To konto zewnętrzne jest już powiązane z innym użytkownikiem.',
  hid_already_linked: 'Ten identyfikator HID jest już przypisany do innego konta.',
  oauth_callback_failed: 'Nie udało się ukończyć logowania u dostawcy tożsamości.',
};
