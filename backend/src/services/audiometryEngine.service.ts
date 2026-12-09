import { AUDIOMETRY_FREQUENCIES, type EarThresholds } from '../controllers/audiometry.controller';

export type EarSide = 'right' | 'left';

export type HearingSeverity = 0 | 1 | 2 | 3 | 4;

export interface EarEvaluation {
  side: EarSide;
  measuredCount: number;
  outOfRangeFrequencies: number[];
  noResponseFrequencies: { freq: number; db: number }[];
  maxDb: number | null;
  severity: HearingSeverity;
  diagnosis: string;
  description: string;
}

export interface AudiometryEvaluation {
  right: EarEvaluation;
  left: EarEvaluation;
  maxSeverity: HearingSeverity;
  recommendations: string;
}

const NORMAL_MAX_DB = 20;

const joinSpanishList = (items: string[]): string => {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
};

export const evaluateEar = (side: EarSide, thresholds: EarThresholds | undefined | null): EarEvaluation => {
  const earLabel = side === 'right' ? 'oído derecho' : 'oído izquierdo';
  const lateralityAdj = side === 'right' ? 'derecha' : 'izquierda';

  const outOfRangeResponsive: number[] = [];
  const noResponseFrequencies: { freq: number; db: number }[] = [];
  let measuredCount = 0;
  let maxDb: number | null = null;

  for (const freq of AUDIOMETRY_FREQUENCIES) {
    const entry = thresholds?.[String(freq)];
    if (!entry || entry.db === null || entry.db === undefined || !Number.isFinite(entry.db)) {
      continue;
    }

    measuredCount++;
    const db = Math.round(entry.db);
    if (maxDb === null || db > maxDb) {
      maxDb = db;
    }

    if (entry.noResponse) {
      noResponseFrequencies.push({ freq, db });
    } else if (db > NORMAL_MAX_DB) {
      outOfRangeResponsive.push(freq);
    }
  }

  const allOutOfRange = [
    ...outOfRangeResponsive,
    ...noResponseFrequencies.map((n) => n.freq),
  ].sort((a, b) => a - b);

  if (measuredCount === 0) {
    return {
      side,
      measuredCount: 0,
      outOfRangeFrequencies: [],
      noResponseFrequencies: [],
      maxDb: null,
      severity: 0,
      diagnosis: 'Sin mediciones capturadas',
      description: `Sin umbrales capturados para ${earLabel}.`,
    };
  }

  // Regla NOM-011 / BIAP corregida: < 3 frecuencias > 20 dB permanece en Normoacusia
  if (allOutOfRange.length < 3) {
    let description =
      'Gráfica audiométrica de trazo con umbrales de frecuencia e intensidad en parámetros dentro de la normalidad.';
    if (allOutOfRange.length > 0) {
      const trendParts: string[] = [];
      if (outOfRangeResponsive.length > 0) {
        const freqLabel = outOfRangeResponsive.length === 1 ? 'la frecuencia' : 'las frecuencias';
        trendParts.push(`en ${freqLabel} ${joinSpanishList(outOfRangeResponsive.map(String))} Hz`);
      }
      if (noResponseFrequencies.length > 0) {
        const srList = joinSpanishList(
          noResponseFrequencies.map((item) => `${item.freq} Hz hasta ${item.db} dB`)
        );
        trendParts.push(`sin respuesta en ${srList}`);
      }
      description = `Gráfica audiométrica de trazo con umbrales de frecuencia e intensidad en parámetros dentro de la normalidad, con tendencia a la hipoacusia leve neurosensorial ${trendParts.join(' y ')}.`;
    }
    return {
      side,
      measuredCount,
      outOfRangeFrequencies: allOutOfRange,
      noResponseFrequencies,
      maxDb,
      severity: 0,
      diagnosis: 'Normoacusia',
      description,
    };
  }

  // >= 3 frecuencias fuera de rango (> 20 dB o sin respuesta):
  // Tabulador clínico de salud ocupacional (pasos de 5 dB, sin categoría intermedia "moderadamente grave"):
  //   0–20 dB: Normoacusia
  //  21–40 dB (25–40): Hipoacusia leve
  //  41–59 dB (45–55): Hipoacusia moderada
  //  60–80 dB (60–80): Hipoacusia severa
  //    >80 dB (85+):   Hipoacusia profunda
  const peak = maxDb ?? 25;
  let severity: HearingSeverity = 1;
  let diagnosis = `Hipoacusia leve neurosensorial ${lateralityAdj}`;

  if (peak <= 40) {
    severity = 1;
    diagnosis = `Hipoacusia leve neurosensorial ${lateralityAdj}`;
  } else if (peak < 60) {
    severity = 2;
    diagnosis = `Hipoacusia moderada neurosensorial ${lateralityAdj}`;
  } else if (peak <= 80) {
    severity = 3;
    diagnosis = `Hipoacusia severa neurosensorial ${lateralityAdj}`;
  } else {
    severity = 4;
    diagnosis = `Hipoacusia profunda neurosensorial ${lateralityAdj}`;
  }

  // Redacción exacta conforme al machote oficial en Word (sin "que evidencian pérdida auditiva...")
  const detailParts: string[] = [];
  if (outOfRangeResponsive.length > 0) {
    detailParts.push(`en ${joinSpanishList(outOfRangeResponsive.map(String))} Hz`);
  }
  if (noResponseFrequencies.length > 0) {
    const srText = joinSpanishList(
      noResponseFrequencies.map((item) => `${item.freq} Hz hasta ${item.db} dB`)
    );
    detailParts.push(`sin respuesta en ${srText}`);
  }

  const description =
    detailParts.length > 0
      ? `Gráfica audiométrica de trazo con umbrales de frecuencia e intensidad inferiores a la normalidad ${detailParts.join(' y ')}.`
      : 'Gráfica audiométrica de trazo con umbrales de frecuencia e intensidad inferiores a la normalidad.';

  return {
    side,
    measuredCount,
    outOfRangeFrequencies: allOutOfRange,
    noResponseFrequencies,
    maxDb,
    severity,
    diagnosis,
    description,
  };
};

export const getRecommendationsForSeverity = (severity: HearingSeverity): string => {
  switch (severity) {
    case 0:
      return 'Usar protección auditiva cuando los niveles de ruido en el ambiente laboral sean mayores a 85 dB. Evaluación audiométrica anual.';
    case 1:
      return 'Se recomienda seguimiento semestral y uso de EPP estricto y adecuado para zonas mayores a 85 dB.';
    case 2:
      return 'Se recomienda seguimiento trimestral, así como uso de EPP adecuado y evitar zonas de ruido mayores a 85 dB.';
    case 3:
    case 4:
    default:
      return 'Se recomienda seguimiento trimestral, reubicación de personal, prohibir zonas de alto ruido y valoración por otorrinolaringología y audiología.';
  }
};

export const evaluateAudiometry = (
  thresholdsRight: EarThresholds | undefined | null,
  thresholdsLeft: EarThresholds | undefined | null
): AudiometryEvaluation => {
  const right = evaluateEar('right', thresholdsRight);
  const left = evaluateEar('left', thresholdsLeft);
  const maxSeverity = Math.max(right.severity, left.severity) as HearingSeverity;
  const recommendations = getRecommendationsForSeverity(maxSeverity);

  return {
    right,
    left,
    maxSeverity,
    recommendations,
  };
};
