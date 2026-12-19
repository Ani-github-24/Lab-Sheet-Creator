import React, { memo } from 'react';
import { useLabStore } from '../store';

export const DarkModeToggle = memo(() => {
  const isDarkMode = useLabStore((state) => state.isDarkMode);
  const toggleDarkMode = useLabStore((state) => state.toggleDarkMode);

  return (
    <button
      type="button"
      onClick={toggleDarkMode}
      className={`p-1.5 rounded-full border border-black dark:border-white/30 transition-all cursor-pointer flex items-center justify-center shrink-0 ${
        isDarkMode
          ? 'bg-[#334155] text-[#ffd731] hover:bg-[#475569]'
          : 'bg-white text-black hover:bg-[#e9e9e9]'
      }`}
      title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label="Toggle dark mode"
    >
      {isDarkMode ? (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
          />
        </svg>
      ) : (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
          />
        </svg>
      )}
    </button>
  );
});

function formatSavedTime(ts: number | null): string {
  if (!ts) return 'Ready';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

interface AppHeaderProps {
  badgeText?: string;
  badgeColorClass?: string;
  subtitle?: string;
  onOpenCoverModal: () => void;
  onOpenHistoryModal: () => void;
  showFrontPageControls?: boolean;
  showSaveStatus?: boolean;
  extraControls?: React.ReactNode;
  primaryAction?: React.ReactNode;
  bottomToolbar?: React.ReactNode;
}

const AppHeader: React.FC<AppHeaderProps> = ({
  badgeText,
  badgeColorClass = 'bg-[#ffd731]',
  subtitle,
  onOpenCoverModal,
  onOpenHistoryModal,
  showFrontPageControls = true,
  showSaveStatus = false,
  extraControls,
  primaryAction,
  bottomToolbar,
}) => {
  const goHome = useLabStore((state) => state.goHome);
  const metadata = useLabStore((state) => state.metadata);
  const toggleFrontPage = useLabStore((state) => state.toggleFrontPage);
  const historyEntries = useLabStore((state) => state.historyEntries);
  const lastSavedAt = useLabStore((state) => state.lastSavedAt);
  const isSaving = useLabStore((state) => state.isSaving);
  const localSyncStatus = useLabStore((state) => state.localSyncStatus);
  const localFolderName = useLabStore((state) => state.localFolderName);
  const reconnectLocalFolder = useLabStore((state) => state.reconnectLocalFolder);

  return (
    <header className="bg-white dark:bg-[#1e293b] border-b border-black dark:border-white/20 shrink-0 z-20">
      <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Clickable Brand Name -> Home Page */}
        <button
          type="button"
          onClick={goHome}
          className="flex items-center gap-3 text-left cursor-pointer hover:opacity-80 transition-opacity"
          title="Return to Home Page"
        >
          <div className="w-9 h-9 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] flex items-center justify-center font-display font-extrabold text-lg text-black dark:text-white shrink-0">
            ⚡
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display font-black text-2xl uppercase tracking-tight leading-none text-black dark:text-white">
                LAB SHEET CREATOR
              </h1>
              {badgeText && (
                <span
                  className={`hidden md:inline-flex px-2.5 py-0.5 rounded-full border border-black dark:border-white/30 ${badgeColorClass} text-black text-[10px] font-bold tracking-[0.032em] uppercase`}
                >
                  {badgeText}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-[11px] font-bold text-black/60 dark:text-white/60 uppercase tracking-[0.032em] mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </button>

        {/* Right Header Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {extraControls}

          {showFrontPageControls && (
            <>
              <button
                type="button"
                onClick={toggleFrontPage}
                className={`px-3 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-all cursor-pointer flex items-center gap-1.5 ${
                  metadata.includeFrontPage
                    ? 'bg-[#55db9c] text-black'
                    : 'bg-[#e9e9e9] dark:bg-[#334155] text-black/60 dark:text-white/60'
                }`}
                title="Toggle University Cover Page"
              >
                <span>{metadata.includeFrontPage ? '✓' : '✕'}</span>
                <span className="hidden sm:inline">Front Page:</span>
                <span>{metadata.includeFrontPage ? 'ON' : 'OFF'}</span>
              </button>

              {metadata.includeFrontPage && (
                <button
                  type="button"
                  onClick={onOpenCoverModal}
                  className="px-3 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-black dark:text-white text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Edit University Cover Page details"
                >
                  <span>⚙</span>
                  <span className="hidden sm:inline">Cover</span>
                </button>
              )}
            </>
          )}

          {localSyncStatus === 'needs-permission' && (
            <button
              type="button"
              onClick={reconnectLocalFolder}
              className="px-3 py-1.5 rounded-full border border-black bg-[#ffd731] hover:bg-[#f0c818] text-black text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer flex items-center gap-1"
              title={`Click to resume auto-saving to "${localFolderName}"`}
            >
              <span>↻</span>
              <span className="hidden md:inline">Reconnect "{localFolderName}"</span>
            </button>
          )}

          {showSaveStatus ? (
            <button
              type="button"
              onClick={onOpenHistoryModal}
              className={`px-3 py-1.5 rounded-full border border-black dark:border-white/30 text-[11px] font-bold tracking-[0.032em] uppercase transition-colors cursor-pointer flex items-center gap-1.5 ${
                isSaving || localSyncStatus === 'syncing'
                  ? 'bg-[#ffd731] text-black'
                  : localSyncStatus === 'error'
                    ? 'bg-[#fb4903] text-white'
                    : 'bg-[#55db9c] text-black hover:opacity-90'
              }`}
              title="Auto-save & local disk sync status — click to open History"
            >
              <span>
                {isSaving || localSyncStatus === 'syncing'
                  ? '● Saving...'
                  : localSyncStatus === 'synced'
                    ? `✓ Disk Synced (${localFolderName})`
                    : lastSavedAt
                      ? `✓ Auto-saved ${formatSavedTime(lastSavedAt)}`
                      : '● Auto-save On'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenHistoryModal}
              className={`px-3.5 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer flex items-center gap-1.5 ${
                isSaving || localSyncStatus === 'syncing'
                  ? 'bg-[#ffd731] text-black'
                  : 'bg-white dark:bg-[#334155] hover:bg-[#e9ccff] dark:hover:bg-[#475569] text-black dark:text-white'
              }`}
              title={
                lastSavedAt
                  ? `Auto-saved at ${formatSavedTime(lastSavedAt)} — Click to open History & Local Disk Save`
                  : 'View auto-saved labs, history & PC local folder backup'
              }
            >
              <span>{localSyncStatus === 'synced' ? '📁' : '🕘'}</span>
              <span className="hidden sm:inline">
                {isSaving || localSyncStatus === 'syncing'
                  ? 'Saving...'
                  : localSyncStatus === 'synced'
                    ? 'History • Disk Sync'
                    : 'History'}
              </span>
              {historyEntries.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-black text-white dark:bg-[#ffd731] dark:text-black text-[10px] leading-none">
                  {historyEntries.length}
                </span>
              )}
            </button>
          )}

          <DarkModeToggle />
          {primaryAction}
        </div>
      </div>

      {bottomToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-t border-black/10 dark:border-white/10 bg-white dark:bg-[#1e293b]">
          {bottomToolbar}
        </div>
      )}
    </header>
  );
};

export default AppHeader;
