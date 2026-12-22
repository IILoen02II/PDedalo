import { dropForeignPages, fromVisiblePoint, numberLayout } from './pdf-operations.js';

export const normalizeRotation = angle => (angle % 360 + 360) % 360;

export function createPageOrder(rotations) {
  let pages = rotations.map((rotation, index) => ({ index, rotation: normalizeRotation(rotation) }));
  const history = [];
  const outOfOrder = () => pages.some((page, position) => position > 0 && pages[position - 1].index > page.index);
  function commit(next) {
    history.push(pages);
    pages = next;
    return true;
  }
  return {
    get pages() { return pages; },
    get canUndo() { return history.length > 0; },
    get canRestore() { return outOfOrder(); },
    edit(action, position, destination) {
      if (action === 'undo') {
        if (!history.length) return false;
        pages = history.pop();
        return true;
      }
      if (action === 'restore') {
        return outOfOrder() && commit(pages.toSorted((a, b) => a.index - b.index));
      }
      if (!Number.isInteger(position) || !pages[position]) return false;
      const next = [...pages];
      if (action === 'remove') {
        if (next.length === 1) return false;
        next.splice(position, 1);
      } else if (action === 'rotate') {
        const page = next[position];
        next[position] = { ...page, rotation: normalizeRotation(page.rotation + 90) };
      } else if (action === 'up' || action === 'down') {
        const target = position + (action === 'up' ? -1 : 1);
        if (!next[target]) return false;
        [next[position], next[target]] = [next[target], next[position]];
      } else if (action === 'move') {
        if (!Number.isInteger(destination) || !pages[destination] || destination === position) return false;
        next.splice(destination, 0, ...next.splice(position, 1));
      } else return false;
      return commit(next);
    }
  };
}

export async function savePageCopy(pdf, pages, PDFLib, numbering) {
  const { PDFDocument, degrees, StandardFonts, rgb } = PDFLib;
  const copy = await PDFDocument.create();
  const copies = await copy.copyPages(pdf, pages.map(page => page.index));
  const font = numbering ? await copy.embedFont(StandardFonts.Helvetica) : null;
  for (const [index, page] of copies.entries()) {
    const rotation = pages[index].rotation;
    page.setRotation(degrees(rotation));
    if (numbering) {
      const text = String(numbering.start + index);
      const { box, size, anchor, baseline } = numberLayout(page, rotation, numbering.position);
      const width = font.widthOfTextAtSize(text, size);
      const left = anchor - (numbering.position === 'right' ? width : numbering.position === 'center' ? width / 2 : 0);
      // Un fondo pequeño conserva el contraste si el original tiene un pie oscuro.
      page.drawRectangle({ ...fromVisiblePoint(box, rotation, left - 2, baseline - 2),
        width: width + 4, height: size + 4, rotate: degrees(rotation), color: rgb(1, 1, 1) });
      page.drawText(text, { ...fromVisiblePoint(box, rotation, left, baseline), size, font, rotate: degrees(rotation) });
    }
    copy.addPage(page);
  }
  await copy.flush();
  dropForeignPages(copy, PDFLib);
  return copy.save();
}
