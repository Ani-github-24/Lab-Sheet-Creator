export type RenderMode = 'pdf' | 'html';

export interface InlineSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  math?: boolean;
}

export interface TableBlock {
  type: 'table';
  headers: string[];
  alignments: ('left' | 'center' | 'right')[];
  rows: string[][];
}

export interface ListItem {
  marker: string;
  ordered: boolean;
  indent: number;
  text: string;
}

export type MarkdownBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'hr' }
  | { type: 'mathBlock'; content: string }
  | { type: 'blockquote'; lines: string[]; isScreenshotPlaceholder: boolean }
  | { type: 'list'; items: ListItem[] }
  | TableBlock
  | { type: 'paragraph'; text: string };

const WIN_ANSI_EXTRAS = new Set<number>([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030,
  0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022,
  0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

const PDF_CHAR_REPLACEMENTS: Record<string, string> = {
  '≥': '>=',
  '≤': '<=',
  '≠': '!=',
  '≈': '~=',
  '≡': '===',
  '⊕': '(+)',
  '⊗': '(x)',
  '→': '->',
  '←': '<-',
  '⇒': '=>',
  '⇔': '<=>',
  '↔': '<->',
  '⌊': 'floor(',
  '⌋': ')',
  '⌈': 'ceil(',
  '⌉': ')',
  '✓': '[v]',
  '✔': '[v]',
  '✕': '[x]',
  '✖': '[x]',
  '★': '*',
  '☆': '*',
  '●': '*',
  '◦': '-',
  '▪': '-',
  'Σ': 'Sigma',
  'σ': 'sigma',
  'π': 'pi',
  'θ': 'theta',
  'λ': 'lambda',
  'α': 'alpha',
  'β': 'beta',
  'γ': 'gamma',
  'δ': 'delta',
  'Ω': 'Omega',
  'ω': 'omega',
  '∞': 'inf',
  '√': 'sqrt',
  '₀': '_0',
  '₁': '_1',
  '₂': '_2',
  '₃': '_3',
  '₄': '_4',
  '₅': '_5',
  '₆': '_6',
  '₇': '_7',
  '₈': '_8',
  '₉': '_9',
};

/**
 * Ensures text uses only characters safely supported by PDFKit standard Type1 fonts (WinAnsi).
 */
export function sanitizeForPdf(input: string): string {
  if (!input) return '';
  let out = '';
  for (const ch of input) {
    if (PDF_CHAR_REPLACEMENTS[ch]) {
      out += PDF_CHAR_REPLACEMENTS[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff) ||
      WIN_ANSI_EXTRAS.has(code)
    ) {
      out += ch;
    }
  }
  return out;
}

/**
 * Finds the matching closing brace '}' starting from openBraceIdx.
 */
function findMatchingBrace(str: string, openBraceIdx: number): number {
  let depth = 0;
  for (let i = openBraceIdx; i < str.length; i++) {
    if (str[i] === '{' && str[i - 1] !== '\\') {
      depth++;
    } else if (str[i] === '}' && str[i - 1] !== '\\') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Replaces LaTeX commands taking 1 brace argument, handling nested braces.
 */
function replaceBraceCommand(
  input: string,
  commandRegex: RegExp,
  replacer: (inner: string) => string
): string {
  let result = input;
  let safety = 0;
  while (safety++ < 50) {
    const match = commandRegex.exec(result);
    if (!match) break;
    const cmdStart = match.index;
    const openIdx = cmdStart + match[0].length - 1;
    const closeIdx = findMatchingBrace(result, openIdx);
    if (closeIdx === -1) break;
    const inner = result.slice(openIdx + 1, closeIdx);
    const replacement = replacer(inner);
    result = result.slice(0, cmdStart) + replacement + result.slice(closeIdx + 1);
    commandRegex.lastIndex = 0;
  }
  return result;
}

/**
 * Replaces \frac{A}{B} with readable division, handling nested braces.
 */
function replaceFracCommand(input: string): string {
  let result = input;
  let safety = 0;
  const fracRegex = /\\(?:d?frac)\s*\{/;
  while (safety++ < 30) {
    const match = fracRegex.exec(result);
    if (!match) break;
    const cmdStart = match.index;
    const numOpen = cmdStart + match[0].length - 1;
    const numClose = findMatchingBrace(result, numOpen);
    if (numClose === -1) break;
    const rest = result.slice(numClose + 1);
    const denMatch = rest.match(/^\s*\{/);
    if (!denMatch) break;
    const denOpen = numClose + 1 + denMatch[0].length - 1;
    const denClose = findMatchingBrace(result, denOpen);
    if (denClose === -1) break;
    const num = result.slice(numOpen + 1, numClose).trim();
    const den = result.slice(denOpen + 1, denClose).trim();
    const numFmt = /[\s+\-*/]/.test(num) ? `(${num})` : num;
    const denFmt = /[\s+\-*/]/.test(den) ? `(${den})` : den;
    result = result.slice(0, cmdStart) + `${numFmt} / ${denFmt}` + result.slice(denClose + 1);
  }
  return result;
}

/**
 * Converts LaTeX math into clean, readable math text for PDF or HTML.
 */
export function formatLatexMath(latex: string, mode: RenderMode = 'pdf'): string {
  let s = latex.trim();

  // Handle \frac{a}{b}
  s = replaceFracCommand(s);

  // Handle \pmod{m} -> (mod m)
  s = replaceBraceCommand(s, /\\pmod\s*\{/, (inner) => ` (mod ${inner.trim()})`);

  // Handle \text{...}, \mathrm{...}, \mathbf{...}, \textbf{...}, \textit{...}, \operatorname{...}
  s = replaceBraceCommand(
    s,
    /\\(?:text|mathrm|mathbf|textbf|textit|operatorname|mathit)\s*\{/,
    (inner) => inner
  );

  // Handle \sqrt{x}
  s = replaceBraceCommand(
    s,
    /\\sqrt\s*\{/,
    (inner) => `${mode === 'html' ? '√' : 'sqrt'}(${inner.trim()})`
  );

  // Handle \lfloor ... \rfloor and \lceil ... \rceil
  if (mode === 'pdf') {
    s = s.replace(/\\lfloor\s*/g, 'floor(').replace(/\s*\\rfloor/g, ')');
    s = s.replace(/\\lceil\s*/g, 'ceil(').replace(/\s*\\rceil/g, ')');
  } else {
    s = s.replace(/\\lfloor\s*/g, '⌊').replace(/\s*\\rfloor/g, '⌋');
    s = s.replace(/\\lceil\s*/g, '⌈').replace(/\s*\\rceil/g, '⌉');
  }

  // Strip \left and \right sizing prefixes
  s = s.replace(/\\(?:left|right)(?=[()[\]{}|.])/g, '');
  s = s.replace(/\\(?:left|right)\s+/g, '');

  // Math spacing commands
  s = s.replace(/\\[,;:!]/g, ' ').replace(/\\q?quad\b/g, ' ');

  // Common LaTeX operators & symbols (use (?![a-zA-Z]) instead of \b so \log_2, \Sigma_0 work)
  const replacements: [RegExp, string][] = [
    [/\\times(?![a-zA-Z])/g, '×'],
    [/\\div(?![a-zA-Z])/g, '÷'],
    [/\\pm(?![a-zA-Z])/g, '±'],
    [/\\cdot(?![a-zA-Z])/g, '·'],
    [/\\bmod(?![a-zA-Z])/g, ' mod '],
    [/\\mod(?![a-zA-Z])/g, ' mod '],
    [/\\oplus(?![a-zA-Z])/g, mode === 'html' ? '⊕' : '(+)'],
    [/\\otimes(?![a-zA-Z])/g, mode === 'html' ? '⊗' : '(x)'],
    [/\\geq?(?![a-zA-Z])/g, mode === 'html' ? '≥' : '>='],
    [/\\leq?(?![a-zA-Z])/g, mode === 'html' ? '≤' : '<='],
    [/\\neq?(?![a-zA-Z])/g, mode === 'html' ? '≠' : '!='],
    [/\\approx(?![a-zA-Z])/g, mode === 'html' ? '≈' : '~='],
    [/\\equiv(?![a-zA-Z])/g, mode === 'html' ? '≡' : '==='],
    [/\\(?:dots|ldots|cdots)(?![a-zA-Z])/g, '...'],
    [/\\(?:rightarrow|to)(?![a-zA-Z])/g, mode === 'html' ? '→' : '->'],
    [/\\leftarrow(?![a-zA-Z])/g, mode === 'html' ? '←' : '<-'],
    [/\\Rightarrow(?![a-zA-Z])/g, mode === 'html' ? '⇒' : '=>'],
    [/\\leftrightarrow(?![a-zA-Z])/g, mode === 'html' ? '↔' : '<->'],
    [/\\in(?![a-zA-Z])/g, ' in '],
    [/\\notin(?![a-zA-Z])/g, ' not in '],
    [/\\infty(?![a-zA-Z])/g, mode === 'html' ? '∞' : 'inf'],
    [/\\Sigma(?![a-zA-Z])/g, mode === 'html' ? 'Σ' : 'Sigma'],
    [/\\sigma(?![a-zA-Z])/g, mode === 'html' ? 'σ' : 'sigma'],
    [/\\alpha(?![a-zA-Z])/g, mode === 'html' ? 'α' : 'alpha'],
    [/\\beta(?![a-zA-Z])/g, mode === 'html' ? 'β' : 'beta'],
    [/\\gamma(?![a-zA-Z])/g, mode === 'html' ? 'γ' : 'gamma'],
    [/\\delta(?![a-zA-Z])/g, mode === 'html' ? 'δ' : 'delta'],
    [/\\theta(?![a-zA-Z])/g, mode === 'html' ? 'θ' : 'theta'],
    [/\\lambda(?![a-zA-Z])/g, mode === 'html' ? 'λ' : 'lambda'],
    [/\\mu(?![a-zA-Z])/g, 'µ'],
    [/\\pi(?![a-zA-Z])/g, mode === 'html' ? 'π' : 'pi'],
    [/\\phi(?![a-zA-Z])/g, mode === 'html' ? 'φ' : 'phi'],
    [/\\omega(?![a-zA-Z])/g, mode === 'html' ? 'ω' : 'omega'],
    [/\\Omega(?![a-zA-Z])/g, mode === 'html' ? 'Ω' : 'Omega'],
    [/\\log(?![a-zA-Z])/g, 'log'],
    [/\\ln(?![a-zA-Z])/g, 'ln'],
    [/\\max(?![a-zA-Z])/g, 'max'],
    [/\\min(?![a-zA-Z])/g, 'min'],
    [/\\([{}%$&_#])/g, '$1'],
  ];

  for (const [pattern, rep] of replacements) {
    s = s.replace(pattern, rep);
  }

  // Clean up superscripts ^{...} and subscripts _{...}
  s = replaceBraceCommand(s, /\^\{/, (inner) => `^${inner.trim().length > 1 && /[\s+\-*/]/.test(inner) ? `(${inner.trim()})` : inner.trim()}`);
  s = replaceBraceCommand(s, /_\{/, (inner) => `_${inner.trim().length > 1 ? `(${inner.trim()})` : inner.trim()}`);

  // Clean up extra whitespace
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');

  return mode === 'pdf' ? sanitizeForPdf(s) : s;
}

/**
 * Recursively tokenizes inline markdown (`code`, $math$, ***bold italic***, **bold**, *italic*, _italic_, [label](url)).
 */
export function parseInlineMarkdown(
  text: string,
  mode: RenderMode = 'pdf',
  inherit: { bold?: boolean; italic?: boolean } = {}
): InlineSpan[] {
  const spans: InlineSpan[] = [];
  let i = 0;
  let plainBuf = '';

  const flushPlain = () => {
    if (plainBuf) {
      const cleaned = mode === 'pdf' ? sanitizeForPdf(plainBuf) : plainBuf;
      if (cleaned) {
        spans.push({
          text: cleaned,
          bold: inherit.bold,
          italic: inherit.italic,
        });
      }
      plainBuf = '';
    }
  };

  while (i < text.length) {
    // Escaped punctuation: \*, \`, \$, \|, \\
    if (text[i] === '\\' && i + 1 < text.length && /[\\`*_{}[\]()#+\-.!$|]/.test(text[i + 1])) {
      plainBuf += text[i + 1];
      i += 2;
      continue;
    }

    // Inline code: `...`
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1);
      if (end !== -1 && !text.slice(i + 1, end).includes('\n')) {
        flushPlain();
        const codeContent = text.slice(i + 1, end);
        spans.push({
          text: mode === 'pdf' ? sanitizeForPdf(codeContent) : codeContent,
          bold: inherit.bold,
          italic: inherit.italic,
          code: true,
        });
        i = end + 1;
        continue;
      }
    }

    // Inline math: $...$ (single $, not $$, and no leading/trailing spaces inside)
    if (text[i] === '$' && text[i + 1] !== '$' && text[i + 1] !== undefined && !/\s/.test(text[i + 1])) {
      let end = -1;
      for (let j = i + 1; j < text.length; j++) {
        if (text[j] === '\n') break;
        if (text[j] === '$' && text[j - 1] !== '\\' && !/\s/.test(text[j - 1])) {
          end = j;
          break;
        }
      }
      if (end !== -1) {
        flushPlain();
        const mathRaw = text.slice(i + 1, end);
        spans.push({
          text: formatLatexMath(mathRaw, mode),
          bold: inherit.bold,
          italic: true,
          math: true,
        });
        i = end + 1;
        continue;
      }
    }

    // Markdown link: [label](url)
    if (text[i] === '[') {
      const linkMatch = text.slice(i).match(/^\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        flushPlain();
        spans.push(...parseInlineMarkdown(linkMatch[1], mode, inherit));
        i += linkMatch[0].length;
        continue;
      }
    }

    // Bold + Italic: ***...***
    if (text.startsWith('***', i)) {
      const end = text.indexOf('***', i + 3);
      if (end !== -1 && !text.slice(i + 3, end).includes('\n')) {
        flushPlain();
        spans.push(
          ...parseInlineMarkdown(text.slice(i + 3, end), mode, {
            bold: true,
            italic: true,
          })
        );
        i = end + 3;
        continue;
      }
    }

    // Bold: **...**
    if (text.startsWith('**', i)) {
      const end = text.indexOf('**', i + 2);
      if (end !== -1 && !text.slice(i + 2, end).includes('\n')) {
        flushPlain();
        spans.push(
          ...parseInlineMarkdown(text.slice(i + 2, end), mode, {
            ...inherit,
            bold: true,
          })
        );
        i = end + 2;
        continue;
      }
    }

    // Italic: *...* (must not start or end with whitespace)
    if (text[i] === '*' && text[i + 1] !== '*' && text[i + 1] !== undefined && !/\s/.test(text[i + 1])) {
      let end = -1;
      for (let j = i + 1; j < text.length; j++) {
        if (text[j] === '\n') break;
        if (text[j] === '*' && text[j + 1] !== '*' && text[j - 1] !== '\\' && !/\s/.test(text[j - 1])) {
          end = j;
          break;
        }
      }
      if (end !== -1) {
        flushPlain();
        spans.push(
          ...parseInlineMarkdown(text.slice(i + 1, end), mode, {
            ...inherit,
            italic: true,
          })
        );
        i = end + 1;
        continue;
      }
    }

    // Underscore italic: _..._ (word-boundary guarded so snake_case is preserved)
    if (
      text[i] === '_' &&
      text[i + 1] !== '_' &&
      text[i + 1] !== undefined &&
      !/\s/.test(text[i + 1]) &&
      (i === 0 || !/[a-zA-Z0-9]/.test(text[i - 1]))
    ) {
      let end = -1;
      for (let j = i + 1; j < text.length; j++) {
        if (text[j] === '\n') break;
        if (
          text[j] === '_' &&
          text[j + 1] !== '_' &&
          text[j - 1] !== '\\' &&
          !/\s/.test(text[j - 1]) &&
          (j + 1 === text.length || !/[a-zA-Z0-9]/.test(text[j + 1]))
        ) {
          end = j;
          break;
        }
      }
      if (end !== -1) {
        flushPlain();
        spans.push(
          ...parseInlineMarkdown(text.slice(i + 1, end), mode, {
            ...inherit,
            italic: true,
          })
        );
        i = end + 1;
        continue;
      }
    }

    plainBuf += text[i];
    i++;
  }

  flushPlain();
  return spans;
}

/**
 * Strips inline Markdown & LaTeX delimiters to plain readable text (for headings & titles).
 */
export function stripInlineMarkdown(text: string, mode: RenderMode = 'pdf'): string {
  return parseInlineMarkdown(text, mode)
    .map((s) => s.text)
    .join('')
    .trim();
}

/**
 * Removes HTML <br> tags cleanly.
 */
export function stripHtmlBreaks(line: string): string {
  return line.replace(/<br\s*\/?>/gi, '').trimEnd();
}

/**
 * Splits a Markdown table row into cell strings, respecting escaped pipes `\|` and inline backticks.
 */
function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  let inCode = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i++;
      continue;
    }
    if (ch === '`') {
      inCode = !inCode;
      current += ch;
      continue;
    }
    if (ch === '|' && !inCode) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableAlignments(separatorLine: string): ('left' | 'center' | 'right')[] {
  return splitTableRow(separatorLine).map((cell) => {
    const startsColon = cell.startsWith(':');
    const endsColon = cell.endsWith(':');
    if (startsColon && endsColon) return 'center';
    if (endsColon) return 'right';
    return 'left';
  });
}

function isListLine(line: string): { indent: number; marker: string; ordered: boolean; text: string } | null {
  const bullet = line.match(/^(\s*)([*\-+])\s+(.*)$/);
  if (bullet) {
    return {
      indent: bullet[1].length,
      marker: '•',
      ordered: false,
      text: bullet[3].trim(),
    };
  }
  const ordered = line.match(/^(\s*)(\d+[\.\)])\s+(.*)$/);
  if (ordered) {
    return {
      indent: ordered[1].length,
      marker: ordered[2],
      ordered: true,
      text: ordered[3].trim(),
    };
  }
  return null;
}

/**
 * Consumes consecutive blockquote (`> ...`) lines starting at `startIndex`.
 */
export function parseBlockquoteLines(
  lines: string[],
  startIndex: number
): { quoteLines: string[]; nextIndex: number; isScreenshotPlaceholder: boolean } {
  const quoteLines: string[] = [];
  let i = startIndex;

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

  const isScreenshotPlaceholder = /screenshot\s*placeholder/i.test(quoteLines.join('\n'));
  return { quoteLines, nextIndex: i, isScreenshotPlaceholder };
}

/**
 * Parses a questionText string into structured Markdown blocks (headings, tables, math blocks,
 * blockquotes, lists, horizontal rules, and paragraphs).
 */
export function parseMarkdownBlocks(markdownText: string): MarkdownBlock[] {
  if (!markdownText || !markdownText.trim()) return [];

  const lines = markdownText.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = stripHtmlBreaks(lines[i]);
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Block math: $$ ... $$
    if (trimmed.startsWith('$$')) {
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        blocks.push({
          type: 'mathBlock',
          content: trimmed.slice(2, -2).trim(),
        });
        i++;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i++;
      while (i < lines.length) {
        const l = lines[i].trim();
        if (l.endsWith('$$')) {
          const lastPart = l.slice(0, -2).trim();
          if (lastPart) mathLines.push(lastPart);
          i++;
          break;
        }
        mathLines.push(l);
        i++;
      }
      blocks.push({
        type: 'mathBlock',
        content: mathLines.join(' ').trim(),
      });
      continue;
    }

    // 2. Horizontal rule: --- / *** / ___
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // 3. Heading: # / ## / ### / ####
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // 4. Markdown Table: header | separator | rows...
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const alignments = parseTableAlignments(lines[i + 1]);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowRaw = stripHtmlBreaks(lines[i]).trim();
        if (!rowRaw || !rowRaw.includes('|')) break;
        const cells = splitTableRow(rowRaw);
        while (cells.length < headers.length) cells.push('');
        rows.push(cells.slice(0, headers.length));
        i++;
      }
      blocks.push({
        type: 'table',
        headers,
        alignments,
        rows,
      });
      continue;
    }

    // 5. Blockquote: > ...
    if (trimmed.startsWith('>')) {
      const { quoteLines, nextIndex, isScreenshotPlaceholder } = parseBlockquoteLines(lines, i);
      i = nextIndex;
      if (quoteLines.length > 0) {
        blocks.push({
          type: 'blockquote',
          lines: quoteLines,
          isScreenshotPlaceholder,
        });
      }
      continue;
    }

    // 6. List items (*, -, +, 1., 1))
    const firstList = isListLine(rawLine);
    if (firstList) {
      const items: ListItem[] = [firstList];
      i++;
      while (i < lines.length) {
        const nextRaw = stripHtmlBreaks(lines[i]);
        const nextTrimmed = nextRaw.trim();
        if (!nextTrimmed) {
          // Allow single blank line between list items if followed by another list item
          if (i + 1 < lines.length && isListLine(lines[i + 1])) {
            i++;
            continue;
          }
          break;
        }
        const nextItem = isListLine(nextRaw);
        if (nextItem) {
          items.push(nextItem);
          i++;
          continue;
        }
        // Indented continuation line of the current list item (provided it's not a block element)
        if (
          /^\s{2,}/.test(nextRaw) &&
          !nextTrimmed.startsWith('$$') &&
          !nextTrimmed.startsWith('>') &&
          !nextTrimmed.startsWith('#') &&
          !nextTrimmed.includes('|')
        ) {
          items[items.length - 1].text += ' ' + nextTrimmed;
          i++;
          continue;
        }
        break;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    // 7. Normal paragraph
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const nextRaw = stripHtmlBreaks(lines[i]);
      const nextTrimmed = nextRaw.trim();
      if (!nextTrimmed) break;
      if (
        nextTrimmed.startsWith('$$') ||
        nextTrimmed.startsWith('>') ||
        /^(#{1,6})\s+/.test(nextTrimmed) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(nextTrimmed) ||
        isListLine(nextRaw) ||
        (nextTrimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrimmed);
      i++;
    }
    blocks.push({
      type: 'paragraph',
      text: paraLines.join('\n'),
    });
  }

  return blocks;
}
