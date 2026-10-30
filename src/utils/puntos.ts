import type { Question } from "@/types/evaluacion";

// Questions tagged "no" belong to no scale: their points are the exam's regular sum.
const SIN_ETIQUETA = "no";

export interface PuntosDeEtiqueta {
  etiqueta: string;
  puntos: number;
}

/** Sums the points of the questions per etiqueta, in the order each one first appears. */
export function puntosPorEtiqueta(preguntas: Question[]): PuntosDeEtiqueta[] {
  const totales = new Map<string, number>();
  for (const pregunta of preguntas) {
    const etiqueta = pregunta.etiqueta || SIN_ETIQUETA;
    totales.set(etiqueta, (totales.get(etiqueta) ?? 0) + pregunta.puntos);
  }
  return Array.from(totales, ([etiqueta, puntos]) => ({ etiqueta, puntos }));
}

/** Display name of a scale, or null for the questions tagged "no". */
export function nombreDeEtiqueta(etiqueta: string): string | null {
  if (!etiqueta || etiqueta === SIN_ETIQUETA) return null;
  return etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1);
}
