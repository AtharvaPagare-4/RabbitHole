import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, FolderOpen, Loader2, RotateCcw } from 'lucide-react';
import { ApiError } from '../services/apiClient';
import { searchEntities } from '../services/researchApi';
import type {
  InvestigationState,
  NotificationBanner,
  SearchResultItem,
} from '../types/investigation';
import { EXAMPLE_TOPICS } from '../utils/constants';
import { BrandLogo } from './BrandLogo';
import { EntitySearchBox } from './EntitySearchBox';

interface LandingPageProps {
  onSelectTopic: (topic: SearchResultItem) => void;
  isBootstrapping: boolean;
  notification: NotificationBanner | null;
  onDismissNotification: () => void;
  savedInvestigations: InvestigationState[];
  onLoadSaved: (investigation: InvestigationState) => void;
  onOpenSavedModal: () => void;
}

type WorkflowStepId = 'search' | 'expand' | 'evidence';

const WORKFLOW_STEPS: Array<{
  id: WorkflowStepId;
  number: string;
  title: string;
  summary: string;
  detail: string;
}> = [
  {
    id: 'search',
    number: '01.',
    title: 'Sourced Knowledge Graph',
    summary:
      'Every node and relationship is drawn from live Wikidata records and Wikipedia summaries, with direct source links.',
    detail:
      'Type any person, organization, event, or concept above to generate a verified starting board centered on that entity.',
  },
  {
    id: 'expand',
    number: '02.',
    title: 'Branch & Expand',
    summary:
      'Click any person, organization, or event to uncover deeper verified connections and trace timelines chronologically.',
    detail:
      'Use Explore Connections on any node card to branch outward, or switch to Timeline and Sources views to inspect verified dates and links.',
  },
  {
    id: 'evidence',
    number: '03.',
    title: 'Pin Evidence & Notes',
    summary:
      'Build your own detective board with pinned evidence cards, clearly separated user hypotheses, and PNG/JSON export.',
    detail:
      'Pin key entities as evidence, draw manual USER CONNECTION links between any two nodes, save locally, or export as PNG or JSON.',
  },
];

export function LandingPage({
  onSelectTopic,
  isBootstrapping,
  notification,
  onDismissNotification,
  savedInvestigations,
  onLoadSaved,
  onOpenSavedModal,
}: LandingPageProps) {
  const [loadingExample, setLoadingExample] = useState<string | null>(null);
  const [exampleError, setExampleError] = useState<string | null>(null);
  const [activeWorkflowStep, setActiveWorkflowStep] = useState<WorkflowStepId>('search');
  const exampleAbortRef = useRef<AbortController | null>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      exampleAbortRef.current?.abort();
      if (focusTimerRef.current !== null) {
        clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  const focusSearchInput = useCallback(() => {
    const anchor = document.getElementById('search-anchor');
    anchor?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (focusTimerRef.current !== null) {
      clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = setTimeout(() => {
      focusTimerRef.current = null;
      const input = document.getElementById('landing-search-input') as HTMLInputElement | null;
      input?.focus();
    }, 120);
  }, []);

  const handleExampleClick = async (topicQuery: string) => {
    if (isBootstrapping || loadingExample) return;
    exampleAbortRef.current?.abort();
    const controller = new AbortController();
    exampleAbortRef.current = controller;

    setLoadingExample(topicQuery);
    setExampleError(null);
    try {
      const results = await searchEntities(topicQuery, controller.signal);
      if (controller.signal.aborted) return;
      if (results.length > 0) {
        onSelectTopic(results[0]);
      } else {
        setExampleError(`Could not find an entry for "${topicQuery}". Try searching manually.`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ABORTED') return;
      setExampleError("Couldn't connect to Wikidata right now. Please try again.");
    } finally {
      if (exampleAbortRef.current === controller) {
        setLoadingExample(null);
      }
    }
  };

  const activeStep =
    WORKFLOW_STEPS.find((step) => step.id === activeWorkflowStep) || WORKFLOW_STEPS[0];

  return (
    <div className="min-h-screen board-surface flex flex-col">
      {/* Minimal Top Bar */}
      <header className="w-full border-b border-white/8 bg-[#0D0F12]/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BrandLogo className="w-7 h-7 shrink-0" />
            <span className="font-display text-lg font-semibold tracking-tight text-[#F4F1EA]">
              Rabbit Hole
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {savedInvestigations.length > 0 && (
              <button
                type="button"
                onClick={onOpenSavedModal}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#D99B26] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Saved Boards</span>
                <span className="sm:hidden">Saved</span>
                <span className="tabular-nums">({savedInvestigations.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={focusSearchInput}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-[#D99B26] text-[#0D0F12] text-xs font-semibold hover:bg-[#E4AC3E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="hidden min-[400px]:inline">Start Research</span>
              <span className="min-[400px]:hidden">Start</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="flex-1 flex flex-col justify-center px-4 sm:px-8 py-10 sm:py-16">
        <div className="max-w-3xl mx-auto w-full">
          <div className="mb-8">
            <h1 className="font-display text-4xl sm:text-5xl md:text-[3.5rem] font-semibold leading-[1.1] tracking-tight text-[#F4F1EA] text-balance mb-4">
              Go down the rabbit hole.
            </h1>
            <p className="text-base sm:text-lg text-[#A6A29A] leading-relaxed max-w-2xl">
              Turn any topic into an interactive map of people, events, organizations, places, and connections.
            </p>
          </div>

          {/* Search Box */}
          <div id="search-anchor" className="mb-5">
            <EntitySearchBox
              variant="hero"
              inputId="landing-search-input"
              placeholder="What are you curious about?"
              onSelectEntity={onSelectTopic}
              disabled={isBootstrapping}
            />
          </div>

          {/* Loading or Error feedback */}
          {(isBootstrapping || loadingExample) && (
            <div
              role="status"
              className="mb-5 flex items-center gap-2.5 text-sm text-[#D99B26] px-1"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              <span>
                {loadingExample
                  ? `Looking up ${loadingExample}…`
                  : 'Mapping verified entities and connections…'}
              </span>
            </div>
          )}

          {notification && notification.kind === 'error' && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-[#D46A5E]/40 bg-[#D46A5E]/10 px-4 py-3 flex items-center justify-between gap-3"
            >
              <p className="text-sm text-[#F4F1EA]">{notification.message}</p>
              <div className="flex items-center gap-2 shrink-0">
                {notification.retryAction && (
                  <button
                    type="button"
                    onClick={notification.retryAction}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F4F1EA] text-[#0D0F12] text-xs font-semibold hover:bg-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  onClick={onDismissNotification}
                  className="text-xs text-[#A6A29A] hover:text-[#F4F1EA] px-2 py-1 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {exampleError && (
            <p role="alert" className="mb-4 text-sm text-[#E58E84]">
              {exampleError}
            </p>
          )}

          {/* Subtle Interactive Example Topic Buttons */}
          <div className="flex flex-wrap items-center gap-2 text-sm mb-12">
            <span className="text-xs text-[#7D7970] mr-1">Try exploring:</span>
            {EXAMPLE_TOPICS.map((ex) => (
              <button
                key={ex.label}
                type="button"
                disabled={isBootstrapping || Boolean(loadingExample)}
                onClick={() => void handleExampleClick(ex.query)}
                className="px-3 py-1.5 rounded-md border border-white/10 bg-[#15181E] text-xs font-medium text-[#D6D2C9] hover:border-[#D99B26]/50 hover:text-[#F4F1EA] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {ex.label}
              </button>
            ))}
          </div>

          {/* Interactive Workflow Section */}
          <section
            id="how-it-works"
            aria-label="Investigative workflow"
            className="pt-8 border-t border-white/8 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F4F1EA]">
                Investigative Workflow
              </h2>
              <p className="text-xs text-[#8E8A81]">
                Search · Discover · Expand · Connect · Save
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {WORKFLOW_STEPS.map((step) => {
                const isActive = step.id === activeWorkflowStep;
                return (
                  <button
                    key={step.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveWorkflowStep(step.id)}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#D99B26]/60 bg-[#15181E]'
                        : 'border-white/10 bg-[#12151A] hover:border-white/20'
                    }`}
                  >
                    <h3
                      className={`text-sm font-semibold mb-1.5 ${
                        isActive ? 'text-[#D99B26]' : 'text-[#F4F1EA]'
                      }`}
                    >
                      {step.number} {step.title}
                    </h3>
                    <p className="text-xs text-[#9C988F] leading-relaxed">
                      {step.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#D6D2C9] leading-relaxed">
                <span className="font-semibold text-[#F4F1EA]">
                  {activeStep.number} {activeStep.title}:
                </span>{' '}
                {activeStep.detail}
              </p>

              <div className="shrink-0">
                {activeStep.id === 'search' && (
                  <button
                    type="button"
                    onClick={focusSearchInput}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-[#15181E] text-xs font-medium text-[#F4F1EA] hover:border-[#D99B26]/55 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Focus search</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D99B26]" aria-hidden="true" />
                  </button>
                )}

                {activeStep.id === 'expand' && (
                  <button
                    type="button"
                    disabled={isBootstrapping || Boolean(loadingExample)}
                    onClick={() => void handleExampleClick(EXAMPLE_TOPICS[0].query)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-[#15181E] text-xs font-medium text-[#F4F1EA] hover:border-[#D99B26]/55 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <span>Try {EXAMPLE_TOPICS[0].label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D99B26]" aria-hidden="true" />
                  </button>
                )}

                {activeStep.id === 'evidence' &&
                  (savedInvestigations.length > 0 ? (
                    <button
                      type="button"
                      onClick={onOpenSavedModal}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-[#15181E] text-xs font-medium text-[#F4F1EA] hover:border-[#D99B26]/55 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Open saved boards</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#D99B26]" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={focusSearchInput}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-[#15181E] text-xs font-medium text-[#F4F1EA] hover:border-[#D99B26]/55 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Start a board</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#D99B26]" aria-hidden="true" />
                    </button>
                  ))}
              </div>
            </div>
          </section>

          {/* Recent Saved Investigations */}
          {savedInvestigations.length > 0 && (
            <section className="mt-12 pt-8 border-t border-white/8">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-[#F4F1EA]">
                  Recent Saved Investigations
                </h2>
                <button
                  type="button"
                  onClick={onOpenSavedModal}
                  className="text-xs text-[#D99B26] hover:underline cursor-pointer"
                >
                  Manage all
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedInvestigations.slice(0, 4).map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onLoadSaved(inv)}
                    className="group text-left p-4 rounded-xl border border-white/10 bg-[#15181E] hover:border-[#D99B26]/50 transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F4F1EA] truncate">
                        {inv.title}
                      </p>
                      <p className="mt-1 text-xs text-[#8E8A81] tabular-nums">
                        {inv.nodes.length} entities · {inv.edges.length} links ·{' '}
                        {inv.evidenceCards.length} evidence
                      </p>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-[#7D7970] group-hover:text-[#D99B26] transition-colors shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
