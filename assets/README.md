# Recursos de identidad de PDedalo

Los PNG de `icons/` proceden de la imagen naranja proporcionada por el usuario. Se retiraron los márgenes transparentes usando el contorno con alfa mayor que 1, se centró el contenido en un lienzo cuadrado y se redujo con Lanczos, conservando sus proporciones. Los tamaños 16, 32, 48 y 128 px se usan tanto en `icons` como en `action.default_icon`.

Para reproducirlos durante el desarrollo, ejecuta `python tools/resize-icons.py ruta/al/icono-original.png` con Pillow disponible. Chrome y quienes instalen la beta reciben los PNG ya generados.

## Fuentes

`fonts/` contiene [Familjen Grotesk](https://github.com/google/fonts/tree/main/ofl/familjengrotesk) (titulares, normal e itálica) y [Poppins](https://github.com/google/fonts/tree/main/ofl/poppins) (textos, 400, 500 y 600), descargadas de los paquetes `@fontsource` 5.3.1. Sus avisos OFL están en la misma carpeta.

## Símbolos

`symbols/` contiene los iconos de las herramientas y de los controles: [Material Symbols Sharp](https://github.com/google/material-design-icons) 0.51.0, con licencia Apache 2.0 (`symbols/LICENSE.txt`). Para añadir una herramienta, guarda aquí su SVG y usa el nombre del archivo como `icon` en `js/tools-list.js`. `brand-mark.svg` es el isotipo de PDedalo en un solo color.

## Hoja generada

`identity.css` se genera con `node tools/build-identity.mjs` a partir de las fuentes, los símbolos y el isotipo, y añade el grano del fondo. Los datos van incrustados para que todo funcione sin internet y con la CSP existente. La distribución solo necesita esa hoja y los avisos de licencia. `node tools/verify.mjs` comprueba que coincide con los archivos de origen y que cada herramienta tiene su símbolo.
