import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Loader2, RotateCcw, Search, X } from 'lucide-react';
import { ApiError } from '../services/apiClient';
import { searchEntities } from '../services/researchApi';
import type { SearchResultItem } from '../types/investigation';
import { API_CONFIG, ENTITY_TYPE_META } from '../utils/constants';
import { sanitizeText } from '../utils/security';
import { EntityIcon } from './EntityIcon';

interface EntitySearchBoxProps {
  variant: 'hero' | 'toolbar';
  placeholder?: string;
  onSelectEntity: (entity: SearchResultItem) => void;
  disabled?: boolean;
  externalQuery?: string;
  inputId?: string;
}

export function EntitySearchBox({
  variant,
  placeholder = 'What are you curious about?',
  onSelectEntity,
  disabled = false,
  externalQuery,
  inputId,
}: EntitySearchBoxProps) {
  const [query, setQuery] = useState(externalQuery || '');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emptyHint, setEmptyHint] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeQueryRef = useRef<string | null>(null);
  const suppressNextEffectRef = useRef(false);
  const listboxId = useId();

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (externalQuery !== undefined) {
      setQuery(externalQuery);
    }
  }, [externalQuery]);

  const executeSearch = useCallback(
    async (rawTerm: string, options?: { force?: boolean }) => {
      const clean = sanitizeText(rawTerm, 120);
      if (!clean) {
        abortRef.current?.abort();
        activeQueryRef.current = null;
        setResults([]);
        setErrorMsg(null);
        setIsLoading(false);
        return;
      }

      if (!options?.force && activeQueryRef.current === clean) {
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      activeQueryRef.current = clean;

      setIsLoading(true);
      setErrorMsg(null);
      setEmptyHint(false);

      try {
        const items = await searchEntities(clean, controller.signal);
        if (controller.signal.aborted) return;
        setResults(items);
        setIsOpen(true);
        setActiveIndex(items.length > 0 ? 0 : -1);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'ABORTED') return;
        const friendly =
          err instanceof ApiError
            ? err.message
            : "Couldn't complete your search. Try again.";
        setErrorMsg(friendly);
        setResults([]);
        setIsOpen(true);
      } finally {
        if (abortRef.current === controller) {
          activeQueryRef.current = null;
          setIsLoading(false);
        }
      }
    },
    []
  );

  // Debounced live search
  useEffect(() => {
    if (suppressNextEffectRef.current) {
      suppressNextEffectRef.current = false;
      return;
    }

    const clean = sanitizeText(query, 120);
    if (!clean) {
      clearDebounce();
      abortRef.current?.abort();
      activeQueryRef.current = null;
      setResults([]);
      setErrorMsg(null);
      setIsLoading(false);
      setIsOpen(false);
      return;
    }

    clearDebounce();
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void executeSearch(clean);
    }, API_CONFIG.SEARCH_DEBOUNCE_MS);

    return clearDebounce;
  }, [query, executeSearch, clearDebounce]);

  // Close on outside click
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      clearDebounce();
      abortRef.current?.abort();
      activeQueryRef.current = null;
    };
  }, [clearDebounce]);

  const handleSelect = (item: SearchResultItem) => {
    clearDebounce();
    abortRef.current?.abort();
    activeQueryRef.current = null;
    setIsLoading(false);
    setIsOpen(false);
    setEmptyHint(false);

    const nextQuery = variant === 'toolbar' ? '' : item.label;
    if (nextQuery !== query) {
      suppressNextEffectRef.current = true;
      setQuery(nextQuery);
    }
    if (variant === 'toolbar') {
      setResults([]);
    }
    onSelectEntity(item);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    clearDebounce();
    const clean = sanitizeText(query, 120);
    if (!clean) {
      setEmptyHint(true);
      inputRef.current?.focus();
      return;
    }
    if (isOpen && activeIndex >= 0 && results[activeIndex]) {
      handleSelect(results[activeIndex]);
      return;
    }
    void executeSearch(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length === 0 ? -1 : (prev + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0 ? -1 : (prev - 1 + results.length) % results.length
      );
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const isHero = variant === 'hero';

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} role="search" className="relative flex items-center">
        <Search
          className={`pointer-events-none absolute left-3.5 text-[#9C988F] ${
            isHero ? 'w-5 h-5 left-4' : 'w-4 h-4'
          }`}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          maxLength={120}
          value={query}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value);
            setEmptyHint(false);
          }}
          onFocus={() => {
            if (results.length > 0 || errorMsg) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          role="combobox"
          className={
            isHero
              ? 'w-full h-14 pl-12 pr-28 sm:pr-32 rounded-xl border border-white/15 bg-[#15181E] text-[#F4F1EA] placeholder:text-[#7D7970] text-base shadow-lg transition-colors focus:border-[#D99B26]/70 focus:outline-none disabled:opacity-60'
              : 'w-full h-10 pl-9 pr-16 rounded-lg border border-white/12 bg-[#15181E]/95 text-[#F4F1EA] placeholder:text-[#7D7970] text-sm transition-colors focus:border-[#D99B26]/70 focus:outline-none disabled:opacity-60'
          }
        />

        {query && !disabled && (
          <button
            type="button"
            onClick={() => {
              clearDebounce();
              abortRef.current?.abort();
              activeQueryRef.current = null;
              setIsLoading(false);
              setQuery('');
              setResults([]);
              setErrorMsg(null);
              setIsOpen(false);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className={`absolute text-[#8E8A81] hover:text-[#F4F1EA] p-1.5 rounded-md transition-colors cursor-pointer ${
              isHero ? 'right-24 sm:right-28' : 'right-2'
            }`}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {isHero && (
          <button
            type="submit"
            disabled={disabled || isLoading}
            className="absolute right-2 h-10 px-4 sm:px-5 rounded-lg bg-[#D99B26] text-[#0D0F12] text-sm font-semibold hover:bg-[#E4AC3E] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span className="hidden sm:inline">Searching</span>
              </>
            ) : (
              'Search'
            )}
          </button>
        )}
      </form>

      {emptyHint && (
        <p className="mt-2 text-xs text-[#E58E84]" role="status">
          Enter a person, organization, event, or concept to begin exploring.
        </p>
      )}

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Search suggestions"
          className={`absolute left-0 right-0 z-50 mt-2 rounded-xl border border-white/12 bg-[#161920] shadow-2xl overflow-hidden ${
            isHero ? 'max-h-[380px]' : 'max-h-[320px] min-w-0 sm:min-w-[290px]'
          } overflow-y-auto`}
        >
          {isLoading && results.length === 0 && (
            <div className="flex items-center gap-2.5 px-4 py-4 text-sm text-[#A6A29A]">
              <Loader2 className="w-4 h-4 animate-spin text-[#D99B26]" aria-hidden="true" />
              <span>Searching Wikidata &amp; Wikipedia…</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 flex items-center justify-between gap-3">
              <p className="text-sm text-[#E58E84]">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void executeSearch(query, { force: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/15 bg-white/5 text-xs font-medium text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {!isLoading && !errorMsg && results.length === 0 && (
            <div className="px-4 py-4 text-sm text-[#A6A29A]">
              No matching entities found for &ldquo;{sanitizeText(query, 60)}&rdquo;. Try another spelling or broader topic.
            </div>
          )}

          {results.map((item, idx) => {
            const isActive = idx === activeIndex;
            const meta = ENTITY_TYPE_META[item.type];
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={isActive}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelect(item)}
                className={`w-full text-left px-4 py-3 border-b border-white/6 last:border-b-0 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                  isActive ? 'bg-white/8' : 'hover:bg-white/5'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#F4F1EA] truncate">
                      {item.label}
                    </span>
                    <span className="text-[#6F6B63]" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-[#A6A29A]">
                      <EntityIcon type={item.type} className="w-3 h-3" />
                      <span>{meta.label}</span>
                    </span>
                  </div>
                  {item.description && (
                    <p className="mt-0.5 text-xs text-[#9C988F] line-clamp-1">
                      {item.description}
                    </p>
                  )}
                </div>
                <span className="font-mono-tabular text-[11px] text-[#6F6B63] shrink-0 pt-0.5">
                  {item.id}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
