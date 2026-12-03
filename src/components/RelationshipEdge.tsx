import { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from '@xyflow/react';
import { Trash2 } from 'lucide-react';
import type { RelationshipEdgeData } from '../types/investigation';

export interface RelationshipEdgeCustomData extends RelationshipEdgeData {
  onDeleteUserEdge?: (edgeId: string) => void;
}

function RelationshipEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps) {
  const edgeData = data as RelationshipEdgeCustomData | undefined;
  const isUser = edgeData?.kind === 'user';

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const strokeColor = selected
    ? '#D99B26'
    : isUser
      ? 'rgba(217, 155, 38, 0.72)'
      : 'rgba(220, 216, 208, 0.28)';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? 2.2 : isUser ? 1.8 : 1.35,
          strokeDasharray: isUser ? '6 4' : undefined,
        }}
      />
      {edgeData?.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className={`nodrag nopan flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] leading-tight transition-colors ${
              isUser
                ? 'bg-[#1D1912]/95 border-[#D99B26]/55 text-[#E7B554] font-medium'
                : selected
                  ? 'bg-[#1B1F27] border-[#D99B26]/60 text-[#F4F1EA]'
                  : 'bg-[#12151A]/90 border-white/10 text-[#A6A29A]'
            }`}
          >
            <span className="max-w-[160px] truncate">{edgeData.label}</span>
            {isUser && selected && edgeData.onDeleteUserEdge && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  edgeData.onDeleteUserEdge?.(id);
                }}
                aria-label="Delete user connection"
                title="Delete user connection"
                className="text-[#E58E84] hover:text-white p-0.5 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const RelationshipEdge = memo(RelationshipEdgeComponent);
