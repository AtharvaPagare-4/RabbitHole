import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type OnNodeDrag,
  type OnNodesChange,
} from '@xyflow/react';
import {
  Link2,
  Maximize2,
  Pin,
  RotateCcw,
  Target,
  X,
} from 'lucide-react';
import type {
  InvestigationState,
  NotificationBanner,
  SearchResultItem,
} from '../types/investigation';
import { ENTITY_TYPE_META, GRAPH_LIMITS } from '../utils/constants';
import { EntityNode } from './EntityNode';
import { EntitySearchBox } from './EntitySearchBox';
import { EvidenceBoardNode } from './EvidenceBoardNode';
import { RelationshipEdge } from './RelationshipEdge';

const nodeTypes = {
  entity: EntityNode,
  evidence: EvidenceBoardNode,
};

const edgeTypes = {
  relationship: RelationshipEdge,
};

interface GraphBoardProps {
  investigation: InvestigationState;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  selectedEvidenceId: string | null;
  expandingNodeIds: Set<string>;
  notification: NotificationBanner | null;
  connectModeSourceId: string | null;
  onStartConnectMode: (sourceId?: string | null) => void;
  onCancelConnectMode: () => void;
  onRequestUserConnection: (sourceId: string, targetId: string) => void;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onSelectEvidence: (cardId: string | null) => void;
  onExploreNode: (nodeId: string) => void;
  onDeleteUserEdge: (edgeId: string) => void;
  onAddSearchedEntity: (item: SearchResultItem) => void;
  onPositionsCommitted: (positions: Map<string, { x: number; y: number }>) => void;
  onDismissNotification: () => void;
  onOpenMobileEvidence: () => void;
  focusNodeTrigger: { nodeId: string; seq: number } | null;
  boardContainerRef: React.RefObject<HTMLDivElement | null>;
}

export function GraphBoard({
  investigation,
  selectedNodeId,
  selectedEdgeId,
  selectedEvidenceId,
  expandingNodeIds,
  notification,
  connectModeSourceId,
  onStartConnectMode,
  onCancelConnectMode,
  onRequestUserConnection,
  onSelectNode,
  onSelectEdge,
  onSelectEvidence,
  onExploreNode,
  onDeleteUserEdge,
  onAddSearchedEntity,
  onPositionsCommitted,
  onDismissNotification,
  onOpenMobileEvidence,
  focusNodeTrigger,
  boardContainerRef,
}: GraphBoardProps) {
  const { fitView, setCenter } = useReactFlow();
  const [connectPickMode, setConnectPickMode] = useState(false);

  const graphAtLimit = investigation.nodes.length >= GRAPH_LIMITS.MAX_TOTAL_NODES;

  const computedNodes = useMemo<Node[]>(() => {
    const entityNodes: Node[] = investigation.nodes.map((n) => ({
      id: n.id,
      type: 'entity',
      position: n.position,
      selected: selectedNodeId === n.id,
      data: {
        ...n.data,
        isExpanding: expandingNodeIds.has(n.id),
        onExplore: onExploreNode,
        isConnectSource: connectModeSourceId === n.id,
        graphAtLimit,
      },
    }));

    const evidenceNodes: Node[] = investigation.evidenceCards.map((card) => ({
      id: card.id,
      type: 'evidence',
      position: card.position,
      selected: selectedEvidenceId === card.id,
      data: {
        card,
        isConnectSource: connectModeSourceId === card.id,
      },
    }));

    return [...entityNodes, ...evidenceNodes];
  }, [
    investigation.nodes,
    investigation.evidenceCards,
    selectedNodeId,
    selectedEvidenceId,
    expandingNodeIds,
    onExploreNode,
    connectModeSourceId,
    graphAtLimit,
  ]);

  const [rfNodes, setRfNodes] = useState<Node[]>(computedNodes);

  useEffect(() => {
    setRfNodes(computedNodes);
  }, [computedNodes]);

  const rfEdges = useMemo<Edge[]>(() => {
    return investigation.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'relationship',
      selected: selectedEdgeId === e.id,
      data: {
        ...e.data,
        onDeleteUserEdge,
      },
    }));
  }, [investigation.edges, selectedEdgeId, onDeleteUserEdge]);

  // Fit view when switching to a brand new investigation
  const lastInvestigationIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (lastInvestigationIdRef.current !== investigation.id) {
      lastInvestigationIdRef.current = investigation.id;
      const timer = setTimeout(() => {
        void fitView({ padding: 0.22, duration: 280 });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [investigation.id, fitView]);

  // Focus specific node when triggered from Timeline or Sources
  useEffect(() => {
    if (!focusNodeTrigger) return;
    const node = investigation.nodes.find((n) => n.id === focusNodeTrigger.nodeId);
    if (!node) return;
    void setCenter(node.position.x + 124, node.position.y + 70, {
      zoom: 1.05,
      duration: 320,
    });
  }, [focusNodeTrigger, investigation.nodes, setCenter]);

  // Sync connectPickMode with external connectModeSourceId
  useEffect(() => {
    if (connectModeSourceId) {
      setConnectPickMode(true);
    } else {
      setConnectPickMode(false);
    }
  }, [connectModeSourceId]);

  const onNodesChange: OnNodesChange<Node> = useCallback((changes) => {
    setRfNodes((nds) => changes.applyTo(nds));
  }, []);

  const handleNodeDragStop: OnNodeDrag<Node> = useCallback(
    (_event, _node, allNodes) => {
      const map = new Map<string, { x: number; y: number }>();
      for (const n of allNodes) {
        map.set(n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) });
      }
      onPositionsCommitted(map);
    },
    [onPositionsCommitted]
  );

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (connectPickMode) {
        if (!connectModeSourceId) {
          onStartConnectMode(node.id);
          return;
        }
        if (connectModeSourceId === node.id) {
          onCancelConnectMode();
          return;
        }
        onRequestUserConnection(connectModeSourceId, node.id);
        return;
      }

      if (node.type === 'evidence') {
        onSelectNode(null);
        onSelectEdge(null);
        onSelectEvidence(node.id);
      } else {
        onSelectEvidence(null);
        onSelectEdge(null);
        onSelectNode(node.id);
      }
    },
    [
      connectPickMode,
      connectModeSourceId,
      onStartConnectMode,
      onCancelConnectMode,
      onRequestUserConnection,
      onSelectNode,
      onSelectEdge,
      onSelectEvidence,
    ]
  );

  const handleEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      onSelectNode(null);
      onSelectEvidence(null);
      onSelectEdge(edge.id);
    },
    [onSelectNode, onSelectEvidence, onSelectEdge]
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (connection.source && connection.target && connection.source !== connection.target) {
        onRequestUserConnection(connection.source, connection.target);
      }
    },
    [onRequestUserConnection]
  );

  const handleResetView = useCallback(() => {
    const seed = investigation.nodes.find((n) => n.data.isSeed);
    if (seed) {
      void setCenter(seed.position.x + 124, seed.position.y + 70, {
        zoom: 0.85,
        duration: 280,
      });
    } else {
      void fitView({ padding: 0.22, duration: 280 });
    }
  }, [investigation.nodes, setCenter, fitView]);

  return (
    <div ref={boardContainerRef} className="relative w-full h-full board-surface overflow-hidden">
      {/* Top Floating Workspace Controls */}
      <div className="export-exclude absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="w-full sm:w-80 pointer-events-auto">
          <EntitySearchBox
            variant="toolbar"
            placeholder="Search & add entity to board…"
            onSelectEntity={onAddSearchedEntity}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              if (connectPickMode) {
                setConnectPickMode(false);
                onCancelConnectMode();
              } else {
                setConnectPickMode(true);
                onStartConnectMode(null);
              }
            }}
            aria-pressed={connectPickMode}
            className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              connectPickMode
                ? 'bg-[#D99B26] text-[#0D0F12] border-[#D99B26]'
                : 'bg-[#15181E]/95 text-[#D6D2C9] border-white/12 hover:text-[#F4F1EA]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{connectPickMode ? 'Cancel Connect' : 'Connect Nodes'}</span>
          </button>

          <button
            type="button"
            onClick={() => void fitView({ padding: 0.22, duration: 280 })}
            title="Fit graph to screen"
            className="h-9 px-2.5 rounded-lg border border-white/12 bg-[#15181E]/95 text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Fit View</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            title="Center on seed topic"
            className="h-9 px-2.5 rounded-lg border border-white/12 bg-[#15181E]/95 text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Target className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Reset View</span>
          </button>

          {investigation.evidenceCards.length > 0 && (
            <button
              type="button"
              onClick={onOpenMobileEvidence}
              className="md:hidden h-9 px-2.5 rounded-lg border border-[#D99B26]/40 bg-[#191B21]/95 text-xs font-medium text-[#E7B554] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Pin className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">Evidence ({investigation.evidenceCards.length})</span>
            </button>
          )}

          <div className="hidden sm:flex items-center h-9 px-3 rounded-lg border border-white/10 bg-[#15181E]/90 text-xs text-[#9C988F] font-mono-tabular">
            {investigation.nodes.length}/{GRAPH_LIMITS.MAX_TOTAL_NODES} entities
          </div>
        </div>
      </div>

      {/* Connect Mode Prompt */}
      {connectPickMode && (
        <div
          role="status"
          className="export-exclude absolute top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg border border-[#D99B26]/50 bg-[#181510]/95 text-xs text-[#F4F1EA] shadow-xl flex items-center gap-3 max-w-[92vw]"
        >
          <span>
            {connectModeSourceId
              ? 'Now click a second node to create a USER CONNECTION.'
              : 'Click the first node you want to connect.'}
          </span>
          <button
            type="button"
            onClick={() => {
              setConnectPickMode(false);
              onCancelConnectMode();
            }}
            className="text-[#D99B26] hover:underline cursor-pointer shrink-0"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Notification / Status Banner */}
      {notification && (
        <div
          role={notification.kind === 'error' ? 'alert' : 'status'}
          className={`export-exclude absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[92vw] sm:max-w-lg px-4 py-2.5 rounded-xl border shadow-2xl flex items-center gap-3 text-xs sm:text-sm ${
            notification.kind === 'error'
              ? 'bg-[#221414]/95 border-[#D46A5E]/50 text-[#F4F1EA]'
              : notification.kind === 'warning'
                ? 'bg-[#211B11]/95 border-[#D99B26]/55 text-[#F4F1EA]'
                : notification.kind === 'success'
                  ? 'bg-[#121F1A]/95 border-[#4FA382]/45 text-[#F4F1EA]'
                  : 'bg-[#161920]/95 border-white/15 text-[#F4F1EA]'
          }`}
        >
          <span className="leading-snug">{notification.message}</span>
          {notification.retryAction && (
            <button
              type="button"
              onClick={notification.retryAction}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F4F1EA] text-[#0D0F12] text-xs font-semibold hover:bg-white transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={onDismissNotification}
            aria-label="Dismiss notification"
            className="text-[#9C988F] hover:text-[#F4F1EA] p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={handleNodeDragStop}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={() => {
          if (!connectPickMode) {
            onSelectNode(null);
            onSelectEdge(null);
            onSelectEvidence(null);
          }
        }}
        onConnect={handleConnect}
        minZoom={0.2}
        maxZoom={2.2}
        fitViewOptions={{ padding: 0.22 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={28}
          size={1.2}
          color="rgba(244,241,234,0.1)"
        />
        <Controls className="export-exclude" showInteractive={false} />
        <MiniMap
          className="export-exclude hidden sm:block"
          pannable
          zoomable
          nodeColor={(node) => {
            if (node.type === 'evidence') return '#D99B26';
            const type = (node.data as { type?: keyof typeof ENTITY_TYPE_META })?.type || 'Other';
            return ENTITY_TYPE_META[type]?.accentHex || '#9CA3AF';
          }}
          maskColor="rgba(13, 15, 18, 0.72)"
        />
      </ReactFlow>
    </div>
  );
}
