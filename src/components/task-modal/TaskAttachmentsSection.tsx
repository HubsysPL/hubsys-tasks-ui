import { useState } from 'react';
import { api } from '../../api';
import { formatFileSize } from '../../utils';
import { InlineConfirm } from '../common/InlineConfirm';

export interface AttachmentItem {
  id: number | string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

interface Props {
  isNew: boolean;
  canEdit: boolean;
  attachments: AttachmentItem[];
  pendingFiles: File[];
  uploading: boolean;
  onAddPending: (files: File[]) => void;
  onRemovePending: (index: number) => void;
  onUpload: (file: File) => Promise<void>;
  onDelete: (id: number | string) => Promise<void>;
}

export function TaskAttachmentsSection({
  isNew,
  canEdit,
  attachments,
  pendingFiles,
  uploading,
  onAddPending,
  onRemovePending,
  onUpload,
  onDelete,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | string | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (isNew) {
      onAddPending(files);
      return;
    }
    for (const file of files) {
      await onUpload(file);
    }
  }

  const count = isNew ? pendingFiles.length : attachments.length;
  const images = attachments.filter(a => a.mime_type.startsWith('image/'));

  return (
    <div className="px-6 pb-6 space-y-3">
      <label className="label block">Załączniki ({count})</label>

      {canEdit && (
        <label
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`block border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
            dragging
              ? 'border-blue-500 bg-blue-50/70 text-blue-700'
              : 'border-slate-200 hover:border-slate-300 bg-slate-50/60 text-slate-500'
          } ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
        >
          <span className="text-xs font-semibold block">
            {uploading ? 'Wgrywanie załącznika...' : '📎 Przeciągnij i upuść pliki tutaj lub kliknij, aby wybrać'}
          </span>
          <input
            type="file"
            multiple={isNew}
            className="hidden"
            onChange={e => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      )}

      {isNew ? (
        pendingFiles.length > 0 ? (
          <ul className="space-y-1.5">
            {pendingFiles.map((file, idx) => (
              <li key={`${file.name}-${idx}`} className="flex items-center justify-between gap-2 p-2 bg-violet-50 rounded-lg border border-violet-200">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-violet-600 shrink-0">{file.type.startsWith('image/') ? '🖼' : '📎'}</span>
                  <span className="text-sm font-medium text-violet-800 truncate">{file.name}</span>
                  <span className="text-[10px] text-slate-400 shrink-0">{formatFileSize(file.size)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemovePending(idx)}
                  aria-label={`Usuń wybrany załącznik ${file.name}`}
                  className="text-slate-400 hover:text-rose-600 text-sm shrink-0"
                  title="Usuń"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="text-sm text-slate-400 italic">Brak wybranych załączników</div>
        )
      ) : attachments.length > 0 ? (
        <>
          {images.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {images.map(a => (
                <a
                  key={`img-${a.id}`}
                  href={api.attachmentDownloadUrl(a.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block relative group aspect-square bg-slate-100 rounded-lg overflow-hidden border border-slate-200 hover:border-violet-400"
                  title={a.filename}
                >
                  <img
                    src={api.attachmentDownloadUrl(a.id)}
                    alt={a.filename}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-[10px] text-white truncate block">{a.filename}</span>
                  </div>
                </a>
              ))}
            </div>
          )}

          {confirmDeleteId !== null && (
            <InlineConfirm
              message="Czy na pewno chcesz usunąć ten załącznik?"
              confirmLabel="Usuń załącznik"
              onCancel={() => setConfirmDeleteId(null)}
              onConfirm={async () => {
                const target = confirmDeleteId;
                setConfirmDeleteId(null);
                await onDelete(target);
              }}
            />
          )}

          <ul className="space-y-1.5">
            {attachments.map(a => (
              <li key={a.id} className="flex items-center justify-between gap-2 p-2 bg-violet-50 rounded-lg border border-violet-200">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-violet-600 shrink-0">{a.mime_type.startsWith('image/') ? '🖼' : '📎'}</span>
                  <a
                    href={api.attachmentDownloadUrl(a.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-violet-800 hover:underline truncate"
                  >
                    {a.filename}
                  </a>
                  <span className="text-[10px] text-slate-400 shrink-0">{formatFileSize(a.size_bytes)}</span>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(a.id)}
                    aria-label={`Usuń załącznik ${a.filename}`}
                    className="text-slate-400 hover:text-rose-600 text-sm shrink-0"
                    title="Usuń"
                  >
                    ×
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="text-sm text-slate-400 italic">Brak załączników</div>
      )}
    </div>
  );
}
