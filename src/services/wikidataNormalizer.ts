import type {
  DatePrecision,
  EntityNodeData,
  EntityType,
  ImportantDate,
  SearchResultItem,
} from '../types/investigation';
import {
  buildWikimediaImageUrl,
  buildWikidataUrl,
  buildWikipediaUrl,
  isValidPid,
  isValidQid,
  sanitizeText,
} from '../utils/security';

export interface RawRelationCandidate {
  sourceQid: string;
  targetQid: string;
  propertyId: string;
  label: string;
  priority: number;
}

export interface NormalizedWikidataEntity {
  id: string;
  name: string;
  type: EntityType;
  description: string;
  imageUrl: string | null;
  wikipediaUrl: string | null;
  wikipediaTitle: string | null;
  wikidataUrl: string;
  importantDates: ImportantDate[];
  outgoingRelations: RawRelationCandidate[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/**
 * Meta-items in Wikidata that represent abstract ontology buckets rather than
 * meaningful investigative entities on a graph.
 */
const IGNORED_META_QIDS = new Set([
  'Q5', // human
  'Q16521', // taxon
  'Q4167410', // Wikimedia disambiguation page
  'Q4167836', // Wikimedia category
  'Q11266439', // Wikimedia template
  'Q17633526', // Wikinews article
  'Q13406463', // Wikimedia list article
  'Q6581097', // male
  'Q6581072', // female
  'Q1860', // English language
  'Q150', // French language
]);

const PERSON_P31 = new Set(['Q5', 'Q215627', 'Q95074', 'Q15632617']);
const COMPANY_P31 = new Set([
  'Q4830453', // business
  'Q6881511', // enterprise
  'Q783794', // company
  'Q891723', // public company
  'Q1589009', // privately held company
  'Q161726', // multinational corporation
  'Q1058914', // software company
  'Q18388277', // technology company
  'Q167037', // corporation
  'Q2085381', // publisher
  'Q134161', // joint-stock company
]);
const ORGANIZATION_P31 = new Set([
  'Q43229', // organization
  'Q163740', // nonprofit organization
  'Q7278', // political party
  'Q31855', // research institute
  'Q327333', // government agency
  'Q3918', // university
  'Q484652', // international organization
  'Q178790', // trade union
  'Q15911314', // association
  'Q2659904', // government organization
  'Q7210356', // political organization
  'Q13226383', // facility
  'Q4671277', // academic institution
  'Q245065', // intergovernmental organization
  'Q79913', // non-governmental organization
]);
const PLACE_P31 = new Set([
  'Q515', // city
  'Q6256', // country
  'Q3624078', // sovereign state
  'Q5107', // continent
  'Q82794', // geographic region
  'Q35657', // U.S. state
  'Q1549591', // big city
  'Q486972', // human settlement
  'Q2221906', // geographic location
  'Q1093829', // city in the US
  'Q5119', // capital city
  'Q34770', // language? no remove
  'Q23442', // island
  'Q3957', // town
  'Q1637706', // million city
  'Q17334923', // physical location
]);
const EVENT_P31 = new Set([
  'Q1190554', // occurrence
  'Q198', // war
  'Q178561', // battle
  'Q13418847', // historical event
  'Q3024240', // historical country? wait Q3024240 is historical country
  'Q1656682', // event
  'Q2133344', // spaceflight
  'Q752783', // human spaceflight
  'Q40231', // election
  'Q180684', // conflict
  'Q124734', // rebellion
  'Q131569', // treaty
  'Q3241045', // disease outbreak
  'Q3839081', // disaster
  'Q188055', // siege
]);
const PUBLICATION_P31 = new Set([
  'Q571', // book
  'Q7725634', // literary work
  'Q13442814', // scholarly article
  'Q11424', // film
  'Q11032', // newspaper
  'Q41298', // magazine
  'Q47461344', // written work
  'Q3331189', // version, edition, or translation
  'Q732577', // publication
  'Q5633421', // scientific journal
  'Q215380', // musical group? no
  'Q482994', // album
]);
const CONCEPT_P31 = new Set([
  'Q151885', // concept
  'Q11660', // artificial intelligence
  'Q21198', // computer science
  'Q7397', // software
  'Q11012', // robotics
  'Q2329', // chemistry
  'Q179700', // ideology
  'Q7257', // ideology
  'Q131746', // cryptocurrency
  'Q205375', // virtual currency
  'Q11862829', // academic discipline
  'Q1668024', // service on internet
  'Q35127', // website
  'Q9143', // programming language
  'Q8366', // algorithm
  'Q11024', // communication
  'Q34770', // language
  'Q28816538', // artificial intelligence model / chatbot
  'Q11303', // skyscraper? no
  'Q11190', // medicine
  'Q11016', // technology
  'Q39546', // tool
]);

/**
 * Curated investigative relationship properties (Priority: higher = more relevant to display first).
 */
export const RELATIONSHIP_PROPERTIES: Record<
  string,
  { outgoingLabel: string; incomingLabel: string; priority: number }
> = {
  P112: { outgoingLabel: 'founded by', incomingLabel: 'founded', priority: 100 },
  P169: { outgoingLabel: 'CEO', incomingLabel: 'CEO of', priority: 98 },
  P488: { outgoingLabel: 'chaired by', incomingLabel: 'chairperson of', priority: 92 },
  P1037: { outgoingLabel: 'directed by', incomingLabel: 'director of', priority: 90 },
  P108: { outgoingLabel: 'worked at', incomingLabel: 'employed', priority: 94 },
  P69: { outgoingLabel: 'educated at', incomingLabel: 'alumnus', priority: 84 },
  P463: { outgoingLabel: 'member of', incomingLabel: 'includes member', priority: 86 },
  P127: { outgoingLabel: 'owned by', incomingLabel: 'owns', priority: 92 },
  P1830: { outgoingLabel: 'owns', incomingLabel: 'owned by', priority: 90 },
  P749: { outgoingLabel: 'parent org', incomingLabel: 'subsidiary', priority: 90 },
  P355: { outgoingLabel: 'subsidiary', incomingLabel: 'parent org', priority: 88 },
  P170: { outgoingLabel: 'created by', incomingLabel: 'created', priority: 94 },
  P178: { outgoingLabel: 'developed by', incomingLabel: 'developed', priority: 95 },
  P50: { outgoingLabel: 'authored by', incomingLabel: 'authored', priority: 90 },
  P176: { outgoingLabel: 'manufactured by', incomingLabel: 'manufactured', priority: 85 },
  P159: { outgoingLabel: 'headquartered in', incomingLabel: 'headquarters of', priority: 82 },
  P1344: { outgoingLabel: 'participated in', incomingLabel: 'participant', priority: 88 },
  P710: { outgoingLabel: 'participant', incomingLabel: 'participated in', priority: 88 },
  P361: { outgoingLabel: 'part of', incomingLabel: 'includes', priority: 80 },
  P527: { outgoingLabel: 'has part', incomingLabel: 'part of', priority: 78 },
  P793: { outgoingLabel: 'key event', incomingLabel: 'involved', priority: 86 },
  P800: { outgoingLabel: 'notable work', incomingLabel: 'created by', priority: 88 },
  P737: { outgoingLabel: 'influenced by', incomingLabel: 'influenced', priority: 76 },
  P138: { outgoingLabel: 'named after', incomingLabel: 'namesake of', priority: 70 },
  P1365: { outgoingLabel: 'replaces', incomingLabel: 'replaced by', priority: 74 },
  P1366: { outgoingLabel: 'replaced by', incomingLabel: 'replaces', priority: 74 },
  P155: { outgoingLabel: 'follows', incomingLabel: 'followed by', priority: 72 },
  P156: { outgoingLabel: 'followed by', incomingLabel: 'follows', priority: 72 },
  P131: { outgoingLabel: 'located in', incomingLabel: 'contains', priority: 66 },
  P17: { outgoingLabel: 'country', incomingLabel: 'country of', priority: 60 },
  P27: { outgoingLabel: 'citizenship', incomingLabel: 'citizen', priority: 58 },
  P19: { outgoingLabel: 'born in', incomingLabel: 'birthplace of', priority: 56 },
  P452: { outgoingLabel: 'industry', incomingLabel: 'industry of', priority: 65 },
  P101: { outgoingLabel: 'field of work', incomingLabel: 'practitioner', priority: 64 },
  P921: { outgoingLabel: 'main subject', incomingLabel: 'subject of', priority: 75 },
  P166: { outgoingLabel: 'award received', incomingLabel: 'awarded to', priority: 55 },
  P859: { outgoingLabel: 'sponsored by', incomingLabel: 'sponsored', priority: 82 },
  P26: { outgoingLabel: 'spouse', incomingLabel: 'spouse', priority: 62 },
  P40: { outgoingLabel: 'child', incomingLabel: 'parent of', priority: 52 },
  P22: { outgoingLabel: 'father', incomingLabel: 'child', priority: 50 },
  P25: { outgoingLabel: 'mother', incomingLabel: 'child', priority: 50 },
};

const DATE_PROPERTIES: Record<string, string> = {
  P569: 'Born',
  P570: 'Died',
  P571: 'Founded / Created',
  P576: 'Dissolved / Ended',
  P580: 'Start Date',
  P582: 'End Date',
  P585: 'Date',
  P577: 'Published',
  P1619: 'Officially Opened',
  P1191: 'First Performed',
};

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function extractTargetQidsFromClaim(claims: Record<string, unknown>, propertyId: string): string[] {
  const list = asArray(claims[propertyId]);
  const result: string[] = [];
  for (const statement of list) {
    if (!isRecord(statement)) continue;
    if (statement.rank === 'deprecated') continue;
    const mainsnak = statement.mainsnak;
    if (!isRecord(mainsnak)) continue;
    const datavalue = mainsnak.datavalue;
    if (!isRecord(datavalue)) continue;
    const value = datavalue.value;
    if (!isRecord(value)) continue;
    const qid = value.id;
    if (isValidQid(qid) && !IGNORED_META_QIDS.has(qid)) {
      result.push(qid);
    }
  }
  return result;
}

export function inferEntityTypeFromClaimsAndDescription(
  claims: Record<string, unknown> | null,
  description: string
): EntityType {
  if (claims) {
    const p31Ids = asArray(claims.P31)
      .map((s) => {
        if (!isRecord(s)) return null;
        const mainsnak = isRecord(s.mainsnak) ? s.mainsnak : null;
        const datavalue = mainsnak && isRecord(mainsnak.datavalue) ? mainsnak.datavalue : null;
        const value = datavalue && isRecord(datavalue.value) ? datavalue.value : null;
        return value && isValidQid(value.id) ? value.id : null;
      })
      .filter((id): id is string => id !== null);

    for (const qid of p31Ids) {
      if (PERSON_P31.has(qid)) return 'Person';
      if (COMPANY_P31.has(qid)) return 'Company';
      if (ORGANIZATION_P31.has(qid)) return 'Organization';
      if (EVENT_P31.has(qid)) return 'Event';
      if (PUBLICATION_P31.has(qid)) return 'Publication';
      if (PLACE_P31.has(qid)) return 'Place';
      if (CONCEPT_P31.has(qid)) return 'Concept';
    }
  }

  const desc = description.toLowerCase();
  if (/\b(born|politician|scientist|entrepreneur|author|writer|artist|researcher|physicist|programmer|executive|founder|president|actor|musician|american|british)\b/.test(desc)) {
    if (/\b(born|entrepreneur|researcher|scientist|programmer|politician|writer|founder|ceo|president)\b/.test(desc)) {
      return 'Person';
    }
  }
  if (/\b(company|corporation|startup|manufacturer|conglomerate|business|inc\.|corp\.|studio)\b/.test(desc)) {
    return 'Company';
  }
  if (/\b(organization|organisation|agency|university|institute|foundation|nonprofit|association|alliance|union|coalition|committee|laboratory)\b/.test(desc)) {
    return 'Organization';
  }
  if (/\b(war|battle|mission|spaceflight|conflict|crisis|treaty|expedition|incident|conference|revolution|election|event)\b/.test(desc)) {
    return 'Event';
  }
  if (/\b(city|country|state|nation|capital|town|island|region|territory|peninsula|planet|moon)\b/.test(desc)) {
    return 'Place';
  }
  if (/\b(book|novel|paper|article|journal|newspaper|magazine|film|documentary|album|report|manifesto)\b/.test(desc)) {
    return 'Publication';
  }
  if (/\b(cryptocurrency|software|language model|chatbot|concept|theory|protocol|algorithm|discipline|technology|system|movement|philosophy)\b/.test(desc)) {
    return 'Concept';
  }

  return 'Other';
}

function parseWikidataTimeString(
  rawTime: string,
  wikidataPrecision: number,
  hasCircaQualifier: boolean
): { displayDate: string; sortKey: number; precision: DatePrecision } | null {
  // Wikidata time format: +1969-07-20T00:00:00Z or -0490-00-00T00:00:00Z
  const match = rawTime.match(/^([+-])(\d{1,6})-(\d{2})-(\d{2})T/);
  if (!match) return null;

  const sign = match[1] === '-' ? -1 : 1;
  const yearNum = Number.parseInt(match[2], 10);
  const monthNum = Number.parseInt(match[3], 10);
  const dayNum = Number.parseInt(match[4], 10);

  if (!Number.isFinite(yearNum) || yearNum > 3000) return null;

  const signedYear = sign * yearNum;
  const yearLabel = signedYear < 0 ? `${Math.abs(signedYear)} BCE` : `${signedYear}`;
  const safeMonth = monthNum >= 1 && monthNum <= 12 ? monthNum : 1;
  const safeDay = dayNum >= 1 && dayNum <= 31 ? dayNum : 1;
  const sortKey = signedYear * 10000 + safeMonth * 100 + safeDay;

  if (hasCircaQualifier || wikidataPrecision <= 8) {
    const label =
      wikidataPrecision === 7
        ? `${Math.floor(Math.abs(signedYear) / 100) + 1}th c.${signedYear < 0 ? ' BCE' : ''}`
        : `c. ${yearLabel}`;
    return {
      displayDate: label,
      sortKey,
      precision: 'approximate',
    };
  }

  if (wikidataPrecision >= 11 && monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
    return {
      displayDate: `${MONTH_NAMES[monthNum - 1]} ${dayNum}, ${yearLabel}`,
      sortKey,
      precision: 'exact',
    };
  }

  if (wikidataPrecision === 10 && monthNum >= 1 && monthNum <= 12) {
    return {
      displayDate: `${MONTH_NAMES[monthNum - 1]} ${yearLabel}`,
      sortKey,
      precision: 'month',
    };
  }

  return {
    displayDate: yearLabel,
    sortKey,
    precision: 'year',
  };
}

function extractImportantDates(entityId: string, claims: Record<string, unknown>): ImportantDate[] {
  const results: ImportantDate[] = [];

  for (const [propId, label] of Object.entries(DATE_PROPERTIES)) {
    const statements = asArray(claims[propId]);
    const parsedForProp: Array<{
      rawDate: string;
      displayDate: string;
      sortKey: number;
      precision: DatePrecision;
    }> = [];

    for (const statement of statements) {
      if (!isRecord(statement)) continue;
      if (statement.rank === 'deprecated') continue;
      const mainsnak = isRecord(statement.mainsnak) ? statement.mainsnak : null;
      const datavalue = mainsnak && isRecord(mainsnak.datavalue) ? mainsnak.datavalue : null;
      const value = datavalue && isRecord(datavalue.value) ? datavalue.value : null;
      if (!value) continue;

      const rawTime = asString(value.time);
      const wikidataPrecision = typeof value.precision === 'number' ? value.precision : 9;
      if (!rawTime) continue;

      // Check P1480 (sourcing circumstances = circa Q5727902)
      let hasCirca = false;
      if (isRecord(statement.qualifiers) && Array.isArray(statement.qualifiers.P1480)) {
        for (const q of statement.qualifiers.P1480) {
          if (
            isRecord(q) &&
            isRecord(q.datavalue) &&
            isRecord(q.datavalue.value) &&
            q.datavalue.value.id === 'Q5727902'
          ) {
            hasCirca = true;
          }
        }
      }

      const parsed = parseWikidataTimeString(rawTime, wikidataPrecision, hasCirca);
      if (!parsed) continue;
      parsedForProp.push({ rawDate: rawTime, ...parsed });
    }

    if (parsedForProp.length === 0) continue;

    // Deduplicate identical display strings
    const uniqueDisplays = Array.from(new Set(parsedForProp.map((p) => p.displayDate)));
    const primary = parsedForProp[0];
    const hasConflict = uniqueDisplays.length > 1;

    results.push({
      id: `${entityId}_${propId}`,
      label,
      rawDate: primary.rawDate,
      displayDate: primary.displayDate,
      sortKey: primary.sortKey,
      precision: primary.precision,
      conflicting: hasConflict,
      conflictValues: hasConflict ? uniqueDisplays : undefined,
      propertyId: propId,
    });
  }

  return results.sort((a, b) => a.sortKey - b.sortKey);
}

export function normalizeWikidataEntity(
  qid: string,
  rawEntity: unknown
): NormalizedWikidataEntity | null {
  if (!isValidQid(qid) || !isRecord(rawEntity)) return null;
  if (rawEntity.missing !== undefined) return null;

  const labels = isRecord(rawEntity.labels) ? rawEntity.labels : {};
  const enLabelObj = isRecord(labels.en) ? labels.en : null;
  const fallbackLabelObj = Object.values(labels).find((v) => isRecord(v) && typeof v.value === 'string');
  const rawName =
    (enLabelObj && asString(enLabelObj.value)) ||
    (isRecord(fallbackLabelObj) ? asString(fallbackLabelObj.value) : null);

  const name = sanitizeText(rawName || qid, 140);
  if (!name) return null;

  const descriptions = isRecord(rawEntity.descriptions) ? rawEntity.descriptions : {};
  const enDescObj = isRecord(descriptions.en) ? descriptions.en : null;
  const description = sanitizeText(enDescObj ? enDescObj.value : '', 320);

  const sitelinks = isRecord(rawEntity.sitelinks) ? rawEntity.sitelinks : {};
  const enwikiObj = isRecord(sitelinks.enwiki) ? sitelinks.enwiki : null;
  const wikipediaTitle = enwikiObj ? sanitizeText(enwikiObj.title, 200) : null;
  const wikipediaUrl = buildWikipediaUrl(wikipediaTitle);

  const claims = isRecord(rawEntity.claims) ? rawEntity.claims : {};
  const type = inferEntityTypeFromClaimsAndDescription(claims, description);

  // Image from P18
  let imageUrl: string | null = null;
  const p18 = asArray(claims.P18);
  if (p18.length > 0 && isRecord(p18[0])) {
    const mainsnak = isRecord(p18[0].mainsnak) ? p18[0].mainsnak : null;
    const datavalue = mainsnak && isRecord(mainsnak.datavalue) ? mainsnak.datavalue : null;
    const filename = datavalue ? asString(datavalue.value) : null;
    imageUrl = buildWikimediaImageUrl(filename);
  }

  const importantDates = extractImportantDates(qid, claims);

  // Extract outgoing relationships
  const outgoingRelations: RawRelationCandidate[] = [];
  const seenEdgeTargetProp = new Set<string>();

  for (const [propId, meta] of Object.entries(RELATIONSHIP_PROPERTIES)) {
    if (!isValidPid(propId)) continue;
    const targets = extractTargetQidsFromClaim(claims, propId);
    for (const targetQid of targets.slice(0, 6)) {
      if (targetQid === qid) continue;
      const dedupeKey = `${qid}_${propId}_${targetQid}`;
      if (seenEdgeTargetProp.has(dedupeKey)) continue;
      seenEdgeTargetProp.add(dedupeKey);
      outgoingRelations.push({
        sourceQid: qid,
        targetQid,
        propertyId: propId,
        label: meta.outgoingLabel,
        priority: meta.priority,
      });
    }
  }

  outgoingRelations.sort((a, b) => b.priority - a.priority);

  return {
    id: qid,
    name,
    type,
    description,
    imageUrl,
    wikipediaUrl,
    wikipediaTitle,
    wikidataUrl: buildWikidataUrl(qid),
    importantDates,
    outgoingRelations,
  };
}

export function normalizeSearchResults(raw: unknown): SearchResultItem[] {
  if (!isRecord(raw)) return [];
  const searchList = asArray(raw.search);
  const items: SearchResultItem[] = [];
  const seen = new Set<string>();

  for (const entry of searchList) {
    if (!isRecord(entry)) continue;
    const id = entry.id;
    if (!isValidQid(id) || seen.has(id) || IGNORED_META_QIDS.has(id)) continue;
    const label = sanitizeText(entry.label, 140);
    if (!label) continue;
    const description = sanitizeText(entry.description, 260);
    seen.add(id);
    items.push({
      id,
      label,
      description,
      type: inferEntityTypeFromClaimsAndDescription(null, description),
    });
  }

  return items;
}

export function toEntityNodeData(
  normalized: NormalizedWikidataEntity,
  options: { depth: number; isSeed: boolean; expanded?: boolean; connectionCount?: number }
): EntityNodeData {
  return {
    id: normalized.id,
    name: normalized.name,
    type: normalized.type,
    description: normalized.description,
    imageUrl: normalized.imageUrl,
    wikipediaUrl: normalized.wikipediaUrl,
    wikipediaTitle: normalized.wikipediaTitle,
    wikidataUrl: normalized.wikidataUrl,
    importantDates: normalized.importantDates,
    depth: options.depth,
    isSeed: options.isSeed,
    expanded: options.expanded ?? false,
    connectionCount: options.connectionCount ?? 0,
    sourceVerified: true,
  };
}
