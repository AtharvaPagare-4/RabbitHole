import { useCallback, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { Loader2 } from 'lucide-react';
import { EntityDetailPanel } from './components/EntityDetailPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EvidenceDetailPanel } from './components/EvidenceDetailPanel';
import { GraphBoard } from './components/GraphBoard';
import { LandingPage } from './components/LandingPage';
import { MobileEvidenceSheet } from './components/MobileEvidenceSheet';
import { SavedInvestigationsModal } from './components/SavedInvestigationsModal';
import { SourcesView } from './components/SourcesView';
import { TimelineView } from './components/TimelineView';
import { TopNav } from './components/TopNav';
import { UserConnectionModal } from './components/UserConnectionModal';
import { useInvestigationState } from './hooks/useInvestigationState';
import { exportBoardAsPng, exportInvestigationAsJson } from './services/exportService';
import type { WorkspaceView } from './types/investigation';
import { GRAPH_LIMITS } from './utils/constants';

function RabbitHoleApp() {
  const {
    investigation,
    savedInvestigations,
    selectedNodeId,
    selectedEdgeId,
    selectedEvidenceId,
    setSelectedEdgeId,
    setSelectedEvidenceId,
    isBootstrapping,
    expandingNodeIds,
    notification,
    isDirty,
    dismissNotification,
    showNotification,
    startInvestigation,
    selectNode,
    exploreNode,
    addSearchedEntityToBoard,
    createUserConnection,
    deleteUserConnection,
    pinEntityAsEvidence,
    updateEvidenceCard,
    deleteEvidenceCard,
    updatePositionsFromCanvas,
    saveCurrentInvestigation,
    loadSavedInvestigation,
    renameSavedInvestigation,
    duplicateSavedInvestigation,
    deleteSavedInvestigation,
    closeInvestigation,
  } = useInvestigationState();

  const [activeView, setActiveView] = useState<WorkspaceView>('board');
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [mobileEvidenceOpen, setMobileEvidenceOpen] = useState(false);
  const [connectModeSourceId, setConnectModeSourceId] = useState<string | null>(null);
  const [pendingConnection, setPendingConnection] = useState<{
    sourceId: string;
    targetId: string;
  } | null>(null);
  const [focusNodeTrigger, setFocusNodeTrigger] = useState<{
    nodeId: string;
    seq: number;
  } | null>(null);

  const boardContainerRef = useRef<HTMLDivElement | null>(null);

  const selectedNode = useMemo(() => {
    if (!investigation || !selectedNodeId) return null;
    return investigation.nodes.find((n) => n.id === selectedNodeId) || null;
  }, [investigation, selectedNodeId]);

  const selectedEvidence = useMemo(() => {
    if (!investigation || !selectedEvidenceId) return null;
    return investigation.evidenceCards.find((c) => c.id === selectedEvidenceId) || null;
  }, [investigation, selectedEvidenceId]);

  const resolveItemLabel = useCallback(
    (id: string): string => {
      if (!investigation) return id;
      const n = investigation.nodes.find((node) => node.id === id);
      if (n) return n.data.name;
      const c = investigation.evidenceCards.find((card) => card.id === id);
      if (c) return c.title;
      return id;
    },
    [investigation]
  );

  const handleFocusNodeOnBoard = useCallback(
    (nodeId: string) => {
      setActiveView('board');
      selectNode(nodeId);
      setFocusNodeTrigger((prev) => ({
        nodeId,
        seq: (prev?.seq || 0) + 1,
      }));
    },
    [selectNode]
  );

  const handleExportJson = useCallback(() => {
    if (!investigation) return;
    const res = exportInvestigationAsJson(investigation);
    if (!res.ok) {
      showNotification({
        kind: 'error',
        message: res.error || 'Could not export JSON.',
      });
    } else {
      showNotification({
        kind: 'success',
        message: 'Exported investigation JSON.',
      });
    }
  }, [investigation, showNotification]);

  const handleExportPng = useCallback(async () => {
    if (!investigation) return;
    if (activeView !== 'board') {
      setActiveView('board');
      showNotification({
        kind: 'info',
        message: 'Switched to Board view. Click Export PNG again to capture the graph.',
      });
      return;
    }

    const res = await exportBoardAsPng(boardContainerRef.current, investigation.title);
    if (!res.ok) {
      showNotification({
        kind: 'error',
        message: res.error || 'Could not export PNG.',
      });
    } else {
      showNotification({
        kind: 'success',
        message: 'Exported board PNG.',
      });
    }
  }, [investigation, activeView, showNotification]);

  if (!investigation) {
    return (
      <>
        <LandingPage
          onSelectTopic={(topic) => {
            setActiveView('board');
            void startInvestigation(topic);
          }}
          isBootstrapping={isBootstrapping}
          notification={notification}
          onDismissNotification={dismissNotification}
          savedInvestigations={savedInvestigations}
          onLoadSaved={(inv) => {
            setActiveView('board');
            loadSavedInvestigation(inv);
          }}
          onOpenSavedModal={() => setSavedModalOpen(true)}
        />

        {savedModalOpen && (
          <SavedInvestigationsModal
            investigations={savedInvestigations}
            onClose={() => setSavedModalOpen(false)}
            onOpen={(inv) => {
              setActiveView('board');
              loadSavedInvestigation(inv);
            }}
            onRename={renameSavedInvestigation}
            onDuplicate={duplicateSavedInvestigation}
            onDelete={deleteSavedInvestigation}
          />
        )}
      </>
    );
  }

  const graphAtLimit = investigation.nodes.length >= GRAPH_LIMITS.MAX_TOTAL_NODES;
  const isSelectedNodePinned = selectedNode
    ? investigation.evidenceCards.some((c) => c.entityId === selectedNode.id)
    : false;

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-[#0D0F12]">
      <TopNav
        investigationTitle={investigation.title}
        activeView={activeView}
        onChangeView={setActiveView}
        onNewInvestigation={() => {
          setConnectModeSourceId(null);
          setPendingConnection(null);
          closeInvestigation();
        }}
        onOpenSaved={() => setSavedModalOpen(true)}
        onSave={() => saveCurrentInvestigation()}
        onExportPng={() => void handleExportPng()}
        onExportJson={handleExportJson}
        isDirty={isDirty}
        savedCount={savedInvestigations.length}
      />

      <main className="relative flex-1 flex min-h-0 overflow-hidden">
        <ErrorBoundary onResetToBoard={() => setActiveView('board')}>
          {activeView === 'board' && (
            <div className="flex-1 flex min-w-0 min-h-0 relative">
              <div className="flex-1 min-w-0 min-h-0 relative">
                <ReactFlowProvider>
                  <GraphBoard
                    investigation={investigation}
                    selectedNodeId={selectedNodeId}
                    selectedEdgeId={selectedEdgeId}
                    selectedEvidenceId={selectedEvidenceId}
                    expandingNodeIds={expandingNodeIds}
                    notification={notification}
                    connectModeSourceId={connectModeSourceId}
                    onStartConnectMode={(sourceId) => setConnectModeSourceId(sourceId ?? null)}
                    onCancelConnectMode={() => setConnectModeSourceId(null)}
                    onRequestUserConnection={(sourceId, targetId) => {
                      setConnectModeSourceId(null);
                      setPendingConnection({ sourceId, targetId });
                    }}
                    onSelectNode={selectNode}
                    onSelectEdge={setSelectedEdgeId}
                    onSelectEvidence={setSelectedEvidenceId}
                    onExploreNode={(id) => void exploreNode(id)}
                    onDeleteUserEdge={deleteUserConnection}
                    onAddSearchedEntity={(item) => void addSearchedEntityToBoard(item)}
                    onPositionsCommitted={updatePositionsFromCanvas}
                    onDismissNotification={dismissNotification}
                    onOpenMobileEvidence={() => setMobileEvidenceOpen(true)}
                    focusNodeTrigger={focusNodeTrigger}
                    boardContainerRef={boardContainerRef}
                  />
                </ReactFlowProvider>
              </div>

              {selectedNode && (
                <EntityDetailPanel
                  node={selectedNode}
                  allNodes={investigation.nodes}
                  edges={investigation.edges}
                  isExpanding={expandingNodeIds.has(selectedNode.id)}
                  isPinned={isSelectedNodePinned}
                  graphAtLimit={graphAtLimit}
                  onClose={() => selectNode(null)}
                  onExplore={(id) => void exploreNode(id)}
                  onPinEvidence={(id) => {
                    const existing = investigation.evidenceCards.find((c) => c.entityId === id);
                    if (existing) {
                      selectNode(null);
                      setSelectedEvidenceId(existing.id);
                    } else {
                      const createdId = pinEntityAsEvidence(id);
                      if (createdId) {
                        selectNode(null);
                        setSelectedEvidenceId(createdId);
                      }
                    }
                  }}
                  onStartConnectFrom={(id) => {
                    setConnectModeSourceId(id);
                  }}
                  onFocusNode={handleFocusNodeOnBoard}
                  onStartBranch={(item) => {
                    setActiveView('board');
                    void startInvestigation(item);
                  }}
                />
              )}

              {!selectedNode && selectedEvidence && (
                <EvidenceDetailPanel
                  card={selectedEvidence}
                  onClose={() => setSelectedEvidenceId(null)}
                  onUpdate={updateEvidenceCard}
                  onDelete={deleteEvidenceCard}
                  onConnectFromEvidence={(cardId) => setConnectModeSourceId(cardId)}
                  onFocusEntity={handleFocusNodeOnBoard}
                />
              )}
            </div>
          )}

          {activeView === 'timeline' && (
            <TimelineView
              investigation={investigation}
              onFocusNodeOnBoard={handleFocusNodeOnBoard}
            />
          )}

          {activeView === 'sources' && (
            <SourcesView
              investigation={investigation}
              onFocusNodeOnBoard={handleFocusNodeOnBoard}
            />
          )}
        </ErrorBoundary>

        {/* Loading overlay when starting a new branch inside workspace */}
        {isBootstrapping && (
          <div
            role="status"
            className="absolute inset-0 z-50 bg-[#0D0F12]/80 backdrop-blur-xs flex items-center justify-center p-6"
          >
            <div className="rounded-xl border border-white/12 bg-[#15181E] px-6 py-4 flex items-center gap-3 shadow-2xl">
              <Loader2 className="w-5 h-5 animate-spin text-[#D99B26]" aria-hidden="true" />
              <span className="text-sm font-medium text-[#F4F1EA]">
                Building investigation graph…
              </span>
            </div>
          </div>
        )}
      </main>

      {pendingConnection && (
        <UserConnectionModal
          sourceLabel={resolveItemLabel(pendingConnection.sourceId)}
          targetLabel={resolveItemLabel(pendingConnection.targetId)}
          onConfirm={(explanation) => {
            createUserConnection(
              pendingConnection.sourceId,
              pendingConnection.targetId,
              explanation
            );
            setPendingConnection(null);
          }}
          onCancel={() => setPendingConnection(null)}
        />
      )}

      {savedModalOpen && (
        <SavedInvestigationsModal
          investigations={savedInvestigations}
          activeInvestigationId={investigation.id}
          onClose={() => setSavedModalOpen(false)}
          onOpen={(inv) => {
            setActiveView('board');
            loadSavedInvestigation(inv);
          }}
          onRename={renameSavedInvestigation}
          onDuplicate={duplicateSavedInvestigation}
          onDelete={deleteSavedInvestigation}
        />
      )}

      {mobileEvidenceOpen && (
        <MobileEvidenceSheet
          cards={investigation.evidenceCards}
          onClose={() => setMobileEvidenceOpen(false)}
          onSelectCard={(cardId) => {
            selectNode(null);
            setSelectedEvidenceId(cardId);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RabbitHoleApp />
    </ErrorBoundary>
  );
}
