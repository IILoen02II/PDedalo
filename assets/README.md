# Recursos de identidad de PDedalo

Los PNG de `icons/` proceden de la imagen naranja proporcionada por el usuario. Se retiraron los márgenes transparentes usando el contorno con alfa mayor que 1, se centró el contenido en un lienzo cuadrado y se redujo con Lanczos, conservando sus proporciones. Los tamaños 16, 32, 48 y 128 px se usan tanto en `icons` como en `action.default_icon`.

Para reproducirlos durante el desarrollo, ejecuta `python tools/resize-icons.py ruta/al/icono-original.png` con Pillow disponible. Chrome y quienes instalen la beta reciben los PNG ya generados.

Las fuentes WOFF2 locales son [Space Grotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk) y [Space Mono](https://github.com/google/fonts/tree/main/ofl/spacemono). Sus avisos OFL están en esta carpeta. Se empaquetan el archivo variable de Space Grotesk y los archivos normal y negrita de Space Mono.

`identity.css` se genera con `node tools/build-identity.mjs` a partir de los WOFF2 y del icono de 128 px. Incluye los datos locales para que la cabecera funcione con la CSP existente. La fuente, la distribución y la beta cargan esa misma hoja. El build incluye también los PNG, los WOFF2 y los avisos de licencia. `node tools/verify.mjs` comprueba que la hoja generada coincide con los archivos de origen.
