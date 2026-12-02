<p align="center"><img src="docs/assets/pdedalo.png" alt="PDedalo" width="620"></p>

[Leer en español](README.es.md)

**PDedalo 0.2.1 — in preparation for Chrome Web Store.**

PDedalo is a Chrome extension for working with DOCX, PDF, JPG and PNG files on your device. All six tools are free and work offline without an account, activation key or usage credits.

## Tools

| Tool | What you can do |
| --- | --- |
| DOCX to PDF | Preview, download or print a single DOCX. Convert up to 20 DOCX files in sequence and download the successful PDFs in a ZIP. |
| Organize pages | Reorder, rotate or delete pages. Undo changes, restore the original order or save a copy. |
| Extract pages | Select thumbnails or enter a page range and save a separate PDF. |
| Number pages | Choose the starting number and its position in the footer. |
| Merge PDFs | Merge up to 20 PDFs and reorder them by dragging or using the keyboard. |
| Images to PDF | Convert up to 20 JPG or PNG files. Reorder or remove images before exporting. |

Images fit onto A4 pages without cropping or changing their proportions. [Known limitations](LIMITACIONES.md), [DOCX limits](js/config.js) and [PDF and image limits](js/compose-config.js) cover file size, pages, memory and capture.

## Voluntary donations

All features are available to everyone. Donating does not unlock features or give donors any benefits.

**[Donate via PayPal](https://paypal.me/IILoenII)**

## Using PDedalo

The extension icon opens a compact two-column menu with all six tools. DOCX to PDF and Images to PDF work inside the popup. Select or drop files; successive selections add to the list, where you can remove files. Once files are selected, a compact **+ Añadir archivos** strip replaces the initial upload area. Keep the popup open until you download: Chrome closing it interrupts the operation and loses its temporary selection.

With one DOCX, choose **Convertir a PDF**. With several, **Convertir N archivos** prepares a ZIP of the successful PDFs. The batch tab shows the status of each file and lets you cancel. A failed document is reported while the remaining files are processed.

The popup, the single-document view and the batch tab show conversion warnings, such as omitted elements or blocked external references. In a batch, general warnings appear once and the rest are tied to their file. Review them before using the PDF.

Use **Abrir conversión en una pestaña nueva** to continue in the full tool without selecting files again. With a single DOCX, you can preview and print it there. The preview stays hidden until a valid document is ready. The automatic DOCX PDF contains rasterized page images: its text is not selectable or searchable. **Guardar mediante impresión** opens Chrome's print dialog and can preserve selectable text. Check paper size, scale, margins and browser headers and footers before saving.

The other PDF tools open in full tabs. Their shared navigation keeps the six tools visible, with up to four buttons per row where space allows. A normal click changes tools in the same tab; Organize, Extract and Number retain the loaded PDF and compatible edits. The popup retains **Volver al menú**. Explicit new-tab links transfer supported selections and their order locally.

## Conversion limitations

DOCX is rendered as HTML/CSS with docx-preview, rather than with Word's layout engine. Pagination, margins, fonts, tables, headers, footers and complex content can differ from Word. Mixed portrait and landscape sections are handled where their layout can be identified, but this does not guarantee the original page count or positioning.

**Anchored drawings remain a known unresolved issue.** Positions relative to a page, column or paragraph, offsets and text wrapping are not fully reproduced. Images can move, overlap or be clipped; this has been reproduced with a synthetic document and compared with Word. Automatic export stops when it detects clipping risk, but detection is heuristic and cannot catch every problem. Printing can also move or clip content and does not repair the rendering. Neither output guarantees an identical copy of the original. Compare important results with their source; a matching page count is not proof of fidelity.

See [known limitations](LIMITACIONES.md) for technical limits and unsupported features.

## Local processing and dependencies

Documents, previews, PDFs and ZIPs are processed in memory with local libraries. External document references are filtered before rendering. Document content is not stored persistently or logged by the application. The extension saves your theme preference locally. Files transferred between extension views stay in memory. Downloaded files are managed by Chrome and the user.

Bundled dependencies are docx-preview 0.4.1, html2canvas 1.4.1, jsPDF 4.2.1, JSZip 3.10.2, PDF.js 6.5.438 and pdf-lib 1.17.1. See [libraries and license notices](lib/README.md). Space Grotesk and Space Mono are local, including their licenses; see [visual resources](assets/README.md).

The runtime includes a reproducible JSZip derivative that rejects string callbacks with a `TypeError` while retaining function callbacks. The upstream distribution is excluded from runtime packaging. The [patch script](tools/patch-jszip.mjs) verifies original and derivative SHA-256 hashes against [INTEGRITY.json](lib/INTEGRITY.json); the [restore script](tools/restore-vendor.ps1) obtains the pinned source and applies the patch.

## Development and local installation

These are developer and tester instructions, not a Chrome Web Store installation. Node.js is required for packaging scripts, but not to load an already prepared extension folder.

From the project root:

```powershell
node tools/build-extension.mjs distribution
```

Use the output folder printed by the command. The build uses the files in the repository and needs no account or configuration file.

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the generated folder containing `manifest.json`. After updating its files, reload the extension and reopen its views. Do not distribute the working repository or keep two test installations active accidentally.

For a separate **PDedalo Beta** tester ZIP, use `node tools/build-beta.mjs`. See the Spanish [installation and update guide](tools/beta-guide.md) and [tester checklist](tools/beta-checklist.md). To reproduce JSZip, use `node tools/patch-jszip.mjs <original-dist/jszip.js> <output-file>`.

## Project status and verification

Version 0.2.1 is being prepared for store submission. Updating from an earlier version removes the obsolete activation record locally and preserves the theme preference. The [test procedures](docs/testing/README.md) cover installation, update, offline use and ZIP verification.

The [testing index](docs/testing/README.md) links current procedures, actual test commands and historical evidence, without treating earlier phase closures as universal compatibility. The [publication review](docs/testing/publication-review.md) records repository privacy findings. Chrome Web Store publication is pending.

## License

PDedalo is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may use, study, modify and share it for any noncommercial purpose. Selling it or using it commercially is not allowed. The bundled libraries in `lib/` and the fonts in `assets/` keep their own licenses.
