import type {
  EntityNodeData,
  InvestigationEdgeRecord,
  InvestigationNodeRecord,
  SearchResultItem,
} from '../types/investigation';
import { API_CONFIG, GRAPH_LIMITS } from '../utils/constants';
import {
  isValidPid,
  isValidQid,
  sanitizeText,
  validateExternalUrl,
} from '../utils/security';
import { ApiError, fetchJsonSafe } from './apiClient';
import {
  isRecord,
  NormalizedWikidataEntity,
  normalizeSearchResults,
  normalizeWikidataEntity,
  RawRelationCandidate,
  RELATIONSHIP_PROPERTIES,
  toEntityNodeData,
} from './wikidataNormalizer';

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';
const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';
const WIKIPEDIA_REST_SUMMARY = 'https://en.wikipedia.org/api/rest_v1/page/summary';

function extractQidFromUri(uri: unknown): string | null {
  if (typeof uri !== 'string') return null;
  const match = uri.match(/\/entity\/(Q[1-9]\d*)$/);
  return match && isValidQid(match[1]) ? match[1] : null;
}

function extractPidFromUri(uri: unknown): string | null {
  if (typeof uri !== 'string') return null;
  const match = uri.match(/\/(P[1-9]\d*)$/);
  return match && isValidPid(match[1]) ? match[1] : null;
}

/**
 * Searches Wikidata entities with optional Wikipedia fallback if Wikidata returns empty.
 */
export async function searchEntities(
  rawQuery: string,
  signal?: AbortSignal
): Promise<SearchResultItem[]> {
  const query = sanitizeText(rawQuery, 120);
  if (!query) return [];

  const wdUrl = `${WIKIDATA_API}?action=wbsearchentities&search=${encodeURIComponent(
    query
  )}&language=en&uselang=en&type=item&limit=8&format=json&origin=*`;

  const rawSearch = await fetchJsonSafe<unknown>(wdUrl, {
    cacheKey: `wd_search_${query.toLowerCase()}`,
    signal,
  });

  let results = normalizeSearchResults(rawSearch);

  // Wikipedia fallback when Wikidata search yields 0 results
  if (results.length === 0) {
    try {
      const wpSearchUrl = `${WIKIPEDIA_API}?action=query&generator=search&gsrsearch=${encodeURIComponent(
        query
      )}&gsrlimit=6&prop=pageprops|description&ppprop=wikibase_item&format=json&origin=*`;
      const wpRaw = await fetchJsonSafe<unknown>(wpSearchUrl, {
        cacheKey: `wp_fallback_search_${query.toLowerCase()}`,
        signal,
      });

      if (isRecord(wpRaw) && isRecord(wpRaw.query) && isRecord(wpRaw.query.pages)) {
        const fallbackItems: SearchResultItem[] = [];
        for (const page of Object.values(wpRaw.query.pages)) {
          if (!isRecord(page)) continue;
          const pageProps = isRecord(page.pageprops) ? page.pageprops : null;
          const qid = pageProps ? pageProps.wikibase_item : null;
          if (!isValidQid(qid)) continue;
          const title = sanitizeText(page.title, 140);
          const desc = sanitizeText(page.description, 240);
          if (!title) continue;
          fallbackItems.push({
            id: qid,
            label: title,
            description: desc,
            type: 'Other',
            wikipediaTitle: title,
          });
        }
        results = fallbackItems;
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ABORTED') throw err;
      // Ignore fallback search failure silently and return empty
    }
  }

  // Enrich top results with accurate EntityType via batched wbgetentities (non-blocking if fails)
  if (results.length > 0) {
    try {
      const qids = results.slice(0, 8).map((r) => r.id);
      const entitiesMap = await fetchWikidataEntitiesBatch(qids, signal);
      results = results.map((item) => {
        const normalized = entitiesMap.get(item.id);
        if (!normalized) return item;
        return {
          ...item,
          type: normalized.type,
          description: normalized.description || item.description,
          wikipediaTitle: normalized.wikipediaTitle ?? item.wikipediaTitle,
        };
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ABORTED') throw err;
    }
  }

  return results;
}

/**
 * Fetches and normalizes up to 50 Wikidata entities per request.
 */
export async function fetchWikidataEntitiesBatch(
  qids: string[],
  signal?: AbortSignal
): Promise<Map<string, NormalizedWikidataEntity>> {
  const validQids = Array.from(new Set(qids.filter(isValidQid)));
  const result = new Map<string, NormalizedWikidataEntity>();
  if (validQids.length === 0) return result;

  // Chunk by 40 to stay comfortably under Wikidata's 50-ID cap
  for (let i = 0; i < validQids.length; i += 40) {
    const chunk = validQids.slice(i, i + 40).sort();
    const url = `${WIKIDATA_API}?action=wbgetentities&ids=${encodeURIComponent(
      chunk.join('|')
    )}&props=labels|descriptions|claims|sitelinks&languages=en&format=json&origin=*`;

    const raw = await fetchJsonSafe<unknown>(url, {
      cacheKey: `wd_entities_${chunk.join('_')}`,
      signal,
    });

    if (!isRecord(raw) || !isRecord(raw.entities)) {
      throw new ApiError('MALFORMED', 'Received an unexpected response from Wikidata.', false);
    }

    for (const [qid, rawEntity] of Object.entries(raw.entities)) {
      const normalized = normalizeWikidataEntity(qid, rawEntity);
      if (normalized) {
        result.set(qid, normalized);
      }
    }
  }

  return result;
}

/**
 * Queries Wikidata SPARQL for high-signal incoming relations pointing to `targetQid`.
 * Gracefully returns empty array on timeout/rate-limit so primary wbgetentities always works.
 */
async function fetchIncomingRelationsViaSparql(
  targetQid: string,
  signal?: AbortSignal
): Promise<RawRelationCandidate[]> {
  if (!isValidQid(targetQid)) return [];

  const incomingProps = [
    'wdt:P178', // developer
    'wdt:P170', // creator
    'wdt:P50', // author
    'wdt:P112', // founded by
    'wdt:P108', // employer
    'wdt:P463', // member of
    'wdt:P710', // participant
    'wdt:P1344', // participant in
    'wdt:P361', // part of
    'wdt:P749', // parent organization
    'wdt:P355', // subsidiary
    'wdt:P127', // owned by
    'wdt:P859', // sponsor
    'wdt:P921', // main subject
    'wdt:P169', // CEO
    'wdt:P737', // influenced by
    'wdt:P138', // named after
  ].join(' ');

  const sparql = `
SELECT DISTINCT ?item ?prop WHERE {
  VALUES ?prop { ${incomingProps} }
  ?item ?prop wd:${targetQid} .
  ?item wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= 2)
}
ORDER BY DESC(?sitelinks)
LIMIT 24
`.trim();

  const url = `${WIKIDATA_SPARQL}?format=json&query=${encodeURIComponent(sparql)}`;

  try {
    const raw = await fetchJsonSafe<unknown>(url, {
      cacheKey: `wd_sparql_in_${targetQid}`,
      timeoutMs: API_CONFIG.SPARQL_TIMEOUT_MS,
      retries: 0,
      signal,
    });

    if (!isRecord(raw) || !isRecord(raw.results) || !Array.isArray(raw.results.bindings)) {
      return [];
    }

    const candidates: RawRelationCandidate[] = [];
    const seen = new Set<string>();

    for (const row of raw.results.bindings) {
      if (!isRecord(row)) continue;
      const itemUri = isRecord(row.item) ? row.item.value : null;
      const propUri = isRecord(row.prop) ? row.prop.value : null;
      const sourceQid = extractQidFromUri(itemUri);
      const propId = extractPidFromUri(propUri);
      if (!sourceQid || !propId || sourceQid === targetQid) continue;

      const meta = RELATIONSHIP_PROPERTIES[propId];
      if (!meta) continue;

      const dedupeKey = `${sourceQid}_${propId}_${targetQid}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      candidates.push({
        sourceQid,
        targetQid,
        propertyId: propId,
        label: meta.outgoingLabel,
        priority: meta.priority,
      });
    }

    return candidates;
  } catch (err) {
    if (err instanceof ApiError && err.code === 'ABORTED') throw err;
    // Non-fatal fallback: outgoing claims from wbgetentities will still populate the graph
    return [];
  }
}

/**
 * Fetches plain-text Wikipedia summary and reliable thumbnail for an entity.
 */
export async function fetchWikipediaSummary(
  wikipediaTitle: string,
  signal?: AbortSignal
): Promise<{ summary: string | null; imageUrl: string | null }> {
  const cleanTitle = sanitizeText(wikipediaTitle, 200);
  if (!cleanTitle) return { summary: null, imageUrl: null };

  const slug = cleanTitle.replace(/\s+/g, '_');
  const url = `${WIKIPEDIA_REST_SUMMARY}/${encodeURIComponent(slug)}`;

  try {
    const raw = await fetchJsonSafe<unknown>(url, {
      cacheKey: `wp_summary_${slug.toLowerCase()}`,
      timeoutMs: 6500,
      retries: 1,
      signal,
    });

    if (!isRecord(raw)) return { summary: null, imageUrl: null };

    // Strictly use plain-text extract, never extract_html
    const summary = typeof raw.extract === 'string' ? sanitizeText(raw.extract, 1600) : null;
    let imageUrl: string | null = null;
    if (isRecord(raw.thumbnail) && typeof raw.thumbnail.source === 'string') {
      imageUrl = validateExternalUrl(raw.thumbnail.source, { restrictToWikimedia: true });
    }

    return { summary: summary || null, imageUrl };
  } catch (err) {
    if (err instanceof ApiError && err.code === 'ABORTED') throw err;
    return { summary: null, imageUrl: null };
  }
}

function buildEdgeId(source: string, target: string, propertyId: string): string {
  return `edge_${source}_${propertyId}_${target}`;
}

function computeRadialPositions(
  center: { x: number; y: number },
  count: number,
  radius: number,
  startAngle = -Math.PI / 2
): Array<{ x: number; y: number }> {
  if (count <= 0) return [];
  const positions: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const angle = startAngle + (i * 2 * Math.PI) / count;
    // Stagger slightly on dense rings so cards never overlap vertically
    const ringOffset = count > 8 && i % 2 === 1 ? 70 : 0;
    positions.push({
      x: Math.round(center.x + (radius + ringOffset) * Math.cos(angle)),
      y: Math.round(center.y + (radius + ringOffset) * Math.sin(angle)),
    });
  }
  return positions;
}

/**
 * Discovers relationships between a set of normalized entities already in or entering the graph.
 */
function discoverInterConnections(
  entities: Map<string, NormalizedWikidataEntity>,
  allowedNodeIds: Set<string>,
  existingEdgeIds: Set<string>
): InvestigationEdgeRecord[] {
  const edges: InvestigationEdgeRecord[] = [];
  const seenLocal = new Set<string>(existingEdgeIds);

  for (const entity of entities.values()) {
    if (!allowedNodeIds.has(entity.id)) continue;
    for (const rel of entity.outgoingRelations) {
      if (!allowedNodeIds.has(rel.targetQid)) continue;
      const edgeId = buildEdgeId(rel.sourceQid, rel.targetQid, rel.propertyId);
      if (seenLocal.has(edgeId)) continue;
      seenLocal.add(edgeId);
      edges.push({
        id: edgeId,
        source: rel.sourceQid,
        target: rel.targetQid,
        data: {
          id: edgeId,
          source: rel.sourceQid,
          target: rel.targetQid,
          label: rel.label,
          propertyId: rel.propertyId,
          kind: 'verified',
        },
      });
    }
  }

  return edges;
}

/**
 * Generates the initial investigation graph from a validated seed Wikidata QID.
 */
export async function buildInitialInvestigationGraph(
  seedQid: string,
  signal?: AbortSignal
): Promise<{
  seedNode: InvestigationNodeRecord;
  nodes: InvestigationNodeRecord[];
  edges: InvestigationEdgeRecord[];
}> {
  if (!isValidQid(seedQid)) {
    throw new ApiError('MALFORMED', 'Selected topic does not have a valid research identifier.', false);
  }

  const [seedMap, incomingCandidates] = await Promise.all([
    fetchWikidataEntitiesBatch([seedQid], signal),
    fetchIncomingRelationsViaSparql(seedQid, signal),
  ]);

  const seedEntity = seedMap.get(seedQid);
  if (!seedEntity) {
    throw new ApiError('MALFORMED', 'Could not load details for the selected topic.', false);
  }

  // Merge outgoing + incoming candidates, prioritizing high-signal connections
  const combinedCandidates = [...seedEntity.outgoingRelations, ...incomingCandidates].sort(
    (a, b) => b.priority - a.priority
  );

  const neighborQids: string[] = [];
  const seenQids = new Set<string>([seedQid]);
  const selectedRelations: RawRelationCandidate[] = [];

  for (const rel of combinedCandidates) {
    const otherQid = rel.sourceQid === seedQid ? rel.targetQid : rel.sourceQid;
    if (!isValidQid(otherQid) || seenQids.has(otherQid)) continue;
    if (neighborQids.length >= GRAPH_LIMITS.MAX_INITIAL_NODES - 1) break;
    seenQids.add(otherQid);
    neighborQids.push(otherQid);
    selectedRelations.push(rel);
  }

  const neighborMap = await fetchWikidataEntitiesBatch(neighborQids, signal);

  // Merge all fetched normalized entities
  const allEntities = new Map<string, NormalizedWikidataEntity>([[seedQid, seedEntity]]);
  for (const [id, ent] of neighborMap.entries()) {
    allEntities.set(id, ent);
  }

  const verifiedNeighborIds = neighborQids.filter((id) => allEntities.has(id));
  const seedPos = { x: 0, y: 0 };
  const positions = computeRadialPositions(seedPos, verifiedNeighborIds.length, 390);

  const allowedIds = new Set<string>([seedQid, ...verifiedNeighborIds]);
  const edgeRecords: InvestigationEdgeRecord[] = [];
  const edgeIdSet = new Set<string>();

  for (const rel of selectedRelations) {
    if (!allowedIds.has(rel.sourceQid) || !allowedIds.has(rel.targetQid)) continue;
    const edgeId = buildEdgeId(rel.sourceQid, rel.targetQid, rel.propertyId);
    if (edgeIdSet.has(edgeId)) continue;
    edgeIdSet.add(edgeId);
    edgeRecords.push({
      id: edgeId,
      source: rel.sourceQid,
      target: rel.targetQid,
      data: {
        id: edgeId,
        source: rel.sourceQid,
        target: rel.targetQid,
        label: rel.label,
        propertyId: rel.propertyId,
        kind: 'verified',
      },
    });
  }

  // Also connect verified relationships among neighbors themselves
  const interEdges = discoverInterConnections(allEntities, allowedIds, edgeIdSet);
  edgeRecords.push(...interEdges);

  // Count connections per node
  const connectionCounts = new Map<string, number>();
  for (const edge of edgeRecords) {
    connectionCounts.set(edge.source, (connectionCounts.get(edge.source) || 0) + 1);
    connectionCounts.set(edge.target, (connectionCounts.get(edge.target) || 0) + 1);
  }

  const seedNode: InvestigationNodeRecord = {
    id: seedQid,
    position: seedPos,
    data: toEntityNodeData(seedEntity, {
      depth: 0,
      isSeed: true,
      expanded: true,
      connectionCount: connectionCounts.get(seedQid) || 0,
    }),
  };

  const neighborNodes: InvestigationNodeRecord[] = verifiedNeighborIds.map((qid, idx) => {
    const ent = allEntities.get(qid)!;
    return {
      id: qid,
      position: positions[idx] || { x: 350, y: idx * 140 },
      data: toEntityNodeData(ent, {
        depth: 1,
        isSeed: false,
        expanded: false,
        connectionCount: connectionCounts.get(qid) || 0,
      }),
    };
  });

  // Enrich seed Wikipedia summary in background-safe manner
  if (seedEntity.wikipediaTitle) {
    const wp = await fetchWikipediaSummary(seedEntity.wikipediaTitle, signal);
    if (wp.summary) seedNode.data.summary = wp.summary;
    if (!seedNode.data.imageUrl && wp.imageUrl) seedNode.data.imageUrl = wp.imageUrl;
  }

  return {
    seedNode,
    nodes: [seedNode, ...neighborNodes],
    edges: edgeRecords,
  };
}

/**
 * Expands connections for an existing node in the graph, enforcing deduplication & caps.
 */
export async function expandNodeConnections(params: {
  targetNode: InvestigationNodeRecord;
  existingNodes: InvestigationNodeRecord[];
  existingEdges: InvestigationEdgeRecord[];
  signal?: AbortSignal;
}): Promise<{
  newNodes: InvestigationNodeRecord[];
  newEdges: InvestigationEdgeRecord[];
}> {
  const { targetNode, existingNodes, existingEdges, signal } = params;
  const targetQid = targetNode.id;

  if (!isValidQid(targetQid)) {
    throw new ApiError('MALFORMED', 'This entity cannot be expanded further.', false);
  }

  const remainingCapacity = GRAPH_LIMITS.MAX_TOTAL_NODES - existingNodes.length;
  const maxToAdd = Math.min(GRAPH_LIMITS.MAX_NODES_PER_EXPANSION, Math.max(0, remainingCapacity));

  const [entityMap, incomingCandidates] = await Promise.all([
    fetchWikidataEntitiesBatch([targetQid], signal),
    fetchIncomingRelationsViaSparql(targetQid, signal),
  ]);

  const targetEntity = entityMap.get(targetQid);
  if (!targetEntity) {
    throw new ApiError('MALFORMED', "Couldn't load more connections. Try again.", true);
  }

  const existingNodeIds = new Set(existingNodes.map((n) => n.id));
  const existingEdgeIds = new Set(existingEdges.map((e) => e.id));

  const combined = [...targetEntity.outgoingRelations, ...incomingCandidates].sort(
    (a, b) => b.priority - a.priority
  );

  // First collect verified edges connecting targetQid to ALREADY existing nodes
  const edgesToExisting: InvestigationEdgeRecord[] = [];
  const newNeighborQids: string[] = [];
  const candidateRelationsForNew: RawRelationCandidate[] = [];
  const queuedNewQids = new Set<string>();

  for (const rel of combined) {
    const otherQid = rel.sourceQid === targetQid ? rel.targetQid : rel.sourceQid;
    if (!isValidQid(otherQid) || otherQid === targetQid) continue;

    if (existingNodeIds.has(otherQid)) {
      const edgeId = buildEdgeId(rel.sourceQid, rel.targetQid, rel.propertyId);
      if (!existingEdgeIds.has(edgeId)) {
        existingEdgeIds.add(edgeId);
        edgesToExisting.push({
          id: edgeId,
          source: rel.sourceQid,
          target: rel.targetQid,
          data: {
            id: edgeId,
            source: rel.sourceQid,
            target: rel.targetQid,
            label: rel.label,
            propertyId: rel.propertyId,
            kind: 'verified',
          },
        });
      }
      continue;
    }

    if (newNeighborQids.length < maxToAdd && !queuedNewQids.has(otherQid)) {
      queuedNewQids.add(otherQid);
      newNeighborQids.push(otherQid);
      candidateRelationsForNew.push(rel);
    }
  }

  const fetchedNewMap = await fetchWikidataEntitiesBatch(newNeighborQids, signal);
  const verifiedNewQids = newNeighborQids.filter((id) => fetchedNewMap.has(id));

  // Place new nodes in an outward arc away from origin relative to parent position
  const parentPos = targetNode.position;
  const outwardAngle =
    parentPos.x === 0 && parentPos.y === 0
      ? -Math.PI / 2
      : Math.atan2(parentPos.y, parentPos.x) - Math.PI / 2.2;
  const newPositions = computeRadialPositions(parentPos, verifiedNewQids.length, 330, outwardAngle);

  const newNodes: InvestigationNodeRecord[] = verifiedNewQids.map((qid, idx) => {
    const ent = fetchedNewMap.get(qid)!;
    return {
      id: qid,
      position: newPositions[idx] || { x: parentPos.x + 280, y: parentPos.y + idx * 120 },
      data: toEntityNodeData(ent, {
        depth: Math.min(GRAPH_LIMITS.MAX_AUTO_DEPTH, targetNode.data.depth + 1),
        isSeed: false,
        expanded: false,
        connectionCount: 1,
      }),
    };
  });

  const newEdges: InvestigationEdgeRecord[] = [...edgesToExisting];
  const validNewSet = new Set(verifiedNewQids);

  for (const rel of candidateRelationsForNew) {
    const otherQid = rel.sourceQid === targetQid ? rel.targetQid : rel.sourceQid;
    if (!validNewSet.has(otherQid)) continue;
    const edgeId = buildEdgeId(rel.sourceQid, rel.targetQid, rel.propertyId);
    if (existingEdgeIds.has(edgeId)) continue;
    existingEdgeIds.add(edgeId);
    newEdges.push({
      id: edgeId,
      source: rel.sourceQid,
      target: rel.targetQid,
      data: {
        id: edgeId,
        source: rel.sourceQid,
        target: rel.targetQid,
        label: rel.label,
        propertyId: rel.propertyId,
        kind: 'verified',
      },
    });
  }

  // Also check if newly added entities have verified outgoing edges to any existing node in the graph
  const combinedNodeIds = new Set([...existingNodeIds, ...verifiedNewQids]);
  const crossEdges = discoverInterConnections(fetchedNewMap, combinedNodeIds, existingEdgeIds);
  newEdges.push(...crossEdges);

  return { newNodes, newEdges };
}

/**
 * Adds a searched entity into an existing investigation and connects any verified
 * relationships with nodes already on the board.
 */
export async function fetchEntityAndConnectToGraph(params: {
  qid: string;
  existingNodes: InvestigationNodeRecord[];
  existingEdges: InvestigationEdgeRecord[];
  position: { x: number; y: number };
  signal?: AbortSignal;
}): Promise<{
  node: InvestigationNodeRecord;
  newEdges: InvestigationEdgeRecord[];
}> {
  const { qid, existingNodes, existingEdges, position, signal } = params;
  if (!isValidQid(qid)) {
    throw new ApiError('MALFORMED', 'Selected entity has an invalid identifier.', false);
  }

  const [entityMap, incomingCandidates] = await Promise.all([
    fetchWikidataEntitiesBatch([qid], signal),
    fetchIncomingRelationsViaSparql(qid, signal),
  ]);

  const entity = entityMap.get(qid);
  if (!entity) {
    throw new ApiError('MALFORMED', 'Could not load details for this entity.', true);
  }

  const existingNodeIds = new Set(existingNodes.map((n) => n.id));
  const existingEdgeIds = new Set(existingEdges.map((e) => e.id));
  const newEdges: InvestigationEdgeRecord[] = [];

  for (const rel of [...entity.outgoingRelations, ...incomingCandidates]) {
    const otherQid = rel.sourceQid === qid ? rel.targetQid : rel.sourceQid;
    if (!existingNodeIds.has(otherQid)) continue;
    const edgeId = buildEdgeId(rel.sourceQid, rel.targetQid, rel.propertyId);
    if (existingEdgeIds.has(edgeId)) continue;
    existingEdgeIds.add(edgeId);
    newEdges.push({
      id: edgeId,
      source: rel.sourceQid,
      target: rel.targetQid,
      data: {
        id: edgeId,
        source: rel.sourceQid,
        target: rel.targetQid,
        label: rel.label,
        propertyId: rel.propertyId,
        kind: 'verified',
      },
    });
  }

  // Also check if any existing node's cached outgoing relations point to this new entity
  const existingBatch = await fetchWikidataEntitiesBatch(
    existingNodes.slice(0, 40).map((n) => n.id),
    signal
  );
  for (const existingEnt of existingBatch.values()) {
    for (const rel of existingEnt.outgoingRelations) {
      if (rel.targetQid !== qid) continue;
      const edgeId = buildEdgeId(rel.sourceQid, rel.targetQid, rel.propertyId);
      if (existingEdgeIds.has(edgeId)) continue;
      existingEdgeIds.add(edgeId);
      newEdges.push({
        id: edgeId,
        source: rel.sourceQid,
        target: rel.targetQid,
        data: {
          id: edgeId,
          source: rel.sourceQid,
          target: rel.targetQid,
          label: rel.label,
          propertyId: rel.propertyId,
          kind: 'verified',
        },
      });
    }
  }

  const nodeData: EntityNodeData = toEntityNodeData(entity, {
    depth: 1,
    isSeed: false,
    expanded: false,
    connectionCount: newEdges.length,
  });

  if (entity.wikipediaTitle) {
    const wp = await fetchWikipediaSummary(entity.wikipediaTitle, signal);
    if (wp.summary) nodeData.summary = wp.summary;
    if (!nodeData.imageUrl && wp.imageUrl) nodeData.imageUrl = wp.imageUrl;
  }

  return {
    node: {
      id: qid,
      position,
      data: nodeData,
    },
    newEdges,
  };
}
