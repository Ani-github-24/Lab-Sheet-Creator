import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { useLabStore } from '../store';
import { getPdfFileName } from '../utils/pdfFileName';
import { MergeLayoutMode, mergeFrontPageWithPdf } from '../utils/pdfMerger';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface MergePdfPageProps {
  onOpenCoverModal: () => void;
  onOpenHistoryModal: () => void;
  darkModeToggle: React.ReactNode;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const MergePdfPage: React.FC<MergePdfPageProps> = ({
  onOpenCoverModal,
  onOpenHistoryModal,
  darkModeToggle,
}) => {
  const metadata = useLabStore((state) => state.metadata);
  const toggleFrontPage = useLabStore((state) => state.toggleFrontPage);
  const goHome = useLabStore((state) => state.goHome);
  const colabPdfFile = useLabStore((state) => state.colabPdfFile);
  const setColabPdfFile = useLabStore((state) => state.setColabPdfFile);
  const historyEntries = useLabStore((state) => state.historyEntries);
  const isSaving = useLabStore((state) => state.isSaving);
  const localSyncStatus = useLabStore((state) => state.localSyncStatus);

  const [layoutMode, setLayoutMode] = useState<MergeLayoutMode>('fit-a4');
  const [drawBorderOnAllPages, setDrawBorderOnAllPages] = useState<boolean>(true);
  const [colabBytes, setColabBytes] = useState<Uint8Array | null>(null);

  const [isMerging, setIsMerging] = useState<boolean>(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [mergedUrl, setMergedUrl] = useState<string | null>(null);
  const [mergedStats, setMergedStats] = useState<{
    totalPages: number;
    frontPageCount: number;
    colabPageCount: number;
  } | null>(null);
  const [previewNumPages, setPreviewNumPages] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [downloadSuccess, setDownloadSuccess] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [previewWidth, setPreviewWidth] = useState<number>(560);

  // Track preview container width for responsive PDF page rendering
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.max(280, Math.min(720, el.clientWidth - 48));
      setPreviewWidth(next);
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Read uploaded File bytes whenever colabPdfFile changes
  useEffect(() => {
    let cancelled = false;
    if (!colabPdfFile) {
      setColabBytes(null);
      setMergedStats(null);
      setMergeError(null);
      setPreviewNumPages(0);
      setMergedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    colabPdfFile
      .arrayBuffer()
      .then((buf) => {
        if (!cancelled) {
          setColabBytes(new Uint8Array(buf));
          setMergeError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to read PDF file:', err);
          setMergeError('Could not read the selected PDF file.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [colabPdfFile]);

  // Regenerate merged PDF whenever inputs or metadata change
  useEffect(() => {
    if (!colabBytes) return;

    let cancelled = false;
    setIsMerging(true);
    setMergeError(null);

    const timer = setTimeout(async () => {
      try {
        const result = await mergeFrontPageWithPdf({
          metadata,
          colabPdfBytes: colabBytes,
          includeFrontPage: metadata.includeFrontPage,
          layoutMode,
          drawBorderOnAllPages,
        });

        if (cancelled) return;

        const copy = new Uint8Array(result.bytes.byteLength);
        copy.set(result.bytes);
        const blob = new Blob([copy.buffer], { type: 'application/pdf' });
        const nextUrl = URL.createObjectURL(blob);

        setMergedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setMergedStats({
          totalPages: result.totalPages,
          frontPageCount: result.frontPageCount,
          colabPageCount: result.colabPageCount,
        });
      } catch (err) {
        if (cancelled) return;
        console.error('PDF merge error:', err);
        const msg =
          err instanceof Error && /encrypt/i.test(err.message)
            ? 'This PDF is encrypted/password-protected and cannot be merged directly.'
            : 'Failed to merge this PDF. Please verify it is a valid PDF file.';
        setMergeError(msg);
      } finally {
        if (!cancelled) setIsMerging(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [colabBytes, metadata, layoutMode, drawBorderOnAllPages]);

  // Revoke object URL on unmount
  useEffect(() => {
    return () => {
      if (mergedUrl) URL.revokeObjectURL(mergedUrl);
    };
  }, [mergedUrl]);

  const pdfFileName = useMemo(() => {
    if (!metadata.courseCode && !metadata.labNumber && colabPdfFile) {
      const base = colabPdfFile.name.replace(/\.pdf$/i, '');
      return `${base}_with_FrontPage.pdf`;
    }
    return getPdfFileName(metadata);
  }, [metadata, colabPdfFile]);

  const handleSelectedFile = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setMergeError('Please select a valid .pdf file (printed from Google Colab or another source).');
      return;
    }
    setDownloadSuccess(false);
    setColabPdfFile(file);
  };

  const handleDownloadMerged = () => {
    if (!mergedUrl) return;
    const a = document.createElement('a');
    a.href = mergedUrl;
    a.download = pdfFileName;
    a.click();
    setDownloadSuccess(true);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#dceeff] dark:bg-[#0f172a]">
      {/* Top Header */}
      <header className="bg-white dark:bg-[#1e293b] border-b border-black dark:border-white/20 px-4 sm:px-6 py-3 shrink-0 z-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                <span className="hidden md:inline-flex px-2.5 py-0.5 rounded-full border border-black dark:border-white/30 bg-[#55db9c] text-black text-[10px] font-bold tracking-[0.032em] uppercase">
                  Colab PDF Merger
                </span>
              </div>
              <p className="text-[11px] font-bold text-black/60 dark:text-white/60 uppercase tracking-[0.032em] mt-0.5">
                {mergedStats
                  ? `${mergedStats.frontPageCount} Front + ${mergedStats.colabPageCount} Colab = ${mergedStats.totalPages} Pages • Click title to go Home`
                  : 'Merge Printed Colab PDF with University Front Page • Click title to go Home'}
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* Front Page Toggle */}
            <button
              type="button"
              onClick={toggleFrontPage}
              className={`px-3 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-all cursor-pointer flex items-center gap-1.5 ${
                metadata.includeFrontPage
                  ? 'bg-[#55db9c] text-black'
                  : 'bg-[#e9e9e9] dark:bg-[#334155] text-black/70 dark:text-white/70'
              }`}
              title="Toggle Front Page before your Colab PDF"
            >
              <span>{metadata.includeFrontPage ? '✓' : '✕'}</span>
              <span>Front Page: {metadata.includeFrontPage ? 'ON' : 'OFF'}</span>
            </button>

            {/* All-Page Border Toggle */}
            <button
              type="button"
              onClick={() => setDrawBorderOnAllPages((v) => !v)}
              className={`px-3 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-all cursor-pointer flex items-center gap-1.5 ${
                drawBorderOnAllPages
                  ? 'bg-[#55db9c] text-black'
                  : 'bg-[#e9e9e9] dark:bg-[#334155] text-black/70 dark:text-white/70'
              }`}
              title="Draw matching black page border on all pages of the merged PDF"
            >
              <span>{drawBorderOnAllPages ? '✓' : '✕'}</span>
              <span>Border All Pages: {drawBorderOnAllPages ? 'ON' : 'OFF'}</span>
            </button>

            {metadata.includeFrontPage && (
              <button
                type="button"
                onClick={onOpenCoverModal}
                className="px-3 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-black dark:text-white text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer"
                title="Edit Front Page details"
              >
                ⚙ Cover
              </button>
            )}

            <button
              type="button"
              onClick={onOpenHistoryModal}
              className={`px-3 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer flex items-center gap-1.5 ${
                isSaving || localSyncStatus === 'syncing'
                  ? 'bg-[#ffd731] text-black'
                  : 'bg-white dark:bg-[#334155] hover:bg-[#e9ccff] dark:hover:bg-[#475569] text-black dark:text-white'
              }`}
              title="Open History & Local Folder Backup"
            >
              <span>🕘</span>
              <span className="hidden sm:inline">History</span>
              {historyEntries.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-black text-white dark:bg-[#ffd731] dark:text-black text-[10px] leading-none">
                  {historyEntries.length}
                </span>
              )}
            </button>

            {darkModeToggle}

            <button
              type="button"
              onClick={handleDownloadMerged}
              disabled={!mergedUrl || isMerging}
              className={`px-4 py-1.5 rounded-full border border-black dark:border-white/30 text-xs font-bold uppercase tracking-[0.032em] transition-all flex items-center gap-1.5 ${
                !mergedUrl || isMerging
                  ? 'bg-[#e9e9e9] dark:bg-[#334155]/40 text-black/40 dark:text-white/40 border-black/30 cursor-not-allowed'
                  : 'bg-black hover:bg-neutral-800 text-white cursor-pointer active:scale-95'
              }`}
            >
              <span>⬇</span>
              <span>{isMerging ? 'Merging...' : 'Download Merged PDF'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Controls & Upload Pane */}
        <section className="w-full lg:w-[42%] overflow-y-auto p-4 sm:p-6 border-b lg:border-b-0 lg:border-r border-black dark:border-white/20 bg-white/60 dark:bg-[#0f172a]">
          <div className="max-w-xl mx-auto space-y-4">
            {/* Step 1: Upload Colab PDF */}
            <div className="bg-white dark:bg-[#1e293b] rounded-[24px] border border-black dark:border-white/20 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#ffd731] border border-black text-black font-bold text-xs flex items-center justify-center">
                    1
                  </span>
                  <h2 className="font-display font-extrabold text-lg uppercase tracking-tight text-black dark:text-white">
                    Upload Printed Colab PDF
                  </h2>
                </div>
                {colabPdfFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setColabPdfFile(null);
                      setDownloadSuccess(false);
                    }}
                    className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#fb4903] hover:text-white text-[10px] font-bold uppercase cursor-pointer transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  handleSelectedFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              {!colabPdfFile ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleSelectedFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`border-2 border-dashed rounded-[20px] p-7 text-center cursor-pointer transition-all space-y-2 ${
                    isDragging
                      ? 'border-black bg-[#ffd731]/30 dark:bg-[#ffd731]/20'
                      : 'border-black/50 dark:border-white/30 bg-[#f8fafc] dark:bg-[#0f172a] hover:bg-[#fff9d9] dark:hover:bg-[#334155]'
                  }`}
                >
                  <div className="w-12 h-12 rounded-full bg-[#4da2ff] border border-black text-white mx-auto flex items-center justify-center text-xl">
                    📄
                  </div>
                  <p className="text-xs font-bold uppercase tracking-[0.032em] text-black dark:text-white">
                    Click or Drag & Drop Your Colab PDF Here
                  </p>
                  <p className="text-[11px] text-black/65 dark:text-white/65 leading-relaxed max-w-xs mx-auto">
                    Tip: In Google Colab, use <strong>File → Print → Save as PDF</strong>, then upload that file here.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-[18px] border border-black dark:border-white/25 bg-[#dceeff] dark:bg-[#0f172a] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-black dark:text-white truncate">
                      📄 {colabPdfFile.name}
                    </p>
                    <p className="text-[11px] font-bold uppercase tracking-[0.032em] text-black/65 dark:text-white/65 mt-0.5">
                      {formatFileSize(colabPdfFile.size)}
                      {mergedStats ? ` • ${mergedStats.colabPageCount} Pages` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-black dark:text-white text-[11px] font-bold uppercase shrink-0 cursor-pointer"
                  >
                    Replace PDF
                  </button>
                </div>
              )}
            </div>

            {/* Step 2: Front Page & Border Settings */}
            <div className="bg-white dark:bg-[#1e293b] rounded-[24px] border border-black dark:border-white/20 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#55db9c] border border-black text-black font-bold text-xs flex items-center justify-center">
                    2
                  </span>
                  <h2 className="font-display font-extrabold text-lg uppercase tracking-tight text-black dark:text-white">
                    Front Page & Border Options
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onOpenCoverModal}
                  className="px-3 py-1 rounded-full border border-black dark:border-white/30 bg-white dark:bg-[#334155] hover:bg-[#ffd731] dark:hover:text-black text-black dark:text-white text-[11px] font-bold uppercase cursor-pointer"
                >
                  ⚙ Edit Cover Details
                </button>
              </div>

              {/* Cover Summary */}
              <div className="p-3.5 rounded-[16px] border border-black/20 dark:border-white/20 bg-[#f8fafc] dark:bg-[#0f172a] text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase tracking-[0.032em] text-black/60 dark:text-white/60 text-[10px]">
                    Cover Page Status
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full border border-black text-[10px] font-bold uppercase ${
                      metadata.includeFrontPage ? 'bg-[#55db9c] text-black' : 'bg-[#e9e9e9] text-black/70'
                    }`}
                  >
                    {metadata.includeFrontPage ? 'Included as Page 1' : 'Skipped'}
                  </span>
                </div>
                <p className="font-bold text-black dark:text-white truncate">
                  {metadata.title || 'Untitled Lab'}
                  {metadata.labNumber ? ` • Lab ${metadata.labNumber}` : ''}
                </p>
                <p className="text-[11px] text-black/70 dark:text-white/70 truncate">
                  {metadata.courseCode || 'No Course Code'} • {metadata.studentName || 'Student Name Not Set'}
                </p>
              </div>

              {/* Layout Mode Selector */}
              <div className="space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-black dark:text-white">
                  Colab Page Fitting & Border Mode
                </span>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setLayoutMode('fit-a4')}
                    className={`p-3 rounded-[16px] border border-black dark:border-white/30 text-left transition-all cursor-pointer ${
                      layoutMode === 'fit-a4'
                        ? 'bg-[#ffd731] text-black ring-2 ring-black dark:ring-white'
                        : 'bg-white dark:bg-[#0f172a] text-black dark:text-white hover:bg-[#fff9d9] dark:hover:bg-[#334155]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-[0.032em]">
                        Fit to A4 Inside Border (Recommended)
                      </span>
                      {layoutMode === 'fit-a4' && (
                        <span className="text-[10px] font-black uppercase">✓ Active</span>
                      )}
                    </div>
                    <p className="text-[11px] opacity-80 mt-0.5 leading-snug">
                      Matches Front Page A4 size and keeps Colab content safely inside the 18pt border so nothing gets cut across.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLayoutMode('original-overlay')}
                    className={`p-3 rounded-[16px] border border-black dark:border-white/30 text-left transition-all cursor-pointer ${
                      layoutMode === 'original-overlay'
                        ? 'bg-[#ffd731] text-black ring-2 ring-black dark:ring-white'
                        : 'bg-white dark:bg-[#0f172a] text-black dark:text-white hover:bg-[#fff9d9] dark:hover:bg-[#334155]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-[0.032em]">
                        Keep Original Page Size & Overlay Border
                      </span>
                      {layoutMode === 'original-overlay' && (
                        <span className="text-[10px] font-black uppercase">✓ Active</span>
                      )}
                    </div>
                    <p className="text-[11px] opacity-80 mt-0.5 leading-snug">
                      Preserves exact Colab page dimensions and draws the matching 18pt black border directly over each page.
                    </p>
                  </button>
                </div>
              </div>

              {/* Border Guarantee Checkbox */}
              <label className="flex items-center justify-between gap-3 p-3 rounded-[16px] border border-black dark:border-white/25 bg-[#f8fafc] dark:bg-[#0f172a] cursor-pointer">
                <div>
                  <span className="block text-xs font-bold uppercase tracking-[0.032em] text-black dark:text-white">
                    Draw Border on All Merged Pages
                  </span>
                  <span className="block text-[11px] text-black/65 dark:text-white/65">
                    Draws the 1.5pt solid black frame across the front page and every Colab page.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={drawBorderOnAllPages}
                  onChange={(e) => setDrawBorderOnAllPages(e.target.checked)}
                  className="w-4 h-4 accent-black cursor-pointer shrink-0"
                />
              </label>
            </div>

            {/* Step 3: Output Summary & Download */}
            <div className="bg-white dark:bg-[#1e293b] rounded-[24px] border border-black dark:border-white/20 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-[0.032em] text-black/70 dark:text-white/70">
                  Output File:
                </span>
                <code className="font-mono bg-[#f8fafc] dark:bg-[#0f172a] px-2.5 py-1 rounded-full border border-black/30 dark:border-white/30 font-bold text-black dark:text-white truncate max-w-[260px]">
                  {pdfFileName}
                </code>
              </div>

              {mergeError && (
                <div className="p-3 rounded-[14px] border border-black bg-[#fb4903] text-white text-xs font-bold">
                  ✕ {mergeError}
                </div>
              )}

              {downloadSuccess && (
                <div className="p-3 rounded-[14px] border border-black bg-[#55db9c] text-black text-xs font-bold">
                  ✓ Merged PDF downloaded with borders on all {mergedStats?.totalPages ?? ''} pages!
                </div>
              )}

              <button
                type="button"
                onClick={handleDownloadMerged}
                disabled={!mergedUrl || isMerging}
                className={`w-full py-3.5 px-6 rounded-full font-bold tracking-[0.032em] uppercase border border-black dark:border-white/30 transition-all text-xs flex items-center justify-center gap-2 ${
                  !mergedUrl || isMerging
                    ? 'bg-[#e9e9e9] dark:bg-[#334155]/40 text-black/40 dark:text-white/40 border-black/30 cursor-not-allowed'
                    : 'bg-black hover:bg-neutral-800 text-white cursor-pointer active:scale-[0.99]'
                }`}
              >
                <span>⬇</span>
                <span>
                  {isMerging
                    ? 'Merging Front Page & Adding Borders...'
                    : mergedStats
                      ? `Download Merged PDF (${mergedStats.totalPages} Pages)`
                      : 'Upload a Colab PDF to Merge'}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Right Live Preview Pane */}
        <section
          ref={previewContainerRef}
          className="w-full lg:w-[58%] flex-1 overflow-y-auto p-4 sm:p-6 bg-[#dceeff] dark:bg-[#0f172a]/80"
        >
          {!colabPdfFile ? (
            <div className="h-full flex items-center justify-center">
              <div className="bg-white dark:bg-[#1e293b] rounded-[28px] border border-black dark:border-white/20 p-10 text-center max-w-md space-y-3">
                <div className="w-14 h-14 rounded-full bg-[#e9ccff] border border-black mx-auto flex items-center justify-center text-2xl">
                  📎
                </div>
                <h3 className="font-display font-extrabold text-2xl uppercase tracking-tight text-black dark:text-white">
                  LIVE MERGE PREVIEW
                </h3>
                <p className="text-xs text-black/70 dark:text-white/70 leading-relaxed">
                  Upload your printed Google Colab PDF on the left to preview Page 1 (Front Page) + your Colab pages, all framed with the matching lab border.
                </p>
              </div>
            </div>
          ) : isMerging && !mergedUrl ? (
            <div className="h-full flex items-center justify-center">
              <div className="font-display font-extrabold text-2xl uppercase tracking-tight text-black dark:text-white">
                GENERATING MERGED PDF PREVIEW...
              </div>
            </div>
          ) : mergedUrl ? (
            <div className="flex flex-col items-center space-y-5 pb-12">
              <div className="w-full max-w-[720px] flex items-center justify-between px-2 text-xs font-bold uppercase tracking-[0.032em] text-black/75 dark:text-white/75">
                <span>
                  Preview ({previewNumPages || mergedStats?.totalPages || 0} Pages)
                </span>
                <span>{isMerging ? '● Updating preview...' : '✓ Ready to Download'}</span>
              </div>

              <Document
                file={mergedUrl}
                onLoadSuccess={({ numPages }) => setPreviewNumPages(numPages)}
                loading={
                  <div className="py-12 font-display font-extrabold text-xl uppercase text-black dark:text-white">
                    RENDERING PAGES...
                  </div>
                }
                className="flex flex-col items-center gap-5"
              >
                {Array.from(new Array(previewNumPages), (_, index) => (
                  <div key={`merged_page_${index + 1}`} className="flex flex-col items-center gap-1.5">
                    <div className="rounded-[12px] border border-black dark:border-white/25 overflow-hidden bg-white shadow-sm">
                      <Page
                        pageNumber={index + 1}
                        renderTextLayer={false}
                        renderAnnotationLayer={false}
                        width={previewWidth}
                      />
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.032em] text-black/65 dark:text-white/65">
                      Page {index + 1}
                      {metadata.includeFrontPage && index === 0 ? ' • University Front Page' : ' • Colab Page'}
                    </span>
                  </div>
                ))}
              </Document>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
};

export default MergePdfPage;
