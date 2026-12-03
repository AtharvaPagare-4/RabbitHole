import { ExternalLink, Link2, Pin, Trash2, X } from 'lucide-react';
import type { EvidenceCard, EvidenceTag } from '../types/investigation';
import { EVIDENCE_TAGS } from '../utils/constants';
import { formatSafeDate, validateExternalUrl } from '../utils/security';

interface EvidenceDetailPanelProps {
  card: EvidenceCard;
  onClose: () => void;
  onUpdate: (cardId: string, patch: { userNote?: string; tag?: EvidenceTag; title?: string }) => void;
  onDelete: (cardId: string) => void;
  onConnectFromEvidence: (cardId: string) => void;
  onFocusEntity: (entityId: string) => void;
}

export function EvidenceDetailPanel({
  card,
  onClose,
  onUpdate,
  onDelete,
  onConnectFromEvidence,
  onFocusEntity,
}: EvidenceDetailPanelProps) {
  const safeSourceUrl = validateExternalUrl(card.sourceUrl, { restrictToWikimedia: true });

  return (
    <aside
      aria-label={`Evidence card for ${card.title}`}
      className="fixed inset-x-0 bottom-0 z-40 max-h-[78vh] rounded-t-2xl border-t border-white/15 bg-[#13161B] shadow-2xl flex flex-col md:static md:inset-auto md:z-auto md:max-h-none md:h-full md:w-[380px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l md:border-white/10"
    >
      <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0">
        <div className="w-10 h-1 rounded-full bg-white/20" />
      </div>

      <div className="px-5 pt-3 pb-4 border-b border-white/8 flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D99B26] mb-1">
            <Pin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pinned Evidence</span>
          </div>
          <h2 className="font-display text-xl font-semibold text-[#F4F1EA] leading-tight break-words">
            {card.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close evidence editor"
          className="p-2 rounded-lg text-[#8E8A81] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Source Information Block */}
        <section className="rounded-xl border border-white/10 bg-[#171A21] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-[#84B6E3]">
              SOURCE INFORMATION
            </span>
            {card.date && (
              <span className="font-mono-tabular text-[11px] text-[#9C988F]">{card.date}</span>
            )}
          </div>
          <p className="text-xs text-[#D6D2C9] leading-relaxed">
            {card.description || 'No description available.'}
          </p>
          <div className="pt-1 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => onFocusEntity(card.entityId)}
              className="text-[#D99B26] hover:underline cursor-pointer truncate"
            >
              Inspect {card.entityName}
            </button>
            {safeSourceUrl && (
              <a
                href={safeSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#9C988F] hover:text-[#F4F1EA] shrink-0"
              >
                <span>{card.sourceLabel}</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </section>

        {/* User Note Block */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[#D99B26]">
              USER NOTE
            </span>
            <span className="text-[11px] text-[#7D7970]">
              {formatSafeDate(card.timestamp)}
            </span>
          </div>

          <div>
            <label htmlFor="evidence-tag" className="block text-xs text-[#A6A29A] mb-1.5">
              Classification Tag
            </label>
            <div id="evidence-tag" className="flex flex-wrap gap-1.5">
              {EVIDENCE_TAGS.map((tag) => {
                const active = card.tag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onUpdate(card.id, { tag })}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D99B26] text-[#0D0F12]'
                        : 'bg-white/6 text-[#C8C3B9] hover:bg-white/10'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="evidence-user-note" className="block text-xs text-[#A6A29A] mb-1.5">
              Investigative Notes &amp; Hypotheses
            </label>
            <textarea
              id="evidence-user-note"
              rows={5}
              maxLength={1200}
              value={card.userNote}
              onChange={(e) => onUpdate(card.id, { userNote: e.target.value })}
              placeholder="Record observations, questions, or hypotheses about this entity…"
              className="w-full rounded-lg border border-white/12 bg-[#0D0F12] px-3 py-2.5 text-sm text-[#F4F1EA] placeholder:text-[#6F6B63] focus:border-[#D99B26]/70 focus:outline-none resize-y"
            />
            <p className="mt-1 text-[11px] text-[#7D7970]">
              Notes are labeled separately from verified Wikipedia/Wikidata facts.
            </p>
          </div>
        </section>

        {/* Actions */}
        <div className="pt-2 border-t border-white/8 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onConnectFromEvidence(card.id)}
            className="flex-1 h-9 px-3 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-[#F4F1EA] hover:bg-white/10 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-[#84B6E3]" aria-hidden="true" />
            <span>Link to Node</span>
          </button>
          <button
            type="button"
            onClick={() => onDelete(card.id)}
            className="h-9 px-3 rounded-lg border border-[#D46A5E]/35 bg-[#D46A5E]/10 text-xs font-medium text-[#E58E84] hover:bg-[#D46A5E]/20 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unpin</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
