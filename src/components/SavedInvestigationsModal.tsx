import { useEffect, useState } from 'react';
import { Check, Copy, FolderOpen, Pencil, Trash2, X } from 'lucide-react';
import type { InvestigationState } from '../types/investigation';
import { formatSafeDate } from '../utils/security';

interface SavedInvestigationsModalProps {
  investigations: InvestigationState[];
  activeInvestigationId?: string | null;
  onClose: () => void;
  onOpen: (investigation: InvestigationState) => void;
  onRename: (id: string, newTitle: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

export function SavedInvestigationsModal({
  investigations,
  activeInvestigationId,
  onClose,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
}: SavedInvestigationsModalProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const startRename = (inv: InvestigationState) => {
    setRenamingId(inv.id);
    setRenameValue(inv.title);
    setConfirmDeleteId(null);
  };

  const commitRename = (id: string) => {
    if (renameValue.trim()) {
      onRename(id, renameValue.trim());
    }
    setRenamingId(null);
  };

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (renamingId) {
          setRenamingId(null);
        } else {
          onClose();
        }
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, renamingId]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-xl border border-white/15 bg-[#15181E] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-4 h-4 text-[#D99B26]" aria-hidden="true" />
            <h2 id="saved-modal-title" className="text-base font-semibold text-[#F4F1EA]">
              Saved Investigations
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved investigations"
            className="p-1.5 rounded-lg text-[#8E8A81] hover:text-[#F4F1EA] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {investigations.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#F4F1EA]">No saved investigations yet</p>
              <p className="mt-1 text-xs text-[#8E8A81]">
                Search a topic and click Save in the top bar to store it in your browser.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {investigations.map((inv) => {
                const isActive = inv.id === activeInvestigationId;
                const isRenaming = renamingId === inv.id;
                const isConfirmingDelete = confirmDeleteId === inv.id;

                return (
                  <li
                    key={inv.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      isActive
                        ? 'border-[#D99B26]/55 bg-[#1B1E26]'
                        : 'border-white/10 bg-[#12151A]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={renameValue}
                              maxLength={140}
                              autoFocus
                              onChange={(e) => setRenameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(inv.id);
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              aria-label="Rename investigation"
                              className="h-8 px-2.5 rounded-md border border-[#D99B26]/60 bg-[#0D0F12] text-sm text-[#F4F1EA] focus:outline-none w-full"
                            />
                            <button
                              type="button"
                              onClick={() => commitRename(inv.id)}
                              aria-label="Save name"
                              className="p-1.5 rounded-md bg-[#D99B26] text-[#0D0F12] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-[#F4F1EA] truncate">
                              {inv.title}
                            </h3>
                            {isActive && (
                              <span className="text-[11px] font-medium text-[#D99B26] shrink-0">
                                · Current
                              </span>
                            )}
                          </div>
                        )}

                        <p className="mt-1 text-xs text-[#8E8A81] tabular-nums">
                          {inv.nodes.length} entities · {inv.edges.length} links ·{' '}
                          {inv.evidenceCards.length} evidence · Updated{' '}
                          {formatSafeDate(inv.updatedAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onOpen(inv);
                            onClose();
                          }}
                          className="h-8 px-3 rounded-lg bg-[#D99B26] text-[#0D0F12] text-xs font-semibold hover:bg-[#E4AC3E] transition-colors cursor-pointer"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => startRename(inv)}
                          title="Rename investigation"
                          aria-label={`Rename ${inv.title}`}
                          className="h-8 w-8 rounded-lg border border-white/10 bg-white/5 text-[#C8C3B9] hover:text-[#F4F1EA] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicate(inv.id)}
                          title="Duplicate investigation"
                          aria-label={`Duplicate ${inv.title}`}
                          className="h-8 w-8 rounded-lg border border-white/10 bg-white/5 text-[#C8C3B9] hover:text-[#F4F1EA] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>

                        {isConfirmingDelete ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(inv.id);
                              setConfirmDeleteId(null);
                            }}
                            className="h-8 px-2.5 rounded-lg bg-[#D46A5E] text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(inv.id)}
                            title="Delete investigation"
                            aria-label={`Delete ${inv.title}`}
                            className="h-8 w-8 rounded-lg border border-white/10 bg-white/5 text-[#E58E84] hover:bg-[#D46A5E]/15 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
