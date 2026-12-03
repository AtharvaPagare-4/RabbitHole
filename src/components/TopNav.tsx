import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  Download,
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  Plus,
} from 'lucide-react';
import type { WorkspaceView } from '../types/investigation';
import { BrandLogo } from './BrandLogo';

interface TopNavProps {
  investigationTitle: string;
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  onNewInvestigation: () => void;
  onOpenSaved: () => void;
  onSave: () => void;
  onExportPng: () => void;
  onExportJson: () => void;
  isDirty: boolean;
  savedCount: number;
}

export function TopNav({
  investigationTitle,
  activeView,
  onChangeView,
  onNewInvestigation,
  onOpenSaved,
  onSave,
  onExportPng,
  onExportJson,
  isDirty,
  savedCount,
}: TopNavProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setExportOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const navItems: Array<{ id: WorkspaceView; label: string }> = [
    { id: 'board', label: 'Board' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'sources', label: 'Sources' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#0D0F12]/95 backdrop-blur-md">
      <div className="px-2.5 sm:px-5 h-13 sm:h-14 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Brand + Active Topic */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onNewInvestigation}
            className="flex items-center gap-1.5 sm:gap-2 text-left whitespace-nowrap shrink-0 cursor-pointer group"
            aria-label="Rabbit Hole home"
          >
            <BrandLogo className="w-6 h-6 shrink-0" />
            <span className="hidden min-[400px]:inline font-display text-xs sm:text-base font-semibold tracking-tight text-[#F4F1EA] group-hover:text-[#D99B26] transition-colors">
              RABBIT HOLE
            </span>
          </button>
          <span className="hidden md:inline text-[#4D4A44]" aria-hidden="true">
            /
          </span>
          <span className="hidden md:inline text-xs font-medium text-[#A6A29A] truncate max-w-[180px] lg:max-w-[260px]">
            {investigationTitle}
          </span>
        </div>

        {/* Center: View Tabs */}
        <nav
          aria-label="Workspace views"
          className="flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 rounded-lg bg-[#15181E] border border-white/8 shrink-0"
        >
          {navItems.map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeView(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`px-2 sm:px-3.5 py-1 sm:py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#232732] text-[#F4F1EA] shadow-sm'
                    : 'text-[#9C988F] hover:text-[#F4F1EA]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Actions */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onNewInvestigation}
            title="New Investigation"
            aria-label="New Investigation"
            className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-lg border border-white/10 bg-[#15181E] text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">New Investigation</span>
          </button>

          <button
            type="button"
            onClick={onOpenSaved}
            title="Saved Investigations"
            aria-label="Saved Investigations"
            className="inline-flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-white/10 bg-[#15181E] text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Saved</span>
            {savedCount > 0 && (
              <span className="hidden sm:inline font-mono-tabular text-[11px] text-[#9C988F]">
                ({savedCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onSave}
            title={isDirty ? 'Save investigation' : 'Saved'}
            aria-label={isDirty ? 'Save investigation' : 'Saved'}
            className={`inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isDirty
                ? 'bg-[#D99B26] text-[#0D0F12] hover:bg-[#E4AC3E]'
                : 'border border-white/10 bg-[#15181E] text-[#D6D2C9] hover:text-[#F4F1EA]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{isDirty ? 'Save' : 'Saved'}</span>
          </button>

          {/* Export Dropdown */}
          <div ref={exportRef} className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              aria-label="Export investigation"
              className="inline-flex items-center gap-1 p-1.5 sm:px-3 sm:py-1.5 rounded-lg border border-white/10 bg-[#15181E] text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="hidden sm:block w-3 h-3 text-[#8E8A81]" aria-hidden="true" />
            </button>

            {exportOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-44 rounded-lg border border-white/12 bg-[#161920] shadow-2xl py-1 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onExportPng();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-[#F4F1EA] hover:bg-white/8 flex items-center gap-2 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#D99B26]" aria-hidden="true" />
                  <span>Export PNG</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onExportJson();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-[#F4F1EA] hover:bg-white/8 flex items-center gap-2 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#84B6E3]" aria-hidden="true" />
                  <span>Export JSON</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
