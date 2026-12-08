export interface PathologicalHistory {
  allergies?: string;
  surgical?: string;
  traumatic?: string;
  substanceUse?: string;
  metabolicDiseases?: string;
  otherPathologies?: string;
}

export interface OrlHistory {
  chronicOtitisMedia?: boolean;
  ototoxicity?: boolean;
  workNoiseExposure?: boolean;
}

export interface HearingEpp {
  earmuffs?: boolean;
  cotton?: boolean;
  earplugs?: boolean;
  otherEpp?: boolean;
}

export interface AuditorySymptoms {
  asymptomatic?: boolean;
  tinnitus?: boolean;
  hearingLoss?: boolean;
  vertigo?: boolean;
}

export interface AudiometryQuestionnaire {
  pathological: PathologicalHistory;
  orl: OrlHistory;
  epp: HearingEpp;
  symptoms: AuditorySymptoms;
}

const cleanStr = (val: unknown): string => {
  if (typeof val !== 'string') return '';
  return val.replace(/\s+/g, ' ').trim();
};

const toBool = (val: unknown): boolean => val === true || val === 'true' || val === 1 || val === '1';

export const sanitizeQuestionnaire = (raw: unknown): AudiometryQuestionnaire => {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pathRaw =
    input.pathological && typeof input.pathological === 'object'
      ? (input.pathological as Record<string, unknown>)
      : {};
  const orlRaw =
    input.orl && typeof input.orl === 'object' ? (input.orl as Record<string, unknown>) : {};
  const eppRaw =
    input.epp && typeof input.epp === 'object' ? (input.epp as Record<string, unknown>) : {};
  const symRaw =
    input.symptoms && typeof input.symptoms === 'object'
      ? (input.symptoms as Record<string, unknown>)
      : {};

  const tinnitus = toBool(symRaw.tinnitus);
  const hearingLoss = toBool(symRaw.hearingLoss);
  const vertigo = toBool(symRaw.vertigo);
  const hasAnySymptom = tinnitus || hearingLoss || vertigo;
  const asymptomatic = hasAnySymptom ? false : toBool(symRaw.asymptomatic);

  return {
    pathological: {
      allergies: cleanStr(pathRaw.allergies),
      surgical: cleanStr(pathRaw.surgical),
      traumatic: cleanStr(pathRaw.traumatic),
      substanceUse: cleanStr(pathRaw.substanceUse),
      metabolicDiseases: cleanStr(pathRaw.metabolicDiseases),
      otherPathologies: cleanStr(pathRaw.otherPathologies),
    },
    orl: {
      chronicOtitisMedia: toBool(orlRaw.chronicOtitisMedia),
      ototoxicity: toBool(orlRaw.ototoxicity),
      workNoiseExposure: toBool(orlRaw.workNoiseExposure),
    },
    epp: {
      earmuffs: toBool(eppRaw.earmuffs),
      cotton: toBool(eppRaw.cotton),
      earplugs: toBool(eppRaw.earplugs),
      otherEpp: toBool(eppRaw.otherEpp),
    },
    symptoms: {
      asymptomatic,
      tinnitus,
      hearingLoss,
      vertigo,
    },
  };
};

export const formatPathologicalHistory = (q: AudiometryQuestionnaire): string => {
  const parts: string[] = [];
  if (q.pathological.allergies) parts.push(`Alergias: ${q.pathological.allergies}`);
  if (q.pathological.surgical) parts.push(`Quirúrgicos: ${q.pathological.surgical}`);
  if (q.pathological.traumatic) parts.push(`Traumáticos: ${q.pathological.traumatic}`);
  if (q.pathological.substanceUse) parts.push(`Toxicomanías: ${q.pathological.substanceUse}`);
  if (q.pathological.metabolicDiseases) parts.push(`Enfermedades Metabólicas: ${q.pathological.metabolicDiseases}`);
  if (q.pathological.otherPathologies) parts.push(`Otras Patologías: ${q.pathological.otherPathologies}`);

  if (parts.length === 0) {
    return 'Alérgicos, Quirúrgicos, Traumáticos, Toxicomanías, Enfermedades Metabólicas y Otras Patologías Negadas.';
  }
  return parts.join(' / ');
};

export const formatOrlHistory = (q: AudiometryQuestionnaire): string => {
  const parts: string[] = [];
  if (q.orl.chronicOtitisMedia) parts.push('Otitis Media Crónica');
  if (q.orl.ototoxicity) parts.push('Ototoxicidad');
  if (q.orl.workNoiseExposure) parts.push('Exposición al ruido en área laboral');
  if (q.epp.earmuffs) parts.push('Uso de Orejeras en área laboral');
  if (q.epp.cotton) parts.push('Uso de algodón en área laboral');
  if (q.epp.earplugs) parts.push('Uso de tapones en área laboral');
  if (q.epp.otherEpp) {
    parts.push('Uso de otros medios de protección auditiva (distintos a orejeras, algodón o tapones)');
  }
  if (q.symptoms.asymptomatic) parts.push('Sin síntomas otorrinolaringológicos');
  if (q.symptoms.tinnitus) parts.push('Acúfenos');
  if (q.symptoms.hearingLoss) parts.push('Hipoacusia');
  if (q.symptoms.vertigo) parts.push('Vértigo');

  if (parts.length === 0) {
    return 'Sin Antecedentes de Importancia, Sin Síntomas Auditivos.';
  }
  return parts.join(' / ');
};

export const formatQuestionnaireSummary = (raw: unknown) => {
  const sanitized = sanitizeQuestionnaire(raw);
  return {
    questionnaire: sanitized,
    formattedPathological: formatPathologicalHistory(sanitized),
    formattedOrl: formatOrlHistory(sanitized),
  };
};
