import type { EntityType, EvidenceTag } from '../types/investigation';

export const GRAPH_LIMITS = {
  MAX_INITIAL_NODES: 15,
  MAX_NODES_PER_EXPANSION: 10,
  MAX_AUTO_DEPTH: 4,
  MAX_TOTAL_NODES: 150,
} as const;

export const API_CONFIG = {
  REQUEST_TIMEOUT_MS: 10000,
  SPARQL_TIMEOUT_MS: 5500,
  MAX_RETRIES: 2,
  RETRY_BASE_DELAY_MS: 450,
  SEARCH_DEBOUNCE_MS: 320,
  CACHE_TTL_MS: 1000 * 60 * 15, // 15 minutes
  MAX_CACHE_ENTRIES: 400,
} as const;

export const STORAGE_CONFIG = {
  KEY: 'rabbit_hole_investigations_v1',
  MAX_SAVED_INVESTIGATIONS: 40,
} as const;

export const EXAMPLE_TOPICS: ReadonlyArray<{ label: string; query: string }> = [
  { label: 'OpenAI', query: 'OpenAI' },
  { label: 'NVIDIA', query: 'NVIDIA' },
  { label: 'Apollo 11', query: 'Apollo 11' },
  { label: 'The Cold War', query: 'The Cold War' },
  { label: 'Bitcoin', query: 'Bitcoin' },
];

export const EVIDENCE_TAGS: ReadonlyArray<EvidenceTag> = [
  'Key Lead',
  'Hypothesis',
  'Corroboration',
  'Timeline Anchor',
  'Question',
];

export const ENTITY_TYPE_META: Record<
  EntityType,
  {
    label: string;
    accentHex: string;
    subtleBg: string;
    subtleBorder: string;
    textClass: string;
  }
> = {
  Person: {
    label: 'Person',
    accentHex: '#D99B26',
    subtleBg: 'bg-[#D99B26]/10',
    subtleBorder: 'border-[#D99B26]/30',
    textClass: 'text-[#E7B554]',
  },
  Organization: {
    label: 'Organization',
    accentHex: '#5B9BD5',
    subtleBg: 'bg-[#5B9BD5]/10',
    subtleBorder: 'border-[#5B9BD5]/30',
    textClass: 'text-[#84B6E3]',
  },
  Company: {
    label: 'Company',
    accentHex: '#4FA382',
    subtleBg: 'bg-[#4FA382]/10',
    subtleBorder: 'border-[#4FA382]/30',
    textClass: 'text-[#73C2A3]',
  },
  Place: {
    label: 'Place',
    accentHex: '#8E8CD8',
    subtleBg: 'bg-[#8E8CD8]/10',
    subtleBorder: 'border-[#8E8CD8]/30',
    textClass: 'text-[#ADABE6]',
  },
  Event: {
    label: 'Event',
    accentHex: '#D46A5E',
    subtleBg: 'bg-[#D46A5E]/10',
    subtleBorder: 'border-[#D46A5E]/30',
    textClass: 'text-[#E58E84]',
  },
  Concept: {
    label: 'Concept',
    accentHex: '#A78BFA',
    subtleBg: 'bg-[#A78BFA]/10',
    subtleBorder: 'border-[#A78BFA]/30',
    textClass: 'text-[#BEA7FC]',
  },
  Publication: {
    label: 'Publication',
    accentHex: '#C89B6E',
    subtleBg: 'bg-[#C89B6E]/10',
    subtleBorder: 'border-[#C89B6E]/30',
    textClass: 'text-[#DFB78F]',
  },
  Other: {
    label: 'Entity',
    accentHex: '#9CA3AF',
    subtleBg: 'bg-white/5',
    subtleBorder: 'border-white/15',
    textClass: 'text-[#C2BEB6]',
  },
};

export const LIMIT_REACHED_MESSAGE =
  "You've reached the exploration limit for this investigation. Pin some evidence or start a new branch.";
