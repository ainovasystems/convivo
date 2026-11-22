/** Textos de las subidas de fotos, con el plural bien puesto (auditoría, menor 14). */
export function photosAddedText(n: number): string {
  return n === 1 ? "1 foto añadida." : `${n} fotos añadidas.`;
}

/** Aviso cuando se eligen más fotos de las que caben: cuántas se han quedado fuera. */
export function skippedPhotosText(skipped: number, max: number): string {
  if (skipped <= 0) return "";
  return skipped === 1
    ? `Se ha quedado fuera 1 foto: el máximo es ${max}.`
    : `Se han quedado fuera ${skipped} fotos: el máximo es ${max}.`;
}
