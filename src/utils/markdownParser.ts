import { LabQuestion, LabMetadata, MarkdownDocCell } from '../store';
import { stripHtmlBreaks, stripInlineMarkdown } from './markdownFormatter';

export interface MarkdownParseResult {
  metadataUpdates: Partial<LabMetadata>;
  questions: LabQuestion[];
  stats: {
    subheadingsCount: number;
    questionsCount: number;
    codeBlocksCount: number;
  };
}

/**
 * Parses markdown text into Lab questions, subheadings, code snippets, and optional cover metadata.
 */
export function parseMarkdownToLab(markdown: string): MarkdownParseResult {
  const metadataUpdates: Partial<LabMetadata> = {};
  let content = markdown.trim();

  // 1. Extract YAML frontmatter if present (between leading --- and ---)
  const frontmatterMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (frontmatterMatch) {
    const yaml = frontmatterMatch[1];
    content = content.slice(frontmatterMatch[0].length).trim();

    const lines = yaml.split(/\r?\n/);
    for (const line of lines) {
      const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (kv) {
        const key = kv[1].toLowerCase().replace(/[-_]/g, '');
        const val = kv[2].trim().replace(/^['"]|['"]$/g, '');

        if (key === 'labnumber' || key === 'lab' || key === 'number' || key === 'sheetnumber') {
          metadataUpdates.labNumber = val;
        } else if (key === 'title' || key === 'labtitle') {
          metadataUpdates.title = val;
        } else if (key === 'coursecode' || key === 'course') {
          metadataUpdates.courseCode = val;
        } else if (key === 'coursetitle') {
          metadataUpdates.courseTitle = val;
        } else if (key === 'studentname' || key === 'name' || key === 'author') {
          metadataUpdates.studentName = val;
        } else if (key === 'rollnumber' || key === 'roll' || key === 'rollno') {
          metadataUpdates.rollNumber = val;
        } else if (key === 'semester' || key === 'sem') {
          metadataUpdates.semester = val;
        } else if (key === 'academicyear' || key === 'year') {
          metadataUpdates.academicYear = val;
        } else if (key === 'batch') {
          metadataUpdates.batch = val;
        } else if (key === 'campus') {
          metadataUpdates.campus = val;
        } else if (key === 'coordinatorname' || key === 'coordinator' || key === 'faculty') {
          metadataUpdates.coordinatorName = val;
        } else if (key === 'assignmenttype' || key === 'type') {
          metadataUpdates.assignmentType = val;
        } else if (key === 'dateofsubmission' || key === 'date') {
          metadataUpdates.dateOfSubmission = val;
        }
      }
    }
  }

  // Check if first line is H1 (# Title) and title not set
  const h1Match = content.match(/^#\s+([^\r\n]+)\r?\n?/);
  if (h1Match && !metadataUpdates.title) {
    metadataUpdates.title = stripInlineMarkdown(h1Match[1].trim(), 'html');
    const labNumMatch = metadataUpdates.title.match(/(?:Lab|Assignment|Experiment|Sheet)\s*#?(\d+)/i);
    if (labNumMatch && !metadataUpdates.labNumber) {
      metadataUpdates.labNumber = labNumMatch[1];
    }
    content = content.slice(h1Match[0].length).trim();
  }

  const questions: LabQuestion[] = [];
  const lines = content.split(/\r?\n/);
  let i = 0;

  let currentQuestion: LabQuestion | null = null;
  let textBuffer: string[] = [];

  const cleanBufferText = (buf: string[]): string => {
    const joined = buf.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return joined;
  };

  const finalizeCurrent = () => {
    const extraText = cleanBufferText(textBuffer);
    textBuffer = [];

    if (currentQuestion) {
      const hasAttachment = Boolean(currentQuestion.codeSnippet || currentQuestion.screenshotUrl);

      // If currentQuestion already has a code block or image, trailing text (e.g. Observation/Note)
      // must follow AFTER it as its own block so top-to-bottom order is preserved.
      if (hasAttachment) {
        if (
          currentQuestion.type === 'subheading' ||
          currentQuestion.questionText.trim() ||
          currentQuestion.codeSnippet ||
          currentQuestion.screenshotUrl
        ) {
          questions.push(currentQuestion);
        }
        currentQuestion = null;

        if (extraText) {
          questions.push({
            id: crypto.randomUUID(),
            prefix: '',
            questionText: extraText,
            screenshotUrl: null,
            type: 'question',
          });
        }
        return;
      }

      if (extraText) {
        currentQuestion.questionText = currentQuestion.questionText
          ? currentQuestion.questionText + '\n\n' + extraText
          : extraText;
      }

      if (
        currentQuestion.type === 'subheading' ||
        currentQuestion.questionText.trim() ||
        currentQuestion.codeSnippet ||
        currentQuestion.screenshotUrl
      ) {
        questions.push(currentQuestion);
      }
      currentQuestion = null;
    } else if (extraText) {
      questions.push({
        id: crypto.randomUUID(),
        prefix: '',
        questionText: extraText,
        screenshotUrl: null,
        type: 'question',
      });
    }
  };

  while (i < lines.length) {
    const rawLine = lines[i];
    const cleanRawLine = stripHtmlBreaks(rawLine);
    const trimmed = cleanRawLine.trim();

    // 1. Check for code fence (``` or ~~~), preserving inner indentation relative to fence
    const codeFenceMatch = rawLine.match(/^(\s*)(```|~~~)(.*)$/);
    if (codeFenceMatch) {
      const fenceIndent = codeFenceMatch[1];
      const fenceMarker = codeFenceMatch[2];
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
      const codeSnippet = codeLines.join('\n').trimEnd();

      if (
        currentQuestion &&
        currentQuestion.type === 'question' &&
        !currentQuestion.codeSnippet &&
        !currentQuestion.screenshotUrl
      ) {
        const extra = cleanBufferText(textBuffer);
        textBuffer = [];
        if (extra) {
          currentQuestion.questionText = currentQuestion.questionText
            ? currentQuestion.questionText + '\n\n' + extra
            : extra;
        }
        currentQuestion.codeSnippet = codeSnippet;
      } else {
        // Keep preceding label (like "**Sample Output:**") paired with this new code block
        const pendingIntro = cleanBufferText(textBuffer);
        textBuffer = [];
        finalizeCurrent();
        currentQuestion = {
          id: crypto.randomUUID(),
          prefix: '',
          questionText: pendingIntro,
          codeSnippet,
          screenshotUrl: null,
          type: 'question',
        };
      }
      continue;
    }

    // 2. Skip standalone horizontal rules (---, ***, ___)
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      i++;
      continue;
    }

    // 3. Check for Headings (# .. ######)
    const headingMatch = rawLine.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();

      if (level >= 4) {
        // Minor heading (e.g. "#### Commands" right under "### Task 1:") stays inside
        // an active prefixed Task/Step question; otherwise starts a clean H4 card.
        if (
          currentQuestion &&
          currentQuestion.type === 'question' &&
          currentQuestion.prefix &&
          !currentQuestion.questionText.includes('\n#### ') &&
          !currentQuestion.codeSnippet &&
          !currentQuestion.screenshotUrl
        ) {
          textBuffer.push(`#### ${headingText}`);
        } else {
          finalizeCurrent();
          currentQuestion = {
            id: crypto.randomUUID(),
            prefix: '',
            questionText: `#### ${headingText}`,
            screenshotUrl: null,
            type: 'question',
          };
        }
        i++;
        continue;
      }

      // H2 or H3: check if explicitly formatted as a Step / Task / Q# / H2 numbered question
      const stepTaskMatch = headingText.match(
        /^([Qq]\d+[\.:]?|(?:Task|Step|Exercise|Experiment|Problem)\s*\d+[\.:]?)\s*(.*)/
      );
      const h2NumMatch = level === 2 ? headingText.match(/^(\d+[\.\)])\s+(.*)/) : null;
      const qMatch = stepTaskMatch || h2NumMatch;

      if (qMatch) {
        finalizeCurrent();
        currentQuestion = {
          id: crypto.randomUUID(),
          prefix: qMatch[1],
          questionText: qMatch[2].trim(),
          screenshotUrl: null,
          type: 'question',
        };
      } else {
        finalizeCurrent();
        questions.push({
          id: crypto.randomUUID(),
          prefix: '',
          questionText: stripInlineMarkdown(headingText, 'html'),
          screenshotUrl: null,
          type: 'subheading',
        });
      }
      i++;
      continue;
    }

    // 4. Check for Blockquote (> ...), with special handling for Screenshot Placeholders
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const qTrimmed = lines[i].trim();
        if (!qTrimmed.startsWith('>')) break;
        const inner = stripHtmlBreaks(qTrimmed.replace(/^>\s?/, '')).trim();
        if (inner || (quoteLines.length > 0 && quoteLines[quoteLines.length - 1] !== '')) {
          quoteLines.push(inner);
        }
        i++;
      }
      while (quoteLines.length > 0 && quoteLines[quoteLines.length - 1] === '') {
        quoteLines.pop();
      }

      if (quoteLines.length > 0) {
        const isScreenshotPlaceholder = /screenshot\s*placeholder/i.test(quoteLines.join('\n'));
        const formattedQuote = quoteLines.map((l) => (l ? `> ${l}` : '>')).join('\n');

        if (isScreenshotPlaceholder) {
          finalizeCurrent();
          questions.push({
            id: crypto.randomUUID(),
            prefix: '',
            questionText: formattedQuote,
            screenshotUrl: null,
            type: 'question',
          });
        } else {
          textBuffer.push(formattedQuote);
        }
      }
      continue;
    }

    // 5. Check for Image tag: ![alt](url)
    const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)/);
    if (imgMatch) {
      const imgUrl = imgMatch[2].trim();
      if (currentQuestion && currentQuestion.type === 'question' && !currentQuestion.screenshotUrl) {
        const extra = cleanBufferText(textBuffer);
        textBuffer = [];
        if (extra) {
          if (!currentQuestion.codeSnippet) {
            currentQuestion.questionText = currentQuestion.questionText
              ? currentQuestion.questionText + '\n\n' + extra
              : extra;
          } else {
            finalizeCurrent();
            currentQuestion = {
              id: crypto.randomUUID(),
              prefix: '',
              questionText: extra,
              screenshotUrl: imgUrl,
              type: 'question',
            };
            i++;
            continue;
          }
        }
        currentQuestion.screenshotUrl = imgUrl;
      } else {
        const pendingIntro = cleanBufferText(textBuffer);
        textBuffer = [];
        finalizeCurrent();
        currentQuestion = {
          id: crypto.randomUUID(),
          prefix: '',
          questionText: pendingIntro,
          screenshotUrl: imgUrl,
          type: 'question',
        };
      }
      i++;
      continue;
    }

    // 6. Check for top-level Question / numbered item in body text (unindented)
    const questionMatch = cleanRawLine.match(
      /^(\d+[\.\)]|[Qq]\d+[\.:]?|(?:Task|Step|Exercise|Experiment|Problem)\s*\d+[\.:]?)\s+(.*)/
    );
    if (questionMatch) {
      finalizeCurrent();
      currentQuestion = {
        id: crypto.randomUUID(),
        prefix: questionMatch[1],
        questionText: questionMatch[2].trim(),
        screenshotUrl: null,
        type: 'question',
      };
      i++;
      continue;
    }

    // 7. Normal text lines (including tables, lists, math blocks, paragraphs)
    if (trimmed.length > 0) {
      // If inside a numbered/prefixed question, normalize 2-4 space prose continuation indent
      // while keeping nested list item indentation intact
      const isNestedListItem = /^\s+[*\-+]\s+/.test(cleanRawLine) || /^\s+\d+[\.\)]\s+/.test(cleanRawLine);
      if (currentQuestion && !isNestedListItem && /^\s{1,4}\S/.test(cleanRawLine)) {
        textBuffer.push(trimmed);
      } else {
        textBuffer.push(cleanRawLine.trimEnd());
      }
    } else {
      // Preserve single blank line separator inside textBuffer (don't flush prematurely before code fences)
      if (textBuffer.length > 0 && textBuffer[textBuffer.length - 1] !== '') {
        textBuffer.push('');
      }
    }

    i++;
  }

  finalizeCurrent();

  // Calculate statistics
  let subheadingsCount = 0;
  let questionsCount = 0;
  let codeBlocksCount = 0;

  for (const q of questions) {
    if (q.type === 'subheading') {
      subheadingsCount++;
    } else {
      questionsCount++;
      if (q.codeSnippet) codeBlocksCount++;
    }
  }

  return {
    metadataUpdates,
    questions,
    stats: {
      subheadingsCount,
      questionsCount,
      codeBlocksCount,
    },
  };
}

/**
 * Generates sample markdown demonstrating headers, questions, and code blocks.
 */
export interface MarkdownDocParseResult {
  metadataUpdates: Partial<LabMetadata>;
  firstHeadingTitle: string;
  cells: MarkdownDocCell[];
}

/**
 * Parses Markdown into a normal document sequence of editable text, code, and screenshot cells
 * without forcing Lab-Sheet question prefixes or section banners.
 */
export function parseMarkdownToDocCells(markdown: string): MarkdownDocParseResult {
  const metadataUpdates: Partial<LabMetadata> = {};
  let content = markdown.trim();

  // Extract optional YAML frontmatter
  const frontmatterMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (frontmatterMatch) {
    const yaml = frontmatterMatch[1];
    content = content.slice(frontmatterMatch[0].length).trim();

    for (const line of yaml.split(/\r?\n/)) {
      const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (kv) {
        const key = kv[1].toLowerCase().replace(/[-_]/g, '');
        const val = kv[2].trim().replace(/^['"]|['"]$/g, '');
        if (key === 'labnumber' || key === 'lab' || key === 'number' || key === 'sheetnumber') {
          metadataUpdates.labNumber = val;
        } else if (key === 'title' || key === 'labtitle') {
          metadataUpdates.title = val;
        } else if (key === 'coursecode' || key === 'course') {
          metadataUpdates.courseCode = val;
        } else if (key === 'coursetitle') {
          metadataUpdates.courseTitle = val;
        } else if (key === 'studentname' || key === 'name' || key === 'author') {
          metadataUpdates.studentName = val;
        } else if (key === 'rollnumber' || key === 'roll' || key === 'rollno') {
          metadataUpdates.rollNumber = val;
        } else if (key === 'semester' || key === 'sem') {
          metadataUpdates.semester = val;
        } else if (key === 'academicyear' || key === 'year') {
          metadataUpdates.academicYear = val;
        } else if (key === 'batch') {
          metadataUpdates.batch = val;
        } else if (key === 'campus') {
          metadataUpdates.campus = val;
        } else if (key === 'coordinatorname' || key === 'coordinator' || key === 'faculty') {
          metadataUpdates.coordinatorName = val;
        } else if (key === 'assignmenttype' || key === 'type') {
          metadataUpdates.assignmentType = val;
        } else if (key === 'dateofsubmission' || key === 'date') {
          metadataUpdates.dateOfSubmission = val;
        }
      }
    }
  }

  const cells: MarkdownDocCell[] = [];
  let firstHeadingTitle = metadataUpdates.title || '';

  if (!content) {
    return { metadataUpdates, firstHeadingTitle, cells };
  }

  const lines = content.split(/\r?\n/);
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

    // 3. Heading (# .. ######) — stays in document as its own heading cell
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
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const qTrimmed = lines[i].trim();
        if (!qTrimmed.startsWith('>')) break;
        const inner = stripHtmlBreaks(qTrimmed.replace(/^>\s?/, '')).trim();
        if (inner || (quoteLines.length > 0 && quoteLines[quoteLines.length - 1] !== '')) {
          quoteLines.push(inner);
        }
        i++;
      }
      while (quoteLines.length > 0 && quoteLines[quoteLines.length - 1] === '') {
        quoteLines.pop();
      }
      if (quoteLines.length > 0) {
        const isScreenshotPlaceholder = /screenshot\s*placeholder/i.test(quoteLines.join('\n'));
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

1. Write a C program to create a child process using fork() and display parent and child PIDs.
Here is the implementation using fork() and getpid():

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

2. Explain the state of an Orphan process and demonstrate how it is adopted by init/systemd.
An orphan process is a computer process whose parent process has finished or terminated, though it remains running itself.

\`\`\`bash
# Compile and run in background
gcc orphan.c -o orphan
./orphan &
ps -ef | grep orphan
\`\`\`

## Section 2: IPC Mechanisms

3. Implement Pipe communication between parent and child processes.

\`\`\`c
#include <stdio.h>
#include <unistd.h>
#include <string.h>

int main() {
    int fd[2];
    char write_msg[] = "Hello from parent!";
    char read_msg[100];

    if (pipe(fd) == -1) return 1;

    pid_t pid = fork();
    if (pid > 0) {
        close(fd[0]);
        write(fd[1], write_msg, strlen(write_msg) + 1);
        close(fd[1]);
    } else {
        close(fd[1]);
        read(fd[0], read_msg, sizeof(read_msg));
        printf("Child received: %s\\n", read_msg);
        close(fd[0]);
    }
    return 0;
}
\`\`\`
`;
