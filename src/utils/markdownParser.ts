import { LabMetadata, MarkdownDocCell } from '../store';
import {
  parseBlockquoteLines,
  stripHtmlBreaks,
  stripInlineMarkdown,
} from './markdownFormatter';

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const FRONTMATTER_KEY_MAP: Record<string, keyof LabMetadata> = {
  labnumber: 'labNumber',
  lab: 'labNumber',
  number: 'labNumber',
  sheetnumber: 'labNumber',
  title: 'title',
  labtitle: 'title',
  coursecode: 'courseCode',
  course: 'courseCode',
  coursetitle: 'courseTitle',
  studentname: 'studentName',
  name: 'studentName',
  author: 'studentName',
  rollnumber: 'rollNumber',
  roll: 'rollNumber',
  rollno: 'rollNumber',
  semester: 'semester',
  sem: 'semester',
  academicyear: 'academicYear',
  year: 'academicYear',
  batch: 'batch',
  campus: 'campus',
  coordinatorname: 'coordinatorName',
  coordinator: 'coordinatorName',
  faculty: 'coordinatorName',
  assignmenttype: 'assignmentType',
  type: 'assignmentType',
  dateofsubmission: 'dateOfSubmission',
  date: 'dateOfSubmission',
};

export interface FrontmatterExtractResult {
  metadataUpdates: Partial<LabMetadata>;
  body: string;
  rawFrontmatter: string;
}

/**
 * Extracts optional YAML frontmatter metadata from the top of a Markdown document.
 */
export function extractFrontmatter(markdown: string): FrontmatterExtractResult {
  const trimmed = markdown.trim();
  const match = trimmed.match(FRONTMATTER_REGEX);
  if (!match) {
    return { metadataUpdates: {}, body: trimmed, rawFrontmatter: '' };
  }

  const metadataUpdates: Partial<LabMetadata> = {};
  const yaml = match[1];
  const body = trimmed.slice(match[0].length).trim();

  for (const line of yaml.split(/\r?\n/)) {
    const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const normalizedKey = kv[1].toLowerCase().replace(/[-_]/g, '');
    const field = FRONTMATTER_KEY_MAP[normalizedKey];
    if (field) {
      (metadataUpdates as Record<string, string>)[field] = kv[2]
        .trim()
        .replace(/^['"]|['"]$/g, '');
    }
  }

  return {
    metadataUpdates,
    body,
    rawFrontmatter: `---\n${yaml}\n---`,
  };
}

export interface MarkdownDocParseResult {
  metadataUpdates: Partial<LabMetadata>;
  firstHeadingTitle: string;
  cells: MarkdownDocCell[];
}

/**
 * Parses Markdown into a document sequence of editable text, code, and screenshot cells.
 */
export function parseMarkdownToDocCells(markdown: string): MarkdownDocParseResult {
  const { metadataUpdates, body } = extractFrontmatter(markdown);
  const cells: MarkdownDocCell[] = [];
  let firstHeadingTitle = metadataUpdates.title || '';

  if (!body) {
    return { metadataUpdates, firstHeadingTitle, cells };
  }

  const lines = body.split(/\r?\n/);
  let i = 0;
  let textBuf: string[] = [];

  const flushText = () => {
    const joined = textBuf.join('\n').trim();
    textBuf = [];
    if (joined) {
      cells.push({
        id: crypto.randomUUID(),
        kind: 'text',
        content: joined,
      });
    }
  };

  while (i < lines.length) {
    const rawLine = lines[i];
    const cleanLine = stripHtmlBreaks(rawLine);
    const trimmed = cleanLine.trim();

    // 1. Code fence (``` or ~~~)
    const fenceMatch = rawLine.match(/^(\s*)(```|~~~)(.*)$/);
    if (fenceMatch) {
      flushText();
      const fenceIndent = fenceMatch[1];
      const fenceMarker = fenceMatch[2];
      const language = fenceMatch[3].trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length) {
        if (lines[i].trim().startsWith(fenceMarker)) {
          i++;
          break;
        }
        let codeLine = lines[i];
        if (fenceIndent.length > 0 && codeLine.startsWith(fenceIndent)) {
          codeLine = codeLine.slice(fenceIndent.length);
        }
        codeLines.push(codeLine);
        i++;
      }
      cells.push({
        id: crypto.randomUUID(),
        kind: 'code',
        language,
        content: codeLines.join('\n').trimEnd(),
      });
      continue;
    }

    // 2. Blank line separates text blocks into individual editable cells
    if (!trimmed) {
      flushText();
      i++;
      continue;
    }

    // 3. Heading (# .. ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      flushText();
      if (headingMatch[1].length === 1 && !firstHeadingTitle) {
        firstHeadingTitle = stripInlineMarkdown(headingMatch[2].trim(), 'html');
        if (!metadataUpdates.title) {
          metadataUpdates.title = firstHeadingTitle;
        }
      }
      cells.push({
        id: crypto.randomUUID(),
        kind: 'text',
        content: `${headingMatch[1]} ${headingMatch[2].trim()}`,
      });
      i++;
      continue;
    }

    // 4. Horizontal rule (---, ***, ___)
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushText();
      cells.push({
        id: crypto.randomUUID(),
        kind: 'text',
        content: '---',
      });
      i++;
      continue;
    }

    // 5. Block math ($$ ... $$)
    if (trimmed.startsWith('$$')) {
      flushText();
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        cells.push({
          id: crypto.randomUUID(),
          kind: 'text',
          content: trimmed,
        });
        i++;
        continue;
      }
      const mathLines: string[] = [trimmed];
      i++;
      while (i < lines.length) {
        const l = lines[i].trim();
        mathLines.push(l);
        i++;
        if (l.endsWith('$$')) break;
      }
      cells.push({
        id: crypto.randomUUID(),
        kind: 'text',
        content: mathLines.join('\n'),
      });
      continue;
    }

    // 6. Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      flushText();
      const { quoteLines, nextIndex, isScreenshotPlaceholder } = parseBlockquoteLines(lines, i);
      i = nextIndex;
      if (quoteLines.length > 0) {
        if (isScreenshotPlaceholder) {
          cells.push({
            id: crypto.randomUUID(),
            kind: 'screenshot',
            content: quoteLines.map((l) => stripInlineMarkdown(l, 'html')).filter(Boolean).join('\n'),
            screenshotUrl: null,
          });
        } else {
          cells.push({
            id: crypto.randomUUID(),
            kind: 'text',
            content: quoteLines.map((l) => (l ? `> ${l}` : '>')).join('\n'),
          });
        }
      }
      continue;
    }

    // 7. Standalone image ![alt](url)
    const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
    if (imgMatch) {
      flushText();
      cells.push({
        id: crypto.randomUUID(),
        kind: 'screenshot',
        content: imgMatch[1].trim(),
        screenshotUrl: imgMatch[2].trim() || null,
      });
      i++;
      continue;
    }

    // 8. Normal text / list / table line
    textBuf.push(cleanLine.trimEnd());
    i++;
  }

  flushText();
  return { metadataUpdates, firstHeadingTitle, cells };
}

/**
 * Serializes `MarkdownDocCell[]` back to raw Markdown while preserving any leading YAML frontmatter,
 * keeping the Raw `.md` pane and Document & Shots pane synchronized.
 */
export function serializeCellsToMarkdown(
  cells: MarkdownDocCell[],
  existingRawMarkdown = ''
): string {
  const { rawFrontmatter } = extractFrontmatter(existingRawMarkdown);
  let shotCounter = 0;

  const chunks = cells
    .map((cell) => {
      if (cell.kind === 'code') {
        const lang = (cell.language || '').trim();
        return `\`\`\`${lang}\n${cell.content.trimEnd()}\n\`\`\``;
      }

      if (cell.kind === 'screenshot') {
        if (cell.screenshotUrl) {
          shotCounter += 1;
          const caption = cell.content.trim();
          const urlRef = cell.screenshotUrl.startsWith('blob:')
            ? `local-screenshot-${shotCounter}`
            : cell.screenshotUrl;
          return `![${caption}](${urlRef})`;
        }
        const lines = cell.content
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === 0) {
          return '> **[Screenshot Placeholder]**';
        }
        const hasTag = /screenshot\s*placeholder/i.test(lines.join('\n'));
        const prefixed = hasTag ? lines : ['**[Screenshot Placeholder]**', ...lines];
        return prefixed.map((l) => `> ${l}`).join('\n');
      }

      return cell.content.trim();
    })
    .filter(Boolean);

  const body = chunks.join('\n\n');
  if (rawFrontmatter && body) {
    return `${rawFrontmatter}\n\n${body}`;
  }
  return rawFrontmatter || body;
}

export const SAMPLE_MARKDOWN = `---
labNumber: "1"
title: "Linux System Calls & Process Management"
courseCode: "21CSE211"
courseTitle: "Operating Systems Lab"
studentName: "John Doe"
rollNumber: "CB.EN.U4CSE21001"
batch: "CSE-A"
semester: "4"
academicYear: "2025-2026"
campus: "Amrita School of Computing"
assignmentType: "LAB"
coordinatorName: "Dr. Faculty Name"
dateOfSubmission: "2026-06-15"
---

# Lab 1: Linux Process Management

## Section 1: Process Creation

Write a C program to create a child process using \`fork()\` and display parent and child PIDs.

\`\`\`c
#include <stdio.h>
#include <unistd.h>
#include <sys/types.h>

int main() {
    pid_t pid = fork();

    if (pid < 0) {
        fprintf(stderr, "Fork failed\\n");
        return 1;
    } else if (pid == 0) {
        printf("Child Process: PID = %d, Parent PID = %d\\n", getpid(), getppid());
    } else {
        printf("Parent Process: PID = %d, Child PID = %d\\n", getpid(), pid);
    }
    return 0;
}
\`\`\`

> **[Screenshot Placeholder]**
> Paste terminal output showing parent and child PIDs here.

## Section 2: IPC & Complexity Comparison

| Mechanism | Direction | Typical Complexity |
| :--- | :---: | ---: |
| Anonymous Pipe | Unidirectional | $O(n)$ |
| Shared Memory | Bidirectional | $O(1)$ |
`;
