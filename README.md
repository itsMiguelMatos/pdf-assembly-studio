# folio. | Oficina de Documentos

[![Open Folio](https://img.shields.io/badge/Open%20Folio-Web%20App-1b4d3e?style=flat-square)](https://itsmiguelmatos.github.io/pdf-assembly-studio/)
![Hosting](https://img.shields.io/badge/Hosting-GitHub%20Pages-1b4d3e?style=flat-square)
![Processing](https://img.shields.io/badge/Processing-Local%20browser-b5945b?style=flat-square)

**[Use Folio in your browser](https://itsmiguelmatos.github.io/pdf-assembly-studio/)**

Folio is a document assembly workspace. It was built for the small but recurring problem of turning a report, a Word document, scanned pages and separate attachments into one organized PDF without uploading private files to a conversion service.

The web edition requires no installation, account or subscription. The original Java/Python desktop edition remains available in this repository.

## Working with documents

| Input | What Folio does |
| :--- | :--- |
| PDF | Copies compatible original page objects, retaining searchable text and vector graphics. |
| DOCX | Reconstructs text, basic headings, lists, table text and compatible embedded images on A4 pages. |
| JPG / JPEG | Fits the image onto an A4 page. |
| PNG | Fits the image onto an A4 page. |

1. Open the web app and choose **Adicionar arquivos**, or drop files onto the workbench.
2. Mix supported formats in one session. Drag pages to arrange the final sequence.
3. Rotate, duplicate, remove or rename page labels. Open an original document through its tab or the paperclip to select additional pages.
4. Choose **Salvar PDF organizado** for the entire sequence or **Extrair páginas selecionadas** for a separate PDF.
5. Save the result locally. **Limpar sessão** discards the current workspace.

Page labels are organizational aids, not changes to the original document text. The web app does not overwrite source files.

## How it works

The sequence is a list of references to source documents and page indices, with a separate rotation value for each instance. Reordering a page changes the sequence, not the original file. Preview rendering and PDF assembly are separate operations: a thumbnail failure does not have to prevent the export of a valid PDF.

```mermaid
flowchart TD
    A[Local files] --> B[File signature detection]
    B --> C[PDF page objects]
    B --> D[DOCX and image conversion]
    D --> C
    C --> E[In-memory page sequence]
    C --> F[PDF.js previews]
    F --> G[Document workbench]
    G --> E
    E --> H[pdf-lib page assembly]
    H --> I[Local PDF download]
```

| Web source | Responsibility |
| :--- | :--- |
| [docs/index.html](docs/index.html) | Workbench layout, inspection panel, document tabs and responsive styling |
| [docs/app.js](docs/app.js) | Session state, page operations, previews and export |
| [docs/import-engine.js](docs/import-engine.js) | File signatures and local DOCX/image conversion |
| [docs/favicon.svg](docs/favicon.svg) | Folio monogram |
| [docs/WEB.md](docs/WEB.md) | Portuguese usage and deployment notes |

The browser edition uses HTML, CSS, JavaScript, PDF.js, pdf-lib and Mammoth. GitHub Pages serves the static application. There is no conversion API, database or backend.

## Privacy: the server does not receive your documents

**GitHub hosts the application, not the user's workspace.** Selecting a file reads its bytes locally. Filenames, thumbnails, page order and the generated PDF remain in browser memory during the session. Folio does not upload documents to GitHub, create commits from them, maintain a server-side document history or persist the workspace through localStorage, sessionStorage, IndexedDB, cookies or service workers.

On navigation away or reload, the workspace is discarded. The session reset also cancels active preview work, invalidates pending operations and revokes temporary download URLs. Original files and PDFs already saved by the user remain on their device.

The browser may cache static application assets. GitHub Pages, the CDN and font providers may receive normal request metadata such as IP addresses; an internet connection is currently needed to load dependencies. No document data is intentionally sent in those requests. Browser recovery, operating-system swap and third-party code are outside Folio's full control, so this is not a guarantee of forensic erasure. Folio is not a redaction or anonymization tool.

## Compatibility and known limits

- PDF previews are independent of page copying. If an original PDF cannot be copied but can be rendered, Folio offers raster recovery only after explicit consent. Recovered pages lose searchable text.
- DOCX conversion is not a Word rendering engine. Fonts, pagination, complex tables, headers, unsupported characters and other layout details may differ. For exact formatting, export to PDF in Word before importing.
- Password-protected PDFs, legacy .doc files and genuinely invalid files may be rejected.
- The importer limits individual files to 100 MB, documents to 1000 pages and the sequence to 1500 pages during import. Large documents still depend on device memory.
- Digital signatures, interactive forms, document-level bookmarks and original metadata are not guaranteed to survive assembly. Scans are not automatically OCR-processed.

## Running the web edition locally

From the repository root:

```sh
python -m http.server 8000 --directory docs
```

Open `http://localhost:8000`. For GitHub Pages, the publishing source is the `main` branch and `/docs` folder. Static hosting and local processing require no paid backend.

## Web verification

The original interface passed JavaScript syntax checks and simulated PDF engine interaction tests in Chromium. The cross-format update passed static source consistency checks. Real end-to-end PDF/DOCX conversion, malformed-file recovery, browser lifecycle cleanup and Safari/iOS download behavior still require regression testing. The specific file reported with a missing PDF header was not supplied for reproduction.

## Desktop edition: Java and Python

1. On Windows, install Java 17 or newer and Python 3. Run `setup.bat` once to create a virtual environment and install the PDF dependencies. Internet access is needed for that installation. Then open `run.bat`.
2. Drop one or more PDF files on the page grid, or choose **Adicionar PDFs**. The supplied examples contain five pages across two documents.
3. Drag a page to another position, or use the up and down controls. Select pages using Ctrl or Shift; rotate or remove the selection. Duplicate inserts a copy immediately after the first selected page.
4. Select a page to inspect it. Choose **Salvar PDF organizado** for the entire sequence or **Extrair páginas selecionadas** for a new PDF containing only those pages.

Existing files are never overwritten. Linux users can run `sh setup.sh` and `sh run.sh`. The included JAR is ready to run; `build.bat` or `sh build.sh` recompiles the Java client using JDK 17 or newer. Python can also be specified via the `FOLIO_PYTHON` environment variable when launching the JAR directly from the project directory.

### Desktop page model

The GUI does not store a newly rasterized document. Each item records the absolute source path, zero-based page number, additional clockwise rotation and a cached thumbnail. Reordering and duplication change references in the list. The export worker snapshots that list and passes a manifest to the local engine. This keeps the preview and export distinct: a miniature is only a rendering of a page, never the page's output representation.

```java
record Page(Path path, int index, int angle, ImageIcon thumb) {
    Page rotated() {
        return new Page(path, index, (angle + 90) % 360, thumb);
    }
}
```

`pdfium.PdfDocument` renders miniature previews. `PdfWriter.add_page` copies page content and its resources; `rotate` applies page rotation. The translation cache is reset before each import so that repeated pages can receive different rotations. The result retains existing text and vector content when supported by the input document. It does not manufacture searchable text from scans.

### Desktop source layout

| File | Responsibility |
| :--- | :--- |
| `src/main/java/Main.java` | File drop, ordered page model, controls, worker lifecycle and export manifest |
| `src/main/java/Style.java` | Swing layout, typography and shared controls |
| `pdf_engine.py` | Thumbnail rendering, page import and PDF writing |
| `requirements.txt` | Python dependency ranges |
| `examples/` | Two synthetic PDFs for a reproducible demonstration |
| `dist/app.jar` | Compiled Java 17 application |

The worker launches Python using `ProcessBuilder` with separate arguments, not a shell command. Manifest paths are encoded with Base64 to prevent separator collisions. Temporary manifests and logs are deleted after use; preview files are removed on normal window close. Export uses exclusive file creation and removes partial files on a handled write error. Import/export work runs outside the Swing event dispatch thread, with a 180-second subprocess timeout. Thumbnail display is cached rather than repeatedly transforming the same image during painting.

### Desktop computational cost and boundaries

For N pages, building the sequence is linear in page count plus the cost of rendering each page. Moving an item in the Swing list can shift O(N) references. Export costs depend on PDF object graphs and stream sizes; it is not simply a constant cost per page. The application limits each input to 1000 pages and the session to 1500 pages. Complex files can still require substantial memory. Keep source files available and unchanged until export. Password-protected PDFs are not supported. No OCR, digital signature preservation, form reconstruction or cross-document bookmark merging is guaranteed. The application is not a PDF redaction tool. Local processing requires no account, cloud API or Ollama.

### Desktop verification

Two example PDFs were imported. A three-page output selected the second attachment page, rotated it 90 degrees, then included the first report page twice at different rotations. The exported page count, rotation values and extracted text were inspected with pypdf; an existing destination was refused. The first page was also rendered with Poppler. The screenshot was taken from the running Swing application on Linux. Native Windows setup and drag/drop from Explorer have not been tested.

Libraries used by the local engine: [pypdf](https://pypdf.readthedocs.io/), [pypdfium2](https://pypdfium2.readthedocs.io/) and [Pillow](https://pillow.readthedocs.io/). No library binaries are bundled.
