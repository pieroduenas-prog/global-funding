/** Error previsto: su mensaje sí se muestra al usuario. Cualquier otro error responde un texto genérico. */
export class Falla extends Error {
  constructor(status, mensaje, extra) {
    super(mensaje);
    this.status = status;
    this.extra = extra;
  }
}
