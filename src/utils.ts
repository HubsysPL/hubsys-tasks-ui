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
