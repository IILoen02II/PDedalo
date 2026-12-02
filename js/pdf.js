import { LIMITS as L } from "./config.js";
import { PrototypeError as E } from "./texts.js";
import { measurePages, waitForAssets, yieldBrowser } from "./rendering.js";

export function validateCaptureSizes(sizes) {
  let total = 0;
  for (const { width, height } of sizes) {
    const w = Math.ceil(width * L.scale), h = Math.ceil(height * L.scale);
    total += w * h;
    if (w > L.canvasSide || h > L.canvasSide || w * h > L.canvasPixels || total > L.totalCanvasPixels) throw new E('captureLimit');
  }
}

export async function generatePdf(root, onProgress) {
  let canvas, pdf;
  try {
    await waitForAssets(root);
    const { pages, sizes, overflow } = measurePages(root);
    // La captura usa el papel nominal; nunca exportar solo el área visible
    // cuando sabemos que el contenido podría quedar fuera.
    if (overflow.length) throw new E('captureOverflow');
    validateCaptureSizes(sizes);
    for (let i = 0; i < pages.length; i++) {
      onProgress(i + 1, pages.length);
      await yieldBrowser();
      const { width, height } = sizes[i];
      const orientation = width > height ? 'landscape' : 'portrait';
      const format = [width * 72 / 96, height * 72 / 96];
      if (!pdf) pdf = new globalThis.jspdf.jsPDF({ orientation, unit: 'pt', format, compress: true, putOnlyUsedFonts: true });
      else pdf.addPage(format, orientation);
      // width/height corresponden al papel nominal comprobado antes de capturar.
      canvas = await globalThis.html2canvas(pages[i], {
        scale: L.scale, width, height, backgroundColor: '#ffffff',
        windowWidth: Math.max(Math.ceil(width) + 60, root.ownerDocument.documentElement.clientWidth),
        windowHeight: Math.ceil(height) + 60, scrollX: 0, scrollY: 0,
        logging: false, useCORS: false, allowTaint: false, proxy: null,
        foreignObjectRendering: false, imageTimeout: L.assetWaitMs,
        removeContainer: true,
        onclone: cloned => {
          // La página capturada debe ocupar el mismo lugar en el lienzo
          // independientemente de su posición dentro del documento.
          const copies = cloned.querySelectorAll('.docx-wrapper > section.docx');
          copies.forEach((copy, index) => { if (index !== i) copy.remove(); });
          const page = copies[i];
          if (page) {
            page.style.setProperty('box-shadow', 'none', 'important');
            page.style.setProperty('margin', '0', 'important');
          }
        }
      });
      // JPEG explícito evita usar jsPDF.html(), SVG, fuentes o módulos opcionales.
      const jpeg = canvas.toDataURL('image/jpeg', L.jpegQuality);
      pdf.addImage(jpeg, 'JPEG', 0, 0, format[0], format[1]);
      canvas.width = canvas.height = 0;
      canvas = null;
      await yieldBrowser();
    }
    return pdf.output('blob');
  } catch (error) { throw error instanceof E ? error : new E('captureError'); }
  finally {
    if (canvas) canvas.width = canvas.height = 0;
    pdf = null;
    // html2canvas puede dejar el marco clonado si falla antes de su limpieza.
    root.ownerDocument.querySelectorAll('iframe.html2canvas-container').forEach(frame => frame.remove());
  }
}
