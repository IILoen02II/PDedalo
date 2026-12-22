import assert from 'node:assert/strict';
import test from 'node:test';
import { createPageOrder } from '../js/page-order.js';
import { formatPageRange, fromVisiblePoint, numberLayout, parsePageRange, readNumbering } from '../js/pdf-operations.js';

test('rangos PDF: acepta guiones tipográficos, elimina duplicados y ordena por posición visible', () => {
  assert.deepEqual(parsePageRange('7, 2–4, 4', 7), [1, 2, 3, 6]);
  assert.equal(formatPageRange([1, 2, 3, 6]), '2–4, 7');
  for (const value of ['0', '4–2', '8', '1,', '1e1', '2.5', '1-99999999']) {
    assert.throws(() => parsePageRange(value, 7), Error);
  }
});

test('numeración PDF: respeta el recorte y el pie visible a 0°, 90°, 180° y 270°', () => {
  const page = { getMediaBox: () => ({ x: 0, y: 0, width: 410, height: 550 }),
    getCropBox: () => ({ x: 20, y: 30, width: 300, height: 400 }) };
  const landmarks = [[44, 54], [296, 54], [296, 406], [44, 406]];
  for (const [index, rotation] of [0, 90, 180, 270].entries()) {
    const { box, anchor, baseline, width } = numberLayout(page, rotation, 'left');
    assert.deepEqual(Object.values(fromVisiblePoint(box, rotation, anchor, baseline)), landmarks[index]);
    assert.equal(numberLayout(page, rotation, 'center').anchor, width / 2);
    assert.equal(numberLayout(page, rotation, 'right').anchor, width - 24);
  }
  assert.deepEqual(readNumbering('right', '5', 4), { position: 'right', start: 5 });
  assert.equal(readNumbering('left', '0', 4), null);
  assert.equal(readNumbering('left', '999999', 2), null);
});

test('orden del editor: restaura solo las páginas presentes, conserva giros y puede deshacer el borrado', () => {
  const order = createPageOrder([0, 270, 0]);
  order.edit('up', 2);
  order.edit('rotate', 1);
  order.edit('remove', 0);
  assert.deepEqual(order.pages, [{ index: 2, rotation: 90 }, { index: 1, rotation: 270 }]);
  order.edit('restore');
  assert.deepEqual(order.pages, [{ index: 1, rotation: 270 }, { index: 2, rotation: 90 }]);
  assert.ok(order.edit('undo'));
  assert.ok(order.edit('undo'));
  assert.deepEqual(order.pages.map(page => page.index), [0, 2, 1]);
  order.edit('remove', 0);
  order.edit('remove', 0);
  assert.equal(order.edit('remove', 0), false);
  assert.deepEqual(order.pages, [{ index: 1, rotation: 270 }]);
});

test('orden del editor: mover lleva la hoja a su destino en un solo paso y rechaza destinos inválidos', () => {
  const order = createPageOrder([0, 0, 0, 0]);
  const indexes = () => order.pages.map(page => page.index);
  assert.ok(order.edit('move', 0, 2));
  assert.deepEqual(indexes(), [1, 2, 0, 3]);
  assert.ok(order.edit('move', 3, 0));
  assert.deepEqual(indexes(), [3, 1, 2, 0]);
  for (const destination of [0, 4, -1, undefined, 1.5]) assert.equal(order.edit('move', 0, destination), false);
  order.edit('undo');
  assert.deepEqual(indexes(), [1, 2, 0, 3]);
});
