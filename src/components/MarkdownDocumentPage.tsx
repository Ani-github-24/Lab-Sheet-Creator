import React, { ClipboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { PDFDownloadLink } from '@react-pdf/renderer';
import { LabMetadata, MarkdownDocCell, useLabStore } from '../store';
import LabDocument from './LabDocument';
import MarkdownRichText from './MarkdownRichText';
import { SAMPLE_MARKDOWN } from '../utils/markdownParser';
import { getPdfFileName } from '../utils/pdfFileName';

interface CellInserterProps {
  index: number;
}

const CellInserter: React.FC<CellInserterProps> = ({ index }) => {
  const addMarkdownCell = useLabStore((state) => state.addMarkdownCell);

  return (
    <div className="relative h-3 -my-1.5 flex items-center justify-center group/inserter z-20">
      <div className="absolute inset-x-4 h-[1px] bg-black dark:bg-white/40 opacity-0 group-hover/inserter:opacity-100 transition-opacity duration-150 pointer-events-none" />
      <div className="opacity-0 group-hover/inserter:opacity-100 transition-all duration-150 transform scale-90 group-hover/inserter:scale-100 flex items-center gap-1.5 bg-[#dceeff] dark:bg-[#0f172a] p-1 rounded-full z-20 border border-black dark:border-white/30 pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addMarkdownCell('screenshot', index);
          }}
          className="px-2.5 py-0.5 rounded-full border border-black dark:border-white/30 bg-[#ffd731] hover:bg-[#f0c818] text-black text-[10px] font-bold uppercase tracking-[0.032em] cursor-pointer transition-colors active:scale-95"
          title="Insert screenshot cell here"
        >
          ＋ Screenshot
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addMarkdownCell('text', index);
          }}
          className="px-2.5 py-0.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#e9ccff] dark:hover:bg-[#475569] text-black dark:text-white text-[10px] font-bold uppercase tracking-[0.032em] cursor-pointer transition-colors active:scale-95"
          title="Insert editable text cell here"
        >
          ＋ Text
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addMarkdownCell('code', index);
          }}
          className="px-2.5 py-0.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#e9e9e9] dark:hover:bg-[#475569] text-black dark:text-white text-[10px] font-bold uppercase tracking-[0.032em] cursor-pointer transition-colors active:scale-95"
          title="Insert code cell here"
        >
          ＋ Code
        </button>
      </div>
    </div>
  );
};

interface DocCellCardProps {
  cell: MarkdownDocCell;
  index: number;
  total: number;
}

const DocCellCard: React.FC<DocCellCardProps> = ({ cell, index, total }) => {
  const updateMarkdownCell = useLabStore((state) => state.updateMarkdownCell);
  const attachCellScreenshot = useLabStore((state) => state.attachCellScreenshot);
  const removeCellScreenshot = useLabStore((state) => state.removeCellScreenshot);
  const deleteMarkdownCell = useLabStore((state) => state.deleteMarkdownCell);
  const moveMarkdownCell = useLabStore((state) => state.moveMarkdownCell);

  const [isEditing, setIsEditing] = useState(cell.kind === 'text' && !cell.content.trim());
  const [draft, setDraft] = useState(cell.content);

  React.useEffect(() => {
    if (!isEditing) {
      setDraft(cell.content);
    }
  }, [cell.content, isEditing]);

  const handleSaveText = () => {
    updateMarkdownCell(cell.id, { content: draft });
    setIsEditing(false);
  };

  const handlePasteScreenshot = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.includes('image')) {
        e.preventDefault();
        const blob = items[i].getAsFile();
        if (blob) attachCellScreenshot(cell.id, blob);
        return;
      }
    }
  };

  return (
    <div className="group/cell relative rounded-[12px] border border-transparent hover:border-black/25 dark:hover:border-white/25 bg-white dark:bg-[#1e293b] px-2 py-0.5 transition-all">
      {/* Floating cell controls on hover (takes zero vertical space at rest) */}
      <div className="absolute -top-2.5 right-2 z-30 flex items-center gap-1 opacity-0 group-hover/cell:opacity-100 focus-within:opacity-100 transition-opacity bg-white/95 dark:bg-[#0f172a]/95 px-1.5 py-0.5 rounded-full border border-black/20 dark:border-white/25 shadow-sm">
        {cell.kind === 'text' && !isEditing && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="px-2 py-0.5 rounded-full border border-black/30 dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-[10px] font-bold uppercase cursor-pointer"
          >
            Edit
          </button>
        )}
        <button
          type="button"
          disabled={index === 0}
          onClick={() => moveMarkdownCell(cell.id, 'up')}
          className="px-2 py-0.5 rounded-full border border-black/30 dark:border-white/30 bg-white dark:bg-[#334155] text-[10px] font-bold disabled:opacity-30 cursor-pointer"
          title="Move up"
        >
          ↑
        </button>
        <button
          type="button"
          disabled={index === total - 1}
          onClick={() => moveMarkdownCell(cell.id, 'down')}
          className="px-2 py-0.5 rounded-full border border-black/30 dark:border-white/30 bg-white dark:bg-[#334155] text-[10px] font-bold disabled:opacity-30 cursor-pointer"
          title="Move down"
        >
          ↓
        </button>
        <button
          type="button"
          onClick={() => deleteMarkdownCell(cell.id)}
          className="px-2 py-0.5 rounded-full border border-black/30 dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#fb4903] hover:text-white text-[10px] font-bold uppercase cursor-pointer"
          title="Delete cell"
        >
          ✕
        </button>
      </div>

      {/* Cell Body */}
      {cell.kind === 'text' && (
        <div>
          {isEditing ? (
            <div className="space-y-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={handleSaveText}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.shiftKey) {
                    e.preventDefault();
                    handleSaveText();
                  } else if (e.key === 'Escape') {
                    setDraft(cell.content);
                    setIsEditing(false);
                  }
                }}
                placeholder="Type Markdown text, heading (#, ##, ###), list, table, or math ($...$)..."
                className="w-full min-h-[84px] p-3 rounded-[12px] border border-black dark:border-white/30 bg-[#f8fafc] dark:bg-[#0f172a] text-black dark:text-white font-mono text-xs sm:text-sm focus:outline-none resize-y leading-relaxed"
                autoFocus
              />
              <div className="flex items-center justify-between text-[10px] font-bold text-black/60 dark:text-white/60">
                <span>Press Shift+Enter or click outside to save</span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSaveText();
                  }}
                  className="px-3 py-1 rounded-full border border-black bg-[#55db9c] text-black text-[10px] font-bold uppercase cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={() => setIsEditing(true)}
              className="cursor-text rounded-[8px] px-1 py-0.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
              title="Click to edit text"
            >
              {cell.content.trim() ? (
                <MarkdownRichText text={cell.content} />
              ) : (
                <span className="text-xs italic text-black/40 dark:text-white/40">
                  Empty text cell — click to edit...
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {cell.kind === 'code' && (
        <div className="rounded-[12px] overflow-hidden border border-black dark:border-white/25 bg-black">
          <div className="px-3 py-1.5 bg-black border-b border-white/20 flex items-center justify-between text-[11px] font-mono text-white/70">
            <input
              value={cell.language || ''}
              onChange={(e) => updateMarkdownCell(cell.id, { language: e.target.value })}
              placeholder="code / bash"
              className="bg-transparent text-white/80 font-mono text-[11px] focus:outline-none w-28"
            />
            <span className="text-[10px] uppercase tracking-wider text-white/40">Editable Code</span>
          </div>
          <textarea
            value={cell.content}
            onChange={(e) => updateMarkdownCell(cell.id, { content: e.target.value })}
            rows={Math.min(18, Math.max(3, cell.content.split('\n').length))}
            placeholder="Paste or edit code..."
            className="w-full bg-black text-[#d4d4d4] p-3 font-mono text-xs focus:outline-none resize-y leading-relaxed"
            spellCheck={false}
          />
        </div>
      )}

      {cell.kind === 'screenshot' && (
        <div className="space-y-2">
          {cell.screenshotUrl ? (
            <div className="relative group/img rounded-[12px] overflow-hidden border border-black/25 dark:border-white/25 bg-[#f8fafc] dark:bg-[#0f172a] p-2">
              <img
                src={cell.screenshotUrl}
                alt={cell.content || 'Inserted screenshot'}
                className="w-full h-auto max-h-[420px] object-contain rounded-[8px] mx-auto block"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <input
                  value={cell.content}
                  onChange={(e) => updateMarkdownCell(cell.id, { content: e.target.value })}
                  placeholder="Optional screenshot caption..."
                  className="flex-1 min-w-[180px] text-xs px-2.5 py-1 rounded-full border border-black/20 dark:border-white/20 bg-white dark:bg-[#1e293b] text-black dark:text-white focus:outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <label className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-[10px] font-bold uppercase cursor-pointer">
                    Replace
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) attachCellScreenshot(cell.id, file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => removeCellScreenshot(cell.id)}
                    className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#fb4903] hover:text-white text-[10px] font-bold uppercase cursor-pointer"
                  >
                    Remove Image
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              tabIndex={0}
              onPaste={handlePasteScreenshot}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith('image/')) {
                  attachCellScreenshot(cell.id, file);
                }
              }}
              className="border border-dashed border-black/45 dark:border-white/35 rounded-[14px] p-5 text-center bg-[#f8fafc] dark:bg-[#0f172a]/70 hover:bg-[#fff9d9] dark:hover:bg-[#1e293b] transition-colors cursor-pointer outline-none space-y-2"
            >
              {cell.content && (
                <p className="text-xs font-semibold text-black/80 dark:text-white/80 whitespace-pre-wrap">
                  {cell.content}
                </p>
              )}
              <p className="text-xs font-bold uppercase tracking-[0.032em] text-black dark:text-white">
                Click here & press{' '}
                <kbd className="bg-white dark:bg-[#334155] border border-black dark:border-white/30 rounded-full px-2 py-0.5 text-[10px] mx-1">
                  Ctrl+V
                </kbd>{' '}
                to paste screenshot
              </p>
              <label className="inline-block cursor-pointer text-[11px] font-bold underline uppercase tracking-[0.032em] text-black dark:text-white">
                or browse image file
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) attachCellScreenshot(cell.id, file);
                  }}
                />
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface MarkdownDocumentPageProps {
  onOpenCoverModal: () => void;
  onOpenHistoryModal: () => void;
  darkModeToggle: React.ReactNode;
}

export const MarkdownDocumentPage: React.FC<MarkdownDocumentPageProps> = ({
  onOpenCoverModal,
  onOpenHistoryModal,
  darkModeToggle,
}) => {
  const metadata = useLabStore((state) => state.metadata);
  const toggleFrontPage = useLabStore((state) => state.toggleFrontPage);
  const includeMdBorder = useLabStore((state) => state.includeMdBorder);
  const toggleMdBorder = useLabStore((state) => state.toggleMdBorder);
  const goHome = useLabStore((state) => state.goHome);
  const historyEntries = useLabStore((state) => state.historyEntries);
  const lastSavedAt = useLabStore((state) => state.lastSavedAt);
  const isSaving = useLabStore((state) => state.isSaving);
  const localSyncStatus = useLabStore((state) => state.localSyncStatus);
  const saveHistorySnapshot = useLabStore((state) => state.saveHistorySnapshot);
  const rawMarkdown = useLabStore((state) => state.rawMarkdown);
  const markdownDocTitle = useLabStore((state) => state.markdownDocTitle);
  const markdownCells = useLabStore((state) => state.markdownCells);
  const pastMarkdown = useLabStore((state) => state.pastMarkdown);
  const futureMarkdown = useLabStore((state) => state.futureMarkdown);
  const undoMarkdown = useLabStore((state) => state.undoMarkdown);
  const redoMarkdown = useLabStore((state) => state.redoMarkdown);
  const setRawMarkdownAndParse = useLabStore((state) => state.setRawMarkdownAndParse);
  const addMarkdownCell = useLabStore((state) => state.addMarkdownCell);
  const clearMarkdownDoc = useLabStore((state) => state.clearMarkdownDoc);

  const [viewMode, setViewMode] = useState<'split' | 'raw' | 'document'>('split');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Keyboard Undo / Redo for Markdown editor (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;

      const active = document.activeElement;
      const isRawTextarea = active === rawTextareaRef.current;
      const isFormField =
        active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;

      // Let inline cell textareas / modal inputs handle their own typing undo;
      // route Raw .md textarea & page-level Ctrl+Z / Ctrl+Y through our store Undo/Redo
      if (isFormField && !isRawTextarea) return;

      if (key === 'z' && !e.shiftKey) {
        if (pastMarkdown.length > 0) {
          e.preventDefault();
          undoMarkdown();
        }
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (futureMarkdown.length > 0) {
          e.preventDefault();
          redoMarkdown();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pastMarkdown.length, futureMarkdown.length, undoMarkdown, redoMarkdown]);

  const effectiveMetadata: LabMetadata = useMemo(
    () => ({
      ...metadata,
      title: metadata.title || markdownDocTitle || 'Markdown Document',
    }),
    [metadata, markdownDocTitle]
  );

  const pdfFileName = useMemo(() => {
    if (!metadata.includeFrontPage || (!metadata.courseCode && !metadata.labNumber)) {
      const slug = (markdownDocTitle || metadata.title || 'Markdown_Document')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60);
      return `${slug || 'Document'}.pdf`;
    }
    return getPdfFileName(effectiveMetadata);
  }, [effectiveMetadata, markdownDocTitle, metadata.courseCode, metadata.includeFrontPage, metadata.labNumber, metadata.title]);

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setRawMarkdownAndParse(text, {
          saveSnapshotBefore:
            rawMarkdown.trim() || markdownCells.length > 0
              ? `Before Paste (${markdownDocTitle || 'Markdown'})`
              : undefined,
        });
      }
    } catch (err) {
      console.warn('Clipboard read error:', err);
    }
  };

  const handleUploadMdFile = async (file: File) => {
    const text = await file.text();
    setRawMarkdownAndParse(text, {
      saveSnapshotBefore:
        rawMarkdown.trim() || markdownCells.length > 0
          ? `Before Open ${file.name}`
          : undefined,
    });
  };

  const hasContent = markdownCells.length > 0;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#dceeff] dark:bg-[#0f172a]">
      {/* Top Full-Screen Header */}
      <header className="bg-white dark:bg-[#1e293b] border-b border-black dark:border-white/20 px-4 sm:px-6 py-3 shrink-0 z-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                <span className="hidden md:inline-flex px-2.5 py-0.5 rounded-full border border-black dark:border-white/30 bg-[#e9ccff] text-black text-[10px] font-bold tracking-[0.032em] uppercase">
                  Markdown Document
                </span>
              </div>
              <p className="text-[11px] font-bold text-black/60 dark:text-white/60 uppercase tracking-[0.032em] mt-0.5">
                {markdownCells.length} Blocks • Click title to go Home
              </p>
            </div>
          </button>

          {/* Header Controls: Front Page, View Mode, History, Dark Mode, Download PDF */}
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Switcher */}
            <div className="flex items-center rounded-full border border-black dark:border-white/30 bg-[#f8fafc] dark:bg-[#0f172a] p-0.5">
              {(['split', 'raw', 'document'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer ${
                    viewMode === mode
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white'
                  }`}
                >
                  {mode === 'split' ? 'Split View' : mode === 'raw' ? 'Paste .md' : 'Document & Shots'}
                </button>
              ))}
            </div>

            {/* Front Page Toggle */}
            <button
              type="button"
              onClick={toggleFrontPage}
              className={`px-3 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-all cursor-pointer flex items-center gap-1.5 ${
                metadata.includeFrontPage
                  ? 'bg-[#55db9c] text-black'
                  : 'bg-[#e9e9e9] dark:bg-[#334155] text-black/70 dark:text-white/70'
              }`}
              title="Toggle Front Page in exported PDF"
            >
              <span>{metadata.includeFrontPage ? '✓' : '✕'}</span>
              <span>Front Page: {metadata.includeFrontPage ? 'ON' : 'OFF'}</span>
            </button>

            {/* Page Border Toggle */}
            <button
              type="button"
              onClick={toggleMdBorder}
              className={`px-3 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-all cursor-pointer flex items-center gap-1.5 ${
                includeMdBorder
                  ? 'bg-[#55db9c] text-black'
                  : 'bg-[#e9e9e9] dark:bg-[#334155] text-black/70 dark:text-white/70'
              }`}
              title="Toggle page border frame in exported Markdown PDF"
            >
              <span>{includeMdBorder ? '✓' : '✕'}</span>
              <span>Border: {includeMdBorder ? 'ON' : 'OFF'}</span>
            </button>

            {metadata.includeFrontPage && (
              <button
                type="button"
                onClick={onOpenCoverModal}
                className="px-3 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-black dark:text-white text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                title="Customize Front Page details"
              >
                ⚙ Cover
              </button>
            )}

            {/* Undo & Redo Controls */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={pastMarkdown.length === 0}
                onClick={undoMarkdown}
                className={`px-2.5 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-colors ${
                  pastMarkdown.length === 0
                    ? 'bg-[#e9e9e9] dark:bg-[#334155]/40 text-black/35 dark:text-white/35 border-black/30 cursor-not-allowed'
                    : 'bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-black dark:text-white cursor-pointer'
                }`}
                title="Undo last change (Ctrl+Z)"
              >
                ↶ Undo
              </button>
              <button
                type="button"
                disabled={futureMarkdown.length === 0}
                onClick={redoMarkdown}
                className={`px-2.5 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-colors ${
                  futureMarkdown.length === 0
                    ? 'bg-[#e9e9e9] dark:bg-[#334155]/40 text-black/35 dark:text-white/35 border-black/30 cursor-not-allowed'
                    : 'bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-black dark:text-white cursor-pointer'
                }`}
                title="Redo (Ctrl+Shift+Z / Ctrl+Y)"
              >
                ↷
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenHistoryModal}
              className={`px-3 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer flex items-center gap-1.5 ${
                isSaving || localSyncStatus === 'syncing'
                  ? 'bg-[#ffd731] text-black'
                  : 'bg-white dark:bg-[#334155] hover:bg-[#e9ccff] dark:hover:bg-[#475569] text-black dark:text-white'
              }`}
              title={
                lastSavedAt
                  ? `Auto-saved at ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — Click to open History`
                  : 'Open History & Auto-save Snapshots'
              }
            >
              <span>{isSaving || localSyncStatus === 'syncing' ? '●' : '🕘'}</span>
              <span className="hidden sm:inline">
                {isSaving || localSyncStatus === 'syncing' ? 'Saving...' : 'History'}
              </span>
              {historyEntries.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-black text-white dark:bg-[#ffd731] dark:text-black text-[10px] leading-none">
                  {historyEntries.length}
                </span>
              )}
            </button>

            {darkModeToggle}

            {/* Primary Download PDF */}
            <PDFDownloadLink
              document={
                <LabDocument
                  metadata={effectiveMetadata}
                  questions={[]}
                  docCells={markdownCells}
                  includeDocBorder={includeMdBorder}
                />
              }
              fileName={pdfFileName}
            >
              {({ loading }) => (
                <button
                  type="button"
                  onClick={() => {
                    saveHistorySnapshot(`Exported Markdown: ${effectiveMetadata.title}`).catch(console.error);
                  }}
                  disabled={loading || !hasContent}
                  className={`px-4 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-all flex items-center gap-1.5 ${
                    loading || !hasContent
                      ? 'bg-[#e9e9e9] dark:bg-[#334155]/40 text-black/40 dark:text-white/40 border-black/30 cursor-not-allowed'
                      : 'bg-black hover:bg-neutral-800 text-white cursor-pointer active:scale-95'
                  }`}
                >
                  <span>⬇</span>
                  <span>{loading ? 'Generating...' : 'Download PDF'}</span>
                </button>
              )}
            </PDFDownloadLink>
          </div>
        </div>
      </header>

      {/* Main Full-Screen Workspace Body */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Pane: Raw Markdown Paste & Edit */}
        {(viewMode === 'split' || viewMode === 'raw') && (
          <section
            className={`${
              viewMode === 'split'
                ? 'w-full lg:w-[44%] h-1/2 lg:h-full border-b lg:border-b-0 lg:border-r border-black dark:border-white/20'
                : 'w-full h-full'
            } flex flex-col bg-white dark:bg-[#0f172a] overflow-hidden`}
          >
            <div className="px-4 py-2.5 border-b border-black/15 dark:border-white/15 bg-[#f8fafc] dark:bg-[#1e293b] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-bold uppercase tracking-[0.032em] text-black dark:text-white">
                Raw Markdown (.md)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-black dark:text-white text-[11px] font-bold uppercase cursor-pointer"
                >
                  📋 Paste
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#dceeff] dark:hover:text-black text-black dark:text-white text-[11px] font-bold uppercase cursor-pointer"
                >
                  📂 Open .md
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".md,.markdown,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadMdFile(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    setRawMarkdownAndParse(SAMPLE_MARKDOWN.trim(), {
                      saveSnapshotBefore:
                        rawMarkdown.trim() || markdownCells.length > 0
                          ? `Before Load Sample (${markdownDocTitle || 'Markdown'})`
                          : undefined,
                    })
                  }
                  className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-[#e9ccff] dark:bg-[#581c87] text-black dark:text-white text-[11px] font-bold uppercase cursor-pointer"
                >
                  ★ Sample
                </button>
                {(rawMarkdown || hasContent) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          'Clear all Markdown text and screenshots? A backup snapshot will be saved in History and you can also press Undo.'
                        )
                      ) {
                        clearMarkdownDoc();
                      }
                    }}
                    className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#fb4903] hover:text-white text-black dark:text-white text-[11px] font-bold uppercase cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <textarea
              ref={rawTextareaRef}
              value={rawMarkdown}
              onChange={(e) => setRawMarkdownAndParse(e.target.value)}
              placeholder={`Paste your Markdown (.md) here...

# Document Title

## Section
Normal paragraphs, **bold**, *italic*, $math$, tables, and \`\`\`code blocks\`\`\` will appear on the right as editable document blocks.

Hover between any two blocks to click "+ Screenshot", "+ Text", or "+ Code"!`}
              className="flex-1 w-full p-5 font-mono text-xs sm:text-sm bg-white dark:bg-[#0f172a] text-black dark:text-white resize-none focus:outline-none leading-relaxed placeholder:text-black/35 dark:placeholder:text-white/35"
              spellCheck={false}
            />
          </section>
        )}

        {/* Right Pane: Editable Normal Document Blocks + Add Cell / Screenshot Between Lines */}
        {(viewMode === 'split' || viewMode === 'document') && (
          <section
            className={`${
              viewMode === 'split' ? 'w-full lg:w-[56%] h-1/2 lg:h-full' : 'w-full h-full'
            } overflow-y-auto p-4 sm:p-6 bg-[#dceeff] dark:bg-[#0f172a]`}
          >
            <div className="max-w-4xl mx-auto space-y-2 pb-16">
              {/* Optional Front Page Status Strip */}
              {metadata.includeFrontPage && (
                <div className="rounded-[18px] border border-black dark:border-white/25 bg-[#55db9c]/25 dark:bg-[#55db9c]/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-black dark:text-white">
                    ✓ Cover / Front Page will be included before Page 1 ({effectiveMetadata.title})
                  </span>
                  <button
                    type="button"
                    onClick={onOpenCoverModal}
                    className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white font-bold text-[11px] uppercase cursor-pointer hover:bg-[#ffd731] dark:hover:text-black"
                  >
                    Edit Front Page
                  </button>
                </div>
              )}

              {markdownCells.length === 0 ? (
                <div className="bg-white dark:bg-[#1e293b] rounded-[24px] border border-black dark:border-white/20 p-10 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-[#e9ccff] border border-black mx-auto flex items-center justify-center text-xl">
                    📝
                  </div>
                  <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight">
                    MARKDOWN TO DOCUMENT
                  </h2>
                  <p className="text-xs text-black/70 dark:text-white/70 max-w-md mx-auto leading-relaxed">
                    Paste your <code>.md</code> text on the left, open a <code>.md</code> file, or start adding editable text, code, and screenshot cells directly below.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => addMarkdownCell('text', 0)}
                      className="px-4 py-2 rounded-full border border-black bg-[#ffd731] hover:bg-[#f0c818] text-black text-xs font-bold uppercase cursor-pointer"
                    >
                      ＋ Add Text Block
                    </button>
                    <button
                      type="button"
                      onClick={() => addMarkdownCell('screenshot', 0)}
                      className="px-4 py-2 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] text-black dark:text-white text-xs font-bold uppercase cursor-pointer"
                    >
                      ＋ Add Screenshot
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`bg-white dark:bg-[#1e293b] rounded-[20px] p-4 sm:p-5 space-y-0.5 ${
                    includeMdBorder
                      ? 'border-2 border-black dark:border-white/60'
                      : 'border border-black/20 dark:border-white/20'
                  }`}
                >
                  <CellInserter index={0} />
                  {markdownCells.map((cell, idx) => (
                    <React.Fragment key={cell.id}>
                      <DocCellCard cell={cell} index={idx} total={markdownCells.length} />
                      <CellInserter index={idx + 1} />
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default MarkdownDocumentPage;
