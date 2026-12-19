import React from 'react';
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { LabMetadata, LabQuestion, MarkdownDocCell } from '../store';
import {
  formatLatexMath,
  InlineSpan,
  MarkdownBlock,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  sanitizeForPdf,
  stripInlineMarkdown,
} from '../utils/markdownFormatter';
//@ts-ignore
import amritaLogo from '../amrita-logo.png';

const getBoldFont = (baseFont?: string) => {
  if (baseFont === 'Times-Roman') return 'Times-Bold';
  if (baseFont === 'Courier') return 'Courier-Bold';
  return 'Helvetica-Bold';
};

const getItalicFont = (baseFont?: string) => {
  if (baseFont === 'Times-Roman') return 'Times-Italic';
  if (baseFont === 'Courier') return 'Courier-Oblique';
  return 'Helvetica-Oblique';
};

const getBoldItalicFont = (baseFont?: string) => {
  if (baseFont === 'Times-Roman') return 'Times-BoldItalic';
  if (baseFont === 'Courier') return 'Courier-BoldOblique';
  return 'Helvetica-BoldOblique';
};

const wrapLongTokens = (text: string, maxTokenLen = 18): string => {
  return text.replace(/\S{19,}/g, (token) => {
    // Only split unspaced hex/identifiers inside narrow table cells cleanly without hyphens
    const parts: string[] = [];
    for (let i = 0; i < token.length; i += maxTokenLen) {
      parts.push(token.slice(i, i + maxTokenLen));
    }
    return parts.join('\n');
  });
};

const styles = StyleSheet.create({
  page: {
    flexDirection: 'column',
    backgroundColor: '#ffffff',
    padding: 36,
    fontSize: 11,
    color: '#1f2937',
  },
  pageBorderFrame: {
    position: 'absolute',
    top: 18,
    left: 18,
    right: 18,
    bottom: 18,
    borderWidth: 1.5,
    borderColor: '#000000',
    borderStyle: 'solid',
  },
  frontPageContainer: {
    flex: 1,
    flexDirection: 'column',
    position: 'relative',
    fontSize: 12,
    color: '#333333',
  },
  topCenterBlock: {
    alignItems: 'center',
    marginBottom: 36,
    marginTop: 16,
  },
  logo: {
    width: 280,
    height: 'auto',
    marginBottom: 16,
  },
  campusName: {
    fontSize: 18,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  assignmentType: {
    fontSize: 16,
  },
  leftBlock: {
    marginBottom: 22,
    lineHeight: 1.6,
  },
  tableRow: {
    flexDirection: 'row',
    marginBottom: 5,
  },
  tableLabel: {
    width: 130,
  },
  tableValue: {
    flex: 1,
  },
  signatureGrid: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 16,
  },
  signatureText: {
    fontSize: 12,
  },
  questionsContainer: {
    marginTop: 4,
  },
  questionContainer: {
    marginBottom: 14,
  },
  questionTextContainer: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  questionHeaderRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  questionNumber: {
    marginRight: 6,
    fontSize: 11,
    lineHeight: 1.4,
  },
  questionBodyRow: {
    flex: 1,
  },
  questionBodyCol: {
    width: '100%',
  },
  paragraphText: {
    fontSize: 10.5,
    lineHeight: 1.45,
    marginBottom: 5,
  },
  h1Heading: {
    fontSize: 18,
    marginTop: 4,
    marginBottom: 8,
    paddingBottom: 4,
    borderBottomWidth: 1.5,
    borderBottomColor: '#0f172a',
    borderBottomStyle: 'solid',
    color: '#0f172a',
  },
  h2Heading: {
    fontSize: 14,
    marginTop: 8,
    marginBottom: 4,
    paddingBottom: 2,
    borderBottomWidth: 0.75,
    borderBottomColor: '#cbd5e1',
    borderBottomStyle: 'solid',
    color: '#0f172a',
  },
  h3Heading: {
    fontSize: 12,
    marginTop: 6,
    marginBottom: 3,
    color: '#111827',
  },
  minorHeading: {
    fontSize: 11,
    marginTop: 4,
    marginBottom: 3,
    color: '#111827',
  },
  docPage: {
    flexDirection: 'column',
    backgroundColor: '#ffffff',
    padding: 36,
    fontSize: 11,
    color: '#1f2937',
  },
  docCellWrapper: {
    marginBottom: 2,
  },
  captionText: {
    fontSize: 9,
    color: '#475569',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 4,
  },
  hrLine: {
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
    borderBottomStyle: 'solid',
    marginTop: 6,
    marginBottom: 8,
  },
  mathBlock: {
    backgroundColor: '#f8fafc',
    borderLeftWidth: 2.5,
    borderLeftColor: '#3b82f6',
    borderLeftStyle: 'solid',
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginTop: 4,
    marginBottom: 7,
    alignItems: 'center',
  },
  mathBlockText: {
    fontSize: 10.5,
    color: '#0f172a',
  },
  blockquoteBox: {
    backgroundColor: '#f8fafc',
    borderLeftWidth: 2.5,
    borderLeftColor: '#64748b',
    borderLeftStyle: 'solid',
    paddingVertical: 6,
    paddingHorizontal: 9,
    marginTop: 4,
    marginBottom: 6,
  },
  screenshotPlaceholderBox: {
    borderWidth: 1,
    borderColor: '#94a3b8',
    borderStyle: 'dashed',
    borderRadius: 4,
    backgroundColor: '#f8fafc',
    paddingVertical: 14,
    paddingHorizontal: 12,
    minHeight: 74,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 6,
  },
  screenshotPlaceholderTitle: {
    fontSize: 10,
    color: '#334155',
    textAlign: 'center',
    marginBottom: 4,
  },
  screenshotPlaceholderSub: {
    fontSize: 9,
    color: '#64748b',
    textAlign: 'center',
  },
  listContainer: {
    marginTop: 2,
    marginBottom: 6,
  },
  listItemRow: {
    flexDirection: 'row',
    marginBottom: 3.5,
  },
  listMarker: {
    width: 16,
    fontSize: 10.5,
    lineHeight: 1.45,
  },
  listContent: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 1.45,
  },
  mdTable: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'solid',
    marginTop: 5,
    marginBottom: 8,
  },
  mdTableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
    borderBottomStyle: 'solid',
  },
  mdTableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.75,
    borderBottomColor: '#e2e8f0',
    borderBottomStyle: 'solid',
  },
  mdTableRowAlt: {
    backgroundColor: '#f8fafc',
  },
  mdTableCell: {
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
    borderRightStyle: 'solid',
    fontSize: 9,
    lineHeight: 1.35,
  },
  mdTableCellLast: {
    borderRightWidth: 0,
  },
  image: {
    maxWidth: '100%',
    maxHeight: 620,
    objectFit: 'contain',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderStyle: 'solid',
    borderRadius: 4,
    marginTop: 6,
  },
  subheading: {
    fontSize: 13,
    marginTop: 14,
    marginBottom: 8,
    paddingBottom: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#94a3b8',
    borderBottomStyle: 'solid',
    color: '#0f172a',
  },
  codeBlock: {
    backgroundColor: '#1e1e1e',
    padding: 8,
    borderRadius: 4,
    marginTop: 4,
  },
  codeText: {
    color: '#d4d4d4',
    fontFamily: 'Courier',
    fontSize: 8.5,
    lineHeight: 1.3,
  },
});

interface PdfInlineTextProps {
  text: string;
  baseFont?: string;
  fontSize?: number;
  forceBold?: boolean;
  allowLongWordBreak?: boolean;
}

const PdfInlineText: React.FC<PdfInlineTextProps> = ({
  text,
  baseFont,
  fontSize = 10.5,
  forceBold = false,
  allowLongWordBreak = false,
}) => {
  const spans: InlineSpan[] = parseInlineMarkdown(text, 'pdf', { bold: forceBold });
  const regularFont = baseFont || 'Helvetica';
  const boldFont = getBoldFont(baseFont);
  const italicFont = getItalicFont(baseFont);
  const boldItalicFont = getBoldItalicFont(baseFont);

  return (
    <>
      {spans.map((span, idx) => {
        if (span.code) {
          const codeText = allowLongWordBreak ? wrapLongTokens(span.text) : span.text;
          return (
            <Text
              key={idx}
              style={{
                fontFamily: 'Courier',
                fontSize: Math.max(7.5, fontSize - 1),
                backgroundColor: '#f1f5f9',
                color: '#0f172a',
              }}
            >
              {codeText}
            </Text>
          );
        }

        if (span.math) {
          return (
            <Text
              key={idx}
              style={{
                fontFamily: span.bold ? boldItalicFont : italicFont,
                color: '#1e3a8a',
              }}
            >
              {span.text}
            </Text>
          );
        }

        let fontFamily = regularFont;
        if (span.bold && span.italic) fontFamily = boldItalicFont;
        else if (span.bold) fontFamily = boldFont;
        else if (span.italic) fontFamily = italicFont;

        return (
          <Text key={idx} style={{ fontFamily }}>
            {allowLongWordBreak ? wrapLongTokens(span.text) : span.text}
          </Text>
        );
      })}
    </>
  );
};

function computeTableColumnFlex(headers: string[], rows: string[][]): number[] {
  const colCount = headers.length;
  const maxLens = new Array<number>(colCount).fill(10);
  headers.forEach((h, idx) => {
    const clean = stripInlineMarkdown(h, 'pdf');
    // Keep header column wide enough to avoid mid-word splits on short titles like "Algorithm"
    maxLens[idx] = Math.max(maxLens[idx], Math.min(34, clean.length + 4));
  });
  rows.forEach((row) => {
    row.forEach((cell, idx) => {
      if (idx < colCount) {
        const clean = stripInlineMarkdown(cell, 'pdf');
        maxLens[idx] = Math.max(maxLens[idx], Math.min(32, clean.length));
      }
    });
  });
  return maxLens;
}

interface PdfBlocksProps {
  blocks: MarkdownBlock[];
  baseFont?: string;
  hasScreenshot?: boolean;
}

const PdfBlocks: React.FC<PdfBlocksProps> = ({ blocks, baseFont, hasScreenshot }) => {
  const boldFont = getBoldFont(baseFont);
  const italicFont = getItalicFont(baseFont);

  return (
    <>
      {blocks.map((block, idx) => {
        if (block.type === 'hr') {
          return <View key={idx} style={styles.hrLine} />;
        }

        if (block.type === 'heading') {
          const headingStyle =
            block.level === 1
              ? styles.h1Heading
              : block.level === 2
                ? styles.h2Heading
                : block.level === 3
                  ? styles.h3Heading
                  : styles.minorHeading;
          const headingFontSize =
            block.level === 1 ? 18 : block.level === 2 ? 14 : block.level === 3 ? 12 : 11;
          return (
            <Text
              key={idx}
              style={[headingStyle, { fontFamily: boldFont }]}
              minPresenceAhead={30}
            >
              <PdfInlineText
                text={block.text}
                baseFont={baseFont}
                fontSize={headingFontSize}
                forceBold
              />
            </Text>
          );
        }

        if (block.type === 'mathBlock') {
          return (
            <View key={idx} style={styles.mathBlock} wrap={false}>
              <Text style={[styles.mathBlockText, { fontFamily: italicFont }]}>
                {formatLatexMath(block.content, 'pdf')}
              </Text>
            </View>
          );
        }

        if (block.type === 'blockquote') {
          if (block.isScreenshotPlaceholder) {
            if (hasScreenshot) {
              return (
                <Text key={idx} style={styles.paragraphText}>
                  <PdfInlineText text={block.lines[0] || ''} baseFont={baseFont} fontSize={10} />
                </Text>
              );
            }
            return (
              <View key={idx} style={styles.screenshotPlaceholderBox} wrap={false}>
                {block.lines.map((line, lIdx) =>
                  line ? (
                    <Text
                      key={lIdx}
                      style={
                        lIdx === 0 ? styles.screenshotPlaceholderTitle : styles.screenshotPlaceholderSub
                      }
                    >
                      <PdfInlineText
                        text={line}
                        baseFont={baseFont}
                        fontSize={lIdx === 0 ? 10 : 9}
                      />
                    </Text>
                  ) : null
                )}
              </View>
            );
          }

          return (
            <View key={idx} style={styles.blockquoteBox}>
              {block.lines.map((line, lIdx) =>
                line ? (
                  <Text key={lIdx} style={[styles.paragraphText, { marginBottom: 2 }]}>
                    <PdfInlineText text={line} baseFont={baseFont} fontSize={10} />
                  </Text>
                ) : null
              )}
            </View>
          );
        }

        if (block.type === 'list') {
          return (
            <View key={idx} style={styles.listContainer}>
              {block.items.map((item, lIdx) => {
                const indentPt = Math.min(item.indent, 6) * 6;
                return (
                  <View
                    key={lIdx}
                    style={[styles.listItemRow, indentPt > 0 ? { paddingLeft: indentPt } : {}]}
                  >
                    <Text style={[styles.listMarker, { fontFamily: boldFont }]}>
                      {sanitizeForPdf(item.marker)}
                    </Text>
                    <Text style={styles.listContent}>
                      <PdfInlineText text={item.text} baseFont={baseFont} fontSize={10.5} />
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        }

        if (block.type === 'table') {
          const flexWeights = computeTableColumnFlex(block.headers, block.rows);
          return (
            <View key={idx} style={styles.mdTable}>
              <View style={styles.mdTableHeaderRow} wrap={false}>
                {block.headers.map((header, hIdx) => {
                  const isLast = hIdx === block.headers.length - 1;
                  return (
                    <View
                      key={hIdx}
                      style={[
                        styles.mdTableCell,
                        isLast ? styles.mdTableCellLast : {},
                        { flex: flexWeights[hIdx] || 1 },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: boldFont,
                          textAlign: block.alignments[hIdx] || 'left',
                        }}
                      >
                        <PdfInlineText
                          text={header}
                          baseFont={baseFont}
                          fontSize={9}
                          forceBold
                          allowLongWordBreak
                        />
                      </Text>
                    </View>
                  );
                })}
              </View>

              {block.rows.map((row, rIdx) => (
                <View
                  key={rIdx}
                  wrap={false}
                  style={[styles.mdTableRow, rIdx % 2 === 1 ? styles.mdTableRowAlt : {}]}
                >
                  {row.map((cell, cIdx) => {
                    const isLast = cIdx === row.length - 1;
                    return (
                      <View
                        key={cIdx}
                        style={[
                          styles.mdTableCell,
                          isLast ? styles.mdTableCellLast : {},
                          { flex: flexWeights[cIdx] || 1 },
                        ]}
                      >
                        <Text
                          style={{ textAlign: block.alignments[cIdx] || 'left' }}
                        >
                          <PdfInlineText
                            text={cell}
                            baseFont={baseFont}
                            fontSize={9}
                            allowLongWordBreak
                          />
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          );
        }

        // Paragraph
        const lines = block.text.split('\n');
        return (
          <View key={idx}>
            {lines.map((line, lIdx) => (
              <Text key={lIdx} style={styles.paragraphText}>
                <PdfInlineText text={line} baseFont={baseFont} fontSize={10.5} />
              </Text>
            ))}
          </View>
        );
      })}
    </>
  );
};

interface LabDocumentProps {
  metadata: LabMetadata;
  questions: LabQuestion[];
  docCells?: MarkdownDocCell[];
  includeDocBorder?: boolean;
}

const LabDocument: React.FC<LabDocumentProps> = ({
  metadata,
  questions,
  docCells,
  includeDocBorder = false,
}) => {
  const baseFont = metadata.fontFamily || 'Helvetica';
  const boldFont = { fontFamily: getBoldFont(baseFont) };
  const isDocMode = Boolean(docCells && docCells.length > 0);

  return (
    <Document>
      {/* Front Page - Dedicated Page to prevent cross-page layout collision */}
      {metadata.includeFrontPage ? (
        <Page size="A4" style={[styles.page, { fontFamily: baseFont }]}>
          <View style={styles.pageBorderFrame} />
          <View style={styles.frontPageContainer}>
            {/* Top Center */}
            <View style={styles.topCenterBlock}>
              <Image src={metadata.logoUrl || amritaLogo} style={styles.logo} />
              <Text style={[styles.campusName, boldFont]}>{sanitizeForPdf(metadata.campus)}</Text>
              <Text style={[styles.assignmentType, boldFont]}>{sanitizeForPdf(metadata.assignmentType)}</Text>
            </View>

            {/* Left-Aligned Block 1 */}
            <View style={styles.leftBlock}>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Title</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.title)}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Course Code</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.courseCode)}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Course Title</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.courseTitle)}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Semester</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.semester)}</Text>
              </View>
            </View>

            {/* Left-Aligned Block 2 */}
            <View style={styles.leftBlock}>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Academic Year</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.academicYear)}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Batch</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.batch)}</Text>
              </View>
            </View>

            {/* Left-Aligned Block 3 */}
            <View style={styles.leftBlock}>
              <Text style={{ marginBottom: 4 }}>Submitted by,</Text>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Name</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.studentName)}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Roll Number</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.rollNumber)}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Date of Submission</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.dateOfSubmission)}</Text>
              </View>
            </View>

            {/* Left-Aligned Block 4 */}
            <View style={styles.leftBlock}>
              <Text style={{ marginBottom: 4 }}>Submitted To,</Text>
              <View style={styles.tableRow}>
                <Text style={[styles.tableLabel, boldFont]}>Name</Text>
                <Text style={styles.tableValue}>: {sanitizeForPdf(metadata.coordinatorName)}</Text>
              </View>
            </View>

            {/* Bottom Signature Grid */}
            <View style={styles.signatureGrid}>
              <Text style={[styles.signatureText, boldFont]}>Signature of the course coordinator</Text>
              <Text style={[styles.signatureText, boldFont]}>Signature of the Student</Text>
            </View>
          </View>
        </Page>
      ) : null}

      {/* Normal Markdown Document Pages */}
      {isDocMode ? (
        <Page size="A4" style={[styles.docPage, { fontFamily: baseFont }]}>
          {includeDocBorder ? <View fixed style={styles.pageBorderFrame} /> : null}
          <View>
            {docCells!.map((cell) => {
              if (cell.kind === 'code') {
                return (
                  <View
                    key={cell.id}
                    style={[styles.codeBlock, styles.docCellWrapper]}
                    wrap={cell.content.split('\n').length > 20}
                  >
                    <Text style={styles.codeText}>
                      {sanitizeForPdf(cell.content.replace(/\r\n/g, '\n').trimEnd())}
                    </Text>
                  </View>
                );
              }

              if (cell.kind === 'screenshot') {
                if (cell.screenshotUrl) {
                  return (
                    <View key={cell.id} style={styles.docCellWrapper} wrap={false}>
                      <Image src={cell.screenshotUrl} style={styles.image} />
                      {cell.content && !/screenshot\s*placeholder/i.test(cell.content) ? (
                        <Text style={styles.captionText}>{sanitizeForPdf(cell.content)}</Text>
                      ) : null}
                    </View>
                  );
                }
                if (cell.content.trim()) {
                  const lines = cell.content.split('\n').filter((l) => l.trim());
                  return (
                    <View key={cell.id} style={styles.screenshotPlaceholderBox} wrap={false}>
                      {lines.map((line, lIdx) => (
                        <Text
                          key={lIdx}
                          style={lIdx === 0 ? styles.screenshotPlaceholderTitle : styles.screenshotPlaceholderSub}
                        >
                          <PdfInlineText
                            text={line}
                            baseFont={baseFont}
                            fontSize={lIdx === 0 ? 10 : 9}
                          />
                        </Text>
                      ))}
                    </View>
                  );
                }
                return null;
              }

              // 'text' cell
              const blocks = cell.content ? parseMarkdownBlocks(cell.content) : [];
              if (blocks.length === 0) return null;
              return (
                <View key={cell.id} style={styles.docCellWrapper}>
                  <PdfBlocks blocks={blocks} baseFont={baseFont} />
                </View>
              );
            })}
          </View>
        </Page>
      ) : null}

      {/* Questions Pages - Automatic multi-page wrapping for text, tables, math, and code blocks */}
      {!isDocMode && questions.length > 0 ? (
        <Page size="A4" style={[styles.page, { fontFamily: baseFont }]}>
          {/* Global Page Border rendered across all questions pages */}
          <View fixed style={styles.pageBorderFrame} />

          <View style={styles.questionsContainer}>
            {questions.map((q) => {
              if (q.type === 'subheading') {
                return (
                  <Text key={q.id} style={[styles.subheading, boldFont]} minPresenceAhead={40}>
                    {stripInlineMarkdown(q.questionText, 'pdf')}
                  </Text>
                );
              }

              const blocks = q.questionText ? parseMarkdownBlocks(q.questionText) : [];
              const isStepOrTask = /^(?:step|task|exercise|experiment|problem)\s*\d+/i.test(
                q.prefix || ''
              );
              const useHeaderLayout =
                Boolean(q.prefix) &&
                blocks.length > 0 &&
                (isStepOrTask || blocks.length > 1 || blocks[0].type !== 'paragraph');

              let headerTitleLine: string | null = null;
              let remainingBlocks: MarkdownBlock[] = blocks;

              if (useHeaderLayout && blocks[0]?.type === 'paragraph') {
                const firstParaLines = blocks[0].text.split('\n');
                headerTitleLine = firstParaLines[0];
                const restLines = firstParaLines.slice(1).join('\n').trim();
                remainingBlocks = restLines
                  ? [{ type: 'paragraph', text: restLines }, ...blocks.slice(1)]
                  : blocks.slice(1);
              }

              return (
                <View key={q.id} style={styles.questionContainer}>
                  {useHeaderLayout ? (
                    <>
                      <View style={styles.questionHeaderRow}>
                        <Text style={[styles.questionNumber, boldFont]}>
                          {sanitizeForPdf(q.prefix)}
                        </Text>
                        {headerTitleLine ? (
                          <Text style={[styles.questionBodyRow, { fontSize: 11, lineHeight: 1.4 }]}>
                            <PdfInlineText
                              text={headerTitleLine}
                              baseFont={baseFont}
                              fontSize={11}
                              forceBold={isStepOrTask}
                            />
                          </Text>
                        ) : null}
                      </View>
                      {remainingBlocks.length > 0 ? (
                        <View style={styles.questionBodyCol}>
                          <PdfBlocks
                            blocks={remainingBlocks}
                            baseFont={baseFont}
                            hasScreenshot={Boolean(q.screenshotUrl)}
                          />
                        </View>
                      ) : null}
                    </>
                  ) : (q.prefix || blocks.length > 0) ? (
                    <View style={q.prefix ? styles.questionTextContainer : undefined}>
                      {q.prefix ? (
                        <Text style={[styles.questionNumber, boldFont]}>
                          {sanitizeForPdf(q.prefix)}
                        </Text>
                      ) : null}
                      {blocks.length > 0 ? (
                        <View style={q.prefix ? styles.questionBodyRow : styles.questionBodyCol}>
                          <PdfBlocks
                            blocks={blocks}
                            baseFont={baseFont}
                            hasScreenshot={Boolean(q.screenshotUrl)}
                          />
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  {Boolean(q.codeSnippet) ? (
                    <View
                      style={styles.codeBlock}
                      wrap={q.codeSnippet!.split('\n').length > 20}
                    >
                      <Text style={styles.codeText}>
                        {sanitizeForPdf(q.codeSnippet!.replace(/\r\n/g, '\n').trimEnd())}
                      </Text>
                    </View>
                  ) : null}

                  {Boolean(q.screenshotUrl) ? (
                    <Image src={q.screenshotUrl!} style={styles.image} />
                  ) : null}
                </View>
              );
            })}
          </View>
        </Page>
      ) : null}

      {/* Fallback empty page if cover page is disabled and no content exists */}
      {!metadata.includeFrontPage && !isDocMode && questions.length === 0 ? (
        <Page size="A4" style={[styles.page, { fontFamily: baseFont }]}>
          <View style={styles.pageBorderFrame} />
        </Page>
      ) : null}
    </Document>
  );
};

export default LabDocument;
