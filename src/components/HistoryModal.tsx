import React, { useState } from 'react';
import { useLabStore, HistoryEntrySummary } from '../store';

interface HistoryModalProps {
  onClose: () => void;
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const HistoryModal: React.FC<HistoryModalProps> = ({ onClose }) => {
  const historyEntries = useLabStore((state) => state.historyEntries);
  const lastSavedAt = useLabStore((state) => state.lastSavedAt);
  const isSaving = useLabStore((state) => state.isSaving);
  const saveHistorySnapshot = useLabStore((state) => state.saveHistorySnapshot);
  const restoreHistoryEntry = useLabStore((state) => state.restoreHistoryEntry);
  const deleteHistoryEntry = useLabStore((state) => state.deleteHistoryEntry);
  const clearHistory = useLabStore((state) => state.clearHistory);

  const localSyncStatus = useLabStore((state) => state.localSyncStatus);
  const localFolderName = useLabStore((state) => state.localFolderName);
  const lastFolderSyncAt = useLabStore((state) => state.lastFolderSyncAt);
  const localSyncError = useLabStore((state) => state.localSyncError);
  const pendingFolderConflict = useLabStore((state) => state.pendingFolderConflict);
  const connectLocalFolder = useLabStore((state) => state.connectLocalFolder);
  const reconnectLocalFolder = useLabStore((state) => state.reconnectLocalFolder);
  const disconnectLocalFolder = useLabStore((state) => state.disconnectLocalFolder);
  const syncNowToFolder = useLabStore((state) => state.syncNowToFolder);
  const resolveFolderConflict = useLabStore((state) => state.resolveFolderConflict);
  const exportVaultBackup = useLabStore((state) => state.exportVaultBackup);
  const importVaultBackup = useLabStore((state) => state.importVaultBackup);

  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [folderFeedback, setFolderFeedback] = useState<string | null>(null);

  const handleSaveSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveHistorySnapshot(snapshotLabel.trim() || undefined);
    setSnapshotLabel('');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleRestore = async (entry: HistoryEntrySummary) => {
    setBusyId(entry.id);
    await restoreHistoryEntry(entry.id);
    setBusyId(null);
    onClose();
  };

  const handleConnectFolder = async () => {
    setFolderFeedback(null);
    const result = await connectLocalFolder();
    if (result === 'restored') {
      setFolderFeedback('Restored presets, lab sheet, and history from your local folder!');
    } else if (result === 'synced') {
      setFolderFeedback('Folder linked! All future edits & presets auto-save to disk.');
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await importVaultBackup(file);
    setFolderFeedback('Imported full backup vault (.json) successfully!');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-2xs p-4">
      <div className="bg-white dark:bg-[#1e293b] rounded-[28px] border border-black dark:border-white/20 max-w-2xl w-full p-6 sm:p-8 overflow-hidden max-h-[92vh] flex flex-col text-black dark:text-white">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-black dark:border-white/20 shrink-0">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#55db9c] border border-black"></span>
              <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-black dark:text-white leading-none">
                HISTORY & LOCAL DISK SAVE
              </h2>
            </div>
            <p className="text-xs text-black/60 dark:text-white/60 font-medium mt-1">
              {isSaving
                ? 'Saving current changes...'
                : lastSavedAt
                  ? `Browser auto-save active • Last saved ${formatTimestamp(lastSavedAt)}`
                  : 'Edits, cover details, and screenshots are auto-saved as you work.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#fb4903] hover:text-white dark:hover:bg-[#fb4903] dark:hover:text-white flex items-center justify-center font-bold text-xs cursor-pointer transition-colors"
            aria-label="Close dialog"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto py-4 flex-1 space-y-4">
          {/* Option 1: PC Local Folder Auto-Save Card */}
          <div className="p-4 rounded-[20px] border border-black dark:border-white/20 bg-[#dceeff] dark:bg-[#0f172a] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-xs uppercase tracking-[0.032em] text-black dark:text-white">
                    📁 PC Local Folder Auto-Save
                  </h3>
                  {localSyncStatus === 'synced' && (
                    <span className="px-2 py-0.5 rounded-full border border-black bg-[#55db9c] text-black text-[10px] font-bold uppercase tracking-[0.032em]">
                      ✓ Synced: {localFolderName}
                    </span>
                  )}
                  {localSyncStatus === 'syncing' && (
                    <span className="px-2 py-0.5 rounded-full border border-black bg-[#ffd731] text-black text-[10px] font-bold uppercase tracking-[0.032em]">
                      ● Writing to disk...
                    </span>
                  )}
                  {localSyncStatus === 'needs-permission' && (
                    <span className="px-2 py-0.5 rounded-full border border-black bg-[#ffd731] text-black text-[10px] font-bold uppercase tracking-[0.032em]">
                      ! Reconnect: {localFolderName}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-black/75 dark:text-white/75 font-medium mt-1 leading-relaxed">
                  Saves <code>lab-sheet-vault.json</code> (all presets, cover info, questions, screenshots & history) directly to a folder on your PC so clearing temporary internet files never wipes your work.
                </p>
              </div>
            </div>

            {/* Folder Action Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {localSyncStatus === 'unsupported' ? (
                <span className="text-[11px] font-bold text-[#fb4903]">
                  Direct folder picking requires Chrome or Edge. Use Export / Import Vault (.json) below:
                </span>
              ) : localSyncStatus === 'needs-permission' ? (
                <>
                  <button
                    type="button"
                    onClick={reconnectLocalFolder}
                    className="px-3.5 py-1.5 rounded-full border border-black bg-[#ffd731] hover:bg-[#f0c818] text-black text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                  >
                    ↻ Reconnect "{localFolderName}"
                  </button>
                  <button
                    type="button"
                    onClick={handleConnectFolder}
                    className="px-3.5 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#e9e9e9] text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                  >
                    Change Folder
                  </button>
                  <button
                    type="button"
                    onClick={disconnectLocalFolder}
                    className="px-3 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#fb4903] hover:text-white text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                  >
                    Unlink
                  </button>
                </>
              ) : localSyncStatus === 'synced' || localSyncStatus === 'syncing' ? (
                <>
                  <button
                    type="button"
                    onClick={syncNowToFolder}
                    className="px-3.5 py-1.5 rounded-full border border-black bg-[#55db9c] hover:opacity-90 text-black text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                  >
                    ↻ Sync Now {lastFolderSyncAt ? `(${formatTimestamp(lastFolderSyncAt)})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={handleConnectFolder}
                    className="px-3.5 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#ffd731] hover:text-black text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                  >
                    Change Folder
                  </button>
                  <button
                    type="button"
                    onClick={disconnectLocalFolder}
                    className="px-3 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#fb4903] hover:text-white text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                  >
                    Unlink
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectFolder}
                  className="px-4 py-1.5 rounded-full border border-black bg-black text-white hover:bg-neutral-800 text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                >
                  📁 Choose Local Backup Folder
                </button>
              )}

              {/* Portable .json Export & Import always available */}
              <button
                type="button"
                onClick={exportVaultBackup}
                className="px-3.5 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#ffd731] hover:text-black text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                title="Download a portable .json backup file containing presets, cover info, questions & history"
              >
                ⬇ Export .json
              </button>
              <label
                className="px-3.5 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#e9ccff] hover:text-black text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                title="Restore presets, cover info, questions & history from a .json vault file"
              >
                ⬆ Import .json
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleImportJson}
                />
              </label>
            </div>

            {/* Existing Folder Conflict Resolver */}
            {pendingFolderConflict && (
              <div className="p-3.5 rounded-[16px] border border-black bg-[#ffd731] text-black space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-[0.032em]">
                  Existing backup found in "{pendingFolderConflict.folderName}"!
                </p>
                <p className="text-xs font-medium">
                  Folder has <strong>{pendingFolderConflict.vault.questions.length}</strong> questions,{' '}
                  <strong>{pendingFolderConflict.vault.coursePresets.length}</strong> presets, and{' '}
                  <strong>{pendingFolderConflict.vault.history.length}</strong> history snapshots (saved{' '}
                  {formatTimestamp(pendingFolderConflict.vault.exportedAt)}).
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => resolveFolderConflict('load-from-folder')}
                    className="px-3.5 py-1.5 rounded-full border border-black bg-black text-white hover:bg-neutral-800 text-xs font-bold uppercase tracking-[0.032em] cursor-pointer"
                  >
                    Load Data From Folder
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveFolderConflict('overwrite-folder')}
                    className="px-3.5 py-1.5 rounded-full border border-black bg-white text-black hover:bg-[#55db9c] text-xs font-bold uppercase tracking-[0.032em] cursor-pointer"
                  >
                    Keep Current & Overwrite Folder
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveFolderConflict('cancel')}
                    className="px-3 py-1.5 rounded-full border border-black bg-white/70 text-black hover:bg-white text-xs font-bold uppercase tracking-[0.032em] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {folderFeedback && (
              <p className="text-xs font-bold text-black dark:text-[#55db9c]">
                ✓ {folderFeedback}
              </p>
            )}
            {localSyncError && (
              <p className="text-xs font-bold text-[#fb4903]">
                ✕ {localSyncError}
              </p>
            )}
          </div>

          {/* Save Snapshot Bar */}
          <form
            onSubmit={handleSaveSnapshot}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={snapshotLabel}
              onChange={(e) => setSnapshotLabel(e.target.value)}
              placeholder="Optional snapshot label (e.g., Lab 2 Final Draft)"
              className="flex-1 border border-black dark:border-white/30 rounded-full px-4 py-2 text-xs text-black dark:text-white bg-white dark:bg-[#0f172a] font-medium focus:outline-none placeholder:text-black/40 dark:placeholder:text-white/40"
            />
            <button
              type="submit"
              className={`px-5 py-2 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-all cursor-pointer shrink-0 ${
                savedNotice
                  ? 'bg-[#55db9c] text-black'
                  : 'bg-[#ffd731] hover:bg-[#f0c818] text-black'
              }`}
            >
              {savedNotice ? '✓ Snapshot Saved!' : '＋ Save Snapshot Now'}
            </button>
          </form>

          {/* Entries List */}
          <div className="space-y-2.5">
            {historyEntries.length === 0 ? (
              <div className="p-8 rounded-[20px] border border-dashed border-black dark:border-white/30 bg-[#f8fafc] dark:bg-[#0f172a]/60 text-center space-y-2">
                <div className="text-2xl">🕘</div>
                <p className="text-xs font-bold uppercase tracking-[0.032em]">No history snapshots yet</p>
                <p className="text-xs text-black/60 dark:text-white/60 max-w-sm mx-auto">
                  Start typing or click <strong>Save Snapshot Now</strong> above. Snapshots are also created automatically before clearing or importing Markdown.
                </p>
              </div>
            ) : (
              historyEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 rounded-[20px] border border-black dark:border-white/20 bg-white dark:bg-[#0f172a] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full border border-black text-[10px] font-bold uppercase tracking-[0.032em] text-black ${
                          entry.kind === 'autosave' ? 'bg-[#55db9c]' : 'bg-[#e9ccff]'
                        }`}
                      >
                        {entry.kind === 'autosave' ? 'Auto-Save' : 'Snapshot'}
                      </span>
                      {entry.docMode === 'markdown' && (
                        <span className="px-2 py-0.5 rounded-full border border-black bg-[#ffd731] text-black text-[10px] font-bold uppercase tracking-[0.032em]">
                          Markdown
                        </span>
                      )}
                      <span className="font-bold text-sm truncate text-black dark:text-white">
                        {entry.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.032em] text-black/60 dark:text-white/60">
                      <span>{formatTimestamp(entry.updatedAt)}</span>
                      <span>•</span>
                      <span>
                        {entry.docMode === 'markdown'
                          ? `${entry.markdownCellCount ?? 0} Blocks`
                          : `${entry.questionCount} Questions`}
                      </span>
                      {entry.courseCode && (
                        <>
                          <span>•</span>
                          <span>{entry.courseCode}</span>
                        </>
                      )}
                      {entry.studentName && (
                        <>
                          <span>•</span>
                          <span>{entry.studentName}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === entry.id}
                      onClick={() => handleRestore(entry)}
                      className="px-3.5 py-1.5 rounded-full border border-black dark:border-white/30 bg-black dark:bg-white text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-[#ffd731] text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {busyId === entry.id ? 'Restoring...' : 'Restore'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteHistoryEntry(entry.id)}
                      className="px-3 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#fb4903] hover:text-white dark:hover:bg-[#fb4903] dark:hover:text-white text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                      aria-label="Delete history entry"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Footer Info & Clear History */}
        <div className="pt-3 border-t border-black/15 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <p className="text-[11px] text-black/60 dark:text-white/60 font-medium">
            {localSyncStatus === 'synced'
              ? `Auto-syncing to "${localFolderName}/lab-sheet-vault.json" on every change.`
              : 'Link a local PC folder above to protect your presets & work from browser cleanup.'}
          </p>
          {historyEntries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Delete all saved history snapshots? Your active workspace will remain intact.')) {
                  clearHistory();
                }
              }}
              className="self-start sm:self-auto px-3.5 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white hover:bg-[#fb4903] hover:text-white text-[11px] font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer shrink-0"
            >
              Clear History
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default HistoryModal;
