import Dexie, { Table } from 'dexie';
import type { LabMetadata } from './store';

export interface DBQuestion {
  id: string;
  order: number;
  prefix: string;
  questionText: string;
  imageBlob: Blob | null;
  codeSnippet?: string;
  type?: 'question' | 'subheading';
}

export interface DBMarkdownDocCell {
  id: string;
  order: number;
  kind: 'text' | 'code' | 'screenshot';
  content: string;
  language?: string;
  imageBlob: Blob | null;
}

export interface DBMarkdownDocState {
  rawMarkdown: string;
  markdownDocTitle: string;
  cells: DBMarkdownDocCell[];
  updatedAt: number;
}

export interface DBMetadata extends LabMetadata {
  id: number;
  logoBlob?: Blob | null;
}

export interface DBCoursePreset {
  id: string;
  title: string;
  code: string;
  faculty: string;
}

export interface DBHistoryMetadata extends LabMetadata {
  logoBlob?: Blob | null;
}

export interface DBHistoryEntry {
  id: string;
  label: string;
  kind: 'autosave' | 'snapshot';
  createdAt: number;
  updatedAt: number;
  metadata: DBHistoryMetadata;
  questions: DBQuestion[];
  docMode?: 'lab' | 'markdown';
  rawMarkdown?: string;
  markdownDocTitle?: string;
  markdownCells?: DBMarkdownDocCell[];
}

export interface DBSetting {
  key: string;
  value: unknown;
}

export class LabDatabase extends Dexie {
  metadata!: Table<DBMetadata>;
  questions!: Table<DBQuestion>;
  coursePresets!: Table<DBCoursePreset>;
  history!: Table<DBHistoryEntry>;
  settings!: Table<DBSetting>;

  constructor() {
    super('LabDatabase');
    
    this.version(1).stores({
      metadata: 'id',
      questions: 'id, order',
    });

    this.version(2).stores({
      metadata: 'id',
      questions: 'id, order',
    }).upgrade(tx => {
      return tx.table('questions').toCollection().modify(q => {
        q.prefix = String(q.order) + ".";
      });
    });

    this.version(3).upgrade(tx => {
      // Clear metadata because the schema changed significantly
      return tx.table('metadata').clear();
    });

    this.version(4).stores({
      metadata: 'id',
      questions: 'id, order',
    });

    this.version(5).stores({
      metadata: 'id',
      questions: 'id, order',
      coursePresets: 'id',
    });

    this.version(6).stores({
      metadata: 'id',
      questions: 'id, order',
      coursePresets: 'id',
      history: 'id, updatedAt, kind',
    });

    this.version(7).stores({
      metadata: 'id',
      questions: 'id, order',
      coursePresets: 'id',
      history: 'id, updatedAt, kind',
      settings: 'key',
    });
  }
}

export const db = new LabDatabase();

