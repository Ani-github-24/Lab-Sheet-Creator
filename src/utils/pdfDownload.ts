import React from 'react';
import { pdf } from '@react-pdf/renderer';

/**
 * Generates a PDF blob on demand from a react-pdf <Document> element and triggers a browser download.
 * Avoids eagerly re-rendering the entire PDF on every keystroke via <PDFDownloadLink>.
 */
export async function downloadReactPdf(
  documentElement: React.ReactElement,
  fileName: string
): Promise<void> {
  const blob = await pdf(documentElement).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
