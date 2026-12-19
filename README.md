# 📄 Lab Sheet Creator

**A local-first, zero-friction document compiler designed to automate the creation of university lab records.**


Auto formatted front page.

<img width="600" height="847" alt="image" src="https://github.com/user-attachments/assets/ab96aec2-6d72-45f0-8fe9-78c963b0492e" />

All pages are bordered and the images are auto adjusted, headings, question numbers and question can be added easily.

<img width="595" height="857" alt="image" src="https://github.com/user-attachments/assets/38bc2402-c3b9-4181-bad1-e0e939b5dd49" />



https://github.com/user-attachments/assets/41239915-63a3-4332-8973-50e26cfd5ed3



## The Problem

Computer Science students spend hours every semester manually copying questions from lab sheet PDFs, taking terminal screenshots, and fighting with Microsoft Word formatting (especially erratic page breaks) to compile their submission records. It is a tedious, purely administrative task that consumes valuable time.

## The Solution

LabSheet Automator is a privacy-focused, client-side web application that eliminates this friction. By intercepting OS-level clipboard events and utilizing a native document compilation engine, students can build perfectly formatted, university-grade A4 PDFs in a fraction of the time.

## Key Features

* **Smart PDF Text Extraction & Regex Parsing:** Built-in PDF reader with a floating tooltip. Highlight a block of text, and the app automatically parses numbered lists (e.g., 1., 2., 3.) and splits them into distinct interactive workspace cards.
* **Frictionless Clipboard Interception:** Click or drag-and-drop onto any screenshot zone and press `Ctrl+V` to inject terminal screenshots (or code snippets in the Lab Workspace) directly from your clipboard.
* **Full-Screen Markdown (.md) Document Mode:** Paste or upload `.md` files with YAML frontmatter, LaTeX math, tables, code blocks, and screenshot placeholders—edit blocks in Split View or Document View and export bordered or borderless PDFs with an optional cover page.
* **Colab PDF Merger:** Upload a printed Google Colab PDF, attach the university cover page, insert bordered blank A4 pages between pages, and apply a uniform border across every page.
* **Block-Based Document Architecture & Reordering:** Structure lab sheets with drag-and-drop reordering, section subheadings, and full Undo/Redo support.
* **Automated PDF Compilation:** Utilizes `@react-pdf/renderer` and `pdf-lib` to generate crisp A4 PDFs with university cover pages, custom logos, and automatic page wrapping.
* **Local-First Persistence, History & PC Folder Sync:** Stores documents, course presets, and screenshots locally in **IndexedDB** (via Dexie.js), supports snapshot history, portable `.json` vault export/import, and optional direct PC folder auto-sync via the File System Access API.

## Technical Architecture & Stack

* **Frontend Framework:** React (Vite) + TypeScript
* **State Management:** Zustand (single source of truth mapped across UI and PDF generation)
* **Styling:** Tailwind CSS
* **Document Engine:** `@react-pdf/renderer` + `pdf-lib`
* **Local Database:** Dexie.js (IndexedDB wrapper for binary image blobs, presets, and history snapshots)
* **PDF Parsing:** `react-pdf` / `pdfjs-dist`

## Engineering Highlights

Instead of taking the standard "Print to PDF" approach (which converts the HTML DOM to a canvas and frequently breaks layouts), this project generates PDFs directly from structured state using `@react-pdf/renderer` and `pdf-lib` on demand.

## ⚠️ Important Note

* For the best experience, **make sure your browser is not configured to automatically delete site data**, or link a **PC Local Backup Folder** in the History modal so your work and presets auto-save to disk.
* If you are using a **guest/private computer or browser profile**, export a `.json` vault backup or download your PDF before closing the browser.

## Run Locally

### 1. Clone the Repository

```bash
git clone https://github.com/Ani-github-24/lab-sheet-creator.git
```

### 2. Install Dependencies

```bash
cd lab-sheet-creator
npm install
```

### 3. Start the Development Server

```bash
npm run dev
```

## 📌 Future Improvements

* Multiple university template presets
* OCR support for extracting text directly from screenshots
* Collaborative editing mode
* AI-assisted question categorization

---

Built to save time and sanity. If this tool helped you survive a midnight lab submission, consider starring the repository.
