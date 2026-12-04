import React from 'react';
import {
  formatLatexMath,
  InlineSpan,
  MarkdownBlock,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from '../utils/markdownFormatter';

interface InlineSpansProps {
  text: string;
}

const InlineSpans: React.FC<InlineSpansProps> = ({ text }) => {
  const spans: InlineSpan[] = parseInlineMarkdown(text, 'html');
  return (
    <>
      {spans.map((span, idx) => {
        if (span.code) {
          return (
            <code
              key={idx}
              className={`font-mono text-[0.9em] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/15 ${
                span.bold ? 'font-bold' : ''
              } ${span.italic ? 'italic' : ''}`}
            >
              {span.text}
            </code>
          );
        }
        if (span.math) {
          return (
            <span
              key={idx}
              className={`font-serif italic px-0.5 text-[#1e3a8a] dark:text-[#93c5fd] ${
                span.bold ? 'font-bold' : ''
              }`}
            >
              {span.text}
            </span>
          );
        }
        if (span.bold && span.italic) {
          return (
            <strong key={idx} className="font-bold italic">
              {span.text}
            </strong>
          );
        }
        if (span.bold) {
          return (
            <strong key={idx} className="font-bold">
              {span.text}
            </strong>
          );
        }
        if (span.italic) {
          return (
            <em key={idx} className="italic">
              {span.text}
            </em>
          );
        }
        return <React.Fragment key={idx}>{span.text}</React.Fragment>;
      })}
    </>
  );
};

interface MarkdownRichTextProps {
  text: string;
  compact?: boolean;
  hideScreenshotPlaceholderBox?: boolean;
}

export const MarkdownRichText: React.FC<MarkdownRichTextProps> = ({
  text,
  compact = false,
  hideScreenshotPlaceholderBox = false,
}) => {
  const blocks: MarkdownBlock[] = parseMarkdownBlocks(text);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-2 ${compact ? 'text-xs' : 'text-sm'} leading-relaxed`}>
      {blocks.map((block, idx) => {
        if (block.type === 'hr') {
          return <hr key={idx} className="border-t border-black/20 dark:border-white/20 my-2" />;
        }

        if (block.type === 'heading') {
          const levelClass =
            block.level === 1
              ? 'text-xl sm:text-2xl font-extrabold pb-1.5 border-b-2 border-black/20 dark:border-white/20 mt-2'
              : block.level === 2
                ? 'text-lg sm:text-xl font-bold pb-1 border-b border-black/15 dark:border-white/15 mt-2'
                : block.level === 3
                  ? 'text-base font-bold mt-1'
                  : 'text-[13px] font-bold tracking-tight';
          return (
            <div key={idx} className={`text-black dark:text-white ${levelClass}`}>
              <InlineSpans text={block.text} />
            </div>
          );
        }

        if (block.type === 'mathBlock') {
          return (
            <div
              key={idx}
              className="px-3.5 py-2 rounded-[10px] bg-[#f8fafc] dark:bg-[#0f172a] border-l-4 border-[#4da2ff] font-serif italic text-center text-[#0f172a] dark:text-[#e2e8f0]"
            >
              {formatLatexMath(block.content, 'html')}
            </div>
          );
        }

        if (block.type === 'blockquote') {
          if (block.isScreenshotPlaceholder) {
            if (hideScreenshotPlaceholderBox) {
              return (
                <div key={idx} className="text-xs font-medium text-black/70 dark:text-white/70">
                  <InlineSpans text={block.lines[0] || ''} />
                </div>
              );
            }
            return (
              <div
                key={idx}
                className="p-3 rounded-[12px] border border-dashed border-black/40 dark:border-white/30 bg-[#f8fafc] dark:bg-[#0f172a]/70 text-black/80 dark:text-white/80 space-y-1"
              >
                {block.lines.map((line, lIdx) =>
                  line ? (
                    <div key={lIdx}>
                      <InlineSpans text={line} />
                    </div>
                  ) : null
                )}
              </div>
            );
          }

          return (
            <blockquote
              key={idx}
              className="pl-3 py-1.5 border-l-4 border-black/30 dark:border-white/30 bg-black/[0.03] dark:bg-white/[0.04] rounded-r-[8px] space-y-1"
            >
              {block.lines.map((line, lIdx) =>
                line ? (
                  <div key={lIdx}>
                    <InlineSpans text={line} />
                  </div>
                ) : null
              )}
            </blockquote>
          );
        }

        if (block.type === 'list') {
          return (
            <div key={idx} className="space-y-1">
              {block.items.map((item, lIdx) => {
                const indentPx = Math.min(item.indent, 6) * 8;
                return (
                  <div
                    key={lIdx}
                    className="flex items-start gap-2"
                    style={{ paddingLeft: `${indentPx}px` }}
                  >
                    <span className="font-mono font-bold shrink-0 text-black/70 dark:text-white/70">
                      {item.marker}
                    </span>
                    <div className="flex-1 min-w-0">
                      <InlineSpans text={item.text} />
                    </div>
                  </div>
                );
              })}
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={idx} className="overflow-x-auto rounded-[10px] border border-black/25 dark:border-white/25 my-1">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#f1f5f9] dark:bg-[#0f172a]">
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-2.5 py-1.5 font-bold border-b border-r last:border-r-0 border-black/20 dark:border-white/20"
                        style={{ textAlign: block.alignments[hIdx] || 'left' }}
                      >
                        <InlineSpans text={h} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="odd:bg-white even:bg-[#f8fafc] dark:odd:bg-[#1e293b] dark:even:bg-[#0f172a]/50 border-t border-black/15 dark:border-white/15"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-2.5 py-1.5 border-r last:border-r-0 border-black/15 dark:border-white/15 align-top break-words"
                          style={{ textAlign: block.alignments[cIdx] || 'left' }}
                        >
                          <InlineSpans text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        // Paragraph
        const lines = block.text.split('\n');
        return (
          <div key={idx} className="space-y-1">
            {lines.map((line, lIdx) => (
              <p key={lIdx} className="break-words">
                <InlineSpans text={line} />
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
};

export default MarkdownRichText;
