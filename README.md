<p align="center"><img src="docs/assets/banner.png" alt="PDedalo PDF: your PDFs stay on your device" width="860"></p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/fdgpgnndlkkhkehokopdeaflejkdhai"><img src="https://img.shields.io/badge/Available_in_the-Chrome_Web_Store-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Available in the Chrome Web Store"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/price-free-2ea44f" alt="Free">
  <img src="https://img.shields.io/badge/works-offline-2ea44f" alt="Works offline">
  <a href="PRIVACY.md"><img src="https://img.shields.io/badge/data_collected-none-2ea44f" alt="Data collected: none"></a>
</p>

<p align="center"><a href="README.es.md">Leer en español</a></p>

PDedalo is a Chrome extension for working with DOCX, PDF, JPG and PNG files **on your device**. All eleven tools are free and work offline, with no account and no usage limits.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/fdgpgnndlkkhkehokopdeaflejkdhai)**

<p align="center"><img src="docs/assets/screenshots/1-herramientas.png" alt="PDedalo menu with the eleven tools" width="760"></p>

## Tools

| Tool | What you can do |
| --- | --- |
| DOCX to PDF | Preview, download or print a single DOCX. Convert up to 20 DOCX files in sequence and download the successful PDFs in a ZIP. |
| Organize pages | Reorder, rotate or delete pages. Undo changes, restore the original order or save a copy. |
| Extract pages | Select thumbnails or enter a page range and save a separate PDF. |
| Number pages | Choose the starting number and its position in the footer. |
| Merge PDFs | Merge up to 20 PDFs and reorder them by dragging or using the keyboard. |
| Images to PDF | Convert up to 20 JPG or PNG files. Reorder or remove images before exporting. |
| Split PDF | Split a PDF by ranges (`1–3, 4–7, 8`), every N pages or one page per file. Several parts come in a ZIP. |
| PDF to images | Save each page (or a range) as PNG or JPG at 96, 150 or 300 ppi, in a ZIP. |
| Watermark | Stamp text or an image over chosen pages, with opacity, angle, size and position. It is a drawing on the page, not protection. |
| Overlay PDF | Place the pages of a second PDF (letterhead, stamp, background) over or under the pages of the first. |
| Visual signature | Draw or load an image of your signature and place it on a page. **It is not a digital signature**: it proves nothing about identity and does not protect the document. |

Images fit onto A4 pages without cropping or changing their proportions. [Known limitations](LIMITACIONES.md), [DOCX limits](js/config.js) and [PDF and image limits](js/compose-config.js) cover file size, pages, memory and capture.

## Screenshots

<table>
  <tr>
    <td><img src="docs/assets/screenshots/2-docx-a-pdf.png" alt="DOCX to PDF: document converted, with its preview and download button"></td>
    <td><img src="docs/assets/screenshots/3-organizar-paginas.png" alt="Organize pages: six thumbnails and the bar to move, rotate and delete"></td>
  </tr>
  <tr>
    <td><img src="docs/assets/screenshots/4-imagenes-a-pdf.png" alt="Images to PDF: three images in output order"></td>
    <td><img src="docs/assets/screenshots/5-firma-visual.png" alt="Visual signature in the dark theme: drawn signature placed on a page"></td>
  </tr>
</table>

## Privacy

**PDedalo collects no data.** Your files never leave your computer:

- Everything is processed in memory inside Chrome, using libraries bundled with the extension.
- The extension cannot connect to the internet: its security policy blocks all network connections.
- No accounts, analytics, cookies or ads.
- Only your theme preference is stored locally.

Read the full [privacy policy](PRIVACY.md).

## Report a problem or suggest an improvement

Did something not convert correctly, or is a feature missing? [Open an issue](https://github.com/IILoen02II/PDedalo/issues) and tell us what happened. If you can, describe the type of document and the steps to reproduce it. **Do not attach documents containing personal or confidential information.**

## Voluntary donations

All features are available to everyone. Donating does not unlock features or give donors any benefits; it only helps keep the project going.

**[Donate via PayPal](https://paypal.me/IILoenII)**

## Using PDedalo

The extension icon opens a compact two-column menu with all eleven tools. DOCX to PDF and Images to PDF work inside the popup. Select or drop files; successive selections add to the list, where you can remove files. Once files are selected, a compact **+ Añadir archivos** strip replaces the initial upload area. Keep the popup open until you download: Chrome closing it interrupts the operation and loses its temporary selection.

With one DOCX, choose **Convertir a PDF**. With several, **Convertir N archivos** prepares a ZIP of the successful PDFs. The batch tab shows the status of each file and lets you cancel. A failed document is reported while the remaining files are processed.

The popup, the single-document view and the batch tab show conversion warnings, such as omitted elements or blocked external references. In a batch, general warnings appear once and the rest are tied to their file. Review them before using the PDF.

Use **Abrir conversión en una pestaña nueva** to continue in the full tool without selecting files again. With a single DOCX, you can preview and print it there. The preview stays hidden until a valid document is ready.

The DOCX to PDF tab and the batch tab convert with **LibreOffice bundled in the extension**: the PDF keeps selectable text, and table-of-contents page numbers are recalculated the way Word does on export. The engine starts when you open the conversion and takes a few seconds the first time. If it does not respond in time, the previous engine is used and you are warned. The popup always uses the previous engine, whose PDF contains rasterized page images: its text is not selectable or searchable. **Guardar mediante impresión** opens Chrome's print dialog with the preview; check paper size, scale, margins and browser headers and footers before saving.

The other PDF tools open in full tabs. Their shared navigation lists the eleven tools in one bar at the top; on small screens the bar scrolls sideways. In Organize, choose a page and use the action bar, or drag it to its new place. A normal click changes tools in the same tab; Organize, Extract and Number retain the loaded PDF and compatible edits. The popup retains **Volver al menú**. Explicit new-tab links transfer supported selections and their order locally.

## Conversion limitations

LibreOffice is not Word: the page count and some breaks can differ, especially with long tables or many sections, and Microsoft fonts are replaced by metric-compatible equivalents. Images larger than the page are clipped at the edge (with a warning). See the [LibreOffice engine test](docs/testing/motor-libreoffice.md).

The previous engine renders DOCX as HTML/CSS with docx-preview. With it, pagination, margins, fonts, tables, headers, footers and complex content can differ more from Word. Mixed portrait and landscape sections are handled where their layout can be identified, but this does not guarantee the original page count or positioning.

**With the previous engine, anchored drawings remain a known unresolved issue.** Positions relative to a page, column or paragraph, offsets and text wrapping are not fully reproduced. Images can move, overlap or be clipped; this has been reproduced with a synthetic document and compared with Word. Automatic export stops when it detects clipping risk, but detection is heuristic and cannot catch every problem. Printing can also move or clip content and does not repair the rendering. Neither output guarantees an identical copy of the original. Compare important results with their source; a matching page count is not proof of fidelity.

See [known limitations](LIMITACIONES.md) for technical limits and unsupported features.

## Dependencies

Bundled dependencies are LibreOffice 24.8 compiled to WebAssembly (`@matbee/libreoffice-converter` 2.7.2, MPL-2.0), docx-preview 0.4.1, html2canvas 1.4.1, jsPDF 4.2.1, JSZip 3.10.2, PDF.js 6.5.438 and pdf-lib 1.17.1. See [libraries and license notices](lib/README.md) and [LibreOffice notices and source code](lib/libreoffice-notices/README.md). The LibreOffice engine (about 240 MB) is not versioned: `node tools/fetch-libreoffice.mjs` downloads it from the npm registry, checks its hashes and applies two documented patches. Familjen Grotesk, Poppins and the Material Symbols icons are local, including their licenses; see [visual resources](assets/README.md).

The runtime includes a reproducible JSZip derivative that rejects string callbacks with a `TypeError` while retaining function callbacks. The upstream distribution is excluded from runtime packaging. The [patch script](tools/patch-jszip.mjs) verifies original and derivative SHA-256 hashes against [INTEGRITY.json](lib/INTEGRITY.json); the [restore script](tools/restore-vendor.ps1) obtains the pinned source and applies the patch.

## For contributors: manual installation

> If you just want to use PDedalo, [install it from the Chrome Web Store](https://chromewebstore.google.com/detail/fdgpgnndlkkhkehokopdeaflejkdhai). This section is for anyone who wants to modify the code or test changes.

Node.js is required for packaging scripts, but not to load an already prepared extension folder. From the project root:

```powershell
node tools/build-extension.mjs distribution
```

Use the output folder printed by the command. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the generated folder containing `manifest.json`. After updating its files, reload the extension and reopen its views. Disable the store version while testing so you don't have two installations active.

For a separate **PDedalo Beta** tester ZIP, use `node tools/build-beta.mjs`. See the Spanish [installation and update guide](tools/beta-guide.md) and [tester checklist](tools/beta-checklist.md). To reproduce JSZip, use `node tools/patch-jszip.mjs <original-dist/jszip.js> <output-file>`.

The [testing index](docs/testing/README.md) links current procedures, actual test commands and historical evidence. The [publication review](docs/testing/publication-review.md) records repository privacy findings.

## License

PDedalo is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may use, study, modify and share it for any noncommercial purpose. Selling it or using it commercially is not allowed. The bundled libraries in `lib/` and the fonts in `assets/` keep their own licenses.
