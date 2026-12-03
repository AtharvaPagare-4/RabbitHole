import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Compass,
  ExternalLink,
  GitBranch,
  Link2,
  Loader2,
  Pin,
  X,
} from 'lucide-react';
import type {
  EntityNodeData,
  InvestigationEdgeRecord,
  InvestigationNodeRecord,
  SearchResultItem,
} from '../types/investigation';
import { ENTITY_TYPE_META, GRAPH_LIMITS } from '../utils/constants';
import { validateExternalUrl } from '../utils/security';
import { EntityIcon } from './EntityIcon';

interface EntityDetailPanelProps {
  node: InvestigationNodeRecord;
  allNodes: InvestigationNodeRecord[];
  edges: InvestigationEdgeRecord[];
  isExpanding: boolean;
  isPinned: boolean;
  graphAtLimit: boolean;
  onClose: () => void;
  onExplore: (nodeId: string) => void;
  onPinEvidence: (nodeId: string) => void;
  onStartConnectFrom: (nodeId: string) => void;
  onFocusNode: (nodeId: string) => void;
  onStartBranch: (item: SearchResultItem) => void;
}

export function EntityDetailPanel({
  node,
  allNodes,
  edges,
  isExpanding,
  isPinned,
  graphAtLimit,
  onClose,
  onExplore,
  onPinEvidence,
  onStartConnectFrom,
  onFocusNode,
  onStartBranch,
}: EntityDetailPanelProps) {
  const data: EntityNodeData = node.data;
  const meta = ENTITY_TYPE_META[data.type] || ENTITY_TYPE_META.Other;

  const [imgFailed, setImgFailed] = useState(false);
  const [expandedBio, setExpandedBio] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setExpandedBio(false);
  }, [node.id]);

  const safeImageUrl = !imgFailed
    ? validateExternalUrl(data.imageUrl, { restrictToWikimedia: true })
    : null;
  const safeWikipediaUrl = validateExternalUrl(data.wikipediaUrl, { restrictToWikimedia: true });
  const safeWikidataUrl = validateExternalUrl(data.wikidataUrl, { restrictToWikimedia: true });

  const fullText = data.summary || data.description || '';
  const shouldTruncate = fullText.length > 260;
  const displayedText =
    shouldTruncate && !expandedBio ? `${fullText.slice(0, 255).trimEnd()}…` : fullText;

  // Build connected relationships list
  const nodeLookup = new Map(allNodes.map((n) => [n.id, n]));
  const relatedLinks = edges
    .filter((e) => e.source === node.id || e.target === node.id)
    .map((e) => {
      const otherId = e.source === node.id ? e.target : e.source;
      const otherNode = nodeLookup.get(otherId);
      if (!otherNode) return null;
      return {
        edgeId: e.id,
        kind: e.data.kind,
        label: e.data.label,
        otherId,
        otherName: otherNode.data.name,
        otherType: otherNode.data.type,
        direction: e.source === node.id ? 'outgoing' : 'incoming',
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const isDepthCapped = data.depth >= GRAPH_LIMITS.MAX_AUTO_DEPTH;
  const exploreDisabled = isExpanding || data.expanded || isDepthCapped || graphAtLimit;

  return (
    <aside
      aria-label={`Entity details for ${data.name}`}
      className="fixed inset-x-0 bottom-0 z-40 max-h-[78vh] rounded-t-2xl border-t border-white/15 bg-[#13161B] shadow-2xl flex flex-col md:static md:inset-auto md:z-auto md:max-h-none md:h-full md:w-[380px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l md:border-white/10"
    >
      {/* Mobile drag handle indicator */}
      <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0">
        <div className="w-10 h-1 rounded-full bg-white/20" />
      </div>

      {/* Header */}
      <div className="px-5 pt-3 pb-4 border-b border-white/8 flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#9C988F] mb-1 flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <EntityIcon type={data.type} className="w-3.5 h-3.5" />
              <span className={meta.textClass}>{meta.label}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">Depth {data.depth}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{relatedLinks.length} links</span>
          </div>
          <h2 className="font-display text-xl font-semibold text-[#F4F1EA] leading-tight break-words">
            {data.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close entity details"
          className="p-2 rounded-lg text-[#8E8A81] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Image or Fallback */}
        {safeImageUrl ? (
          <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0D0F12]">
            <img
              src={safeImageUrl}
              alt={data.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-44 object-cover"
            />
          </div>
        ) : (
          <div className="rounded-xl border border-white/8 bg-[#181B22] px-4 py-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg border border-white/10 bg-[#12151A] flex items-center justify-center shrink-0">
              <EntityIcon type={data.type} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#D6D2C9] truncate">{data.name}</p>
              <p className="text-[11px] text-[#7D7970]">
                {meta.label} · Verified Wikidata record ({data.id})
              </p>
            </div>
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={exploreDisabled}
            onClick={() => onExplore(node.id)}
            className={`col-span-2 h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              exploreDisabled
                ? 'bg-white/6 text-[#7D7970] border border-white/8 cursor-not-allowed'
                : 'bg-[#D99B26] text-[#0D0F12] hover:bg-[#E4AC3E] cursor-pointer'
            }`}
          >
            {isExpanding ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Finding connections…</span>
              </>
            ) : (
              <>
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>
                  {data.expanded
                    ? 'Connections Explored'
                    : isDepthCapped
                      ? 'Depth Limit Reached'
                      : graphAtLimit
                        ? 'Investigation Limit Reached'
                        : 'Explore Connections'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onPinEvidence(node.id)}
            className="h-9 px-2 sm:px-3 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-[#F4F1EA] hover:bg-white/10 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pin className="w-3.5 h-3.5 text-[#D99B26] shrink-0" aria-hidden="true" />
            <span className="truncate">{isPinned ? 'View Evidence' : 'Pin as Evidence'}</span>
          </button>

          <button
            type="button"
            onClick={() => onStartConnectFrom(node.id)}
            className="h-9 px-2 sm:px-3 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-[#F4F1EA] hover:bg-white/10 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Link2 className="w-3.5 h-3.5 text-[#84B6E3] shrink-0" aria-hidden="true" />
            <span className="truncate">Connect Node</span>
          </button>
        </div>

        {/* Summary / Description */}
        <section>
          <h3 className="text-[11px] font-semibold tracking-wider text-[#8E8A81] mb-1.5">
            SOURCE OVERVIEW
          </h3>
          {displayedText ? (
            <div>
              <p className="text-sm text-[#D6D2C9] leading-relaxed">{displayedText}</p>
              {shouldTruncate && (
                <button
                  type="button"
                  onClick={() => setExpandedBio((v) => !v)}
                  className="mt-1.5 text-xs font-medium text-[#D99B26] hover:underline cursor-pointer"
                >
                  {expandedBio ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#7D7970] italic">
              No description available.
            </p>
          )}
        </section>

        {/* Important Dates */}
        <section>
          <h3 className="text-[11px] font-semibold tracking-wider text-[#8E8A81] mb-2">
            IMPORTANT DATES
          </h3>
          {data.importantDates.length > 0 ? (
            <ul className="space-y-2">
              {data.importantDates.map((d) => (
                <li
                  key={d.id}
                  className="flex items-start justify-between gap-3 py-1.5 border-b border-white/6 last:border-b-0 text-xs"
                >
                  <div className="flex items-center gap-2 text-[#A6A29A]">
                    <Calendar className="w-3.5 h-3.5 text-[#7D7970] shrink-0" aria-hidden="true" />
                    <span>{d.label}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-mono-tabular font-medium text-[#F4F1EA]">
                      {d.displayDate || 'Date unavailable.'}
                    </span>
                    {d.precision === 'approximate' && (
                      <span className="block text-[10px] text-[#9C988F]">Approximate</span>
                    )}
                    {d.conflicting && d.conflictValues && (
                      <span className="flex items-center justify-end gap-1 text-[10px] text-[#E7B554] mt-0.5">
                        <AlertCircle className="w-3 h-3" aria-hidden="true" />
                        <span>Conflicting: {d.conflictValues.join(' / ')}</span>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#7D7970]">No verified dates available on this record.</p>
          )}
        </section>

        {/* Key Relationships */}
        <section>
          <h3 className="text-[11px] font-semibold tracking-wider text-[#8E8A81] mb-2">
            KEY RELATIONSHIPS
          </h3>
          {relatedLinks.length > 0 ? (
            <ul className="space-y-1.5">
              {relatedLinks.map((rel) => (
                <li key={rel.edgeId}>
                  <button
                    type="button"
                    onClick={() => onFocusNode(rel.otherId)}
                    className="w-full text-left px-3 py-2 rounded-lg border border-white/8 bg-[#181B22] hover:border-[#D99B26]/45 transition-colors cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#F4F1EA] truncate">
                        {rel.otherName}
                      </p>
                      <p
                        className={`text-[11px] truncate ${
                          rel.kind === 'user' ? 'text-[#E7B554]' : 'text-[#8E8A81]'
                        }`}
                      >
                        {rel.label}
                      </p>
                    </div>
                    <EntityIcon type={rel.otherType} className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#7D7970]">No active board connections yet.</p>
          )}
        </section>

        {/* Source Links & Start Branch */}
        <section className="pt-2 border-t border-white/8 space-y-2.5">
          <h3 className="text-[11px] font-semibold tracking-wider text-[#8E8A81]">
            VERIFIED SOURCES
          </h3>
          <div className="flex flex-wrap gap-2">
            {safeWikipediaUrl && (
              <a
                href={safeWikipediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-[#F4F1EA] hover:bg-white/10 transition-colors"
              >
                <span>Wikipedia</span>
                <ExternalLink className="w-3 h-3 text-[#9C988F]" aria-hidden="true" />
              </a>
            )}
            {safeWikidataUrl && (
              <a
                href={safeWikidataUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-[#F4F1EA] hover:bg-white/10 transition-colors"
              >
                <span>Wikidata ({data.id})</span>
                <ExternalLink className="w-3 h-3 text-[#9C988F]" aria-hidden="true" />
              </a>
            )}
          </div>

          {!data.isSeed && (
            <button
              type="button"
              onClick={() =>
                onStartBranch({
                  id: data.id,
                  label: data.name,
                  description: data.description,
                  type: data.type,
                  wikipediaTitle: data.wikipediaTitle ?? undefined,
                })
              }
              className="w-full h-9 px-3 rounded-lg border border-white/10 bg-transparent text-xs font-medium text-[#A6A29A] hover:text-[#F4F1EA] hover:border-white/20 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start New Branch from {data.name}</span>
            </button>
          )}
        </section>
      </div>
    </aside>
  );
}
