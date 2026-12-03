import { useEffect } from 'react';
import { Pin, X } from 'lucide-react';
import type { EvidenceCard } from '../types/investigation';

interface MobileEvidenceSheetProps {
  cards: EvidenceCard[];
  onClose: () => void;
  onSelectCard: (cardId: string) => void;
}

export function MobileEvidenceSheet({
  cards,
  onClose,
  onSelectCard,
}: MobileEvidenceSheetProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pinned evidence cards"
      className="md:hidden fixed inset-x-0 bottom-0 z-40 max-h-[75vh] rounded-t-2xl border-t border-white/15 bg-[#13161B] shadow-2xl flex flex-col"
    >
      <div className="flex justify-center pt-2.5 pb-1 shrink-0">
        <div className="w-10 h-1 rounded-full bg-white/20" />
      </div>
      <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F1EA]">
          <Pin className="w-4 h-4 text-[#D99B26]" aria-hidden="true" />
          <span>Evidence Cards ({cards.length})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close evidence list"
          className="p-1.5 rounded-lg text-[#8E8A81] hover:text-[#F4F1EA]"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => {
              onSelectCard(card.id);
              onClose();
            }}
            className="w-full text-left p-4 rounded-xl border border-[#D99B26]/35 bg-[#191B21] space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#F4F1EA] truncate">{card.title}</span>
              <span className="text-[#D99B26] shrink-0">{card.tag}</span>
            </div>
            <p className="text-[11px] text-[#84B6E3]">SOURCE: {card.sourceLabel}</p>
            <p className="text-xs text-[#C8C3B9] line-clamp-2">
              {card.description || 'No description available.'}
            </p>
            {card.userNote && (
              <p className="text-xs text-[#F4F1EA] pt-1.5 border-t border-white/8 line-clamp-2">
                Note: {card.userNote}
              </p>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
