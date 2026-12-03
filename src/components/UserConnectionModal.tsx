import React, { useEffect, useRef, useState } from 'react';
import { Link2, X } from 'lucide-react';

interface UserConnectionModalProps {
  sourceLabel: string;
  targetLabel: string;
  onConfirm: (explanation: string) => void;
  onCancel: () => void;
}

export function UserConnectionModal({
  sourceLabel,
  targetLabel,
  onConfirm,
  onCancel,
}: UserConnectionModalProps) {
  const [explanation, setExplanation] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onCancel();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(explanation);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-conn-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#15181E] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#D99B26]" aria-hidden="true" />
            <h2 id="user-conn-title" className="text-sm font-semibold text-[#F4F1EA]">
              Create Manual Connection
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#8E8A81] hover:text-[#F4F1EA] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="rounded-lg border border-[#D99B26]/35 bg-[#D99B26]/8 px-3.5 py-2.5 text-xs">
            <p className="font-semibold text-[#E7B554] mb-1">USER CONNECTION</p>
            <p className="text-[#D6D2C9]">
              Connecting <strong className="text-[#F4F1EA]">{sourceLabel}</strong> to{' '}
              <strong className="text-[#F4F1EA]">{targetLabel}</strong>. Manual connections are
              clearly marked as user-created notes rather than verified Wikidata facts.
            </p>
          </div>

          <div>
            <label htmlFor="conn-explanation" className="block text-xs font-medium text-[#A6A29A] mb-1.5">
              Optional explanation
            </label>
            <input
              ref={inputRef}
              id="conn-explanation"
              type="text"
              maxLength={140}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="e.g., Co-authored early whitepaper, shared board seat…"
              className="w-full h-10 px-3 rounded-lg border border-white/12 bg-[#0D0F12] text-sm text-[#F4F1EA] placeholder:text-[#6F6B63] focus:border-[#D99B26]/70 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="h-9 px-4 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#D99B26] text-[#0D0F12] text-xs font-semibold hover:bg-[#E4AC3E] cursor-pointer"
            >
              Add Connection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
