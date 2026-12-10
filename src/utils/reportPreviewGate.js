/** Evita que la respuesta de una vista previa sustituida cambie el informe visible.
 * No interfiere con las descargas Excel/PDF, que se gestionan por separado. */
export function createReportPreviewGate() {
  let generation = 0;
  let controller = null;
  return {
    begin(nextController) {
      controller?.abort();
      controller = nextController;
      generation += 1;
      return generation;
    },
    invalidate() {
      generation += 1;
      controller?.abort();
      controller = null;
    },
    isCurrent(id) {
      return id === generation;
    },
    complete(id) {
      if (id === generation) controller = null;
    },
  };
}
