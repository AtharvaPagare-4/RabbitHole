export type EntityType =
  | 'Person'
  | 'Organization'
  | 'Company'
  | 'Place'
  | 'Event'
  | 'Concept'
  | 'Publication'
  | 'Other';

export type DatePrecision = 'exact' | 'month' | 'year' | 'approximate' | 'unknown';

export interface ImportantDate {
  id: string;
  label: string;
  rawDate: string;
  displayDate: string;
  sortKey: number;
  precision: DatePrecision;
  conflicting?: boolean;
  conflictValues?: string[];
  propertyId: string;
}

export interface EntityNodeData extends Record<string, unknown> {
  id: string;
  name: string;
  type: EntityType;
  description: string;
  summary?: string;
  imageUrl: string | null;
  wikipediaUrl: string | null;
  wikipediaTitle: string | null;
  wikidataUrl: string;
  importantDates: ImportantDate[];
  depth: number;
  isSeed: boolean;
  expanded: boolean;
  connectionCount: number;
  sourceVerified: true;
  isExpanding?: boolean;
}

export type EdgeKind = 'verified' | 'user';

export interface RelationshipEdgeData extends Record<string, unknown> {
  id: string;
  source: string;
  target: string;
  label: string;
  propertyId?: string;
  kind: EdgeKind;
  note?: string;
  createdAt?: string;
}

export type EvidenceTag =
  | 'Key Lead'
  | 'Hypothesis'
  | 'Corroboration'
  | 'Timeline Anchor'
  | 'Question';

export interface EvidenceCard {
  id: string;
  title: string;
  entityId: string;
  entityName: string;
  entityType: EntityType;
  description: string;
  sourceUrl: string;
  sourceLabel: string;
  date: string | null;
  userNote: string;
  tag: EvidenceTag;
  timestamp: string;
  position: { x: number; y: number };
  linkedNodeIds: string[];
}

export interface SearchResultItem {
  id: string;
  label: string;
  description: string;
  type: EntityType;
  wikipediaTitle?: string;
}

export interface InvestigationNodeRecord {
  id: string;
  position: { x: number; y: number };
  data: EntityNodeData;
}

export interface InvestigationEdgeRecord {
  id: string;
  source: string;
  target: string;
  data: RelationshipEdgeData;
}

export interface InvestigationState {
  id: string;
  title: string;
  seedEntityId: string;
  createdAt: string;
  updatedAt: string;
  nodes: InvestigationNodeRecord[];
  edges: InvestigationEdgeRecord[];
  evidenceCards: EvidenceCard[];
}

export type WorkspaceView = 'board' | 'timeline' | 'sources';

export interface NotificationBanner {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  message: string;
  retryAction?: () => void;
}
