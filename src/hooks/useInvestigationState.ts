import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import {
  buildInitialInvestigationGraph,
  expandNodeConnections,
  fetchEntityAndConnectToGraph,
  fetchWikipediaSummary,
} from '../services/researchApi';
import {
  deleteInvestigation as deleteFromStorage,
  duplicateInvestigation as duplicateInStorage,
  listInvestigations,
  renameInvestigation as renameInStorage,
  saveInvestigation as saveToStorage,
  validateInvestigationState,
} from '../services/storage';
import type {
  EvidenceCard,
  EvidenceTag,
  InvestigationEdgeRecord,
  InvestigationNodeRecord,
  InvestigationState,
  NotificationBanner,
  SearchResultItem,
} from '../types/investigation';
import { GRAPH_LIMITS, LIMIT_REACHED_MESSAGE } from '../utils/constants';
import { generateSafeId, isValidQid, sanitizeText } from '../utils/security';

function recomputeConnectionCounts(
  nodes: InvestigationNodeRecord[],
  edges: InvestigationEdgeRecord[]
): InvestigationNodeRecord[] {
  const counts = new Map<string, number>();
  for (const edge of edges) {
    counts.set(edge.source, (counts.get(edge.source) || 0) + 1);
    counts.set(edge.target, (counts.get(edge.target) || 0) + 1);
  }
  return nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      connectionCount: counts.get(node.id) || 0,
    },
  }));
}

export function useInvestigationState() {
  const [investigation, setInvestigation] = useState<InvestigationState | null>(null);
  const [savedInvestigations, setSavedInvestigations] = useState<InvestigationState[]>(() => {
    return listInvestigations().data;
  });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [expandingNodeIds, setExpandingNodeIds] = useState<Set<string>>(() => new Set());
  const [notification, setNotification] = useState<NotificationBanner | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const expandingRef = useRef<Set<string>>(new Set());
  const addingEntityIdsRef = useRef<Set<string>>(new Set());
  const activeAbortRef = useRef<AbortController | null>(null);
  const sessionAbortRef = useRef<AbortController | null>(null);
  const sessionGenRef = useRef(0);
  const investigationRef = useRef<InvestigationState | null>(null);

  useEffect(() => {
    investigationRef.current = investigation;
  }, [investigation]);

  useEffect(() => {
    const initial = listInvestigations();
    if (!initial.ok && initial.warning) {
      setNotification({
        id: generateSafeId('notif'),
        kind: 'warning',
        message: initial.warning,
      });
    }
    return () => {
      activeAbortRef.current?.abort();
      sessionAbortRef.current?.abort();
    };
  }, []);

  const dismissNotification = useCallback(() => {
    setNotification(null);
  }, []);

  const showNotification = useCallback((banner: Omit<NotificationBanner, 'id'>) => {
    setNotification({ id: generateSafeId('notif'), ...banner });
  }, []);

  const resetSessionControllers = useCallback(() => {
    sessionGenRef.current += 1;
    sessionAbortRef.current?.abort();
    sessionAbortRef.current = new AbortController();
    expandingRef.current.clear();
    addingEntityIdsRef.current.clear();
    setExpandingNodeIds(new Set());
    return {
      gen: sessionGenRef.current,
      signal: sessionAbortRef.current.signal,
    };
  }, []);

  const startInvestigation = useCallback(
    async (topic: SearchResultItem) => {
      if (!isValidQid(topic?.id)) {
        showNotification({
          kind: 'error',
          message: 'Selected topic is missing a valid research identifier.',
        });
        return;
      }

      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const { gen } = resetSessionControllers();

      setIsBootstrapping(true);
      setNotification(null);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setSelectedEvidenceId(null);

      try {
        const { seedNode, nodes, edges } = await buildInitialInvestigationGraph(
          topic.id,
          controller.signal
        );

        if (controller.signal.aborted || sessionGenRef.current !== gen) return;

        const now = new Date().toISOString();
        const newState: InvestigationState = {
          id: generateSafeId('inv'),
          title: seedNode.data.name,
          seedEntityId: seedNode.id,
          createdAt: now,
          updatedAt: now,
          nodes: recomputeConnectionCounts(nodes, edges),
          edges,
          evidenceCards: [],
        };

        setInvestigation(newState);
        setSelectedNodeId(seedNode.id);
        setIsDirty(true);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'ABORTED') return;
        if (sessionGenRef.current !== gen) return;
        const message =
          err instanceof ApiError
            ? err.message
            : "Couldn't load this topic right now. Please try again.";
        showNotification({
          kind: 'error',
          message,
          retryAction: () => {
            void startInvestigation(topic);
          },
        });
      } finally {
        if (activeAbortRef.current === controller) {
          setIsBootstrapping(false);
        }
      }
    },
    [resetSessionControllers, showNotification]
  );

  const enrichNodeSummary = useCallback(async (nodeId: string) => {
    const current = investigationRef.current;
    if (!current) return;
    const node = current.nodes.find((n) => n.id === nodeId);
    if (!node || node.data.summary || !node.data.wikipediaTitle) return;

    const capturedGen = sessionGenRef.current;
    const signal = sessionAbortRef.current?.signal;

    const { summary, imageUrl } = await fetchWikipediaSummary(node.data.wikipediaTitle, signal);
    if (signal?.aborted || sessionGenRef.current !== capturedGen) return;
    if (!summary && !imageUrl) return;

    setInvestigation((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                data: {
                  ...n.data,
                  summary: summary || n.data.summary,
                  imageUrl: n.data.imageUrl || imageUrl,
                },
              }
            : n
        ),
      };
    });
  }, []);

  const selectNode = useCallback(
    (nodeId: string | null) => {
      setSelectedNodeId(nodeId);
      setSelectedEdgeId(null);
      setSelectedEvidenceId(null);
      if (nodeId) {
        void enrichNodeSummary(nodeId);
      }
    },
    [enrichNodeSummary]
  );

  const exploreNode = useCallback(
    async (nodeId: string) => {
      const current = investigationRef.current;
      if (!current) return;

      // Prevent duplicate simultaneous requests for the same node
      if (expandingRef.current.has(nodeId)) return;

      const targetNode = current.nodes.find((n) => n.id === nodeId);
      if (!targetNode) return;

      if (targetNode.data.expanded) {
        showNotification({
          kind: 'info',
          message: `${targetNode.data.name} has already been explored.`,
        });
        return;
      }

      if (current.nodes.length >= GRAPH_LIMITS.MAX_TOTAL_NODES) {
        showNotification({
          kind: 'warning',
          message: LIMIT_REACHED_MESSAGE,
        });
        return;
      }

      if (targetNode.data.depth >= GRAPH_LIMITS.MAX_AUTO_DEPTH) {
        showNotification({
          kind: 'warning',
          message:
            'Maximum branch depth (4) reached. Start a new branch from this entity to explore deeper.',
        });
        return;
      }

      const capturedGen = sessionGenRef.current;
      const signal = sessionAbortRef.current?.signal;

      expandingRef.current.add(nodeId);
      setExpandingNodeIds(new Set(expandingRef.current));
      showNotification({
        kind: 'info',
        message: 'Finding connections…',
      });

      try {
        const { newNodes, newEdges } = await expandNodeConnections({
          targetNode,
          existingNodes: current.nodes,
          existingEdges: current.edges,
          signal,
        });

        if (signal?.aborted || sessionGenRef.current !== capturedGen) return;

        const latest = investigationRef.current;
        if (!latest) return;

        const existingNodeIds = new Set(latest.nodes.map((n) => n.id));
        const dedupedNewNodes = newNodes.filter((n) => !existingNodeIds.has(n.id));
        const allowedRoom = Math.max(0, GRAPH_LIMITS.MAX_TOTAL_NODES - latest.nodes.length);
        const cappedNewNodes = dedupedNewNodes.slice(0, allowedRoom);
        const addedNodesCount = cappedNewNodes.length;
        const reachedLimitAfter = latest.nodes.length + addedNodesCount >= GRAPH_LIMITS.MAX_TOTAL_NODES;

        const allIdsAfter = new Set([
          ...latest.nodes.map((n) => n.id),
          ...cappedNewNodes.map((n) => n.id),
          ...latest.evidenceCards.map((c) => c.id),
        ]);
        const existingEdgeIds = new Set(latest.edges.map((e) => e.id));
        const validNewEdges = newEdges.filter(
          (e) => !existingEdgeIds.has(e.id) && allIdsAfter.has(e.source) && allIdsAfter.has(e.target)
        );

        setInvestigation((prev) => {
          if (!prev) return prev;
          const prevNodeIds = new Set(prev.nodes.map((n) => n.id));
          const safeNewNodes = cappedNewNodes
            .filter((n) => !prevNodeIds.has(n.id))
            .slice(0, Math.max(0, GRAPH_LIMITS.MAX_TOTAL_NODES - prev.nodes.length));
          const prevEdgeIds = new Set(prev.edges.map((e) => e.id));
          const prevAllowedIds = new Set([
            ...prev.nodes.map((n) => n.id),
            ...safeNewNodes.map((n) => n.id),
            ...prev.evidenceCards.map((c) => c.id),
          ]);
          const safeNewEdges = validNewEdges.filter(
            (e) => !prevEdgeIds.has(e.id) && prevAllowedIds.has(e.source) && prevAllowedIds.has(e.target)
          );

          const updatedNodes = prev.nodes.map((n) =>
            n.id === nodeId ? { ...n, data: { ...n.data, expanded: true } } : n
          );
          const mergedNodes = [...updatedNodes, ...safeNewNodes];
          const mergedEdges = [...prev.edges, ...safeNewEdges];

          return {
            ...prev,
            updatedAt: new Date().toISOString(),
            nodes: recomputeConnectionCounts(mergedNodes, mergedEdges),
            edges: mergedEdges,
          };
        });

        setIsDirty(true);

        if (reachedLimitAfter) {
          showNotification({
            kind: 'warning',
            message: LIMIT_REACHED_MESSAGE,
          });
        } else if (addedNodesCount > 0) {
          showNotification({
            kind: 'success',
            message: `Found ${addedNodesCount} new ${addedNodesCount === 1 ? 'connection' : 'connections'}`,
          });
        } else if (validNewEdges.length > 0) {
          showNotification({
            kind: 'success',
            message: `Linked ${validNewEdges.length} existing ${validNewEdges.length === 1 ? 'connection' : 'connections'}`,
          });
        } else {
          showNotification({
            kind: 'info',
            message: 'Additional connections unavailable.',
          });
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'ABORTED') return;
        if (sessionGenRef.current !== capturedGen) return;
        const message =
          err instanceof ApiError && err.code === 'RATE_LIMITED'
            ? err.message
            : "Couldn't load this connection. Try again.";
        showNotification({
          kind: 'error',
          message,
          retryAction: () => {
            void exploreNode(nodeId);
          },
        });
      } finally {
        expandingRef.current.delete(nodeId);
        if (sessionGenRef.current === capturedGen) {
          setExpandingNodeIds(new Set(expandingRef.current));
        }
      }
    },
    [showNotification]
  );

  const addSearchedEntityToBoard = useCallback(
    async (item: SearchResultItem) => {
      if (!isValidQid(item?.id)) {
        showNotification({
          kind: 'error',
          message: 'Selected entity has an invalid identifier.',
        });
        return;
      }

      const current = investigationRef.current;
      if (!current) return;

      const existing = current.nodes.find((n) => n.id === item.id);
      if (existing) {
        selectNode(existing.id);
        showNotification({
          kind: 'info',
          message: `${existing.data.name} is already on your board.`,
        });
        return;
      }

      if (addingEntityIdsRef.current.has(item.id)) return;

      if (current.nodes.length >= GRAPH_LIMITS.MAX_TOTAL_NODES) {
        showNotification({
          kind: 'warning',
          message: LIMIT_REACHED_MESSAGE,
        });
        return;
      }

      const capturedGen = sessionGenRef.current;
      const signal = sessionAbortRef.current?.signal;

      addingEntityIdsRef.current.add(item.id);
      showNotification({ kind: 'info', message: `Adding ${item.label}…` });

      try {
        const angle = (current.nodes.length * 0.85) % (Math.PI * 2);
        const radius = 320 + (current.nodes.length % 3) * 90;
        const position = {
          x: Math.round(Math.cos(angle) * radius),
          y: Math.round(Math.sin(angle) * radius),
        };

        const { node, newEdges } = await fetchEntityAndConnectToGraph({
          qid: item.id,
          existingNodes: current.nodes,
          existingEdges: current.edges,
          position,
          signal,
        });

        if (signal?.aborted || sessionGenRef.current !== capturedGen) return;

        setInvestigation((prev) => {
          if (!prev) return prev;
          if (prev.nodes.some((n) => n.id === node.id)) return prev;
          if (prev.nodes.length >= GRAPH_LIMITS.MAX_TOTAL_NODES) return prev;
          const existingEdgeIds = new Set(prev.edges.map((e) => e.id));
          const uniqueEdges = newEdges.filter((e) => !existingEdgeIds.has(e.id));
          const mergedNodes = [...prev.nodes, node];
          const mergedEdges = [...prev.edges, ...uniqueEdges];
          return {
            ...prev,
            updatedAt: new Date().toISOString(),
            nodes: recomputeConnectionCounts(mergedNodes, mergedEdges),
            edges: mergedEdges,
          };
        });

        setSelectedNodeId(node.id);
        setIsDirty(true);
        showNotification({
          kind: 'success',
          message:
            newEdges.length > 0
              ? `Added ${node.data.name} with ${newEdges.length} verified ${newEdges.length === 1 ? 'connection' : 'connections'}.`
              : `Added ${node.data.name} to the board.`,
        });
      } catch (err) {
        if (err instanceof ApiError && err.code === 'ABORTED') return;
        if (sessionGenRef.current !== capturedGen) return;
        const message =
          err instanceof ApiError ? err.message : "Couldn't add this entity. Try again.";
        showNotification({
          kind: 'error',
          message,
          retryAction: () => {
            void addSearchedEntityToBoard(item);
          },
        });
      } finally {
        addingEntityIdsRef.current.delete(item.id);
      }
    },
    [selectNode, showNotification]
  );

  const createUserConnection = useCallback(
    (sourceId: string, targetId: string, explanation?: string) => {
      if (!sourceId || !targetId || sourceId === targetId) return;
      const cleanNote = sanitizeText(explanation || '', 400);
      const edgeId = generateSafeId('user_edge');

      setInvestigation((prev) => {
        if (!prev) return prev;
        const validIds = new Set([
          ...prev.nodes.map((n) => n.id),
          ...prev.evidenceCards.map((c) => c.id),
        ]);
        if (!validIds.has(sourceId) || !validIds.has(targetId)) return prev;

        const newEdge: InvestigationEdgeRecord = {
          id: edgeId,
          source: sourceId,
          target: targetId,
          data: {
            id: edgeId,
            source: sourceId,
            target: targetId,
            label: cleanNote ? `USER CONNECTION · ${cleanNote}` : 'USER CONNECTION',
            kind: 'user',
            note: cleanNote || undefined,
            createdAt: new Date().toISOString(),
          },
        };

        const mergedEdges = [...prev.edges, newEdge];
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          nodes: recomputeConnectionCounts(prev.nodes, mergedEdges),
          edges: mergedEdges,
        };
      });

      setIsDirty(true);
      showNotification({
        kind: 'success',
        message: 'User connection added.',
      });
    },
    [showNotification]
  );

  const deleteUserConnection = useCallback((edgeId: string) => {
    setInvestigation((prev) => {
      if (!prev) return prev;
      const target = prev.edges.find((e) => e.id === edgeId);
      if (!target || target.data.kind !== 'user') return prev;
      const mergedEdges = prev.edges.filter((e) => e.id !== edgeId);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        nodes: recomputeConnectionCounts(prev.nodes, mergedEdges),
        edges: mergedEdges,
      };
    });
    setSelectedEdgeId((curr) => (curr === edgeId ? null : curr));
    setIsDirty(true);
  }, []);

  const pinEntityAsEvidence = useCallback(
    (nodeId: string, initialNote = '', tag: EvidenceTag = 'Key Lead') => {
      const current = investigationRef.current;
      if (!current) return null;
      const node = current.nodes.find((n) => n.id === nodeId);
      if (!node) return null;

      const existingCard = current.evidenceCards.find((c) => c.entityId === nodeId);
      if (existingCard) {
        setSelectedEvidenceId(existingCard.id);
        showNotification({
          kind: 'info',
          message: `${node.data.name} is already pinned as evidence.`,
        });
        return existingCard.id;
      }

      const cardId = generateSafeId('ev');
      const linkEdgeId = generateSafeId('user_edge');
      const primaryDate =
        node.data.importantDates.length > 0 ? node.data.importantDates[0].displayDate : null;

      const card: EvidenceCard = {
        id: cardId,
        title: node.data.name,
        entityId: node.id,
        entityName: node.data.name,
        entityType: node.data.type,
        description: node.data.summary || node.data.description || 'Verified entity from Wikidata.',
        sourceUrl: node.data.wikipediaUrl || node.data.wikidataUrl,
        sourceLabel: node.data.wikipediaUrl ? 'Wikipedia / Wikidata' : 'Wikidata',
        date: primaryDate,
        userNote: sanitizeText(initialNote, 1200),
        tag,
        timestamp: new Date().toISOString(),
        position: {
          x: Math.round(node.position.x + 280),
          y: Math.round(node.position.y - 120),
        },
        linkedNodeIds: [node.id],
      };

      const linkEdge: InvestigationEdgeRecord = {
        id: linkEdgeId,
        source: cardId,
        target: node.id,
        data: {
          id: linkEdgeId,
          source: cardId,
          target: node.id,
          label: 'USER CONNECTION · Evidence Note',
          kind: 'user',
          note: 'Pinned evidence reference',
          createdAt: new Date().toISOString(),
        },
      };

      setInvestigation((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          evidenceCards: [...prev.evidenceCards, card],
          edges: [...prev.edges, linkEdge],
        };
      });

      setSelectedEvidenceId(cardId);
      setIsDirty(true);
      showNotification({
        kind: 'success',
        message: `Pinned "${node.data.name}" as evidence.`,
      });
      return cardId;
    },
    [showNotification]
  );

  const updateEvidenceCard = useCallback(
    (cardId: string, patch: { userNote?: string; tag?: EvidenceTag; title?: string }) => {
      setInvestigation((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          evidenceCards: prev.evidenceCards.map((card) =>
            card.id === cardId
              ? {
                  ...card,
                  title: patch.title !== undefined ? sanitizeText(patch.title, 140) || card.title : card.title,
                  userNote:
                    patch.userNote !== undefined ? sanitizeText(patch.userNote, 1200) : card.userNote,
                  tag: patch.tag ?? card.tag,
                }
              : card
          ),
        };
      });
      setIsDirty(true);
    },
    []
  );

  const deleteEvidenceCard = useCallback((cardId: string) => {
    setInvestigation((prev) => {
      if (!prev) return prev;
      const mergedEdges = prev.edges.filter((e) => e.source !== cardId && e.target !== cardId);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        evidenceCards: prev.evidenceCards.filter((c) => c.id !== cardId),
        edges: mergedEdges,
        nodes: recomputeConnectionCounts(prev.nodes, mergedEdges),
      };
    });
    setSelectedEvidenceId((curr) => (curr === cardId ? null : curr));
    setIsDirty(true);
  }, []);

  const updatePositionsFromCanvas = useCallback(
    (positions: Map<string, { x: number; y: number }>) => {
      if (positions.size === 0) return;
      setInvestigation((prev) => {
        if (!prev) return prev;
        let changed = false;
        const nextNodes = prev.nodes.map((node) => {
          const p = positions.get(node.id);
          if (!p || (p.x === node.position.x && p.y === node.position.y)) return node;
          changed = true;
          return { ...node, position: p };
        });
        const nextEvidence = prev.evidenceCards.map((card) => {
          const p = positions.get(card.id);
          if (!p || (p.x === card.position.x && p.y === card.position.y)) return card;
          changed = true;
          return { ...card, position: p };
        });
        if (!changed) return prev;
        return {
          ...prev,
          nodes: nextNodes,
          evidenceCards: nextEvidence,
        };
      });
      setIsDirty(true);
    },
    []
  );

  const saveCurrentInvestigation = useCallback(
    (customTitle?: string) => {
      const current = investigationRef.current;
      if (!current) return false;
      const toSave: InvestigationState = customTitle
        ? { ...current, title: sanitizeText(customTitle, 140) || current.title }
        : current;

      const res = saveToStorage(toSave);
      setSavedInvestigations(res.data);

      if (!res.ok) {
        showNotification({
          kind: 'warning',
          message: res.warning || 'Could not save investigation.',
        });
        return false;
      }

      setInvestigation((prev) => (prev ? { ...prev, title: toSave.title, updatedAt: new Date().toISOString() } : prev));
      setIsDirty(false);
      showNotification({
        kind: 'success',
        message: 'Investigation saved locally.',
      });
      return true;
    },
    [showNotification]
  );

  const loadSavedInvestigation = useCallback(
    (saved: InvestigationState) => {
      const validated = validateInvestigationState(saved);
      if (!validated) {
        showNotification({
          kind: 'error',
          message: 'This saved investigation is corrupted and could not be loaded.',
        });
        return;
      }
      activeAbortRef.current?.abort();
      resetSessionControllers();
      setIsBootstrapping(false);
      setInvestigation(validated);
      setSelectedNodeId(validated.seedEntityId);
      setSelectedEdgeId(null);
      setSelectedEvidenceId(null);
      setIsDirty(false);
      showNotification({
        kind: 'info',
        message: `Loaded "${validated.title}".`,
      });
    },
    [resetSessionControllers, showNotification]
  );

  const renameSavedInvestigation = useCallback(
    (id: string, title: string) => {
      const res = renameInStorage(id, title);
      setSavedInvestigations(res.data);
      if (!res.ok && res.warning) {
        showNotification({ kind: 'warning', message: res.warning });
        return;
      }
      setInvestigation((prev) =>
        prev && prev.id === id ? { ...prev, title: sanitizeText(title, 140) || prev.title } : prev
      );
    },
    [showNotification]
  );

  const duplicateSavedInvestigation = useCallback(
    (id: string) => {
      const res = duplicateInStorage(id);
      setSavedInvestigations(res.data);
      if (!res.ok && res.warning) {
        showNotification({ kind: 'warning', message: res.warning });
      }
    },
    [showNotification]
  );

  const deleteSavedInvestigation = useCallback(
    (id: string) => {
      const res = deleteFromStorage(id);
      setSavedInvestigations(res.data);
      if (!res.ok && res.warning) {
        showNotification({ kind: 'warning', message: res.warning });
      }
    },
    [showNotification]
  );

  const closeInvestigation = useCallback(() => {
    activeAbortRef.current?.abort();
    resetSessionControllers();
    setIsBootstrapping(false);
    setInvestigation(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setSelectedEvidenceId(null);
    setNotification(null);
    setIsDirty(false);
  }, [resetSessionControllers]);

  return {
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
  };
}
