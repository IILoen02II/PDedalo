const fs = require('node:fs');
const path = require('node:path');
const { makeZip, W, p, section, pageBreak, rels, relationship, syntheticPng } = require('./fixture-utils.cjs');
const out = path.resolve(__dirname, '../tests/fixtures');
fs.mkdirSync(out, { recursive: true });
async function save(name, zip) {
  const target = path.join(out, name);
  if (fs.existsSync(target)) return; // No sobrescribir muestras ya preparadas.
  fs.writeFileSync(target, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}
(async () => {
  await save('01-simple-sintetico.docx', makeZip());
  const table = '<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="8"/><w:bottom w:val="single" w:sz="8"/><w:insideH w:val="single" w:sz="8"/><w:insideV w:val="single" w:sz="8"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr><w:tc>' + p('Celda A · ñ') + '</w:tc><w:tc>' + p('Celda B · á') + '</w:tc></w:tr></w:tbl>';
  const image = '<w:p><w:r><w:drawing><wp:inline><wp:extent cx="914400" cy="914400"/><wp:docPr id="1" name="Imagen sintética"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="Pixel"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="image1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="914400"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  const list = '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Elemento de lista sintética</w:t></w:r></w:p>';
  await save('02-tabla-imagen-lista-sintetico.docx', makeZip(p('Contenido sintético con tabla, imagen y lista.') + table + image + list, section(11906, 16838, '<w:headerReference w:type="default" r:id="header1"/><w:footerReference w:type="default" r:id="footer1"/>'), {
    'word/_rels/document.xml.rels': rels(relationship('image1', 'image', 'media/pixel.png') + relationship('header1', 'header', 'header1.xml') + relationship('footer1', 'footer', 'footer1.xml') + relationship('num', 'numbering', 'numbering.xml')),
    'word/media/pixel.png': syntheticPng(),
    'word/header1.xml': `<w:hdr xmlns:w="${W}">${p('ENCABEZADO SINTÉTICO')}</w:hdr>`,
    'word/footer1.xml': `<w:ftr xmlns:w="${W}">${p('PIE SINTÉTICO')}</w:ftr>`,
    'word/numbering.xml': `<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`
  }));
  await save('03-saltos-sintetico.docx', makeZip([1, 2, 3].map(n => p(`Página sintética ${n} de 3`)).join(pageBreak)));
  await save('04-largo-sin-saltos-sintetico.docx', makeZip(Array.from({ length: 240 }, (_, i) => p(`Párrafo sintético ${i + 1}. Contenido para observar desbordamiento y paginación automática. á ñ.`)).join('')));
  const tallRows = Array.from({ length: 16 }, (_, i) =>
    '<w:tr><w:tc>' + Array.from({ length: 5 }, (_, j) => p(`Fila ${i + 1}, línea ${j + 1}.`)).join('') +
    '</w:tc><w:tc>' + p(`Columna B, fila ${i + 1}.`) + '</w:tc></w:tr>').join('');
  const mixedBody = Array.from({ length: 42 }, (_, i) => p(`Antes de tabla ${i + 1}.`)).join('') +
    table.replace(/<w:tr>.*<\/w:tr>/, tallRows) + image + p('FINAL SINTÉTICO COMPLETO');
  const mixedSection = section(11906, 16838, '<w:titlePg/><w:headerReference w:type="first" r:id="primera"/><w:headerReference w:type="default" r:id="normal"/><w:footerReference w:type="default" r:id="pie"/>');
  const mixedParts = {
      'word/_rels/document.xml.rels': rels(relationship('image1', 'image', 'media/pixel.png') +
        relationship('primera', 'header', 'header1.xml') + relationship('normal', 'header', 'header2.xml') + relationship('pie', 'footer', 'footer1.xml')),
      'word/media/pixel.png': syntheticPng(),
      'word/header1.xml': `<w:hdr xmlns:w="${W}">${p('ENCABEZADO ÚNICO DE PRIMERA')}</w:hdr>`,
      'word/header2.xml': `<w:hdr xmlns:w="${W}">${p('ENCABEZADO DE CONTINUACIÓN')}</w:hdr>`,
      'word/footer1.xml': `<w:ftr xmlns:w="${W}">${p('PIE DE CONTINUACIÓN')}</w:ftr>`
  };
  await save('12-paginacion-mixta-sintetico.docx', makeZip(mixedBody, mixedSection, mixedParts));
  await save('15-repaginacion-entre-saltos-sintetico.docx', makeZip(
    [p('PORTADA SINTÉTICA'), mixedBody, p('ÚLTIMA HOJA EXPLÍCITA')].join(pageBreak), mixedSection, mixedParts));
  await save('13-imagen-fuera-de-hoja-sintetico.docx', makeZip(p('Desbordamiento horizontal real.') +
    image.replace(/914400/g, '11620500'), section(), {
      'word/_rels/document.xml.rels': rels(relationship('image1', 'image', 'media/pixel.png')),
      'word/media/pixel.png': syntheticPng()
    }));
  await save('14-texto-vml-sintetico.docx', makeZip(p('CUERPO SINTÉTICO') +
    '<w:p><w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml"><v:textbox><w:txbxContent>' +
    p('TEXTO VML CONSERVADO') + '</w:txbxContent></v:textbox></v:shape></w:pict></w:r></w:p>'));
  await save('05-cincuenta-paginas-sintetico.docx', makeZip(Array.from({ length: 50 }, (_, i) => p(`Página sintética ${i + 1} de 50.`)).join(pageBreak)));
  await save('06-a4-sintetico.docx', makeZip(p('Papel A4 sintético.'), section()));
  await save('06-carta-sintetico.docx', makeZip(p('Papel Carta sintético.'), section(12240, 15840)));
  await save('06-horizontal-sintetico.docx', makeZip(p('Papel A4 horizontal sintético.'), section(16838, 11906)));
  await save('06-mixto-sintetico.docx', makeZip(p('A4 vertical sintético.') + `<w:p><w:pPr>${section()}</w:pPr></w:p>` + p('Carta horizontal sintético.'), section(15840, 12240)));
  // Tres secciones reales, con tamaños y márgenes diferentes; fuerzan continuación.
  const mixedSections = [
    [11906,16838,[720,1260,1080,900]],
    [15840,12240,[1008,1584,864,1296]],
    [12240,15840,[1440,1080,1080,720]]
  ];
  const sectionParts = { 'word/media/pixel.png': syntheticPng() };
  let sectionRels = relationship('image1','image','media/pixel.png');
  const sectionProperties = mixedSections.map(([width,height,[top,right,bottom,left]],i) => {
    const n=i+1;
    for(const [kind,tag] of [['header','hdr'],['footer','ftr']]) {
      sectionParts[`word/${kind}${n}.xml`]=`<w:${tag} xmlns:w="${W}">${p(`S${n} ${kind.toUpperCase()} SINTETICO`)}</w:${tag}>`;
      sectionRels+=relationship(`${kind}${n}`,kind,`${kind}${n}.xml`);
    }
    return `<w:sectPr><w:headerReference w:type="default" r:id="header${n}"/><w:footerReference w:type="default" r:id="footer${n}"/><w:type w:val="nextPage"/><w:pgSz w:w="${width}" w:h="${height}"${width>height?' w:orient="landscape"':''}/><w:pgMar w:top="${top}" w:right="${right}" w:bottom="${bottom}" w:left="${left}" w:header="360" w:footer="360"/></w:sectPr>`;
  });
  sectionParts['word/_rels/document.xml.rels']=rels(sectionRels);
  const sectionsBody=mixedSections.map((_,i)=>{
    const n=i+1;
    const lines=Array.from({length:20},(_,j)=>`<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="800" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="24"/></w:rPr><w:t>S${n}-${String(j+1).padStart(2,'0')} TEXTO SINTETICO${j===19?' FINAL':''}</w:t></w:r></w:p>`).join('');
    return image.replace('id="1" name="Imagen',`id="${n}" name="Imagen`).replace(/914400/g,'457200') + table.replace('Celda A · ñ',`S${n} TABLA A`).replace('Celda B · á',`S${n} TABLA B`) + lines +
      (i<2?`<w:p><w:pPr>${sectionProperties[i]}</w:pPr></w:p>`:'');
  }).join('');
  const sectionZip=makeZip(sectionsBody,sectionProperties[2],sectionParts);
  let sectionTypes=await sectionZip.file('[Content_Types].xml').async('string');
  for(const n of [2,3])for(const kind of ['header','footer'])sectionTypes=sectionTypes.replace('</Types>',`<Override PartName="/word/${kind}${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml"/></Types>`);
  sectionZip.file('[Content_Types].xml',sectionTypes);
  await save('16-secciones-vertical-horizontal-vertical-sintetico.docx',sectionZip);
  // Regresión de limitación conocida: dibujos flotantes, NO imágenes en línea.
  // Los números describen posiciones y tamaños; la imagen y el texto son sintéticos.
  const anchoredPicture = (id,cx,cy,x,y,wrap,pageRelative=false) => {
    const graphic=image.match(/<a:graphic>[\s\S]*?<\/a:graphic>/)[0]
      .replace(/cx="914400"/g,`cx="${cx}"`).replace(/cy="914400"/g,`cy="${cy}"`);
    return `<w:r><w:drawing><wp:anchor allowOverlap="1" behindDoc="${pageRelative?1:0}" distB="114300" distT="114300" distL="114300" distR="114300" hidden="0" layoutInCell="1" locked="0" relativeHeight="0" simplePos="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="${pageRelative?'page':'column'}"><wp:posOffset>${x}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="${pageRelative?'page':'paragraph'}"><wp:posOffset>${y}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent b="0" l="0" r="0" t="0"/>${wrap}<wp:docPr id="${id}" name="Dibujo sintético ${id}"/>${graphic}</wp:anchor></w:drawing></w:r>`;
  };
  const anchorPaper = landscape => section(landscape?16838:11906,landscape?11906:16838)
    .replace(/w:(top|right|bottom|left)="1134"/g,'w:$1="1418"');
  const anchorParagraph = (drawing,text,properties='') => `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="80" w:line="276" w:lineRule="auto"/>${properties}</w:pPr>${drawing}<w:r><w:t>${text}</w:t></w:r></w:p>`;
  const square='<wp:wrapSquare wrapText="bothSides" distB="114300" distT="114300" distL="114300" distR="114300"/>';
  const anchorsBody=anchorParagraph(anchoredPicture(1,3481388,892317,2036925,233678,'<wp:wrapNone/>',true),'ANCLA A PAGINA')+
    p('CUERPO SINTETICO VERTICAL')+`<w:p><w:pPr>${anchorPaper(false)}</w:pPr></w:p>`+
    anchorParagraph(anchoredPicture(2,10153912,4986551,-562235,495300,square),'ANCLA B COLUMNA NEGATIVA',anchorPaper(true))+
    p('SECCION INTERMEDIA VERTICAL')+`<w:p><w:pPr>${anchorPaper(false)}</w:pPr></w:p>`+
    anchorParagraph(anchoredPicture(3,8267587,6125925,371588,333375,square),'ANCLA C COLUMNA POSITIVA');
  await save('17-dibujos-anclados-sintetico.docx',makeZip(anchorsBody,anchorPaper(true),{
    'word/_rels/document.xml.rels':rels(relationship('image1','image','media/pixel.png')),
    'word/media/pixel.png':syntheticPng()
  }));
  // Rasgos de una exportación de Google Docs que LibreOffice pagina distinto que Word:
  // estilos de título con espaciado 0 más espaciado directo, títulos vacíos con keepNext
  // y márgenes de celda con decimales que contradicen el estilo TableNormal.
  const gdocsStyles = `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr/></w:pPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:styleId="Normal" w:default="1"><w:name w:val="normal"/></w:style>' +
    [1, 2].map(n => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext w:val="0"/><w:keepLines w:val="0"/><w:pageBreakBefore w:val="0"/><w:widowControl w:val="1"/><w:spacing w:after="0" w:before="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:b w:val="1"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>`).join('') +
    '<w:style w:type="table" w:styleId="TableNormal" w:default="1"><w:name w:val="TableNormal"/><w:tblPr><w:tblCellMar><w:top w:w="100.0" w:type="dxa"/><w:left w:w="100.0" w:type="dxa"/><w:bottom w:w="100.0" w:type="dxa"/><w:right w:w="100.0" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
    '<w:style w:type="table" w:styleId="Table1"><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblCellMar/></w:tblPr></w:style></w:styles>';
  const gdocsSettings = `<w:settings xmlns:w="${W}"><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:val="15" w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word"/></w:compat></w:settings>`;
  const arial = '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr>';
  const body = text => `<w:p><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr><w:r>${arial}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const heading = (level, text, keep = false) => `<w:p><w:pPr><w:pStyle w:val="Heading${level}"/>${keep ? '<w:keepNext w:val="1"/>' : ''}<w:spacing w:after="${level === 1 ? 200 : 120}" w:before="${level === 1 ? 360 : 240}" w:line="276" w:lineRule="auto"/></w:pPr>${text ? `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>` : ''}</w:p>`;
  const cell = text => `<w:tc><w:tcPr><w:tcW w:w="4530.0" w:type="dxa"/><w:tcBorders><w:top w:val="single" w:sz="6" w:color="000000"/><w:left w:val="single" w:sz="6" w:color="000000"/><w:bottom w:val="single" w:sz="6" w:color="000000"/><w:right w:val="single" w:sz="6" w:color="000000"/></w:tcBorders><w:tcMar><w:top w:w="60.0" w:type="dxa"/><w:left w:w="100.0" w:type="dxa"/><w:bottom w:w="60.0" w:type="dxa"/><w:right w:w="100.0" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:after="40" w:line="276" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="18"/></w:rPr><w:t>${text}</w:t></w:r></w:p></w:tc>`;
  const gdocsTable = '<w:tbl><w:tblPr><w:tblStyle w:val="Table1"/><w:tblW w:w="9060.0" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="4530.0"/><w:gridCol w:w="4530.0"/></w:tblGrid>' +
    // Filas 1-4 con altura mínima (Word le suma los márgenes de celda superior e inferior); 5-8 sin ella.
    Array.from({ length: 8 }, (_, i) => `<w:tr>${i < 4 ? '<w:trPr><w:trHeight w:val="375" w:hRule="atLeast"/></w:trPr>' : ''}${cell(`FILA ${i + 1} A`)}${cell(`FILA ${i + 1} B`)}</w:tr>`).join('') + '</w:tbl>';
  // Hoja 1: títulos y tabla. Hoja 2: cuerpo que deja sitio para un título vacío, pero no para el siguiente.
  // Índice como lo exporta Google Docs: campo TOC con \t "Heading 1,1,..." dentro de un w:sdt.
  const tocLine = (text, page, indent, first = false, last = false) => `<w:p><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs><w:spacing w:before="60" w:lineRule="auto"/>${indent ? `<w:ind w:left="${indent}" w:firstLine="0"/>` : ''}</w:pPr>` +
    (first ? '<w:r><w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve"> TOC \\h \\u \\z \\t &quot;Heading 1,1,Heading 2,2,&quot;</w:instrText><w:fldChar w:fldCharType="separate"/></w:r>' : '') +
    `<w:r><w:t xml:space="preserve">${text}</w:t><w:tab/><w:t>${page}</w:t></w:r>${last ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : ''}</w:p>`;
  const gdocsToc = '<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Table of Contents"/><w:docPartUnique w:val="1"/></w:docPartObj></w:sdtPr><w:sdtContent>' +
    tocLine('TITULO SINTETICO UNO', 2, 0, true) + tocLine('1.1 Subtitulo sintetico', 2, 360) + tocLine('1.2 Tabla sintetica', 2, 360) + tocLine('TITULO SINTETICO DOS', 3, 0, false, true) +
    '</w:sdtContent></w:sdt><w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  const gdocsBody = gdocsToc + heading(1, 'TITULO SINTETICO UNO') + heading(2, '1.1 Subtitulo sintetico') + body('Cuerpo sintetico tras el subtitulo.') +
    heading(2, '1.2 Tabla sintetica') + gdocsTable + body('Cuerpo sintetico tras la tabla.') +
    '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' +
    Array.from({ length: 33 }, (_, i) => body(`Linea sintetica ${i + 1}.`)).join('') +
    heading(1, '', true) + heading(1, 'TITULO SINTETICO DOS') + body('Cuerpo sintetico final.');
  await save('18-estilo-google-docs-sintetico.docx', makeZip(gdocsBody, section(), {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>',
    'word/_rels/document.xml.rels': rels(relationship('styles', 'styles', 'styles.xml') + relationship('settings', 'settings', 'settings.xml')),
    'word/styles.xml': gdocsStyles,
    'word/settings.xml': gdocsSettings
  }));
  // Índice de Word con números de página desfasados (el documento creció después de la
  // última actualización) y tres secciones: portada, prólogo en romanos desde i y
  // capítulos desde 1. Word muestra ii, 1 y 2 en el índice y 2 en la referencia cruzada.
  const refSection = (pgNum = '') => `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="400" w:footer="400"/>${pgNum}</w:sectPr>`;
  const pageRef = (name, cached) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGEREF ${name} \\h </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${cached}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const refEntry = (name, text, first = false, last = false) => `<w:p><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs></w:pPr>` +
    (first ? '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>' : '') +
    `<w:hyperlink w:anchor="${name}" w:history="1"><w:r><w:t>${text}</w:t></w:r><w:r><w:tab/></w:r>${pageRef(name, 9)}</w:hyperlink>${last ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : ''}</w:p>`;
  const refHeading = (id, name, text) => `<w:p><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:bookmarkStart w:id="${id}" w:name="${name}"/><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>${text}</w:t></w:r><w:bookmarkEnd w:id="${id}"/></w:p>`;
  const refBody = p('PORTADA SINTETICA') + `<w:p><w:pPr>${refSection()}</w:pPr></w:p>` +
    p('INDICE SINTETICO') + refEntry('_Toc300', 'Prologo sintetico', true) + refEntry('_Toc100', 'Capitulo sintetico uno') + refEntry('_Toc200', 'Capitulo sintetico dos', false, true) + pageBreak +
    refHeading(1, '_Toc300', 'Prologo sintetico') + `<w:p><w:pPr>${refSection('<w:pgNumType w:fmt="lowerRoman" w:start="1"/>')}</w:pPr></w:p>` +
    refHeading(2, '_Toc100', 'Capitulo sintetico uno') + `<w:p><w:r><w:t xml:space="preserve">Vease el capitulo dos en la pagina </w:t></w:r>${pageRef('_Toc200', 7)}<w:r><w:t>.</w:t></w:r></w:p>` + pageBreak +
    refHeading(3, '_Toc200', 'Capitulo sintetico dos');
  await save('19-indice-desfasado-sintetico.docx', makeZip(refBody, refSection('<w:pgNumType w:start="1"/>')));
  await save('07-fuente-ausente-sintetico.docx', makeZip('<w:p><w:r><w:rPr><w:rFonts w:ascii="FuenteSinteticaInexistenteXYZ" w:hAnsi="FuenteSinteticaInexistenteXYZ"/></w:rPr><w:t>Fuente ausente: áéíóú ñÑ.</w:t></w:r></w:p>'));
  const damaged = path.join(out, '08-danado-sintetico.docx');
  if (!fs.existsSync(damaged)) fs.writeFileSync(damaged, Buffer.from('PK\x03\x04ZIP truncado sintético'));
  const ole = path.join(out, '08-contenedor-ole-sintetico.docx');
  if (!fs.existsSync(ole)) fs.writeFileSync(ole, Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  await save('10-Informe con espacios tildes y ñ-sintetico.docx', makeZip());
  await save('11-recurso-externo-sintetico.docx', makeZip(p('Referencia externa sintética; nunca debe solicitarse.') + image.replace('r:embed="image1"', 'r:link="image1"') + '<w:p><w:hyperlink r:id="link1"><w:r><w:t>Enlace externo bloqueado</w:t></w:r></w:hyperlink></w:p>', section(), {
    'word/_rels/document.xml.rels': rels(relationship('image1', 'image', 'https://example.com/imagen.png', 'TargetMode="External"') + relationship('link1', 'hyperlink', 'https://example.com/', 'TargetMode="External"'))
  }));
  await save('extra-html-incrustado-sintetico.docx', makeZip(p('Solo este texto debe representarse.') + '<w:altChunk r:id="html1"/>', section(), {
    'word/_rels/document.xml.rels': rels(relationship('html1', 'aFChunk', 'chunk.html')),
    'word/chunk.html': '<img src="https://example.com/no-cargar.png"><script>alert("no ejecutar")</script>'
  }));
  await save('extra-vacio-sintetico.docx', makeZip('<w:p/>'));
  console.log('Fixtures sintéticos preparados en tests/fixtures. No se crearon documentos con contraseña ni archivos .doc reales.');
})().catch(() => { console.error('No se pudieron generar los fixtures.'); process.exitCode = 1; });
