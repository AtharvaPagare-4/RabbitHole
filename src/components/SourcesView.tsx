import { ExternalLink, Link2 } from 'lucide-react';
import type { InvestigationState } from '../types/investigation';
import { ENTITY_TYPE_META } from '../utils/constants';
import { validateExternalUrl } from '../utils/security';
import { EntityIcon } from './EntityIcon';

interface SourcesViewProps {
  investigation: InvestigationState;
  onFocusNodeOnBoard: (nodeId: string) => void;
}

export function SourcesView({ investigation, onFocusNodeOnBoard }: SourcesViewProps) {
  const userEdges = investigation.edges.filter((e) => e.data.kind === 'user');
  const nodeMap = new Map(investigation.nodes.map((n) => [n.id, n.data.name]));
  const evidenceMap = new Map(investigation.evidenceCards.map((c) => [c.id, c.title]));

  const resolveName = (id: string) => nodeMap.get(id) || evidenceMap.get(id) || id;

  return (
    <div className="flex-1 overflow-y-auto board-surface px-4 sm:px-8 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-white/10 pb-5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F1EA]">
            Investigation Sources &amp; Provenance
          </h1>
          <p className="mt-1 text-sm text-[#9C988F]">
            Every entity in this investigation links back to its live Wikidata item and Wikipedia entry when available.
          </p>
        </div>

        {/* Sourced Entities Table/List */}
        <section>
          <h2 className="text-xs font-semibold tracking-wider text-[#8E8A81] mb-3">
            VERIFIED ENTITIES ({investigation.nodes.length})
          </h2>
          <div className="rounded-xl border border-white/10 bg-[#15181E] overflow-hidden divide-y divide-white/6">
            {investigation.nodes.map((node) => {
              const safeWiki = validateExternalUrl(node.data.wikipediaUrl, {
                restrictToWikimedia: true,
              });
              const safeWd = validateExternalUrl(node.data.wikidataUrl, {
                restrictToWikimedia: true,
              });
              return (
                <div
                  key={node.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <EntityIcon type={node.data.type} className="w-4 h-4" />
                      <button
                        type="button"
                        onClick={() => onFocusNodeOnBoard(node.id)}
                        className="text-sm font-semibold text-[#F4F1EA] hover:text-[#D99B26] transition-colors cursor-pointer text-left truncate"
                      >
                        {node.data.name}
                      </button>
                      <span className="text-xs text-[#7D7970]">
                        · {ENTITY_TYPE_META[node.data.type].label}
                      </span>
                    </div>
                    {node.data.description && (
                      <p className="mt-0.5 text-xs text-[#9C988F] line-clamp-1">
                        {node.data.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {safeWiki && (
                      <a
                        href={safeWiki}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/10 bg-white/5 text-xs text-[#F4F1EA] hover:bg-white/10 transition-colors"
                      >
                        <span>Wikipedia</span>
                        <ExternalLink className="w-3 h-3 text-[#9C988F]" aria-hidden="true" />
                      </a>
                    )}
                    {safeWd && (
                      <a
                        href={safeWd}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/10 bg-white/5 text-xs text-[#D6D2C9] hover:bg-white/10 transition-colors font-mono-tabular"
                      >
                        <span>{node.id}</span>
                        <ExternalLink className="w-3 h-3 text-[#9C988F]" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* User-Created Connections & Notes */}
        {(userEdges.length > 0 || investigation.evidenceCards.length > 0) && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold tracking-wider text-[#D99B26]">
              USER CONNECTIONS &amp; NOTES (NOT EXTERNAL FACTS)
            </h2>
            <div className="rounded-xl border border-[#D99B26]/25 bg-[#15181E] divide-y divide-white/6">
              {userEdges.map((edge) => (
                <div key={edge.id} className="px-4 py-3 flex items-center gap-3 text-xs">
                  <Link2 className="w-4 h-4 text-[#D99B26] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <span className="font-semibold text-[#E7B554]">USER CONNECTION: </span>
                    <span className="text-[#F4F1EA]">
                      {resolveName(edge.source)} → {resolveName(edge.target)}
                    </span>
                    {edge.data.note && (
                      <p className="text-[#9C988F] mt-0.5">{edge.data.note}</p>
                    )}
                  </div>
                </div>
              ))}
              {investigation.evidenceCards.map((card) => (
                <div key={card.id} className="px-4 py-3 text-xs">
                  <span className="font-semibold text-[#D99B26]">USER NOTE ({card.tag}): </span>
                  <span className="text-[#F4F1EA]">{card.title}</span>
                  {card.userNote && <p className="text-[#9C988F] mt-0.5">{card.userNote}</p>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
