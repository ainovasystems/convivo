// Tipos mínimos de libheif-js (el paquete no los trae para su API de alto nivel).
declare module "libheif-js" {
  export interface HeifImage {
    get_width(): number;
    get_height(): number;
    is_primary(): boolean;
    /** Rellena `target.data` con RGBA; llama a `done(null)` si no se pudo decodificar. */
    display(target: { data: Uint8ClampedArray; width: number; height: number }, done: (result: unknown) => void): void;
    free(): void;
  }
  export class HeifDecoder {
    decode(buffer: Uint8Array): HeifImage[];
  }
  const libheif: { HeifDecoder: typeof HeifDecoder };
  export default libheif;
}
