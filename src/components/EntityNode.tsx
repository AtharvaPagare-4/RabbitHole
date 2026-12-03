import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Check, Compass, Loader2 } from 'lucide-react';
import type { EntityNodeData } from '../types/investigation';
import { ENTITY_TYPE_META, GRAPH_LIMITS } from '../utils/constants';
import { EntityIcon } from './EntityIcon';

export interface EntityFlowNodeProps extends EntityNodeData {
  onExplore?: (nodeId: string) => void;
  isConnectSource?: boolean;
  graphAtLimit?: boolean;
}

function EntityNodeComponent({ id, data, selected }: NodeProps) {
  const nodeData = (data || {}) as Partial<EntityFlowNodeProps>;
  const entityType = nodeData.type ?? 'Other';
  const meta = ENTITY_TYPE_META[entityType] || ENTITY_TYPE_META.Other;
  const depth = typeof nodeData.depth === 'number' && Number.isFinite(nodeData.depth) ? nodeData.depth : 1;
  const connectionCount =
    typeof nodeData.connectionCount === 'number' && Number.isFinite(nodeData.connectionCount)
      ? nodeData.connectionCount
      : 0;
  const displayName = nodeData.name || 'Untitled entity';

  const isExpanding = Boolean(nodeData.isExpanding);
  const isDepthCapped = depth >= GRAPH_LIMITS.MAX_AUTO_DEPTH;
  const isDisabled =
    isExpanding || Boolean(nodeData.expanded) || isDepthCapped || Boolean(nodeData.graphAtLimit);

  let exploreLabel = 'Explore Connections';
  if (isExpanding) exploreLabel = 'Finding connections…';
  else if (nodeData.expanded) exploreLabel = 'Explored';
  else if (isDepthCapped) exploreLabel = 'Max depth reached';
  else if (nodeData.graphAtLimit) exploreLabel = 'Limit reached';

  return (
    <div
      className={`animate-node-enter w-[248px] rounded-xl transition-shadow ${
        nodeData.isSeed
          ? 'bg-[#1A1D24] border border-[#D99B26]/70 shadow-[0_12px_32px_rgba(0,0,0,0.55)]'
          : 'bg-[#15181E] border border-white/12 shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
      } ${
        selected
          ? 'ring-2 ring-[#D99B26] border-[#D99B26]'
          : nodeData.isConnectSource
            ? 'ring-2 ring-[#84B6E3] border-[#84B6E3]'
            : 'hover:border-white/25'
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!w-2.5 !h-2.5 !bg-[#2A2F3A] !border !border-white/30 hover:!bg-[#D99B26]"
      />

      <div className="p-3.5">
        {/* Top Metadata Line (Zero-pill clean text) */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#9C988F] mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <EntityIcon type={entityType} className="w-3.5 h-3.5" />
            <span className={`font-medium truncate ${meta.textClass}`}>{meta.label}</span>
            {nodeData.isSeed && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#D99B26]">Seed</span>
              </>
            )}
          </div>
          <span className="font-mono-tabular text-[10px] text-[#7D7970] shrink-0">
            D{depth} · {connectionCount}
          </span>
        </div>

        {/* Entity Title */}
        <h3 className="text-sm font-semibold text-[#F4F1EA] leading-snug line-clamp-2 mb-1">
          {displayName}
        </h3>

        {/* Short Description */}
        {nodeData.description ? (
          <p className="text-xs text-[#A6A29A] leading-relaxed line-clamp-2 mb-3">
            {nodeData.description}
          </p>
        ) : (
          <p className="text-xs text-[#6F6B63] italic mb-3">
            No description available.
          </p>
        )}

        {/* Action Button */}
        <button
          type="button"
          disabled={isDisabled}
          onClick={(e) => {
            e.stopPropagation();
            nodeData.onExplore?.(id);
          }}
          aria-label={`Explore connections for ${nodeData.name}`}
          className={`nodrag nopan w-full h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            nodeData.expanded
              ? 'bg-white/4 text-[#7D7970] border border-white/8 cursor-default'
              : isDisabled
                ? 'bg-white/5 text-[#7D7970] border border-white/8 cursor-not-allowed'
                : 'bg-white/7 text-[#F4F1EA] border border-white/12 hover:bg-[#D99B26] hover:text-[#0D0F12] hover:border-[#D99B26] cursor-pointer'
          }`}
        >
          {isExpanding ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : nodeData.expanded ? (
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{exploreLabel}</span>
        </button>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-2.5 !h-2.5 !bg-[#2A2F3A] !border !border-white/30 hover:!bg-[#D99B26]"
      />
    </div>
  );
}

export const EntityNode = memo(EntityNodeComponent);
