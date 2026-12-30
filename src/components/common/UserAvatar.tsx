import { useState } from 'react';
import { formatMemberName } from '../../utils';

interface Props {
  name: string;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<Props['size']>, string> = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-20 h-20 text-2xl',
};

const PALETTE = [
  'bg-blue-700',
  'bg-indigo-700',
  'bg-emerald-700',
  'bg-violet-700',
  'bg-amber-700',
  'bg-rose-700',
  'bg-cyan-700',
  'bg-teal-700',
];

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

function initialsFor(name: string): string {
  const clean = formatMemberName(name);
  if (!clean) return '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function UserAvatar({ name, avatarUrl, size = 'sm', className = '' }: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const cleanName = formatMemberName(name) || '?';
  const sizeCls = SIZE_CLASSES[size];

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={cleanName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeCls} rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      className={`${sizeCls} ${colorForName(cleanName)} text-white font-black rounded-full inline-flex items-center justify-center shrink-0 select-none ${className}`}
      aria-label={cleanName}
    >
      {initialsFor(cleanName)}
    </span>
  );
}
