import React from 'react';
import { pdf } from '@react-pdf/renderer';
import { PDFDocument, PDFPage, PageSizes, degrees, rgb } from 'pdf-lib';
import LabDocument from '../components/LabDocument';
import { LabMetadata } from '../store';

export const PAGE_BORDER_INSET = 18;
export const PAGE_BORDER_WIDTH = 1.5;
export const FIT_CONTENT_PADDING = 24;

export type MergeLayoutMode = 'fit-a4' | 'original-overlay';

export type MergePageSlot =
  | { id: string; kind: 'colab'; colabPageIndex: number }
  | { id: string; kind: 'blank' };

export interface MergePdfOptions {
  metadata: LabMetadata;
  colabPdfBytes?: ArrayBuffer | Uint8Array | null;
  pageSequence?: MergePageSlot[];
  includeFrontPage: boolean;
  layoutMode: MergeLayoutMode;
  drawBorderOnAllPages?: boolean;
}

export interface MergePdfResult {
  bytes: Uint8Array;
  totalPages: number;
  frontPageCount: number;
  colabPageCount: number;
  blankPageCount: number;
}

/**
 * Draws the standard 1.5pt solid black page border inset 18pt from every edge,
 * matching LabDocument's pageBorderFrame style.
 */
export function drawPageBorder(
  page: PDFPage,
  inset = PAGE_BORDER_INSET,
  borderWidth = PAGE_BORDER_WIDTH
): void {
  const cropBox = page.getCropBox();
  const boxX = Number.isFinite(cropBox.x) ? cropBox.x : 0;
  const boxY = Number.isFinite(cropBox.y) ? cropBox.y : 0;
  const boxW = cropBox.width;
  const boxH = cropBox.height;

  if (boxW <= inset * 2 || boxH <= inset * 2) return;

  page.drawRectangle({
    x: boxX + inset,
    y: boxY + inset,
    width: boxW - inset * 2,
    height: boxH - inset * 2,
    borderWidth,
    borderColor: rgb(0, 0, 0),
  });
}

/**
 * Generates the Front Page PDF bytes using the existing LabDocument template.
 */
export async function generateFrontPagePdfBytes(metadata: LabMetadata): Promise<Uint8Array> {
  const frontPageMetadata: LabMetadata = {
    ...metadata,
    includeFrontPage: true,
  };
  const element = React.createElement(LabDocument, {
    metadata: frontPageMetadata,
    questions: [],
  });
  const blob = await pdf(element as React.ReactElement).toBlob();
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Merges the generated university front page with a printed Colab (or any external) PDF,
 * ensuring the Lab Sheet Creator page border is drawn across every page.
 */
export async function mergeFrontPageWithPdf({
  metadata,
  colabPdfBytes,
  pageSequence,
  includeFrontPage,
  layoutMode,
  drawBorderOnAllPages = true,
}: MergePdfOptions): Promise<MergePdfResult> {
  const mergedDoc = await PDFDocument.create();
  let frontPageCount = 0;

  if (includeFrontPage) {
    const frontBytes = await generateFrontPagePdfBytes(metadata);
    const frontDoc = await PDFDocument.load(frontBytes);
    const copiedFrontPages = await mergedDoc.copyPages(frontDoc, frontDoc.getPageIndices());
    for (const page of copiedFrontPages) {
      mergedDoc.addPage(page);
      frontPageCount += 1;
    }
  }

  const colabDoc = colabPdfBytes
    ? await PDFDocument.load(colabPdfBytes, {
        ignoreEncryption: false,
      })
    : null;
  const colabSrcPages = colabDoc ? colabDoc.getPages() : [];

  const resolvedSlots: MergePageSlot[] =
    pageSequence ??
    colabSrcPages.map((_, idx) => ({
      id: `colab-${idx}`,
      kind: 'colab',
      colabPageIndex: idx,
    }));

  let colabPageCount = 0;
  let blankPageCount = 0;

  for (const slot of resolvedSlots) {
    if (slot.kind === 'blank') {
      const blankPage = mergedDoc.addPage(PageSizes.A4);
      if (drawBorderOnAllPages) {
        drawPageBorder(blankPage);
      }
      blankPageCount += 1;
      continue;
    }

    if (!colabDoc || slot.colabPageIndex < 0 || slot.colabPageIndex >= colabSrcPages.length) {
      continue;
    }

    colabPageCount += 1;

    if (layoutMode === 'original-overlay') {
      const [copiedPage] = await mergedDoc.copyPages(colabDoc, [slot.colabPageIndex]);
      mergedDoc.addPage(copiedPage);
      if (drawBorderOnAllPages) {
        drawPageBorder(copiedPage);
      }
      continue;
    }

    const srcPage = colabSrcPages[slot.colabPageIndex];
    const cropBox = srcPage.getCropBox();
    const rawAngle = ((srcPage.getRotation().angle % 360) + 360) % 360;
    const isRotated90Or270 = rawAngle === 90 || rawAngle === 270;

    const srcWidth = cropBox.width;
    const srcHeight = cropBox.height;
    const visualWidth = isRotated90Or270 ? srcHeight : srcWidth;
    const visualHeight = isRotated90Or270 ? srcWidth : srcHeight;

    const isLandscape = visualWidth > visualHeight;
    const [targetWidth, targetHeight] = isLandscape
      ? [PageSizes.A4[1], PageSizes.A4[0]]
      : PageSizes.A4;

    const targetPage = mergedDoc.addPage([targetWidth, targetHeight]);

    const hasContents = Boolean(srcPage.node.Contents());
    if (hasContents && srcWidth > 0 && srcHeight > 0) {
      try {
        const embeddedPage = await mergedDoc.embedPage(srcPage, {
          left: cropBox.x,
          bottom: cropBox.y,
          right: cropBox.x + srcWidth,
          top: cropBox.y + srcHeight,
        });

        const padding = drawBorderOnAllPages ? FIT_CONTENT_PADDING : 12;
        const availW = Math.max(10, targetWidth - padding * 2);
        const availH = Math.max(10, targetHeight - padding * 2);
        const scale = Math.min(availW / visualWidth, availH / visualHeight);

        const scaledVisualW = visualWidth * scale;
        const scaledVisualH = visualHeight * scale;
        const offsetX = (targetWidth - scaledVisualW) / 2;
        const offsetY = (targetHeight - scaledVisualH) / 2;

        let drawX = offsetX;
        let drawY = offsetY;
        let drawRotate = 0;

        if (rawAngle === 90) {
          drawX = offsetX;
          drawY = offsetY + scaledVisualH;
          drawRotate = -90;
        } else if (rawAngle === 180) {
          drawX = offsetX + scaledVisualW;
          drawY = offsetY + scaledVisualH;
          drawRotate = 180;
        } else if (rawAngle === 270) {
          drawX = offsetX + scaledVisualW;
          drawY = offsetY;
          drawRotate = 90;
        }

        targetPage.drawPage(embeddedPage, {
          x: drawX,
          y: drawY,
          width: srcWidth * scale,
          height: srcHeight * scale,
          rotate: degrees(drawRotate),
        });
      } catch (err) {
        // Fallback if page has empty/unembeddable stream: leave blank page so border still renders
        console.warn('Could not embed PDF page content stream; rendering bordered blank page:', err);
      }
    }

    if (drawBorderOnAllPages) {
      drawPageBorder(targetPage);
    }
  }

  const bytes = await mergedDoc.save();
  return {
    bytes,
    totalPages: mergedDoc.getPageCount(),
    frontPageCount,
    colabPageCount,
    blankPageCount,
  };
}
