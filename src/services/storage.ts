import type {
  DatePrecision,
  EntityType,
  EvidenceCard,
  EvidenceTag,
  ImportantDate,
  InvestigationEdgeRecord,
  InvestigationNodeRecord,
  InvestigationState,
} from '../types/investigation';
import { EVIDENCE_TAGS, STORAGE_CONFIG } from '../utils/constants';
import {
  buildWikidataUrl,
  generateSafeId,
  isValidQid,
  sanitizeText,
  validateExternalUrl,
} from '../utils/security';
import { isRecord } from './wikidataNormalizer';

export interface StorageResult<T> {
  ok: boolean;
  data: T;
  warning?: string;
}

const VALID_ENTITY_TYPES = new Set<EntityType>([
  'Person',
  'Organization',
  'Company',
  'Place',
  'Event',
  'Concept',
  'Publication',
  'Other',
]);

const VALID_TAGS = new Set<EvidenceTag>(EVIDENCE_TAGS);
const VALID_DATE_PRECISIONS = new Set<DatePrecision>([
  'exact',
  'month',
  'year',
  'approximate',
  'unknown',
]);

function safeIsoString(raw: unknown): string {
  if (typeof raw === 'string') {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

function validateImportantDate(raw: unknown): ImportantDate | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeText(raw.id, 100);
  const label = sanitizeText(raw.label, 80);
  const displayDate = sanitizeText(raw.displayDate, 80);
  if (!id || !label || !displayDate) return null;

  const sortKey =
    typeof raw.sortKey === 'number' && Number.isFinite(raw.sortKey) ? raw.sortKey : 0;
  const precision: DatePrecision = VALID_DATE_PRECISIONS.has(raw.precision as DatePrecision)
    ? (raw.precision as DatePrecision)
    : 'unknown';

  const conflictValues = Array.isArray(raw.conflictValues)
    ? raw.conflictValues
        .filter((v): v is string => typeof v === 'string')
        .map((v) => sanitizeText(v, 60))
        .filter(Boolean)
        .slice(0, 6)
    : undefined;

  return {
    id,
    label,
    rawDate: sanitizeText(raw.rawDate, 60),
    displayDate,
    sortKey,
    precision,
    conflicting: Boolean(raw.conflicting),
    conflictValues: conflictValues && conflictValues.length > 0 ? conflictValues : undefined,
    propertyId: sanitizeText(raw.propertyId, 20) || 'P585',
  };
}

function isStorageAvailable(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const probeKey = '__rh_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

function validateNodeRecord(raw: unknown): InvestigationNodeRecord | null {
  if (!isRecord(raw) || !isRecord(raw.data) || !isRecord(raw.position)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!isValidQid(id)) return null;

  const x = typeof raw.position.x === 'number' && Number.isFinite(raw.position.x) ? raw.position.x : 0;
  const y = typeof raw.position.y === 'number' && Number.isFinite(raw.position.y) ? raw.position.y : 0;

  const d = raw.data;
  const name = sanitizeText(d.name, 140);
  if (!name) return null;

  const entityType: EntityType = VALID_ENTITY_TYPES.has(d.type as EntityType)
    ? (d.type as EntityType)
    : 'Other';

  const importantDates = Array.isArray(d.importantDates)
    ? d.importantDates
        .map(validateImportantDate)
        .filter((dt): dt is ImportantDate => dt !== null)
        .slice(0, 12)
    : [];

  return {
    id,
    position: { x, y },
    data: {
      id,
      name,
      type: entityType,
      description: sanitizeText(d.description, 400),
      summary: typeof d.summary === 'string' ? sanitizeText(d.summary, 1800) : undefined,
      imageUrl: validateExternalUrl(d.imageUrl, { restrictToWikimedia: true }),
      wikipediaUrl: validateExternalUrl(d.wikipediaUrl, { restrictToWikimedia: true }),
      wikipediaTitle: typeof d.wikipediaTitle === 'string' ? sanitizeText(d.wikipediaTitle, 200) : null,
      wikidataUrl: validateExternalUrl(d.wikidataUrl, { restrictToWikimedia: true }) || buildWikidataUrl(id),
      importantDates,
      depth: typeof d.depth === 'number' && Number.isFinite(d.depth) ? Math.max(0, Math.min(4, d.depth)) : 1,
      isSeed: Boolean(d.isSeed),
      expanded: Boolean(d.expanded),
      connectionCount:
        typeof d.connectionCount === 'number' && Number.isFinite(d.connectionCount)
          ? Math.max(0, d.connectionCount)
          : 0,
      sourceVerified: true,
    },
  };
}

function validateEdgeRecord(raw: unknown, validIds: Set<string>): InvestigationEdgeRecord | null {
  if (!isRecord(raw) || !isRecord(raw.data)) return null;
  const id = sanitizeText(raw.id, 180);
  const source = sanitizeText(raw.source, 180);
  const target = sanitizeText(raw.target, 180);
  if (!id || !source || !target) return null;
  if (!validIds.has(source) || !validIds.has(target)) return null;

  const d = raw.data;
  const kind = d.kind === 'user' ? 'user' : 'verified';

  return {
    id,
    source,
    target,
    data: {
      id,
      source,
      target,
      label: sanitizeText(d.label, 80) || (kind === 'user' ? 'USER CONNECTION' : 'related to'),
      propertyId: typeof d.propertyId === 'string' ? sanitizeText(d.propertyId, 20) : undefined,
      kind,
      note: typeof d.note === 'string' ? sanitizeText(d.note, 500) : undefined,
      createdAt: typeof d.createdAt === 'string' ? safeIsoString(d.createdAt) : undefined,
    },
  };
}

function validateEvidenceCard(raw: unknown): EvidenceCard | null {
  if (!isRecord(raw) || !isRecord(raw.position)) return null;
  const id = sanitizeText(raw.id, 120);
  const entityId = sanitizeText(raw.entityId, 120);
  const title = sanitizeText(raw.title, 160);
  if (!id || !entityId || !title) return null;

  const tag: EvidenceTag = VALID_TAGS.has(raw.tag as EvidenceTag)
    ? (raw.tag as EvidenceTag)
    : 'Key Lead';

  return {
    id,
    title,
    entityId,
    entityName: sanitizeText(raw.entityName, 140) || title,
    entityType: VALID_ENTITY_TYPES.has(raw.entityType as EntityType)
      ? (raw.entityType as EntityType)
      : 'Other',
    description: sanitizeText(raw.description, 600),
    sourceUrl:
      validateExternalUrl(raw.sourceUrl, { restrictToWikimedia: true }) ||
      buildWikidataUrl(entityId),
    sourceLabel: sanitizeText(raw.sourceLabel, 80) || 'Wikidata',
    date: typeof raw.date === 'string' ? sanitizeText(raw.date, 80) : null,
    userNote: sanitizeText(raw.userNote, 1200),
    tag,
    timestamp: safeIsoString(raw.timestamp),
    position: {
      x: typeof raw.position.x === 'number' && Number.isFinite(raw.position.x) ? raw.position.x : 120,
      y: typeof raw.position.y === 'number' && Number.isFinite(raw.position.y) ? raw.position.y : 120,
    },
    linkedNodeIds: Array.isArray(raw.linkedNodeIds)
      ? raw.linkedNodeIds.filter((v): v is string => typeof v === 'string').slice(0, 40)
      : [entityId],
  };
}

export function validateInvestigationState(raw: unknown): InvestigationState | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeText(raw.id, 120);
  const title = sanitizeText(raw.title, 160);
  const rawSeed = typeof raw.seedEntityId === 'string' ? raw.seedEntityId.trim() : '';
  if (!id || !title) return null;

  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const nodes: InvestigationNodeRecord[] = [];
  const nodeIdSet = new Set<string>();

  for (const rn of rawNodes) {
    const validated = validateNodeRecord(rn);
    if (validated && !nodeIdSet.has(validated.id)) {
      nodeIdSet.add(validated.id);
      nodes.push(validated);
    }
  }

  if (nodes.length === 0) return null;

  const seedEntityId = isValidQid(rawSeed) && nodeIdSet.has(rawSeed) ? rawSeed : nodes[0].id;

  const rawEvidence = Array.isArray(raw.evidenceCards) ? raw.evidenceCards : [];
  const evidenceCards: EvidenceCard[] = [];
  const validGraphIds = new Set<string>(nodeIdSet);

  for (const re of rawEvidence) {
    const validated = validateEvidenceCard(re);
    if (validated) {
      evidenceCards.push(validated);
      validGraphIds.add(validated.id);
    }
  }

  const rawEdges = Array.isArray(raw.edges) ? raw.edges : [];
  const edges: InvestigationEdgeRecord[] = [];
  const edgeIdSet = new Set<string>();

  for (const re of rawEdges) {
    const validated = validateEdgeRecord(re, validGraphIds);
    if (validated && !edgeIdSet.has(validated.id)) {
      edgeIdSet.add(validated.id);
      edges.push(validated);
    }
  }

  return {
    id,
    title,
    seedEntityId,
    createdAt: safeIsoString(raw.createdAt),
    updatedAt: safeIsoString(raw.updatedAt),
    nodes,
    edges,
    evidenceCards,
  };
}

function readAllRaw(): StorageResult<InvestigationState[]> {
  if (!isStorageAvailable()) {
    return {
      ok: false,
      data: [],
      warning: 'Browser storage is unavailable in this session. Saved investigations cannot persist.',
    };
  }

  try {
    const rawText = window.localStorage.getItem(STORAGE_CONFIG.KEY);
    if (!rawText) return { ok: true, data: [] };

    const parsed: unknown = JSON.parse(rawText);
    if (!Array.isArray(parsed)) {
      return {
        ok: false,
        data: [],
        warning: 'Saved investigations data was corrupted and could not be loaded.',
      };
    }

    const valid: InvestigationState[] = [];
    let skippedCorrupt = 0;
    for (const entry of parsed) {
      const cleaned = validateInvestigationState(entry);
      if (cleaned) {
        valid.push(cleaned);
      } else {
        skippedCorrupt += 1;
      }
    }

    valid.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    if (skippedCorrupt > 0) {
      return {
        ok: false,
        data: valid,
        warning: `${skippedCorrupt} corrupted saved ${skippedCorrupt === 1 ? 'entry was' : 'entries were'} skipped.`,
      };
    }

    return { ok: true, data: valid };
  } catch {
    return {
      ok: false,
      data: [],
      warning: 'Saved investigations data could not be read due to malformed JSON.',
    };
  }
}

function writeAll(items: InvestigationState[]): StorageResult<InvestigationState[]> {
  if (!isStorageAvailable()) {
    return {
      ok: false,
      data: items,
      warning: 'Browser storage is unavailable. Your investigation could not be saved locally.',
    };
  }

  const trimmed = items.slice(0, STORAGE_CONFIG.MAX_SAVED_INVESTIGATIONS);
  try {
    window.localStorage.setItem(STORAGE_CONFIG.KEY, JSON.stringify(trimmed));
    return { ok: true, data: trimmed };
  } catch {
    return {
      ok: false,
      data: items,
      warning: 'Local storage is full. Delete older investigations or export JSON to free space.',
    };
  }
}

export function listInvestigations(): StorageResult<InvestigationState[]> {
  return readAllRaw();
}

export function getInvestigationById(id: string): StorageResult<InvestigationState | null> {
  const res = readAllRaw();
  const found = res.data.find((inv) => inv.id === id) || null;
  return { ok: res.ok, data: found, warning: res.warning };
}

export function saveInvestigation(investigation: InvestigationState): StorageResult<InvestigationState[]> {
  const sanitized = validateInvestigationState({
    ...investigation,
    updatedAt: new Date().toISOString(),
  });
  if (!sanitized) {
    return {
      ok: false,
      data: readAllRaw().data,
      warning: 'Investigation state is incomplete and could not be saved.',
    };
  }

  const current = readAllRaw();
  const filtered = current.data.filter((item) => item.id !== sanitized.id);
  const next = [sanitized, ...filtered];
  return writeAll(next);
}

export function renameInvestigation(id: string, newTitle: string): StorageResult<InvestigationState[]> {
  const cleanTitle = sanitizeText(newTitle, 140);
  const current = readAllRaw();
  if (!cleanTitle) {
    return { ok: false, data: current.data, warning: 'Investigation title cannot be empty.' };
  }

  const next = current.data.map((inv) =>
    inv.id === id ? { ...inv, title: cleanTitle, updatedAt: new Date().toISOString() } : inv
  );
  return writeAll(next);
}

export function duplicateInvestigation(id: string): StorageResult<InvestigationState[]> {
  const current = readAllRaw();
  const target = current.data.find((inv) => inv.id === id);
  if (!target) {
    return { ok: false, data: current.data, warning: 'Investigation not found.' };
  }

  const now = new Date().toISOString();
  const copy: InvestigationState = {
    ...target,
    id: generateSafeId('inv'),
    title: sanitizeText(`${target.title} (Copy)`, 140),
    createdAt: now,
    updatedAt: now,
  };

  return writeAll([copy, ...current.data]);
}

export function deleteInvestigation(id: string): StorageResult<InvestigationState[]> {
  const current = readAllRaw();
  const next = current.data.filter((inv) => inv.id !== id);
  return writeAll(next);
}
