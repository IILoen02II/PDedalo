// Algunas advertencias de terceros incluyen identificadores del documento.
// Se silencian solo en el marco del motor. Los errores propios llegan a la interfaz.
globalThis.console = Object.freeze({ log() {}, info() {}, warn() {}, error() {}, debug() {}, time() {}, timeEnd() {} });
