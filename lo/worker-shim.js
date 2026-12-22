// Página sandbox: un worker no puede cargarse desde una URL de la extensión (SecurityError).
// Se envuelve en un blob que importa el script original y repite este ajuste en su ámbito,
// para los hilos que crea el motor.
(function install(scope) {
  const Native = scope.Worker;
  if (!Native || Native.__pdedalo) return;
  const prelude = '(' + install.toString() + ')(self);';
  function Wrapped(url, options) {
    const absolute = new URL(String(url), scope.__pdedaloBase || scope.location.href).href;
    if (absolute.startsWith('blob:') || absolute.startsWith('data:')) return new Native(url, options);
    const source = 'self.__pdedaloBase=' + JSON.stringify(absolute) + ';' + prelude + 'importScripts(' + JSON.stringify(absolute) + ');';
    return new Native(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })), options);
  }
  Wrapped.prototype = Native.prototype;
  Wrapped.__pdedalo = true;
  scope.Worker = Wrapped;
})(self);
