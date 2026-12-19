import { create } from 'zustand';
import {
  db,
  DBQuestion,
  DBCoursePreset,
  DBHistoryEntry,
  DBMarkdownDocCell,
  DBMarkdownDocState,
} from './db';
import {
  ACTIVE_MARKDOWN_SETTING_KEY,
  DirectoryHandleWithPerms,
  LabVaultData,
  LOCAL_FOLDER_SETTING_KEY,
  downloadVaultJson,
  isFileSystemAccessSupported,
  parseVaultJsonFile,
  pickSyncFolder,
  readVaultFromFolder,
  restoreVaultToDB,
  serializeVaultFromDB,
  verifyFolderPermission,
  writeVaultToFolder,
} from './utils/localFolderSync';
import { parseMarkdownToDocCells, serializeCellsToMarkdown } from './utils/markdownParser';
import { stripInlineMarkdown } from './utils/markdownFormatter';

export interface LabMetadata {
  labNumber: string;
  campus: string;
  assignmentType: string;
  title: string;
  courseCode: string;
  courseTitle: string;
  semester: string;
  academicYear: string;
  batch: string;
  studentName: string;
  rollNumber: string;
  dateOfSubmission: string;
  coordinatorName: string;
  logoUrl: string | null;
  fontFamily: 'Helvetica' | 'Times-Roman' | 'Courier';
  includeFrontPage: boolean;
}

export interface LabQuestion {
  id: string;
  prefix: string;
  questionText: string;
  screenshotUrl: string | null;
  imageBlob?: Blob | null;
  codeSnippet?: string;
  type?: 'question' | 'subheading';
}

export interface MarkdownDocCell {
  id: string;
  kind: 'text' | 'code' | 'screenshot';
  content: string;
  language?: string;
  screenshotUrl?: string | null;
  imageBlob?: Blob | null;
}

export interface MarkdownUndoSnapshot {
  rawMarkdown: string;
  markdownDocTitle: string;
  markdownCells: MarkdownDocCell[];
}

export type ActivePage = 'home' | 'markdown' | 'workspace' | 'merge';

export interface CoursePreset {
  id: string;
  title: string;
  code: string;
  faculty: string;
}

export interface HistoryEntrySummary {
  id: string;
  label: string;
  kind: 'autosave' | 'snapshot';
  createdAt: number;
  updatedAt: number;
  labNumber: string;
  courseCode: string;
  studentName: string;
  title: string;
  questionCount: number;
  includeFrontPage: boolean;
  docMode?: 'lab' | 'markdown';
  markdownCellCount?: number;
}

export type LocalSyncStatus =
  | 'unsupported'
  | 'disconnected'
  | 'needs-permission'
  | 'syncing'
  | 'synced'
  | 'error';

export interface PendingFolderConflict {
  folderName: string;
  vault: LabVaultData;
}

export interface LabState {
  metadata: LabMetadata;
  questions: LabQuestion[];
  pastQuestions: LabQuestion[][];
  futureQuestions: LabQuestion[][];
  undo: () => void;
  redo: () => void;
  isInitialized: boolean;
  activePage: ActivePage;
  completeSetup: () => void;
  goHome: () => void;
  openMarkdownPage: () => void;
  openMergePage: () => void;
  rawMarkdown: string;
  markdownDocTitle: string;
  markdownCells: MarkdownDocCell[];
  pastMarkdown: MarkdownUndoSnapshot[];
  futureMarkdown: MarkdownUndoSnapshot[];
  undoMarkdown: () => void;
  redoMarkdown: () => void;
  setRawMarkdownAndParse: (md: string, options?: { saveSnapshotBefore?: string }) => void;
  addMarkdownCell: (kind: 'text' | 'code' | 'screenshot', atIndex: number) => void;
  updateMarkdownCell: (id: string, patch: Partial<MarkdownDocCell>) => void;
  attachCellScreenshot: (id: string, file: Blob) => void;
  removeCellScreenshot: (id: string) => void;
  deleteMarkdownCell: (id: string) => void;
  moveMarkdownCell: (id: string, direction: 'up' | 'down') => void;
  clearMarkdownDoc: () => void;
  initializeStore: () => Promise<void>;
  updateMetadata: (fields: Partial<LabMetadata>) => void;
  addQuestion: (text: string, prefix?: string) => void;
  removeQuestion: (id: string) => void;
  editQuestionText: (id: string, newText: string) => void;
  editQuestionPrefix: (id: string, newPrefix: string) => void;
  attachScreenshot: (id: string, file: Blob) => void;
  removeScreenshot: (id: string) => void;
  updateCodeSnippet: (id: string, code: string) => void;
  pdfFile: File | null;
  setPdfFile: (file: File | null) => void;
  colabPdfFile: File | null;
  setColabPdfFile: (file: File | null) => void;
  resetWorkspace: () => void;
  updateLogo: (file: Blob) => void;
  resetLogo: () => void;
  addBlankQuestion: (atIndex?: number) => void;
  addSubheading: (atIndex?: number) => void;
  setQuestions: (questions: LabQuestion[]) => void;
  customCoursePresets: CoursePreset[];
  saveCoursePreset: (preset: { title: string; code: string; faculty: string }) => string | null;
  deleteCoursePreset: (id: string) => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  toggleFrontPage: () => void;
  includeMdBorder: boolean;
  toggleMdBorder: () => void;
  showPdfViewer: boolean;
  setShowPdfViewer: (show: boolean) => void;
  togglePdfViewer: () => void;
  // History & Auto-save
  historyEntries: HistoryEntrySummary[];
  lastSavedAt: number | null;
  isSaving: boolean;
  saveHistorySnapshot: (label?: string) => Promise<void>;
  restoreHistoryEntry: (id: string) => Promise<void>;
  deleteHistoryEntry: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  // Local Folder Sync & Portable Vault Backup
  localSyncStatus: LocalSyncStatus;
  localFolderName: string | null;
  lastFolderSyncAt: number | null;
  localSyncError: string | null;
  pendingFolderConflict: PendingFolderConflict | null;
  connectLocalFolder: () => Promise<'synced' | 'restored' | 'conflict' | 'cancelled' | 'error'>;
  reconnectLocalFolder: () => Promise<boolean>;
  disconnectLocalFolder: () => Promise<void>;
  syncNowToFolder: () => Promise<void>;
  resolveFolderConflict: (choice: 'load-from-folder' | 'overwrite-folder' | 'cancel') => Promise<void>;
  exportVaultBackup: () => Promise<void>;
  importVaultBackup: (file: File) => Promise<void>;
}

const AUTOSAVE_ENTRY_ID = 'autosave-current';
const AUTOSAVE_MARKDOWN_ID = 'autosave-markdown';
const ACTIVE_PAGE_SESSION_KEY = 'labsheet-active-page';
const MAX_SNAPSHOTS = 30;
const MAX_QUESTION_UNDO = 60;
const MAX_MARKDOWN_UNDO = 60;
const FOLDER_SYNC_DEBOUNCE_MS = 2500;

let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
let markdownAutoSaveTimer: ReturnType<typeof setTimeout> | null = null;
let folderSyncTimer: ReturnType<typeof setTimeout> | null = null;
let lastMarkdownUndoAt = 0;
let activeFolderHandle: DirectoryHandleWithPerms | null = null;
let pendingConflictHandle: DirectoryHandleWithPerms | null = null;

function revokeUnusedUrls(candidateUrls: (string | null | undefined)[], retainedUrls: Set<string>) {
  for (const url of candidateUrls) {
    if (url && url.startsWith('blob:') && !retainedUrls.has(url)) {
      URL.revokeObjectURL(url);
    }
  }
}

function collectQuestionUrls(
  questions: LabQuestion[],
  past: LabQuestion[][],
  future: LabQuestion[][]
): Set<string> {
  const urls = new Set<string>();
  const addList = (list: LabQuestion[]) => {
    for (const q of list) {
      if (q.screenshotUrl?.startsWith('blob:')) urls.add(q.screenshotUrl);
    }
  };
  addList(questions);
  past.forEach(addList);
  future.forEach(addList);
  return urls;
}

function collectMarkdownUrls(
  cells: MarkdownDocCell[],
  past: MarkdownUndoSnapshot[],
  future: MarkdownUndoSnapshot[]
): Set<string> {
  const urls = new Set<string>();
  const addCells = (list: MarkdownDocCell[]) => {
    for (const c of list) {
      if (c.screenshotUrl?.startsWith('blob:')) urls.add(c.screenshotUrl);
    }
  };
  addCells(cells);
  past.forEach((s) => addCells(s.markdownCells));
  future.forEach((s) => addCells(s.markdownCells));
  return urls;
}

function pushQuestionUndo(
  state: LabState
): { pastQuestions: LabQuestion[][]; futureQuestions: LabQuestion[][] } {
  const nextPast = [...state.pastQuestions, state.questions];
  if (nextPast.length > MAX_QUESTION_UNDO) {
    const dropped = nextPast.shift();
    if (dropped) {
      const retained = collectQuestionUrls(state.questions, nextPast, []);
      revokeUnusedUrls(dropped.map((q) => q.screenshotUrl), retained);
    }
  }
  return { pastQuestions: nextPast, futureQuestions: [] };
}

function cloneMarkdownCells(cells: MarkdownDocCell[]): MarkdownDocCell[] {
  return cells.map((c) => ({ ...c }));
}

function makeMarkdownSnapshot(state: {
  rawMarkdown: string;
  markdownDocTitle: string;
  markdownCells: MarkdownDocCell[];
}): MarkdownUndoSnapshot {
  return {
    rawMarkdown: state.rawMarkdown,
    markdownDocTitle: state.markdownDocTitle,
    markdownCells: cloneMarkdownCells(state.markdownCells),
  };
}

function recordMarkdownUndo(
  state: LabState,
  forceNew = true
): { pastMarkdown: MarkdownUndoSnapshot[]; futureMarkdown: MarkdownUndoSnapshot[] } {
  const now = Date.now();
  if (!forceNew && now - lastMarkdownUndoAt < 900 && state.pastMarkdown.length > 0) {
    return { pastMarkdown: state.pastMarkdown, futureMarkdown: [] };
  }
  lastMarkdownUndoAt = now;
  const nextPast = [...state.pastMarkdown, makeMarkdownSnapshot(state)];
  if (nextPast.length > MAX_MARKDOWN_UNDO) {
    const dropped = nextPast.shift();
    if (dropped) {
      const retained = collectMarkdownUrls(state.markdownCells, nextPast, []);
      revokeUnusedUrls(dropped.markdownCells.map((c) => c.screenshotUrl), retained);
    }
  }
  return { pastMarkdown: nextPast, futureMarkdown: [] };
}

function deriveDocTitleFromCells(cells: MarkdownDocCell[], fallback = ''): string {
  for (const c of cells) {
    if (c.kind === 'text') {
      const h1 = c.content.match(/^#\s+([^\r\n]+)/);
      if (h1) return stripInlineMarkdown(h1[1].trim(), 'html');
    }
  }
  return fallback;
}

function cellsToDbCells(cells: MarkdownDocCell[]): DBMarkdownDocCell[] {
  return cells.map((c, idx) => ({
    id: c.id,
    order: idx + 1,
    kind: c.kind,
    content: c.content,
    language: c.language,
    imageBlob: c.imageBlob ?? null,
  }));
}

function dbCellsToCells(dbCells: DBMarkdownDocCell[]): MarkdownDocCell[] {
  return dbCells.map((c) => ({
    id: c.id,
    kind: c.kind,
    content: c.content,
    language: c.language,
    imageBlob: c.imageBlob ?? null,
    screenshotUrl: c.imageBlob ? URL.createObjectURL(c.imageBlob) : null,
  }));
}

async function persistMetadataToDB(newMetadata: LabMetadata) {
  await db.transaction('rw', db.metadata, async () => {
    const existing = await db.metadata.get(1);
    const metaCopy = { ...newMetadata };
    delete (metaCopy as Partial<LabMetadata>).logoUrl;
    await db.metadata.put({
      ...metaCopy,
      logoUrl: null,
      id: 1,
      logoBlob: existing?.logoBlob ?? null,
    });
  });
}

async function persistMarkdownDocToDB() {
  const state = useLabStore.getState();
  const payload: DBMarkdownDocState = {
    rawMarkdown: state.rawMarkdown,
    markdownDocTitle: state.markdownDocTitle,
    cells: cellsToDbCells(state.markdownCells),
    updatedAt: Date.now(),
  };
  await db.settings.put({
    key: ACTIVE_MARKDOWN_SETTING_KEY,
    value: payload,
  });
}

async function syncVaultToActiveFolder() {
  if (folderSyncTimer) {
    clearTimeout(folderSyncTimer);
    folderSyncTimer = null;
  }
  if (!activeFolderHandle) return;
  try {
    const perm = await verifyFolderPermission(activeFolderHandle, false);
    if (perm !== 'granted') {
      useLabStore.setState({ localSyncStatus: 'needs-permission' });
      return;
    }

    useLabStore.setState({ localSyncStatus: 'syncing', localSyncError: null });
    const vault = await serializeVaultFromDB(useLabStore.getState().metadata);
    await writeVaultToFolder(activeFolderHandle, vault);
    useLabStore.setState({
      localSyncStatus: 'synced',
      lastFolderSyncAt: Date.now(),
      localSyncError: null,
    });
  } catch (err) {
    console.error('Local folder auto-sync failed:', err);
    useLabStore.setState({
      localSyncStatus: 'error',
      localSyncError: err instanceof Error ? err.message : 'Failed to write to local folder',
    });
  }
}

function scheduleFolderSync() {
  if (!activeFolderHandle) return;
  if (folderSyncTimer) clearTimeout(folderSyncTimer);
  folderSyncTimer = setTimeout(() => {
    syncVaultToActiveFolder();
  }, FOLDER_SYNC_DEBOUNCE_MS);
}

function scheduleMarkdownAutoSave() {
  useLabStore.setState({ isSaving: true });
  if (markdownAutoSaveTimer) clearTimeout(markdownAutoSaveTimer);
  markdownAutoSaveTimer = setTimeout(async () => {
    try {
      await persistMarkdownDocToDB();
      const s = useLabStore.getState();
      if (s.rawMarkdown.trim() || s.markdownCells.length > 0) {
        await persistHistoryRecord('autosave', undefined, 'markdown', { immediateFolderSync: false });
      } else {
        useLabStore.setState({ lastSavedAt: Date.now(), isSaving: false });
        scheduleFolderSync();
      }
    } catch (err) {
      console.error('Markdown auto-save failed:', err);
      useLabStore.setState({ isSaving: false });
    }
  }, 500);
}

async function reloadStoreStateFromDB(openWorkspace = false) {
  const prevState = useLabStore.getState();
  if (prevState.metadata.logoUrl) {
    URL.revokeObjectURL(prevState.metadata.logoUrl);
  }
  const allPrevQuestionUrls = collectQuestionUrls(
    prevState.questions,
    prevState.pastQuestions,
    prevState.futureQuestions
  );
  revokeUnusedUrls(Array.from(allPrevQuestionUrls), new Set());

  const allPrevMarkdownUrls = collectMarkdownUrls(
    prevState.markdownCells,
    prevState.pastMarkdown,
    prevState.futureMarkdown
  );
  revokeUnusedUrls(Array.from(allPrevMarkdownUrls), new Set());

  const [dbMetadata, dbQuestions, dbPresets, dbHistory, dbMdSetting] = await Promise.all([
    db.metadata.get(1),
    db.questions.orderBy('order').toArray(),
    db.coursePresets.toArray(),
    db.history.orderBy('updatedAt').reverse().toArray(),
    db.settings.get(ACTIVE_MARKDOWN_SETTING_KEY),
  ]);

  const loadedMetadata: LabMetadata = dbMetadata
    ? { ...defaultMetadata, ...dbMetadata }
    : { ...defaultMetadata };
  delete (loadedMetadata as { id?: number }).id;
  delete (loadedMetadata as { logoBlob?: Blob | null }).logoBlob;
  loadedMetadata.logoUrl = dbMetadata?.logoBlob ? URL.createObjectURL(dbMetadata.logoBlob) : null;

  const loadedQuestions: LabQuestion[] = dbQuestions.map((q) => ({
    id: q.id,
    prefix: q.prefix !== undefined ? q.prefix : q.type === 'subheading' ? '' : String(q.order) + '.',
    questionText: q.questionText,
    screenshotUrl: q.imageBlob ? URL.createObjectURL(q.imageBlob) : null,
    imageBlob: q.imageBlob ?? null,
    codeSnippet: q.codeSnippet,
    type: q.type || 'question',
  }));

  const loadedPresets: CoursePreset[] = dbPresets.map((p) => ({
    id: p.id,
    title: p.title,
    code: p.code,
    faculty: p.faculty,
  }));

  dbHistory.sort((a, b) => {
    if (a.kind === 'autosave' && b.kind !== 'autosave') return -1;
    if (b.kind === 'autosave' && a.kind !== 'autosave') return 1;
    return b.updatedAt - a.updatedAt;
  });
  const autosaveEntry = dbHistory.find((h) => h.kind === 'autosave');

  const mdDocState = dbMdSetting?.value as DBMarkdownDocState | undefined;
  const loadedMdCells = mdDocState?.cells ? dbCellsToCells(mdDocState.cells) : [];

  useLabStore.setState({
    metadata: loadedMetadata,
    questions: loadedQuestions,
    pastQuestions: [],
    futureQuestions: [],
    rawMarkdown: mdDocState?.rawMarkdown || '',
    markdownDocTitle: mdDocState?.markdownDocTitle || '',
    markdownCells: loadedMdCells,
    pastMarkdown: [],
    futureMarkdown: [],
    customCoursePresets: loadedPresets,
    historyEntries: dbHistory.map(toHistorySummary),
    lastSavedAt: autosaveEntry?.updatedAt ?? null,
    activePage: openWorkspace ? 'workspace' : prevState.activePage,
  });
}

function toHistorySummary(entry: DBHistoryEntry): HistoryEntrySummary {
  return {
    id: entry.id,
    label: entry.label,
    kind: entry.kind,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    labNumber: entry.metadata.labNumber || '',
    courseCode: entry.metadata.courseCode || '',
    studentName: entry.metadata.studentName || '',
    title:
      entry.docMode === 'markdown'
        ? entry.markdownDocTitle || entry.metadata.title || ''
        : entry.metadata.title || '',
    questionCount: entry.questions.length,
    includeFrontPage: entry.metadata.includeFrontPage ?? true,
    docMode: entry.docMode || 'lab',
    markdownCellCount: entry.markdownCells?.length ?? 0,
  };
}

function buildDefaultLabel(metadata: LabMetadata, kind: 'autosave' | 'snapshot'): string {
  const parts: string[] = [];
  if (metadata.labNumber) parts.push(`Lab ${metadata.labNumber}`);
  if (metadata.courseCode) parts.push(metadata.courseCode);
  if (metadata.title) parts.push(metadata.title);
  const base = parts.length > 0 ? parts.join(' • ') : 'Untitled Lab Sheet';
  return kind === 'autosave' ? `Auto-save: ${base}` : base;
}

async function buildCurrentHistoryPayload(): Promise<{
  metadata: DBHistoryEntry['metadata'];
  questions: DBQuestion[];
}> {
  const dbMeta = await db.metadata.get(1);
  const dbQuestions = await db.questions.orderBy('order').toArray();
  const state = useLabStore.getState();

  const metaCopy = { ...state.metadata };
  delete (metaCopy as Partial<LabMetadata>).logoUrl;

  const historyMeta: DBHistoryEntry['metadata'] = {
    ...metaCopy,
    logoUrl: null,
    logoBlob: dbMeta?.logoBlob ?? null,
  };

  const blobMap = new Map<string, Blob | null>();
  dbQuestions.forEach((q) => blobMap.set(q.id, q.imageBlob));

  const historyQuestions: DBQuestion[] = state.questions.map((q, idx) => ({
    id: q.id,
    order: idx + 1,
    prefix: q.prefix,
    questionText: q.questionText,
    imageBlob: q.imageBlob !== undefined ? q.imageBlob : (blobMap.get(q.id) ?? null),
    codeSnippet: q.codeSnippet,
    type: q.type || 'question',
  }));

  return { metadata: historyMeta, questions: historyQuestions };
}

async function refreshHistoryList() {
  const all = await db.history.orderBy('updatedAt').reverse().toArray();
  all.sort((a, b) => {
    if (a.kind === 'autosave' && b.kind !== 'autosave') return -1;
    if (b.kind === 'autosave' && a.kind !== 'autosave') return 1;
    return b.updatedAt - a.updatedAt;
  });
  useLabStore.setState({ historyEntries: all.map(toHistorySummary) });
}

async function persistHistoryRecord(
  kind: 'autosave' | 'snapshot',
  customLabel?: string,
  explicitMode?: 'lab' | 'markdown',
  options?: { immediateFolderSync?: boolean }
) {
  try {
    const now = Date.now();
    const state = useLabStore.getState();
    const docMode: 'lab' | 'markdown' =
      explicitMode || (state.activePage === 'markdown' ? 'markdown' : 'lab');
    const { metadata, questions } = await buildCurrentHistoryPayload();

    const id =
      kind === 'autosave'
        ? docMode === 'markdown'
          ? AUTOSAVE_MARKDOWN_ID
          : AUTOSAVE_ENTRY_ID
        : `snap-${now}-${Math.random().toString(36).slice(2, 7)}`;

    const existing = kind === 'autosave' ? await db.history.get(id) : undefined;
    const defaultMdLabel = state.markdownDocTitle || 'Untitled Markdown Document';
    const label =
      (customLabel && customLabel.trim()) ||
      (docMode === 'markdown'
        ? kind === 'autosave'
          ? `Auto-save (Markdown): ${defaultMdLabel}`
          : `Markdown: ${defaultMdLabel}`
        : buildDefaultLabel(state.metadata, kind));

    const entry: DBHistoryEntry = {
      id,
      label,
      kind,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      metadata,
      questions: docMode === 'markdown' ? [] : questions,
      docMode,
      ...(docMode === 'markdown'
        ? {
            rawMarkdown: state.rawMarkdown,
            markdownDocTitle: state.markdownDocTitle,
            markdownCells: cellsToDbCells(state.markdownCells),
          }
        : {}),
    };

    await db.history.put(entry);

    if (kind === 'snapshot') {
      const snapshots = await db.history.where('kind').equals('snapshot').sortBy('updatedAt');
      if (snapshots.length > MAX_SNAPSHOTS) {
        const toDelete = snapshots.slice(0, snapshots.length - MAX_SNAPSHOTS).map((s) => s.id);
        await db.history.bulkDelete(toDelete);
      }
    }

    useLabStore.setState({ lastSavedAt: now, isSaving: false });
    await refreshHistoryList();

    if (options?.immediateFolderSync) {
      await syncVaultToActiveFolder();
    } else {
      scheduleFolderSync();
    }
  } catch (err) {
    console.error('Failed to persist history record:', err);
    useLabStore.setState({ isSaving: false });
  }
}

function scheduleAutoSave() {
  useLabStore.setState({ isSaving: true });
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    persistHistoryRecord('autosave', undefined, 'lab', { immediateFolderSync: false });
  }, 500);
}

async function syncQuestionsPreservingBlobs(newQuestions: LabQuestion[]) {
  await db.transaction('rw', db.questions, async () => {
    const existing = await db.questions.toArray();
    const blobById = new Map<string, Blob | null>();
    existing.forEach((q) => blobById.set(q.id, q.imageBlob));

    await db.questions.clear();
    const promises = newQuestions.map((q, idx) => {
      const resolvedBlob =
        q.imageBlob !== undefined ? q.imageBlob : (blobById.get(q.id) ?? null);
      const dbQuestion: DBQuestion = {
        id: q.id,
        order: idx + 1,
        prefix: q.prefix,
        questionText: q.questionText,
        imageBlob: resolvedBlob,
        codeSnippet: q.codeSnippet,
        type: q.type || 'question',
      };
      return db.questions.put(dbQuestion);
    });
    await Promise.all(promises);
  });
}

const defaultMetadata: LabMetadata = {
  labNumber: '',
  campus: '',
  assignmentType: '',
  title: '',
  courseCode: '',
  courseTitle: '',
  semester: '',
  academicYear: '',
  batch: '',
  studentName: '',
  rollNumber: '',
  dateOfSubmission: '',
  coordinatorName: '',
  logoUrl: null,
  fontFamily: 'Helvetica',
  includeFrontPage: true,
};

export const useLabStore = create<LabState>((set, get) => ({
  metadata: defaultMetadata,
  questions: [],
  pastQuestions: [],
  futureQuestions: [],
  customCoursePresets: [],
  historyEntries: [],
  lastSavedAt: null,
  isSaving: false,
  localSyncStatus: isFileSystemAccessSupported() ? 'disconnected' : 'unsupported',
  localFolderName: null,
  lastFolderSyncAt: null,
  localSyncError: null,
  pendingFolderConflict: null,
  isDarkMode: localStorage.getItem('labsheet-dark-mode') === 'true',
  includeMdBorder: localStorage.getItem('labsheet-md-border') === 'true',
  toggleMdBorder: () => {
    set((state) => {
      const next = !state.includeMdBorder;
      localStorage.setItem('labsheet-md-border', String(next));
      return { includeMdBorder: next };
    });
  },
  isInitialized: false,
  activePage: 'home',
  completeSetup: () => {
    sessionStorage.setItem(ACTIVE_PAGE_SESSION_KEY, 'workspace');
    set({ activePage: 'workspace' });
  },
  goHome: () => {
    sessionStorage.setItem(ACTIVE_PAGE_SESSION_KEY, 'home');
    set({ activePage: 'home' });
  },
  openMarkdownPage: () => {
    sessionStorage.setItem(ACTIVE_PAGE_SESSION_KEY, 'markdown');
    set({ activePage: 'markdown' });
  },
  openMergePage: () => {
    sessionStorage.setItem(ACTIVE_PAGE_SESSION_KEY, 'merge');
    set({ activePage: 'merge' });
  },
  rawMarkdown: '',
  markdownDocTitle: '',
  markdownCells: [],
  pastMarkdown: [],
  futureMarkdown: [],

  undoMarkdown: () => {
    set((state) => {
      if (state.pastMarkdown.length === 0) return state;
      const nextPast = [...state.pastMarkdown];
      const prev = nextPast.pop()!;
      const currentSnap = makeMarkdownSnapshot(state);
      const nextFuture = [currentSnap, ...state.futureMarkdown].slice(0, MAX_MARKDOWN_UNDO);
      return {
        rawMarkdown: prev.rawMarkdown,
        markdownDocTitle: prev.markdownDocTitle,
        markdownCells: cloneMarkdownCells(prev.markdownCells),
        pastMarkdown: nextPast,
        futureMarkdown: nextFuture,
      };
    });
    scheduleMarkdownAutoSave();
  },

  redoMarkdown: () => {
    set((state) => {
      if (state.futureMarkdown.length === 0) return state;
      const [nextSnap, ...restFuture] = state.futureMarkdown;
      const currentSnap = makeMarkdownSnapshot(state);
      const nextPast = [...state.pastMarkdown, currentSnap].slice(-MAX_MARKDOWN_UNDO);
      return {
        rawMarkdown: nextSnap.rawMarkdown,
        markdownDocTitle: nextSnap.markdownDocTitle,
        markdownCells: cloneMarkdownCells(nextSnap.markdownCells),
        pastMarkdown: nextPast,
        futureMarkdown: restFuture,
      };
    });
    scheduleMarkdownAutoSave();
  },

  setRawMarkdownAndParse: (md: string, options?: { saveSnapshotBefore?: string }) => {
    const cur = get();
    if (options?.saveSnapshotBefore && (cur.rawMarkdown.trim() || cur.markdownCells.length > 0)) {
      persistHistoryRecord('snapshot', options.saveSnapshotBefore, 'markdown').catch(console.error);
    }

    const parsed = parseMarkdownToDocCells(md);
    const hasFrontmatterUpdates = Object.keys(parsed.metadataUpdates).length > 0;
    let nextMetadata: LabMetadata | null = null;

    if (hasFrontmatterUpdates) {
      nextMetadata = { ...cur.metadata, ...parsed.metadataUpdates };
      persistMetadataToDB(nextMetadata).catch(console.error);
    }

    set((state) => {
      const isLargeJump =
        Boolean(options?.saveSnapshotBefore) ||
        Math.abs(md.length - state.rawMarkdown.length) > 12;
      const { pastMarkdown, futureMarkdown } = recordMarkdownUndo(state, isLargeJump);

      const prevScreenshots = state.markdownCells.filter(
        (c) => c.kind === 'screenshot' && c.screenshotUrl
      );
      const usedPrevIndices = new Set<number>();
      let fallbackShotIdx = 0;

      const nextCells = parsed.cells.map((cell) => {
        if (cell.kind !== 'screenshot') return cell;

        // Match local-screenshot-<n> emitted by serializeCellsToMarkdown
        const localMatch = cell.screenshotUrl?.match(/^local-screenshot-(\d+)$/);
        if (localMatch) {
          const targetIdx = Number(localMatch[1]) - 1;
          const matched = prevScreenshots[targetIdx];
          if (matched) {
            usedPrevIndices.add(targetIdx);
            return {
              ...cell,
              screenshotUrl: matched.screenshotUrl,
              imageBlob: matched.imageBlob ?? null,
            };
          }
        }

        if (!cell.screenshotUrl) {
          while (fallbackShotIdx < prevScreenshots.length && usedPrevIndices.has(fallbackShotIdx)) {
            fallbackShotIdx++;
          }
          if (fallbackShotIdx < prevScreenshots.length) {
            usedPrevIndices.add(fallbackShotIdx);
            const reused = prevScreenshots[fallbackShotIdx++];
            return {
              ...cell,
              screenshotUrl: reused.screenshotUrl,
              imageBlob: reused.imageBlob ?? null,
            };
          }
        }

        return cell;
      });

      return {
        ...(nextMetadata ? { metadata: nextMetadata } : {}),
        rawMarkdown: md,
        markdownDocTitle: parsed.firstHeadingTitle,
        markdownCells: nextCells,
        pastMarkdown,
        futureMarkdown,
      };
    });
    scheduleMarkdownAutoSave();
  },

  addMarkdownCell: (kind, atIndex) => {
    set((state) => {
      const { pastMarkdown, futureMarkdown } = recordMarkdownUndo(state, true);
      const newCell: MarkdownDocCell = {
        id: crypto.randomUUID(),
        kind,
        content: '',
        language: kind === 'code' ? 'text' : undefined,
        screenshotUrl: kind === 'screenshot' ? null : undefined,
        imageBlob: null,
      };
      const next = [...state.markdownCells];
      const clamped = Math.max(0, Math.min(atIndex, next.length));
      next.splice(clamped, 0, newCell);
      return {
        markdownCells: next,
        rawMarkdown: serializeCellsToMarkdown(next, state.rawMarkdown),
        pastMarkdown,
        futureMarkdown,
      };
    });
    scheduleMarkdownAutoSave();
  },

  updateMarkdownCell: (id, patch) => {
    set((state) => {
      const target = state.markdownCells.find((c) => c.id === id);
      const isLarge =
        patch.content !== undefined &&
        target !== undefined &&
        Math.abs(patch.content.length - target.content.length) > 12;
      const { pastMarkdown, futureMarkdown } = recordMarkdownUndo(state, isLarge);
      const nextCells = state.markdownCells.map((cell) =>
        cell.id === id ? { ...cell, ...patch } : cell
      );
      return {
        markdownCells: nextCells,
        rawMarkdown: serializeCellsToMarkdown(nextCells, state.rawMarkdown),
        markdownDocTitle: deriveDocTitleFromCells(nextCells, state.markdownDocTitle),
        pastMarkdown,
        futureMarkdown,
      };
    });
    scheduleMarkdownAutoSave();
  },

  attachCellScreenshot: (id, file) => {
    const url = URL.createObjectURL(file);
    set((state) => {
      const { pastMarkdown, futureMarkdown } = recordMarkdownUndo(state, true);
      const nextCells = state.markdownCells.map((cell) =>
        cell.id === id ? { ...cell, screenshotUrl: url, imageBlob: file } : cell
      );
      return {
        markdownCells: nextCells,
        rawMarkdown: serializeCellsToMarkdown(nextCells, state.rawMarkdown),
        pastMarkdown,
        futureMarkdown,
      };
    });
    scheduleMarkdownAutoSave();
  },

  removeCellScreenshot: (id) => {
    set((state) => {
      const { pastMarkdown, futureMarkdown } = recordMarkdownUndo(state, true);
      const nextCells = state.markdownCells.map((cell) =>
        cell.id === id ? { ...cell, screenshotUrl: null, imageBlob: null } : cell
      );
      return {
        markdownCells: nextCells,
        rawMarkdown: serializeCellsToMarkdown(nextCells, state.rawMarkdown),
        pastMarkdown,
        futureMarkdown,
      };
    });
    scheduleMarkdownAutoSave();
  },

  deleteMarkdownCell: (id) => {
    set((state) => {
      const { pastMarkdown, futureMarkdown } = recordMarkdownUndo(state, true);
      const nextCells = state.markdownCells.filter((c) => c.id !== id);
      return {
        markdownCells: nextCells,
        rawMarkdown: serializeCellsToMarkdown(nextCells, state.rawMarkdown),
        markdownDocTitle: deriveDocTitleFromCells(nextCells, ''),
        pastMarkdown,
        futureMarkdown,
      };
    });
    scheduleMarkdownAutoSave();
  },

  moveMarkdownCell: (id, direction) => {
    set((state) => {
      const idx = state.markdownCells.findIndex((c) => c.id === id);
      if (idx === -1) return state;
      const target = direction === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= state.markdownCells.length) return state;
      const { pastMarkdown, futureMarkdown } = recordMarkdownUndo(state, true);
      const next = [...state.markdownCells];
      [next[idx], next[target]] = [next[target], next[idx]];
      return {
        markdownCells: next,
        rawMarkdown: serializeCellsToMarkdown(next, state.rawMarkdown),
        markdownDocTitle: deriveDocTitleFromCells(next, state.markdownDocTitle),
        pastMarkdown,
        futureMarkdown,
      };
    });
    scheduleMarkdownAutoSave();
  },

  clearMarkdownDoc: () => {
    const cur = get();
    const hasContent = Boolean(cur.rawMarkdown.trim() || cur.markdownCells.length > 0);
    const savePromise = hasContent
      ? persistHistoryRecord(
          'snapshot',
          `Before Clear Markdown (${cur.markdownDocTitle || 'Untitled'})`,
          'markdown'
        )
      : Promise.resolve();

    savePromise.finally(() => {
      set((state) => {
        const { pastMarkdown, futureMarkdown } = hasContent
          ? recordMarkdownUndo(state, true)
          : { pastMarkdown: state.pastMarkdown, futureMarkdown: state.futureMarkdown };
        return {
          rawMarkdown: '',
          markdownDocTitle: '',
          markdownCells: [],
          pastMarkdown,
          futureMarkdown,
        };
      });
      persistMarkdownDocToDB().catch(console.error);
      scheduleMarkdownAutoSave();
    });
  },

  pdfFile: null,
  colabPdfFile: null,
  showPdfViewer: localStorage.getItem('labsheet-show-pdf-viewer') === 'true',

  setShowPdfViewer: (show: boolean) => {
    localStorage.setItem('labsheet-show-pdf-viewer', String(show));
    set({ showPdfViewer: show });
  },

  togglePdfViewer: () => {
    set((state) => {
      const next = !state.showPdfViewer;
      localStorage.setItem('labsheet-show-pdf-viewer', String(next));
      return { showPdfViewer: next };
    });
  },

  toggleDarkMode: () => {
    set((state) => {
      const next = !state.isDarkMode;
      localStorage.setItem('labsheet-dark-mode', String(next));
      return { isDarkMode: next };
    });
  },

  toggleFrontPage: () => {
    set((state) => {
      const next = !state.metadata.includeFrontPage;
      const newMetadata = { ...state.metadata, includeFrontPage: next };
      persistMetadataToDB(newMetadata)
        .then(() => scheduleAutoSave())
        .catch(console.error);
      return { metadata: newMetadata };
    });
  },

  setPdfFile: (file) => set({ pdfFile: file }),
  setColabPdfFile: (file) => set({ colabPdfFile: file }),

  resetWorkspace: () => {
    const currentQuestions = get().questions;
    const currentMetadata = get().metadata;
    const backupPromise =
      currentQuestions.length > 0
        ? persistHistoryRecord(
            'snapshot',
            `Before Clear (${buildDefaultLabel(currentMetadata, 'snapshot')})`
          )
        : Promise.resolve();

    backupPromise.finally(() => {
      set((state) => {
        db.questions
          .clear()
          .then(() => scheduleAutoSave())
          .catch(console.error);

        const allUrls = collectQuestionUrls(
          state.questions,
          state.pastQuestions,
          state.futureQuestions
        );
        revokeUnusedUrls(Array.from(allUrls), new Set());

        return {
          questions: [],
          pastQuestions: [],
          futureQuestions: [],
          pdfFile: null,
        };
      });
    });
  },

  undo: () => {
    set((state) => {
      if (state.pastQuestions.length === 0) return state;
      const newPast = [...state.pastQuestions];
      const previousQuestions = newPast.pop()!;
      const nextFuture = [state.questions, ...state.futureQuestions].slice(0, MAX_QUESTION_UNDO);

      syncQuestionsPreservingBlobs(previousQuestions)
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: previousQuestions,
        pastQuestions: newPast,
        futureQuestions: nextFuture,
      };
    });
  },

  redo: () => {
    set((state) => {
      if (state.futureQuestions.length === 0) return state;
      const [nextQuestions, ...restFuture] = state.futureQuestions;
      const nextPast = [...state.pastQuestions, state.questions].slice(-MAX_QUESTION_UNDO);

      syncQuestionsPreservingBlobs(nextQuestions)
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: nextQuestions,
        pastQuestions: nextPast,
        futureQuestions: restFuture,
      };
    });
  },

  initializeStore: async () => {
    const { isInitialized } = get();
    if (isInitialized) return;

    try {
      const dbMetadata = await db.metadata.get(1);
      const initialMetadata = dbMetadata ? { ...defaultMetadata, ...dbMetadata } : defaultMetadata;
      if (dbMetadata) delete (initialMetadata as { id?: number }).id;

      if (dbMetadata && dbMetadata.logoBlob) {
        initialMetadata.logoUrl = URL.createObjectURL(dbMetadata.logoBlob);
      } else {
        initialMetadata.logoUrl = null;
      }

      const dbQuestions = await db.questions.orderBy('order').toArray();
      const initialQuestions: LabQuestion[] = dbQuestions.map((q) => ({
        id: q.id,
        prefix: q.prefix !== undefined ? q.prefix : q.type === 'subheading' ? '' : String(q.order) + '.',
        questionText: q.questionText,
        screenshotUrl: q.imageBlob ? URL.createObjectURL(q.imageBlob) : null,
        imageBlob: q.imageBlob ?? null,
        codeSnippet: q.codeSnippet,
        type: q.type || 'question',
      }));

      const dbPresets = await db.coursePresets.toArray();
      const initialPresets: CoursePreset[] = dbPresets.map((p) => ({
        id: p.id,
        title: p.title,
        code: p.code,
        faculty: p.faculty,
      }));

      const [dbHistory, dbMdSetting] = await Promise.all([
        db.history.orderBy('updatedAt').reverse().toArray(),
        db.settings.get(ACTIVE_MARKDOWN_SETTING_KEY),
      ]);
      const mdDocState = dbMdSetting?.value as DBMarkdownDocState | undefined;
      const initialMdCells = mdDocState?.cells ? dbCellsToCells(mdDocState.cells) : [];
      const savedPage = sessionStorage.getItem(ACTIVE_PAGE_SESSION_KEY) as ActivePage | null;
      const initialActivePage: ActivePage =
        savedPage === 'markdown' || savedPage === 'workspace' || savedPage === 'home' || savedPage === 'merge'
          ? savedPage
          : 'home';

      dbHistory.sort((a, b) => {
        if (a.kind === 'autosave' && b.kind !== 'autosave') return -1;
        if (b.kind === 'autosave' && a.kind !== 'autosave') return 1;
        return b.updatedAt - a.updatedAt;
      });
      const autosaveEntry = dbHistory.find((h) => h.kind === 'autosave');

      let initialSyncStatus: LocalSyncStatus = isFileSystemAccessSupported()
        ? 'disconnected'
        : 'unsupported';
      let initialFolderName: string | null = null;

      if (isFileSystemAccessSupported()) {
        try {
          const savedSetting = await db.settings.get(LOCAL_FOLDER_SETTING_KEY);
          const savedHandle = savedSetting?.value as DirectoryHandleWithPerms | undefined;
          if (savedHandle && typeof savedHandle.queryPermission === 'function') {
            activeFolderHandle = savedHandle;
            initialFolderName = savedHandle.name || 'Local Folder';
            const perm = await verifyFolderPermission(savedHandle, false);
            initialSyncStatus = perm === 'granted' ? 'synced' : 'needs-permission';
          }
        } catch (err) {
          console.warn('Could not restore saved local folder handle:', err);
        }
      }

      set({
        metadata: initialMetadata as LabMetadata,
        questions: initialQuestions,
        rawMarkdown: mdDocState?.rawMarkdown || '',
        markdownDocTitle: mdDocState?.markdownDocTitle || '',
        markdownCells: initialMdCells,
        pastMarkdown: [],
        futureMarkdown: [],
        customCoursePresets: initialPresets,
        historyEntries: dbHistory.map(toHistorySummary),
        lastSavedAt: autosaveEntry?.updatedAt ?? null,
        localSyncStatus: initialSyncStatus,
        localFolderName: initialFolderName,
        activePage: initialActivePage,
        isInitialized: true,
      });
    } catch (error) {
      console.error('Failed to initialize store from DB:', error);
      set({ isInitialized: true });
    }
  },

  updateMetadata: (fields) => {
    set((state) => {
      const newMetadata = { ...state.metadata, ...fields };
      persistMetadataToDB(newMetadata)
        .then(() => scheduleAutoSave())
        .catch(console.error);
      return { metadata: newMetadata };
    });
  },

  updateLogo: (file) => {
    set((state) => {
      const url = URL.createObjectURL(file);
      if (state.metadata.logoUrl) {
        URL.revokeObjectURL(state.metadata.logoUrl);
      }

      const newMetadata = { ...state.metadata, logoUrl: url };

      db.transaction('rw', db.metadata, async () => {
        const existing = await db.metadata.get(1);
        const metaCopy = { ...newMetadata };
        delete (metaCopy as Partial<LabMetadata>).logoUrl;
        await db.metadata.put({ ...(existing || metaCopy), ...metaCopy, logoUrl: null, id: 1, logoBlob: file });
      })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return { metadata: newMetadata };
    });
  },

  resetLogo: () => {
    set((state) => {
      if (state.metadata.logoUrl) {
        URL.revokeObjectURL(state.metadata.logoUrl);
      }
      const newMetadata = { ...state.metadata, logoUrl: null };

      db.transaction('rw', db.metadata, async () => {
        const existing = await db.metadata.get(1);
        const metaCopy = { ...newMetadata };
        delete (metaCopy as Partial<LabMetadata>).logoUrl;
        await db.metadata.put({ ...(existing || metaCopy), ...metaCopy, logoUrl: null, id: 1, logoBlob: null });
      })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return { metadata: newMetadata };
    });
  },

  addQuestion: (text, customPrefix) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      const order = state.questions.length + 1;
      const newQuestion: LabQuestion = {
        id: crypto.randomUUID(),
        prefix: customPrefix || '',
        questionText: text,
        screenshotUrl: null,
        imageBlob: null,
        type: 'question',
      };

      const newDbQuestion: DBQuestion = {
        id: newQuestion.id,
        order,
        prefix: newQuestion.prefix,
        questionText: newQuestion.questionText,
        imageBlob: null,
        type: 'question',
      };

      db.questions
        .put(newDbQuestion)
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: [...state.questions, newQuestion],
        pastQuestions,
        futureQuestions,
      };
    });
  },

  addBlankQuestion: (atIndex?: number) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      const newQuestion: LabQuestion = {
        id: crypto.randomUUID(),
        prefix: '',
        questionText: '',
        screenshotUrl: null,
        imageBlob: null,
        codeSnippet: undefined,
        type: 'question',
      };

      const newQuestions = [...state.questions];
      if (typeof atIndex === 'number' && atIndex >= 0 && atIndex <= newQuestions.length) {
        newQuestions.splice(atIndex, 0, newQuestion);
      } else {
        newQuestions.push(newQuestion);
      }

      syncQuestionsPreservingBlobs(newQuestions)
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: newQuestions,
        pastQuestions,
        futureQuestions,
      };
    });
  },

  addSubheading: (atIndex?: number) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      const newQuestion: LabQuestion = {
        id: crypto.randomUUID(),
        prefix: '',
        questionText: 'New Section',
        screenshotUrl: null,
        imageBlob: null,
        codeSnippet: undefined,
        type: 'subheading',
      };

      const newQuestions = [...state.questions];
      if (typeof atIndex === 'number' && atIndex >= 0 && atIndex <= newQuestions.length) {
        newQuestions.splice(atIndex, 0, newQuestion);
      } else {
        newQuestions.push(newQuestion);
      }

      syncQuestionsPreservingBlobs(newQuestions)
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: newQuestions,
        pastQuestions,
        futureQuestions,
      };
    });
  },

  setQuestions: (newQuestions) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      db.transaction('rw', db.questions, async () => {
        const promises = newQuestions.map(async (q, idx) => {
          const dbQ = await db.questions.get(q.id);
          if (dbQ) {
            await db.questions.update(q.id, { order: idx + 1 });
          }
        });
        await Promise.all(promises);
      })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return { questions: newQuestions, pastQuestions, futureQuestions };
    });
  },

  removeQuestion: (id) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      const filteredQuestions = state.questions.filter((q) => q.id !== id);

      db.transaction('rw', db.questions, async () => {
        await db.questions.delete(id);

        const promises = filteredQuestions.map(async (q, index) => {
          const dbQ = await db.questions.get(q.id);
          if (dbQ) {
            await db.questions.update(q.id, { order: index + 1 });
          }
        });
        await Promise.all(promises);
      })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: filteredQuestions,
        pastQuestions,
        futureQuestions,
      };
    });
  },

  editQuestionText: (id, newText) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      db.questions
        .update(id, { questionText: newText })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: state.questions.map((q) =>
          q.id === id ? { ...q, questionText: newText } : q
        ),
        pastQuestions,
        futureQuestions,
      };
    });
  },

  editQuestionPrefix: (id, newPrefix) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      db.questions
        .update(id, { prefix: newPrefix })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: state.questions.map((q) =>
          q.id === id ? { ...q, prefix: newPrefix } : q
        ),
        pastQuestions,
        futureQuestions,
      };
    });
  },

  attachScreenshot: (id, file) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      const url = URL.createObjectURL(file);

      db.questions
        .update(id, { imageBlob: file })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: state.questions.map((q) =>
          q.id === id ? { ...q, screenshotUrl: url, imageBlob: file } : q
        ),
        pastQuestions,
        futureQuestions,
      };
    });
  },

  removeScreenshot: (id) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      db.questions
        .update(id, { imageBlob: null })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: state.questions.map((q) =>
          q.id === id ? { ...q, screenshotUrl: null, imageBlob: null } : q
        ),
        pastQuestions,
        futureQuestions,
      };
    });
  },

  updateCodeSnippet: (id, code) => {
    set((state) => {
      const { pastQuestions, futureQuestions } = pushQuestionUndo(state);
      db.questions
        .update(id, { codeSnippet: code })
        .then(() => scheduleAutoSave())
        .catch(console.error);

      return {
        questions: state.questions.map((q) =>
          q.id === id ? { ...q, codeSnippet: code } : q
        ),
        pastQuestions,
        futureQuestions,
      };
    });
  },

  saveCoursePreset: (preset) => {
    const { customCoursePresets } = get();
    const existing = customCoursePresets.find(
      (p) => p.title === preset.title && p.code === preset.code && p.faculty === preset.faculty
    );
    if (existing) return existing.id;

    const id = `custom-${Date.now()}`;
    const newPreset: CoursePreset = { id, ...preset };
    const dbPreset: DBCoursePreset = { id, ...preset };

    db.coursePresets
      .put(dbPreset)
      .then(() => syncVaultToActiveFolder())
      .catch(console.error);

    set((state) => ({
      customCoursePresets: [...state.customCoursePresets, newPreset],
    }));

    return id;
  },

  deleteCoursePreset: (id) => {
    db.coursePresets
      .delete(id)
      .then(() => syncVaultToActiveFolder())
      .catch(console.error);

    set((state) => ({
      customCoursePresets: state.customCoursePresets.filter((p) => p.id !== id),
    }));
  },

  saveHistorySnapshot: async (label?: string) => {
    await persistHistoryRecord('snapshot', label, undefined, { immediateFolderSync: true });
  },

  restoreHistoryEntry: async (id: string) => {
    try {
      const entry = await db.history.get(id);
      if (!entry) return;

      const currentState = useLabStore.getState();

      if (entry.docMode === 'markdown') {
        if (
          (currentState.rawMarkdown.trim() || currentState.markdownCells.length > 0) &&
          entry.id !== AUTOSAVE_MARKDOWN_ID
        ) {
          await persistHistoryRecord(
            'snapshot',
            `Before Restore Markdown (${currentState.markdownDocTitle || 'Untitled'})`,
            'markdown'
          );
        }

        const restoredCells = dbCellsToCells(entry.markdownCells || []);
        const nextPast =
          currentState.rawMarkdown.trim() || currentState.markdownCells.length > 0
            ? [...currentState.pastMarkdown, makeMarkdownSnapshot(currentState)].slice(
                -MAX_MARKDOWN_UNDO
              )
            : currentState.pastMarkdown;

        const retainedMdUrls = collectMarkdownUrls(restoredCells, nextPast, []);
        revokeUnusedUrls(
          Array.from(
            collectMarkdownUrls(
              currentState.markdownCells,
              currentState.pastMarkdown,
              currentState.futureMarkdown
            )
          ),
          retainedMdUrls
        );

        sessionStorage.setItem(ACTIVE_PAGE_SESSION_KEY, 'markdown');
        set({
          rawMarkdown: entry.rawMarkdown || '',
          markdownDocTitle: entry.markdownDocTitle || '',
          markdownCells: restoredCells,
          pastMarkdown: nextPast,
          futureMarkdown: [],
          activePage: 'markdown',
          lastSavedAt: Date.now(),
        });

        await persistMarkdownDocToDB();
        await persistHistoryRecord('autosave', undefined, 'markdown', {
          immediateFolderSync: true,
        });
        return;
      }

      if (currentState.questions.length > 0 && entry.id !== AUTOSAVE_ENTRY_ID) {
        await persistHistoryRecord(
          'snapshot',
          `Before Restore (${buildDefaultLabel(currentState.metadata, 'snapshot')})`,
          'lab'
        );
      }

      if (currentState.metadata.logoUrl) {
        URL.revokeObjectURL(currentState.metadata.logoUrl);
      }
      const allOldQuestionUrls = collectQuestionUrls(
        currentState.questions,
        currentState.pastQuestions,
        currentState.futureQuestions
      );
      revokeUnusedUrls(Array.from(allOldQuestionUrls), new Set());

      const restoredMeta: LabMetadata = {
        ...defaultMetadata,
        ...entry.metadata,
        logoUrl: entry.metadata.logoBlob ? URL.createObjectURL(entry.metadata.logoBlob) : null,
      };

      const restoredQuestions: LabQuestion[] = entry.questions.map((q) => ({
        id: q.id,
        prefix: q.prefix,
        questionText: q.questionText,
        screenshotUrl: q.imageBlob ? URL.createObjectURL(q.imageBlob) : null,
        imageBlob: q.imageBlob ?? null,
        codeSnippet: q.codeSnippet,
        type: q.type || 'question',
      }));

      await db.transaction('rw', [db.metadata, db.questions], async () => {
        const metaForDb = { ...restoredMeta };
        delete (metaForDb as Partial<LabMetadata>).logoUrl;
        await db.metadata.put({
          ...metaForDb,
          logoUrl: null,
          id: 1,
          logoBlob: entry.metadata.logoBlob ?? null,
        });

        await db.questions.clear();
        await Promise.all(
          entry.questions.map((q, idx) =>
            db.questions.put({
              ...q,
              order: idx + 1,
            })
          )
        );
      });

      sessionStorage.setItem(ACTIVE_PAGE_SESSION_KEY, 'workspace');
      set({
        metadata: restoredMeta,
        questions: restoredQuestions,
        pastQuestions: [],
        futureQuestions: [],
        activePage: 'workspace',
        lastSavedAt: Date.now(),
      });

      await persistHistoryRecord('autosave', undefined, 'lab', { immediateFolderSync: true });
    } catch (err) {
      console.error('Failed to restore history entry:', err);
    }
  },

  deleteHistoryEntry: async (id: string) => {
    try {
      await db.history.delete(id);
      await refreshHistoryList();
      await syncVaultToActiveFolder();
    } catch (err) {
      console.error('Failed to delete history entry:', err);
    }
  },

  clearHistory: async () => {
    try {
      await db.history.clear();
      set({ historyEntries: [] });
      await syncVaultToActiveFolder();
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  },

  connectLocalFolder: async () => {
    if (!isFileSystemAccessSupported()) {
      set({
        localSyncStatus: 'unsupported',
        localSyncError:
          'Your browser does not support direct folder sync. Use Export/Import Vault (.json) instead.',
      });
      return 'error';
    }

    try {
      const handle = await pickSyncFolder();
      const perm = await verifyFolderPermission(handle, true);
      if (perm !== 'granted') {
        set({
          localSyncStatus: 'needs-permission',
          localSyncError: 'Read/write permission is required to auto-save to this folder.',
        });
        return 'error';
      }

      const existingVault = await readVaultFromFolder(handle);
      const state = get();
      const hasCurrentData =
        state.questions.length > 0 ||
        state.markdownCells.length > 0 ||
        Boolean(state.rawMarkdown.trim()) ||
        state.customCoursePresets.length > 0 ||
        Boolean(state.metadata.courseCode || state.metadata.studentName || state.metadata.title);

      if (existingVault) {
        if (!hasCurrentData) {
          activeFolderHandle = handle;
          await db.settings.put({ key: LOCAL_FOLDER_SETTING_KEY, value: handle });
          await restoreVaultToDB(existingVault);
          await reloadStoreStateFromDB(existingVault.questions.length > 0);
          set({
            localSyncStatus: 'synced',
            localFolderName: handle.name,
            lastFolderSyncAt: Date.now(),
            localSyncError: null,
            pendingFolderConflict: null,
          });
          return 'restored';
        }

        pendingConflictHandle = handle;
        set({
          pendingFolderConflict: {
            folderName: handle.name,
            vault: existingVault,
          },
          localSyncError: null,
        });
        return 'conflict';
      }

      activeFolderHandle = handle;
      await db.settings.put({ key: LOCAL_FOLDER_SETTING_KEY, value: handle });
      set({
        localFolderName: handle.name,
        localSyncStatus: 'syncing',
        localSyncError: null,
      });
      const vault = await serializeVaultFromDB(state.metadata);
      await writeVaultToFolder(handle, vault);
      set({
        localSyncStatus: 'synced',
        lastFolderSyncAt: Date.now(),
        localSyncError: null,
      });
      return 'synced';
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'name' in err &&
        (err as { name: string }).name === 'AbortError'
      ) {
        return 'cancelled';
      }
      console.error('Failed to connect local folder:', err);
      set({
        localSyncStatus: 'error',
        localSyncError: err instanceof Error ? err.message : 'Failed to connect folder.',
      });
      return 'error';
    }
  },

  resolveFolderConflict: async (choice) => {
    const conflict = get().pendingFolderConflict;
    const handle = pendingConflictHandle;
    pendingConflictHandle = null;

    if (choice === 'cancel' || !conflict || !handle) {
      set({ pendingFolderConflict: null });
      return;
    }

    try {
      activeFolderHandle = handle;
      await db.settings.put({ key: LOCAL_FOLDER_SETTING_KEY, value: handle });

      if (choice === 'load-from-folder') {
        await restoreVaultToDB(conflict.vault);
        await reloadStoreStateFromDB(conflict.vault.questions.length > 0);
        set({
          localSyncStatus: 'synced',
          localFolderName: handle.name,
          lastFolderSyncAt: Date.now(),
          localSyncError: null,
          pendingFolderConflict: null,
        });
      } else if (choice === 'overwrite-folder') {
        set({
          localFolderName: handle.name,
          localSyncStatus: 'syncing',
          pendingFolderConflict: null,
        });
        const vault = await serializeVaultFromDB(get().metadata);
        await writeVaultToFolder(handle, vault);
        set({
          localSyncStatus: 'synced',
          lastFolderSyncAt: Date.now(),
          localSyncError: null,
        });
      }
    } catch (err) {
      console.error('Failed to resolve folder conflict:', err);
      set({
        localSyncStatus: 'error',
        localSyncError: err instanceof Error ? err.message : 'Failed to sync folder.',
        pendingFolderConflict: null,
      });
    }
  },

  reconnectLocalFolder: async () => {
    if (!activeFolderHandle) {
      const res = await get().connectLocalFolder();
      return res === 'synced' || res === 'restored';
    }
    try {
      const perm = await verifyFolderPermission(activeFolderHandle, true);
      if (perm === 'granted') {
        set({ localSyncStatus: 'syncing', localSyncError: null });
        const vault = await serializeVaultFromDB(get().metadata);
        await writeVaultToFolder(activeFolderHandle, vault);
        set({
          localSyncStatus: 'synced',
          lastFolderSyncAt: Date.now(),
          localSyncError: null,
        });
        return true;
      }
      set({
        localSyncStatus: 'needs-permission',
        localSyncError: 'Folder access permission was not granted.',
      });
      return false;
    } catch (err) {
      console.error('Failed to reconnect folder:', err);
      set({
        localSyncStatus: 'error',
        localSyncError: err instanceof Error ? err.message : 'Could not reconnect folder.',
      });
      return false;
    }
  },

  disconnectLocalFolder: async () => {
    if (folderSyncTimer) {
      clearTimeout(folderSyncTimer);
      folderSyncTimer = null;
    }
    activeFolderHandle = null;
    pendingConflictHandle = null;
    await db.settings.delete(LOCAL_FOLDER_SETTING_KEY).catch(console.error);
    set({
      localSyncStatus: isFileSystemAccessSupported() ? 'disconnected' : 'unsupported',
      localFolderName: null,
      lastFolderSyncAt: null,
      localSyncError: null,
      pendingFolderConflict: null,
    });
  },

  syncNowToFolder: async () => {
    await syncVaultToActiveFolder();
  },

  exportVaultBackup: async () => {
    try {
      const vault = await serializeVaultFromDB(get().metadata);
      downloadVaultJson(vault);
    } catch (err) {
      console.error('Failed to export vault JSON:', err);
      set({
        localSyncError: err instanceof Error ? err.message : 'Failed to export backup file.',
      });
    }
  },

  importVaultBackup: async (file: File) => {
    try {
      const vault = await parseVaultJsonFile(file);
      await restoreVaultToDB(vault);
      await reloadStoreStateFromDB(vault.questions.length > 0);
      await syncVaultToActiveFolder();
      set({ localSyncError: null });
    } catch (err) {
      console.error('Failed to import vault JSON:', err);
      set({
        localSyncError: err instanceof Error ? err.message : 'Invalid backup file.',
      });
    }
  },
}));
