import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';
import api from '../services/api';
import type { AudiometryDevice } from './audiometryCatalog';

export const AUDIOMETRY_FREQUENCIES = [250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000] as const;

export interface ThresholdEntry {
  db: number | null;
  noResponse?: boolean;
}

export type EarThresholds = Record<string, ThresholdEntry>;

export interface AudiometryQuestionnaire {
  pathological: {
    allergies: string;
    surgical: string;
    traumatic: string;
    substanceUse: string;
    metabolicDiseases: string;
    otherPathologies: string;
  };
  orl: {
    chronicOtitisMedia: boolean;
    ototoxicity: boolean;
    workNoiseExposure: boolean;
  };
  epp: {
    earmuffs: boolean;
    cotton: boolean;
    earplugs: boolean;
    otherEpp: boolean;
  };
  symptoms: {
    asymptomatic: boolean;
    tinnitus: boolean;
    hearingLoss: boolean;
    vertigo: boolean;
  };
}

export const createEmptyQuestionnaire = (): AudiometryQuestionnaire => ({
  pathological: {
    allergies: '',
    surgical: '',
    traumatic: '',
    substanceUse: '',
    metabolicDiseases: '',
    otherPathologies: '',
  },
  orl: {
    chronicOtitisMedia: false,
    ototoxicity: false,
    workNoiseExposure: false,
  },
  epp: {
    earmuffs: false,
    cotton: false,
    earplugs: false,
    otherEpp: false,
  },
  symptoms: {
    asymptomatic: true,
    tinnitus: false,
    hearingLoss: false,
    vertigo: false,
  },
});

export interface AudiometryStudy {
  id: string;
  patientId: string;
  companyId: string;
  doctorId?: string | null;
  deviceId?: string | null;
  studyDate: string;
  otoscopyRight: string;
  otoscopyLeft: string;
  questionnaire: AudiometryQuestionnaire;
  formattedPathological?: string;
  formattedOrl?: string;
  thresholdsRight: EarThresholds;
  thresholdsLeft: EarThresholds;
  descriptionRight?: string | null;
  descriptionLeft?: string | null;
  diagnosisRight?: string | null;
  diagnosisLeft?: string | null;
  recommendations?: string | null;
  pdfUrl?: string | null;
  createdAt: string;
  updatedAt: string;
  patient: {
    id: string;
    firstName: string;
    lastName: string;
    employeeNumber?: string | null;
    gender?: string | null;
    dateOfBirth?: string | null;
    workArea?: string | null;
    jobTitle?: string | null;
    companyId: string;
  };
  company: {
    id: string;
    name: string;
    legalName?: string | null;
  };
  doctor?: {
    id: string;
    specialty: string;
    licenseId?: string | null;
    ssaRegistry?: string | null;
    signatureUrl?: string | null;
    stampUrl?: string | null;
    user: {
      id: string;
      name: string;
      email: string;
    };
  } | null;
  device?: AudiometryDevice | null;
  informedConsent?: {
    id: string;
    signedAt: string;
    pdfUrl?: string | null;
    signatureUrl?: string | null;
  } | null;
}

export interface SaveAudiometryPayload {
  patientId: string;
  companyId?: string;
  doctorId?: string | null;
  deviceId?: string | null;
  studyDate?: string;
  otoscopyRight: string;
  otoscopyLeft: string;
  questionnaire: AudiometryQuestionnaire;
  thresholdsRight?: EarThresholds;
  thresholdsLeft?: EarThresholds;
  descriptionRight?: string | null;
  descriptionLeft?: string | null;
  diagnosisRight?: string | null;
  diagnosisLeft?: string | null;
  recommendations?: string | null;
}

const extractError = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err) && err.response?.data?.message) {
    return String(err.response.data.message);
  }
  return fallback;
};

export const useAudiometryStore = defineStore('audiometries', () => {
  const studies = ref<AudiometryStudy[]>([]);
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  const fetchStudies = async (filters?: {
    companyId?: string;
    patientId?: string;
    search?: string;
    diagnosis?: string;
  }) => {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await api.get('/audiometries', { params: filters });
      studies.value = response.data;
    } catch (err) {
      error.value = extractError(err, 'Error al cargar estudios audiométricos.');
    } finally {
      isLoading.value = false;
    }
  };

  const createStudy = async (payload: SaveAudiometryPayload) => {
    error.value = null;
    try {
      const response = await api.post('/audiometries', payload);
      const created = response.data.study as AudiometryStudy;
      studies.value.unshift(created);
      return created;
    } catch (err) {
      const msg = extractError(err, 'Error al guardar el estudio audiométrico.');
      error.value = msg;
      throw new Error(msg);
    }
  };

  const updateStudy = async (id: string, payload: Partial<SaveAudiometryPayload>) => {
    error.value = null;
    try {
      const response = await api.put(`/audiometries/${id}`, payload);
      const updated = response.data.study as AudiometryStudy;
      const idx = studies.value.findIndex((s) => s.id === id);
      if (idx !== -1) studies.value[idx] = updated;
      return updated;
    } catch (err) {
      const msg = extractError(err, 'Error al actualizar el estudio audiométrico.');
      error.value = msg;
      throw new Error(msg);
    }
  };

  const deleteStudy = async (id: string) => {
    error.value = null;
    try {
      await api.delete(`/audiometries/${id}`);
      studies.value = studies.value.filter((s) => s.id !== id);
    } catch (err) {
      const msg = extractError(err, 'Error al eliminar el estudio audiométrico.');
      error.value = msg;
      throw new Error(msg);
    }
  };

  const downloadStudyPdf = async (study: Pick<AudiometryStudy, 'id' | 'studyDate'> & { patient?: { employeeNumber?: string | null; lastName?: string } }) => {
    const response = await api.get(`/audiometries/${study.id}/pdf`, {
      responseType: 'blob',
    });
    const blob = new Blob([response.data], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const tag = (study.patient?.employeeNumber || study.patient?.lastName || study.id.slice(0, 8)).replace(/[^a-zA-Z0-9_-]/g, '_');
    link.href = url;
    link.download = `audiometria-${tag}-${study.studyDate.slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return {
    studies,
    isLoading,
    error,
    fetchStudies,
    createStudy,
    updateStudy,
    deleteStudy,
    downloadStudyPdf,
  };
});
