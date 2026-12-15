# Folio | PDF Assembly Studio

A local desktop workspace for assembling documents page by page. Folio is useful when a report, a scanned attachment and several references must become a single deliverable without changing the source files. The Java interface owns the ordered page list; the PDF engine imports the original page objects instead of rasterizing the document.

![Folio with two sample documents](docs/media/screenshot.png)

## Web edition | Oficina de Documentos

The browser edition keeps the desktop project intact and uses PDF.js for previews and pdf-lib for page assembly. Documents are processed locally in the browser; an internet connection is required to load the pinned dependencies. See [web setup, deployment and test notes](docs/WEB.md). The [GitHub Pages address](https://itsmiguelmatos.github.io/pdf-assembly-studio/) is available once Pages is configured for `main` / `docs`.

### Mixed document input

The browser edition accepts PDF, DOCX, JPEG and PNG together. File signatures are checked before conversion; PDF import and export are independent of thumbnail rendering. Valid PDFs retain page objects. If the original PDF cannot be copied but PDF.js can render it, raster recovery is available only with explicit consent and loses searchable text. DOCX is reconstructed locally on A4 using Mammoth and pdf-lib: text, basic headings, lists, table text and embedded PNG/JPEG images are supported, but Word pagination, exact layout, unsupported characters and complex formatting are not guaranteed. Images are fitted onto A4. Old .doc and password-protected files are not supported. Limits: 100 MB per file, 1000 pages per document, 1500 pages in the sequence. No documents are sent to a conversion service.

## Privacy and document lifecycle

Folio runs in the browser, not on GitHub's servers. GitHub Pages serves only the public application files. Opening a PDF reads its bytes on the visitor's device; thumbnails, filenames, page order, and the assembled output are kept in browser memory during the session. The application does not upload documents, create commits from user files, keep a server-side history, or use localStorage, sessionStorage, IndexedDB, cookies or a service worker to retain the workspace. There is no account, analytics or backend for document processing.

Closing, navigating away from or reloading the page discards the workspace. The **Limpar sessão** button also clears the workspace, cancels the active preview task and revokes temporary download URLs. An exported PDF remains wherever the user saved it, and the original files are not deleted.

GitHub Pages and the external font/library providers may receive ordinary web request metadata, such as IP addresses, and the browser may cache static assets. The app does not intentionally send document data in those requests. Browser-managed memory, crash recovery, operating-system swap and third-party code are outside the app's full control; this is not a forensic secure-erasure guarantee. Folio is not a redaction tool: original page contents may still contain sensitive information.

## Using the workspace

1. On Windows, install Java 17 or newer and Python 3. Run `setup.bat` once to create a virtual environment and install the PDF dependencies. Internet access is needed for that installation. Then open `run.bat`.
2. Drop one or more PDF files on the page grid, or choose **Adicionar PDFs**. The supplied examples contain five pages across two documents.
3. Drag a page to another position, or use the up and down controls. Select pages using Ctrl or Shift; rotate or remove the selection. Duplicate inserts a copy immediately after the first selected page.
4. Select a page to inspect it. Choose **Salvar PDF organizado** for the entire sequence or **Extrair páginas selecionadas** for a new PDF containing only those pages.

Existing files are never overwritten. Linux users can run `sh setup.sh` and `sh run.sh`. The included JAR is ready to run; `build.bat` or `sh build.sh` recompiles the Java client using JDK 17 or newer. Python can also be specified via the `FOLIO_PYTHON` environment variable when launching the JAR directly from the project directory.

## Why the page model matters

The GUI does not store a newly rasterized document. Each item records the absolute source path, zero-based page number, additional clockwise rotation and a cached thumbnail. Reordering and duplication change references in the list. The export worker snapshots that list and passes a manifest to the local engine. This keeps the preview and export distinct: a miniature is only a rendering of a page, never the page's output representation.

```java
record Page(Path path, int index, int angle, ImageIcon thumb) {
    Page rotated() {
        return new Page(path, index, (angle + 90) % 360, thumb);
    }
}
```

`pdfium.PdfDocument` renders miniature previews. `PdfWriter.add_page` copies page content and its resources; `rotate` applies page rotation. The translation cache is reset before each import so that repeated pages can receive different rotations. The result retains existing text and vector content when supported by the input document. It does not manufacture searchable text from scans.

## Source layout

| File | Responsibility |
| :--- | :--- |
| `src/main/java/Main.java` | File drop, ordered page model, controls, worker lifecycle and export manifest |
| `src/main/java/Style.java` | Swing layout, typography and shared controls |
| `pdf_engine.py` | Thumbnail rendering, page import and PDF writing |
| `requirements.txt` | Python dependency ranges |
| `examples/` | Two synthetic PDFs for a reproducible demonstration |
| `dist/app.jar` | Compiled Java 17 application |

The worker launches Python using `ProcessBuilder` with separate arguments, not a shell command. Manifest paths are encoded with Base64 to prevent separator collisions. Temporary manifests and logs are deleted after use; preview files are removed on normal window close. Export uses exclusive file creation and removes partial files on a handled write error. Import/export work runs outside the Swing event dispatch thread, with a 180-second subprocess timeout. Thumbnail display is cached rather than repeatedly transforming the same image during painting.

## Computational cost and boundaries

For N pages, building the sequence is linear in page count plus the cost of rendering each page. Moving an item in the Swing list can shift O(N) references. Export costs depend on PDF object graphs and stream sizes; it is not simply a constant cost per page. The application limits each input to 1000 pages and the session to 1500 pages. Complex files can still require substantial memory. Keep source files available and unchanged until export. Password-protected PDFs are not supported. No OCR, digital signature preservation, form reconstruction or cross-document bookmark merging is guaranteed. The application is not a PDF redaction tool. Local processing requires no account, cloud API or Ollama.

## Verification

Two example PDFs were imported. A three-page output selected the second attachment page, rotated it 90 degrees, then included the first report page twice at different rotations. The exported page count, rotation values and extracted text were inspected with pypdf; an existing destination was refused. The first page was also rendered with Poppler. The screenshot was taken from the running Swing application on Linux. Native Windows setup and drag/drop from Explorer have not been tested.

Libraries used by the local engine: [pypdf](https://pypdf.readthedocs.io/), [pypdfium2](https://pypdfium2.readthedocs.io/) and [Pillow](https://pillow.readthedocs.io/). No library binaries are bundled.
