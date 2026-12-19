import { pdfjs } from 'react-pdf';

// Configure pdf.js worker once for all PDF viewers in the app
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();
