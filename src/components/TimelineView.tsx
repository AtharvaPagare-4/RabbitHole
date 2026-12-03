import { useMemo, useState } from 'react';
import { AlertCircle, ArrowUpRight, Calendar } from 'lucide-react';
import type { EntityType, InvestigationState } from '../types/investigation';
import { ENTITY_TYPE_META } from '../utils/constants';
import { EntityIcon } from './EntityIcon';

interface TimelineViewProps {
  investigation: InvestigationState;
  onFocusNodeOnBoard: (nodeId: string) => void;
}

interface TimelineEntry {
  id: string;
  nodeId: string;
  entityName: string;
  entityType: EntityType;
  label: string;
  displayDate: string;
  sortKey: number;
  precision: string;
  conflicting?: boolean;
  conflictValues?: string[];
}

export function TimelineView({ investigation, onFocusNodeOnBoard }: TimelineViewProps) {
  const [typeFilter, setTypeFilter] = useState<EntityType | 'All'>('All');

  const { datedEntries, undatedNodes } = useMemo(() => {
    const entries: TimelineEntry[] = [];
    const undated: typeof investigation.nodes = [];

    for (const node of investigation.nodes) {
      if (typeFilter !== 'All' && node.data.type !== typeFilter) continue;

      if (node.data.importantDates.length === 0) {
        undated.push(node);
        continue;
      }

      for (const d of node.data.importantDates) {
        entries.push({
          id: `${node.id}_${d.id}`,
          nodeId: node.id,
          entityName: node.data.name,
          entityType: node.data.type,
          label: d.label,
          displayDate: d.displayDate,
          sortKey: d.sortKey,
          precision: d.precision,
          conflicting: d.conflicting,
          conflictValues: d.conflictValues,
        });
      }
    }

    entries.sort((a, b) => a.sortKey - b.sortKey);
    return { datedEntries: entries, undatedNodes: undated };
  }, [investigation.nodes, typeFilter]);

  const availableTypes = useMemo(() => {
    const set = new Set<EntityType>();
    for (const n of investigation.nodes) set.add(n.data.type);
    return Array.from(set);
  }, [investigation.nodes]);

  return (
    <div className="flex-1 overflow-y-auto board-surface px-4 sm:px-8 py-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F1EA]">
              Verified Chronology
            </h1>
            <p className="mt-1 text-sm text-[#9C988F]">
              Dates retrieved directly from Wikidata records for entities on your board. Click any event to focus it on the graph.
            </p>
          </div>
          <div className="text-xs text-[#9C988F] font-mono-tabular shrink-0">
            {datedEntries.length} dated events
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter timeline by entity type">
          <button
            type="button"
            onClick={() => setTypeFilter('All')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              typeFilter === 'All'
                ? 'bg-[#D99B26] text-[#0D0F12]'
                : 'bg-[#15181E] border border-white/10 text-[#A6A29A] hover:text-[#F4F1EA]'
            }`}
          >
            All Types
          </button>
          {availableTypes.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTypeFilter(type)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                typeFilter === type
                  ? 'bg-[#D99B26] text-[#0D0F12]'
                  : 'bg-[#15181E] border border-white/10 text-[#A6A29A] hover:text-[#F4F1EA]'
              }`}
            >
              {ENTITY_TYPE_META[type].label}
            </button>
          ))}
        </div>

        {/* Chronological List */}
        {datedEntries.length > 0 ? (
          <ol className="relative space-y-3 border-l border-white/12 ml-3 pl-6">
            {datedEntries.map((item) => (
              <li key={item.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[29px] top-4 w-2.5 h-2.5 rounded-full bg-[#D99B26] border-2 border-[#0D0F12]"
                />
                <button
                  type="button"
                  onClick={() => onFocusNodeOnBoard(item.nodeId)}
                  className="w-full text-left p-4 rounded-xl border border-white/10 bg-[#15181E] hover:border-[#D99B26]/55 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#9C988F] mb-1 flex-wrap">
                      <span className="font-mono-tabular font-semibold text-[#D99B26]">
                        {item.displayDate}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.label}</span>
                      {item.precision === 'approximate' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#A6A29A]">Approximate</span>
                        </>
                      )}
                      {item.precision === 'year' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#7D7970]">Year precision</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <EntityIcon type={item.entityType} className="w-4 h-4" />
                      <h2 className="text-sm sm:text-base font-semibold text-[#F4F1EA] truncate">
                        {item.entityName}
                      </h2>
                    </div>

                    {item.conflicting && item.conflictValues && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#E7B554]">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Conflicting source dates: {item.conflictValues.join(' / ')}</span>
                      </p>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs text-[#8E8A81] group-hover:text-[#D99B26] transition-colors shrink-0">
                    <span>Focus on board</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#15181E] p-6 text-center">
            <Calendar className="w-6 h-6 text-[#7D7970] mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-[#F4F1EA]">No verified dates in this filter</p>
            <p className="mt-1 text-xs text-[#8E8A81]">
              Explore more people, organizations, or events on the board to populate chronological milestones.
            </p>
          </div>
        )}

        {/* Undated Entities */}
        {undatedNodes.length > 0 && (
          <section className="pt-4 border-t border-white/10">
            <h2 className="text-xs font-semibold tracking-wider text-[#8E8A81] mb-3">
              ENTITIES WITHOUT RECORDED DATES ({undatedNodes.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {undatedNodes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onFocusNodeOnBoard(n.id)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/10 bg-[#15181E] text-xs text-[#D6D2C9] hover:border-[#D99B26]/50 hover:text-[#F4F1EA] cursor-pointer transition-colors"
                >
                  <EntityIcon type={n.data.type} className="w-3.5 h-3.5" />
                  <span>{n.data.name}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
