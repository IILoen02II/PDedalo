# Fase 5 · Licencias y acceso Pro

La copia de distribución protege el lote al abrir la herramienta, al navegar directamente a la vista de lote y al pulsar **Convertir lote**. La copia de desarrollo mantiene su entrada independiente para probar el motor de conversión.

## Contrato verificado en la documentación oficial

La API de licencias recibe solicitudes POST HTTPS a `api.lemonsqueezy.com`, con cuerpo `application/x-www-form-urlencoded` y cabecera `Accept: application/json`. Estas operaciones usan la clave de licencia del comprador.

| Operación | Ruta | Parámetros usados |
|---|---|---|
| [Activar](https://docs.lemonsqueezy.com/api/license-api/activate-license-key) | `/v1/licenses/activate` | `license_key`, `instance_name` |
| [Validar](https://docs.lemonsqueezy.com/api/license-api/validate-license-key) | `/v1/licenses/validate` | `license_key`, `instance_id` cuando ya existe una activación |
| [Desactivar](https://docs.lemonsqueezy.com/api/license-api/deactivate-license-key) | `/v1/licenses/deactivate` | `license_key`, `instance_id` |

La validación previa compara `meta.store_id` y `meta.product_id` antes de consumir un cupo. La distribución solo añade el permiso `storage` y acceso al host de la API. La clave y el ID de instancia se guardan en el perfil local de Chrome junto con el ámbito, la fecha de última validación exitosa y el vencimiento si el proveedor lo informa. Una denegación confirmada se registra para impedir que una caída posterior reactive el acceso. Los DOCX y el ZIP se procesan en el dispositivo. La compra se abre como navegación externa iniciada por el usuario.

## Pruebas simuladas

- `node --test` aprobó 25 pruebas. Las seis pruebas de licencias simulan las respuestas HTTP y el reloj. Cubren activación válida, tienda o producto incorrectos, límite de activaciones, desactivación y reintento, revocación, nueva validación después de 7 días y acceso sin conexión hasta el día 30 con bloqueo después.
- `node tools/verify.mjs` verificó la integridad de las bibliotecas y las comprobaciones de código local. La prueba de empaquetado verificó los permisos, la CSP y la separación entre la distribución y la copia de desarrollo.
- `node tools/check-pagination.mjs --pro` aprobó en Chrome sin ventana con mensajes de licencia simulados. Comprobó el enlace bloqueado, el acceso directo protegido y una segunda consulta al iniciar la conversión. Al denegar esa segunda consulta, el archivo quedó en espera y la descarga deshabilitada.
- `node tools/check-pagination.mjs --batch` volvió a aprobar en Chrome sin ventana. La copia de desarrollo produjo el ZIP sin conexión y pasó los casos de cola, límites, cancelación y reinicio.

## Prueba manual reportada por el usuario

**Aprobada.** El usuario probó la distribución en Chrome con una licencia emitida por Lemon Squeezy en Test mode. Confirmó que la activación desbloqueó el lote, que el ZIP contenía los dos PDF y que la URL directa del lote quedó bloqueada tras desactivar la instalación. La fase 5 queda cerrada.

## Cómo repetir la prueba con Lemon Squeezy

Puedes repetir la prueba con tu cuenta y Chrome instalado.

1. En Lemon Squeezy activa **Test mode**. Crea y publica un producto de pago único de prueba, activa **Generate License Keys** en su variante y fija el cupo que quieras probar. Obtén el ID numérico de tienda, el **ID de producto** y el enlace compartible del checkout de esa variante. Usa el enlace original de **Share** con `/checkout/buy/…` y deja desactivadas las opciones de personalización. Si incluye `?test=1`, consérvalo. [Modo de pruebas](https://docs.lemonsqueezy.com/help/getting-started/test-mode) · [Generar licencias](https://docs.lemonsqueezy.com/help/licensing/generating-license-keys)
2. Desde la raíz, copia `pro/license.config.example.json` a `license.local.json`. Rellena `storeId` y `productId` como números y `checkoutUrl` como texto. El archivo local está ignorado por Git. Introduce la clave del comprador en la interfaz de la extensión cuando la tengas.
3. Ejecuta `node tools/build-extension.mjs distribution`. Carga la carpeta que imprime en `chrome://extensions` → **Cargar descomprimida**. Abre la herramienta. El lote debe figurar bloqueado y la conversión individual debe funcionar.
4. Pulsa **Abrir checkout de prueba**, completa la compra con una tarjeta de prueba del proveedor y pega la clave generada en la herramienta. Pulsa **Activar Pro**, abre el lote, convierte dos archivos sintéticos y descarga el ZIP.
5. Guarda la URL de la vista de lote. Vuelve a la herramienta, pulsa **Desactivar esta instalación** y abre esa URL directamente. El lote debe quedar bloqueado y la instalación debe desaparecer de las activaciones de esa clave en el panel del proveedor.
6. Si quieres comprobar el límite con el proveedor, configura un cupo de uno, activa la misma clave en un perfil de Chrome y prueba a activarla en otro. Usa perfiles separados para aislar las instalaciones.

Sin `license.local.json` la distribución muestra el lote bloqueado por falta de configuración. Para el lote de desarrollo usa `node tools/build-extension.mjs development`.

El control de acceso y los plazos usan el estado y el reloj locales del perfil. Una persona que modifique la extensión o ese estado puede alterar el control. La revocación se detecta en la próxima validación en línea.
