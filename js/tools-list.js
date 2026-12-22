// Lista única de herramientas: el popup, la barra superior y la portada se generan desde aquí.
// route: ancla de tool.html · short: nombre en la barra superior · popupName: nombre en el popup, si el completo no cabe.
// popupId: id del botón en el popup · popupLocal: se usa dentro del popup · icon: archivo de assets/symbols/.
export const TOOLS = [
  { route: 'single-title', name: 'DOCX a PDF', short: 'DOCX a PDF', icon: 'docx', popupHref: 'tool.html#single-title', popupLocal: true },
  { route: 'organizar', name: 'Organizar páginas', short: 'Organizar', popupName: 'Organizar', icon: 'organizar',
    editorHref: '#organizar', popupHref: 'organizar.html', popupId: 'popup-organize' },
  { route: 'extraer', name: 'Extraer páginas', short: 'Extraer', popupName: 'Extraer', icon: 'extraer',
    editorHref: '#extraer', popupHref: 'organizar.html#extraer', popupId: 'popup-extract' },
  { route: 'numerar', name: 'Numerar páginas', short: 'Numerar', popupName: 'Numerar', icon: 'numerar',
    editorHref: '#numerar', popupId: 'popup-number' },
  { route: 'unir', name: 'Unir PDF', short: 'Unir', icon: 'unir', popupId: 'popup-merge' },
  { route: 'imagenes', name: 'Imágenes a PDF', short: 'Imágenes', icon: 'imagenes', popupId: 'popup-images', popupLocal: true },
  { route: 'dividir', name: 'Dividir PDF', short: 'Dividir', icon: 'dividir', popupId: 'popup-split' },
  { route: 'pdf-imagenes', name: 'PDF a imágenes', short: 'A imágenes', icon: 'pdf-imagenes', popupId: 'popup-to-images' },
  { route: 'marca', name: 'Marca de agua', short: 'Marca', icon: 'marca', popupId: 'popup-watermark' },
  { route: 'superponer', name: 'Superponer PDF', short: 'Superponer', popupName: 'Superponer', icon: 'superponer', popupId: 'popup-overlay' },
  { route: 'firmar', name: 'Firma visual', short: 'Firma', icon: 'firmar', popupId: 'popup-sign' }
];
