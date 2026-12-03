import { toPng } from 'html-to-image';
import type { InvestigationState } from '../types/investigation';
import { sanitizeText } from '../utils/security';
import { validateInvestigationState } from './storage';

function triggerDownload(blobOrDataUrl: Blob | string, filename: string): void {
  const anchor = document.createElement('a');
  let objectUrl: string | null = null;

  if (typeof blobOrDataUrl === 'string') {
    anchor.href = blobOrDataUrl;
  } else {
    objectUrl = URL.createObjectURL(blobOrDataUrl);
    anchor.href = objectUrl;
  }

  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl!), 1500);
  }
}

function makeSafeFilename(title: string, ext: 'json' | 'png'): string {
  const slug = sanitizeText(title, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = slug || 'rabbit-hole-investigation';
  return `${base}.${ext}`;
}

export function exportInvestigationAsJson(state: InvestigationState): { ok: boolean; error?: string } {
  const validated = validateInvestigationState(state);
  if (!validated) {
    return {
      ok: false,
      error: 'Unable to export: investigation data failed validation.',
    };
  }

  const timeline = validated.nodes
    .flatMap((node) =>
      node.data.importantDates.map((d) => ({
        entityId: node.id,
        entityName: node.data.name,
        entityType: node.data.type,
        label: d.label,
        displayDate: d.displayDate,
        precision: d.precision,
        conflicting: Boolean(d.conflicting),
        sortKey: d.sortKey,
      }))
    )
    .sort((a, b) => a.sortKey - b.sortKey);

  const payload = {
    application: 'Rabbit Hole',
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    investigation: {
      id: validated.id,
      title: validated.title,
      seedEntityId: validated.seedEntityId,
      createdAt: validated.createdAt,
      updatedAt: validated.updatedAt,
      nodes: validated.nodes.map((n) => ({
        id: n.id,
        position: n.position,
        data: {
          id: n.data.id,
          name: n.data.name,
          type: n.data.type,
          description: n.data.description,
          summary: n.data.summary,
          wikipediaUrl: n.data.wikipediaUrl,
          wikidataUrl: n.data.wikidataUrl,
          importantDates: n.data.importantDates,
          depth: n.data.depth,
          isSeed: n.data.isSeed,
          connectionCount: n.data.connectionCount,
        },
      })),
      edges: validated.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.data.label,
        kind: e.data.kind,
        propertyId: e.data.propertyId,
        note: e.data.note,
        createdAt: e.data.createdAt,
      })),
      evidenceCards: validated.evidenceCards,
      timeline,
    },
  };

  try {
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerDownload(blob, makeSafeFilename(validated.title, 'json'));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not generate the JSON export file.',
    };
  }
}

export async function exportBoardAsPng(
  boardElement: HTMLElement | null,
  title: string
): Promise<{ ok: boolean; error?: string }> {
  if (!boardElement || boardElement.clientWidth === 0 || boardElement.clientHeight === 0) {
    return {
      ok: false,
      error: 'Switch to the Board view before exporting a PNG image.',
    };
  }

  const filterNode = (node: HTMLElement) => {
    if (node.classList && node.classList.contains('export-exclude')) {
      return false;
    }
    return true;
  };

  try {
    const dataUrl = await toPng(boardElement, {
      backgroundColor: '#0D0F12',
      pixelRatio: 2,
      cacheBust: false,
      filter: filterNode,
    });
    triggerDownload(dataUrl, makeSafeFilename(title, 'png'));
    return { ok: true };
  } catch {
    // Retry excluding any external <img> tags in case of browser canvas CORS restrictions
    try {
      const dataUrl = await toPng(boardElement, {
        backgroundColor: '#0D0F12',
        pixelRatio: 2,
        cacheBust: false,
        filter: (node: HTMLElement) => {
          if (node.tagName === 'IMG') return false;
          return filterNode(node);
        },
      });
      triggerDownload(dataUrl, makeSafeFilename(title, 'png'));
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Could not render the board as PNG. Try fitting the graph to view first.',
      };
    }
  }
}
