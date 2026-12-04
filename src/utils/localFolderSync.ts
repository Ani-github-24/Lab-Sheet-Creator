import { db, DBHistoryEntry, DBMetadata, DBQuestion, DBCoursePreset, DBMarkdownDocCell, DBMarkdownDocState } from '../db';
import type { LabMetadata, CoursePreset } from '../store';

export const VAULT_FILE_NAME = 'lab-sheet-vault.json';
export const LOCAL_FOLDER_SETTING_KEY = 'localSyncFolder';
export const ACTIVE_MARKDOWN_SETTING_KEY = 'activeMarkdownDoc';

// Minimal File System Access API types not always included in default TypeScript DOM lib
export type FolderPermissionState = 'granted' | 'prompt' | 'denied';

export interface DirectoryHandleWithPerms extends FileSystemDirectoryHandle {
  queryPermission(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<FolderPermissionState>;
  requestPermission(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<FolderPermissionState>;
}

interface WindowWithDirectoryPicker extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<DirectoryHandleWithPerms>;
}

export interface SerializedQuestion {
  id: string;
  order: number;
  prefix: string;
  questionText: string;
  imageDataUrl: string | null;
  codeSnippet?: string;
  type?: 'question' | 'subheading';
}

export interface SerializedMetadata extends LabMetadata {
  logoDataUrl?: string | null;
}

export interface SerializedMarkdownCell {
  id: string;
  order: number;
  kind: 'text' | 'code' | 'screenshot';
  content: string;
  language?: string;
  imageDataUrl: string | null;
}

export interface SerializedMarkdownDoc {
  rawMarkdown: string;
  markdownDocTitle: string;
  cells: SerializedMarkdownCell[];
  updatedAt: number;
}

export interface SerializedHistoryEntry {
  id: string;
  label: string;
  kind: 'autosave' | 'snapshot';
  createdAt: number;
  updatedAt: number;
  metadata: SerializedMetadata;
  questions: SerializedQuestion[];
  docMode?: 'lab' | 'markdown';
  rawMarkdown?: string;
  markdownDocTitle?: string;
  markdownCells?: SerializedMarkdownCell[];
}

export interface LabVaultData {
  version: 1;
  exportedAt: number;
  metadata: SerializedMetadata;
  questions: SerializedQuestion[];
  coursePresets: CoursePreset[];
  history: SerializedHistoryEntry[];
  markdownDoc?: SerializedMarkdownDoc | null;
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === 'function';
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error || new Error('Failed to encode blob'));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [header, base64] = dataUrl.split(',');
    if (!header || !base64) return null;
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch (err) {
    console.error('Failed to decode data URL:', err);
    return null;
  }
}

async function serializeQuestions(questions: DBQuestion[]): Promise<SerializedQuestion[]> {
  return Promise.all(
    questions.map(async (q) => ({
      id: q.id,
      order: q.order,
      prefix: q.prefix,
      questionText: q.questionText,
      imageDataUrl: q.imageBlob ? await blobToDataUrl(q.imageBlob) : null,
      codeSnippet: q.codeSnippet,
      type: q.type || 'question',
    }))
  );
}

function deserializeQuestions(questions: SerializedQuestion[]): DBQuestion[] {
  return questions.map((q, idx) => ({
    id: q.id,
    order: q.order ?? idx + 1,
    prefix: q.prefix,
    questionText: q.questionText,
    imageBlob: q.imageDataUrl ? dataUrlToBlob(q.imageDataUrl) : null,
    codeSnippet: q.codeSnippet,
    type: q.type || 'question',
  }));
}

async function serializeMarkdownCells(cells: DBMarkdownDocCell[]): Promise<SerializedMarkdownCell[]> {
  return Promise.all(
    cells.map(async (c, idx) => ({
      id: c.id,
      order: c.order ?? idx + 1,
      kind: c.kind,
      content: c.content,
      language: c.language,
      imageDataUrl: c.imageBlob ? await blobToDataUrl(c.imageBlob) : null,
    }))
  );
}

function deserializeMarkdownCells(cells: SerializedMarkdownCell[]): DBMarkdownDocCell[] {
  return cells.map((c, idx) => ({
    id: c.id,
    order: c.order ?? idx + 1,
    kind: c.kind,
    content: c.content,
    language: c.language,
    imageBlob: c.imageDataUrl ? dataUrlToBlob(c.imageDataUrl) : null,
  }));
}

export async function serializeVaultFromDB(fallbackMetadata: LabMetadata): Promise<LabVaultData> {
  const [dbMeta, dbQuestions, dbPresets, dbHistory, dbMdSetting] = await Promise.all([
    db.metadata.get(1),
    db.questions.orderBy('order').toArray(),
    db.coursePresets.toArray(),
    db.history.orderBy('updatedAt').reverse().toArray(),
    db.settings.get(ACTIVE_MARKDOWN_SETTING_KEY),
  ]);

  const rawMeta: LabMetadata & { logoBlob?: Blob | null } = dbMeta
    ? { ...dbMeta }
    : { ...fallbackMetadata, logoBlob: null };

  const cleanMeta: SerializedMetadata = {
    labNumber: rawMeta.labNumber || '',
    campus: rawMeta.campus || '',
    assignmentType: rawMeta.assignmentType || '',
    title: rawMeta.title || '',
    courseCode: rawMeta.courseCode || '',
    courseTitle: rawMeta.courseTitle || '',
    semester: rawMeta.semester || '',
    academicYear: rawMeta.academicYear || '',
    batch: rawMeta.batch || '',
    studentName: rawMeta.studentName || '',
    rollNumber: rawMeta.rollNumber || '',
    dateOfSubmission: rawMeta.dateOfSubmission || '',
    coordinatorName: rawMeta.coordinatorName || '',
    logoUrl: null,
    fontFamily: rawMeta.fontFamily || 'Helvetica',
    includeFrontPage: rawMeta.includeFrontPage ?? true,
    logoDataUrl: rawMeta.logoBlob ? await blobToDataUrl(rawMeta.logoBlob) : null,
  };

  const serializedQuestions = await serializeQuestions(dbQuestions);

  const serializedHistory: SerializedHistoryEntry[] = await Promise.all(
    dbHistory.map(async (entry) => ({
      id: entry.id,
      label: entry.label,
      kind: entry.kind,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      metadata: {
        ...entry.metadata,
        logoUrl: null,
        logoDataUrl: entry.metadata.logoBlob ? await blobToDataUrl(entry.metadata.logoBlob) : null,
      },
      questions: await serializeQuestions(entry.questions),
      docMode: entry.docMode,
      rawMarkdown: entry.rawMarkdown,
      markdownDocTitle: entry.markdownDocTitle,
      markdownCells: entry.markdownCells ? await serializeMarkdownCells(entry.markdownCells) : undefined,
    }))
  );

  const rawMdState = dbMdSetting?.value as DBMarkdownDocState | undefined;
  const serializedMarkdownDoc: SerializedMarkdownDoc | null = rawMdState
    ? {
        rawMarkdown: rawMdState.rawMarkdown || '',
        markdownDocTitle: rawMdState.markdownDocTitle || '',
        cells: await serializeMarkdownCells(rawMdState.cells || []),
        updatedAt: rawMdState.updatedAt || Date.now(),
      }
    : null;

  return {
    version: 1,
    exportedAt: Date.now(),
    metadata: cleanMeta,
    questions: serializedQuestions,
    coursePresets: dbPresets.map((p) => ({
      id: p.id,
      title: p.title,
      code: p.code,
      faculty: p.faculty,
    })),
    history: serializedHistory,
    markdownDoc: serializedMarkdownDoc,
  };
}

export async function restoreVaultToDB(vault: LabVaultData): Promise<void> {
  const logoBlob = vault.metadata.logoDataUrl ? dataUrlToBlob(vault.metadata.logoDataUrl) : null;
  const { logoDataUrl: _ignored, ...metaFields } = vault.metadata;
  const dbMeta: DBMetadata = {
    ...metaFields,
    logoUrl: null,
    id: 1,
    logoBlob,
  };

  const dbQuestions = deserializeQuestions(vault.questions || []);
  const dbPresets: DBCoursePreset[] = (vault.coursePresets || []).map((p) => ({
    id: p.id,
    title: p.title,
    code: p.code,
    faculty: p.faculty,
  }));

  const dbHistory: DBHistoryEntry[] = (vault.history || []).map((entry) => {
    const entryLogoBlob = entry.metadata.logoDataUrl ? dataUrlToBlob(entry.metadata.logoDataUrl) : null;
    const { logoDataUrl: _eIgnored, ...entryMeta } = entry.metadata;
    return {
      id: entry.id,
      label: entry.label,
      kind: entry.kind,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      metadata: {
        ...entryMeta,
        logoUrl: null,
        logoBlob: entryLogoBlob,
      },
      questions: deserializeQuestions(entry.questions || []),
      docMode: entry.docMode,
      rawMarkdown: entry.rawMarkdown,
      markdownDocTitle: entry.markdownDocTitle,
      markdownCells: entry.markdownCells ? deserializeMarkdownCells(entry.markdownCells) : undefined,
    };
  });

  await db.transaction('rw', [db.metadata, db.questions, db.coursePresets, db.history, db.settings], async () => {
    await db.metadata.put(dbMeta);

    await db.questions.clear();
    if (dbQuestions.length > 0) {
      await db.questions.bulkPut(dbQuestions);
    }

    await db.coursePresets.clear();
    if (dbPresets.length > 0) {
      await db.coursePresets.bulkPut(dbPresets);
    }

    await db.history.clear();
    if (dbHistory.length > 0) {
      await db.history.bulkPut(dbHistory);
    }

    if (vault.markdownDoc) {
      await db.settings.put({
        key: ACTIVE_MARKDOWN_SETTING_KEY,
        value: {
          rawMarkdown: vault.markdownDoc.rawMarkdown || '',
          markdownDocTitle: vault.markdownDoc.markdownDocTitle || '',
          cells: deserializeMarkdownCells(vault.markdownDoc.cells || []),
          updatedAt: vault.markdownDoc.updatedAt || Date.now(),
        } satisfies DBMarkdownDocState,
      });
    }
  });
}

export async function pickSyncFolder(): Promise<DirectoryHandleWithPerms> {
  const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker;
  if (!picker) {
    throw new Error('File System Access API is not supported in this browser.');
  }
  return picker({
    id: 'lab-sheet-creator-backup',
    mode: 'readwrite',
    startIn: 'documents',
  });
}

export async function verifyFolderPermission(
  handle: DirectoryHandleWithPerms,
  requestIfNeeded: boolean
): Promise<FolderPermissionState> {
  try {
    const current = await handle.queryPermission({ mode: 'readwrite' });
    if (current === 'granted') return 'granted';
    if (!requestIfNeeded) return current;
    return await handle.requestPermission({ mode: 'readwrite' });
  } catch (err) {
    console.error('Folder permission check failed:', err);
    return 'denied';
  }
}

export async function writeVaultToFolder(
  handle: DirectoryHandleWithPerms,
  vault: LabVaultData
): Promise<void> {
  const fileHandle = await handle.getFileHandle(VAULT_FILE_NAME, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(vault, null, 2));
  await writable.close();
}

export async function readVaultFromFolder(
  handle: DirectoryHandleWithPerms
): Promise<LabVaultData | null> {
  try {
    const fileHandle = await handle.getFileHandle(VAULT_FILE_NAME, { create: false });
    const file = await fileHandle.getFile();
    const text = await file.text();
    const parsed = JSON.parse(text) as LabVaultData;
    if (!parsed || parsed.version !== 1 || !parsed.metadata) {
      return null;
    }
    return parsed;
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'NotFoundError') {
      return null;
    }
    throw err;
  }
}

export function downloadVaultJson(vault: LabVaultData): void {
  const json = JSON.stringify(vault, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lab-sheet-vault-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseVaultJsonFile(file: File): Promise<LabVaultData> {
  const text = await file.text();
  const parsed = JSON.parse(text) as LabVaultData;
  if (!parsed || parsed.version !== 1 || !parsed.metadata) {
    throw new Error('Invalid Lab Sheet Vault file.');
  }
  return parsed;
}
