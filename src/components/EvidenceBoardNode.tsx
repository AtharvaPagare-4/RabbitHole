import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { FileText, Pin } from 'lucide-react';
import type { EvidenceCard } from '../types/investigation';

export interface EvidenceBoardNodeData extends Record<string, unknown> {
  card: EvidenceCard;
  isConnectSource?: boolean;
}

function EvidenceBoardNodeComponent({ data, selected }: NodeProps) {
  const { card, isConnectSource } = data as EvidenceBoardNodeData;

  return (
    <div
      className={`animate-node-enter w-[244px] rounded-xl bg-[#191B21] border transition-shadow shadow-[0_10px_28px_rgba(0,0,0,0.5)] ${
        selected
          ? 'ring-2 ring-[#D99B26] border-[#D99B26]'
          : isConnectSource
            ? 'ring-2 ring-[#84B6E3] border-[#84B6E3]'
            : 'border-[#D99B26]/35 hover:border-[#D99B26]/65'
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!w-2.5 !h-2.5 !bg-[#D99B26] !border !border-[#0D0F12]"
      />

      <div className="p-3.5">
        <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
          <span className="inline-flex items-center gap-1 font-semibold text-[#D99B26]">
            <Pin className="w-3 h-3" aria-hidden="true" />
            <span>Evidence Card</span>
          </span>
          <span className="text-[#9C988F] truncate">{card.tag}</span>
        </div>

        <h3 className="text-sm font-semibold text-[#F4F1EA] leading-snug mb-2 line-clamp-1">
          {card.title}
        </h3>

        {/* Strictly separated Source Information */}
        <div className="mb-2 pt-2 border-t border-white/8">
          <p className="text-[10px] font-semibold tracking-wider text-[#84B6E3] mb-0.5">
            SOURCE INFORMATION
          </p>
          <p className="text-xs text-[#C8C3B9] line-clamp-2 leading-relaxed">
            {card.description}
          </p>
          <p className="mt-1 text-[10px] text-[#7D7970] truncate">
            {card.sourceLabel}
            {card.date ? ` · ${card.date}` : ''}
          </p>
        </div>

        {/* Strictly separated User Note */}
        <div className="pt-2 border-t border-white/8">
          <p className="text-[10px] font-semibold tracking-wider text-[#D99B26] mb-0.5 flex items-center gap-1">
            <FileText className="w-3 h-3" aria-hidden="true" />
            <span>USER NOTE</span>
          </p>
          <p className="text-xs text-[#F4F1EA]/90 line-clamp-2 leading-relaxed">
            {card.userNote ? card.userNote : 'Click to add investigative note…'}
          </p>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-2.5 !h-2.5 !bg-[#D99B26] !border !border-[#0D0F12]"
      />
    </div>
  );
}

export const EvidenceBoardNode = memo(EvidenceBoardNodeComponent);
