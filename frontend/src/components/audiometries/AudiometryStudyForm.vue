<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import {
  X,
  UserCheck,
  Search,
  Ear,
  ClipboardList,
  Shield,
  AlertCircle,
  Save,
  Stethoscope,
  Sliders,
  Activity,
  Sparkles,
  RotateCcw,
  Camera,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import Input from '../ui/Input.vue';
import ThresholdMatrixInput from './ThresholdMatrixInput.vue';
import AudiogramChart from './AudiogramChart.vue';
import { evaluateAudiometry } from '../../lib/audiometryEngine';
import { compressImageToJpeg, resolveUploadUrl } from '../../lib/imageUpload';
import api from '../../services/api';
import type { Company } from '../../stores/companies';
import type { Doctor } from '../../stores/doctors';
import type { AudiometryDevice } from '../../stores/audiometryCatalog';
import {
  useAudiometryStore,
  createEmptyQuestionnaire,
  type AudiometryStudy,
  type AudiometryQuestionnaire,
  type EarThresholds,
} from '../../stores/audiometries';

interface PatientOption {
  id: string;
  firstName: string;
  lastName: string;
  employeeNumber?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  workArea?: string | null;
  jobTitle?: string | null;
  photoUrl?: string | null;
  companyId: string;
}

const props = defineProps<{
  open: boolean;
  editingStudy?: AudiometryStudy | null;
  companies: Company[];
  doctors: Doctor[];
  devices: AudiometryDevice[];
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'saved', study: AudiometryStudy): void;
}>();

const audiometryStore = useAudiometryStore();

const companyId = ref('');
const patientSearch = ref('');
const companyPatients = ref<PatientOption[]>([]);
const isLoadingPatients = ref(false);
const selectedPatientId = ref('');
const doctorId = ref('');
const deviceId = ref('');
const studyDate = ref('');
const otoscopyRight = ref('NORMAL');
const otoscopyLeft = ref('NORMAL');
const questionnaire = ref<AudiometryQuestionnaire>(createEmptyQuestionnaire());
const thresholdsRight = ref<EarThresholds>({});
const thresholdsLeft = ref<EarThresholds>({});
const descriptionRight = ref('');
const descriptionLeft = ref('');
const diagnosisRight = ref('');
const diagnosisLeft = ref('');
const recommendations = ref('');
const isManuallyEdited = ref(false);
const isUploadingWorkerPhoto = ref(false);
const workerPhotoInputRef = ref<HTMLInputElement | null>(null);

const handleWorkerPhotoUpload = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const targetPatient = selectedPatient.value;
  if (!input.files || input.files.length === 0 || !targetPatient) return;
  isUploadingWorkerPhoto.value = true;
  try {
    const compressed = await compressImageToJpeg(input.files[0]);
    const formData = new FormData();
    formData.append('photoFile', compressed);
    const res = await api.put(`/patients/${targetPatient.id}`, formData);
    const newPhotoUrl = res.data?.photoUrl || null;
    const found = companyPatients.value.find((p) => p.id === targetPatient.id);
    if (found) found.photoUrl = newPhotoUrl;
    if (props.editingStudy?.patient && props.editingStudy.patient.id === targetPatient.id) {
      props.editingStudy.patient.photoUrl = newPhotoUrl;
    }
  } catch {
    alert('No se pudo guardar la fotografía del trabajador.');
  } finally {
    isUploadingWorkerPhoto.value = false;
    input.value = '';
  }
};

const liveEvaluation = computed(() =>
  evaluateAudiometry(thresholdsRight.value, thresholdsLeft.value)
);

const applyAutoEvaluation = () => {
  const ev = liveEvaluation.value;
  diagnosisRight.value = ev.right.diagnosis;
  diagnosisLeft.value = ev.left.diagnosis;
  descriptionRight.value = ev.right.description;
  descriptionLeft.value = ev.left.description;
  recommendations.value = ev.recommendations;
  isManuallyEdited.value = false;
};

watch(
  [thresholdsRight, thresholdsLeft],
  () => {
    if (!isManuallyEdited.value) {
      applyAutoEvaluation();
    }
  },
  { deep: true }
);

const severityBadgeClass = (severity: number) => {
  if (severity === 0) return 'bg-mint-500/15 text-mint-700 dark:text-mint-300 border-mint-500/30';
  if (severity === 1) return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
  if (severity === 2) return 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30';
  return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
};

const isSubmitting = ref(false);
const formError = ref('');

const isEditing = computed(() => Boolean(props.editingStudy));

const selectedPatient = computed(
  () => companyPatients.value.find((p) => p.id === selectedPatientId.value) || null
);

const filteredPatients = computed(() => {
  const q = patientSearch.value.trim().toLowerCase();
  const matches = !q
    ? companyPatients.value
    : companyPatients.value.filter((p) => {
        const full = `${p.firstName} ${p.lastName}`.toLowerCase();
        return (
          full.includes(q) ||
          (p.employeeNumber && p.employeeNumber.toLowerCase().includes(q)) ||
          (p.workArea && p.workArea.toLowerCase().includes(q))
        );
      });
  const sliced = matches.slice(0, 60);
  if (selectedPatientId.value && !sliced.some((p) => p.id === selectedPatientId.value)) {
    const current = companyPatients.value.find((p) => p.id === selectedPatientId.value);
    if (current) return [current, ...sliced];
  }
  return sliced;
});

const hasMorePatients = computed(() => {
  const q = patientSearch.value.trim();
  return !q && companyPatients.value.length > 60;
});

const computeAge = (dob?: string | null): string => {
  if (!dob) return 'N/D';
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 'N/D';
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
  return age >= 0 ? `${age} años` : 'N/D';
};

const formattedPathologicalPreview = computed(() => {
  const p = questionnaire.value.pathological;
  const parts: string[] = [];
  if (p.allergies.trim()) parts.push(`Alergias: ${p.allergies.trim()}`);
  if (p.surgical.trim()) parts.push(`Quirúrgicos: ${p.surgical.trim()}`);
  if (p.traumatic.trim()) parts.push(`Traumáticos: ${p.traumatic.trim()}`);
  if (p.substanceUse.trim()) parts.push(`Toxicomanías: ${p.substanceUse.trim()}`);
  if (p.metabolicDiseases.trim()) parts.push(`Enfermedades Metabólicas: ${p.metabolicDiseases.trim()}`);
  if (p.otherPathologies.trim()) parts.push(`Otras Patologías: ${p.otherPathologies.trim()}`);
  return parts.length > 0
    ? parts.join(' / ')
    : 'Alérgicos, Quirúrgicos, Traumáticos, Toxicomanías, Enfermedades Metabólicas y Otras Patologías Negadas.';
});

const formattedOrlPreview = computed(() => {
  const { orl, epp, symptoms } = questionnaire.value;
  const parts: string[] = [];
  if (orl.chronicOtitisMedia) parts.push('Otitis Media Crónica');
  if (orl.ototoxicity) parts.push('Ototoxicidad');
  if (orl.workNoiseExposure) parts.push('Exposición al ruido en área laboral');
  if (epp.earmuffs) parts.push('Uso de Orejeras en área laboral');
  if (epp.cotton) parts.push('Uso de algodón en área laboral');
  if (epp.earplugs) parts.push('Uso de tapones en área laboral');
  if (epp.otherEpp) {
    parts.push('Uso de otros medios de protección auditiva (distintos a orejeras, algodón o tapones)');
  }
  if (symptoms.asymptomatic) parts.push('Sin síntomas otorrinolaringológicos');
  if (symptoms.tinnitus) parts.push('Acúfenos');
  if (symptoms.hearingLoss) parts.push('Hipoacusia');
  if (symptoms.vertigo) parts.push('Vértigo');
  return parts.length > 0
    ? parts.join(' / ')
    : 'Sin Antecedentes de Importancia, Sin Síntomas Auditivos.';
});

const toggleAsymptomatic = () => {
  if (questionnaire.value.symptoms.asymptomatic) {
    questionnaire.value.symptoms.tinnitus = false;
    questionnaire.value.symptoms.hearingLoss = false;
    questionnaire.value.symptoms.vertigo = false;
  }
};

const toggleSpecificSymptom = () => {
  const s = questionnaire.value.symptoms;
  if (s.tinnitus || s.hearingLoss || s.vertigo) {
    s.asymptomatic = false;
  }
};

const loadPatientsForCompany = async (compId: string) => {
  if (!compId) {
    companyPatients.value = [];
    return;
  }
  isLoadingPatients.value = true;
  try {
    const res = await api.get('/patients', { params: { companyId: compId } });
    companyPatients.value = Array.isArray(res.data) ? res.data : [];
  } catch {
    companyPatients.value = [];
  } finally {
    isLoadingPatients.value = false;
  }
};

const hydrateForm = async () => {
  formError.value = '';
  patientSearch.value = '';

  if (props.editingStudy) {
    const s = props.editingStudy;
    companyId.value = s.companyId;
    await loadPatientsForCompany(s.companyId);
    selectedPatientId.value = s.patientId;
    doctorId.value = s.doctorId || '';
    deviceId.value = s.deviceId || '';
    studyDate.value = s.studyDate.slice(0, 10);
    otoscopyRight.value = s.otoscopyRight || 'NORMAL';
    otoscopyLeft.value = s.otoscopyLeft || 'NORMAL';
    const baseQ = createEmptyQuestionnaire();
    questionnaire.value = {
      pathological: { ...baseQ.pathological, ...(s.questionnaire?.pathological || {}) },
      orl: { ...baseQ.orl, ...(s.questionnaire?.orl || {}) },
      epp: { ...baseQ.epp, ...(s.questionnaire?.epp || {}) },
      symptoms: { ...baseQ.symptoms, ...(s.questionnaire?.symptoms || {}) },
    };
    thresholdsRight.value = { ...(s.thresholdsRight || {}) };
    thresholdsLeft.value = { ...(s.thresholdsLeft || {}) };
    descriptionRight.value = s.descriptionRight || '';
    descriptionLeft.value = s.descriptionLeft || '';
    diagnosisRight.value = s.diagnosisRight || '';
    diagnosisLeft.value = s.diagnosisLeft || '';
    recommendations.value = s.recommendations || '';
    const expected = evaluateAudiometry(s.thresholdsRight, s.thresholdsLeft);
    const hasCustomDiff =
      (Boolean(s.diagnosisRight) && s.diagnosisRight !== expected.right.diagnosis) ||
      (Boolean(s.diagnosisLeft) && s.diagnosisLeft !== expected.left.diagnosis) ||
      (Boolean(s.descriptionRight) && s.descriptionRight !== expected.right.description) ||
      (Boolean(s.descriptionLeft) && s.descriptionLeft !== expected.left.description) ||
      (Boolean(s.recommendations) && s.recommendations !== expected.recommendations);
    isManuallyEdited.value = hasCustomDiff;
  } else {
    companyId.value = props.companies[0]?.id || '';
    selectedPatientId.value = '';
    const defaultDoc = props.doctors.find((d) => Boolean(d.signatureUrl)) || props.doctors[0];
    doctorId.value = defaultDoc?.id || '';
    const defaultDev = props.devices.find((d) => d.isDefault) || props.devices[0];
    deviceId.value = defaultDev?.id || '';
    studyDate.value = new Date().toISOString().slice(0, 10);
    otoscopyRight.value = 'NORMAL';
    otoscopyLeft.value = 'NORMAL';
    questionnaire.value = createEmptyQuestionnaire();
    thresholdsRight.value = {};
    thresholdsLeft.value = {};
    descriptionRight.value = '';
    descriptionLeft.value = '';
    diagnosisRight.value = '';
    diagnosisLeft.value = '';
    recommendations.value = '';
    isManuallyEdited.value = false;
    if (companyId.value) {
      await loadPatientsForCompany(companyId.value);
    }
  }
};

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      await hydrateForm();
    }
  }
);

const handleCompanyChange = async () => {
  selectedPatientId.value = '';
  patientSearch.value = '';
  await loadPatientsForCompany(companyId.value);
};

const handleSave = async () => {
  if (!selectedPatientId.value) {
    formError.value = 'Debes seleccionar al empleado/trabajador evaluado.';
    return;
  }

  isSubmitting.value = true;
  formError.value = '';

  try {
    const payload = {
      patientId: selectedPatientId.value,
      companyId: companyId.value,
      doctorId: doctorId.value || null,
      deviceId: deviceId.value || null,
      studyDate: studyDate.value || undefined,
      otoscopyRight: otoscopyRight.value.trim() || 'NORMAL',
      otoscopyLeft: otoscopyLeft.value.trim() || 'NORMAL',
      questionnaire: questionnaire.value,
      thresholdsRight: thresholdsRight.value,
      thresholdsLeft: thresholdsLeft.value,
      descriptionRight: descriptionRight.value || null,
      descriptionLeft: descriptionLeft.value || null,
      diagnosisRight: diagnosisRight.value || null,
      diagnosisLeft: diagnosisLeft.value || null,
      recommendations: recommendations.value || null,
    };

    const saved = props.editingStudy
      ? await audiometryStore.updateStudy(props.editingStudy.id, payload)
      : await audiometryStore.createStudy(payload);

    emit('saved', saved);
  } catch (err) {
    formError.value = err instanceof Error ? err.message : 'Error al guardar el estudio.';
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-card border border-border rounded-3xl max-w-4xl w-full p-6 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto">
      <!-- Header -->
      <div class="flex items-center justify-between border-b border-border pb-4">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-mint-500/10 text-mint-600 flex items-center justify-center border border-mint-500/20">
            <Ear class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-xl font-extrabold text-foreground">
              {{ isEditing ? 'Editar Estudio Audiométrico' : 'Nuevo Estudio Audiométrico' }}
            </h3>
            <p class="text-xs text-muted-foreground">
              Ficha de identificación precargada, otoscopía y cuestionario clínico NOM-011-STPS-2001
            </p>
          </div>
        </div>
        <button class="text-slate-400 hover:text-foreground p-1.5 rounded-xl cursor-pointer" @click="emit('close')">
          <X class="w-5 h-5" />
        </button>
      </div>

      <div
        v-if="formError"
        class="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2"
      >
        <AlertCircle class="w-4 h-4 shrink-0" />
        <span>{{ formError }}</span>
      </div>

      <form class="space-y-6" @submit.prevent="handleSave">
        <!-- SECCIÓN 1: Ficha de Identificación Precargada -->
        <section class="p-5 rounded-2xl bg-muted/40 border border-border space-y-4">
          <div class="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <UserCheck class="w-4 h-4 text-mint-600" />
            <span>1. Ficha de Identificación y Equipo</span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Empresa Cliente *</label>
              <select
                v-model="companyId"
                :disabled="isEditing"
                class="w-full bg-card border border-border text-foreground text-sm rounded-xl px-3 py-2.5 font-semibold focus:outline-none focus:ring-2 focus:ring-mint-500"
                @change="handleCompanyChange"
              >
                <option value="" disabled>Selecciona empresa...</option>
                <option v-for="comp in companies" :key="comp.id" :value="comp.id">
                  {{ comp.name }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Buscar Empleado (Nombre / Ficha)</label>
              <div class="relative">
                <Search class="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <Input
                  v-model="patientSearch"
                  placeholder="Filtrar padrón..."
                  class="pl-9 rounded-xl"
                  :disabled="isEditing"
                />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Empleado Evaluado *</label>
              <select
                v-model="selectedPatientId"
                :disabled="isEditing || isLoadingPatients"
                class="w-full bg-card border border-border text-foreground text-sm rounded-xl px-3 py-2.5 font-semibold focus:outline-none focus:ring-2 focus:ring-mint-500"
                required
              >
                <option value="" disabled>
                  {{ isLoadingPatients ? 'Cargando padrón...' : 'Selecciona trabajador...' }}
                </option>
                <option v-for="p in filteredPatients" :key="p.id" :value="p.id">
                  {{ p.employeeNumber ? `[${p.employeeNumber}] ` : '' }}{{ p.firstName }} {{ p.lastName }}
                </option>
              </select>
              <p v-if="hasMorePatients" class="text-[11px] text-amber-600 dark:text-amber-300 mt-1 font-semibold">
                Mostrando 60 de {{ companyPatients.length }} empleados. Usa el buscador para filtrar.
              </p>
            </div>
          </div>

          <!-- Resumen precargado del empleado + Fotografía para PDF -->
          <div
            v-if="selectedPatient"
            class="flex flex-col sm:flex-row sm:items-center gap-3.5 p-3.5 rounded-2xl bg-card border border-mint-500/25 text-xs"
          >
            <div class="flex items-center gap-3 shrink-0">
              <div class="w-14 h-14 rounded-2xl bg-muted border border-border overflow-hidden flex items-center justify-center shrink-0">
                <img
                  v-if="selectedPatient.photoUrl"
                  :src="resolveUploadUrl(selectedPatient.photoUrl)"
                  :alt="`${selectedPatient.firstName} ${selectedPatient.lastName}`"
                  class="w-full h-full object-cover"
                />
                <Camera v-else class="w-5 h-5 text-muted-foreground" />
              </div>
              <div class="sm:hidden">
                <p class="font-bold text-foreground text-xs">Foto del Trabajador</p>
                <button
                  type="button"
                  :disabled="isUploadingWorkerPhoto"
                  class="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-mint-500/15 text-mint-700 dark:text-mint-300 border border-mint-500/30 font-bold text-[11px] cursor-pointer"
                  @click="workerPhotoInputRef?.click()"
                >
                  <Camera class="w-3.5 h-3.5" />
                  {{ isUploadingWorkerPhoto ? 'Subiendo...' : selectedPatient.photoUrl ? 'Cambiar Foto' : 'Tomar / Subir Foto' }}
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-5 gap-3 flex-1 min-w-0">
              <div>
                <span class="block text-[10px] font-bold uppercase text-muted-foreground">Ficha</span>
                <span class="font-mono font-bold text-foreground">{{ selectedPatient.employeeNumber || '—' }}</span>
              </div>
              <div>
                <span class="block text-[10px] font-bold uppercase text-muted-foreground">Sexo</span>
                <span class="font-bold text-foreground">
                  {{ selectedPatient.gender === 'M' ? 'Masculino' : selectedPatient.gender === 'F' ? 'Femenino' : 'N/D' }}
                </span>
              </div>
              <div>
                <span class="block text-[10px] font-bold uppercase text-muted-foreground">Edad</span>
                <span class="font-bold text-foreground">{{ computeAge(selectedPatient.dateOfBirth) }}</span>
              </div>
              <div>
                <span class="block text-[10px] font-bold uppercase text-muted-foreground">Área</span>
                <span class="font-bold text-foreground">{{ selectedPatient.workArea || '—' }}</span>
              </div>
              <div>
                <span class="block text-[10px] font-bold uppercase text-muted-foreground">Puesto</span>
                <span class="font-bold text-foreground">{{ selectedPatient.jobTitle || '—' }}</span>
              </div>
            </div>

            <input
              ref="workerPhotoInputRef"
              type="file"
              accept="image/*"
              capture="user"
              class="hidden"
              @change="handleWorkerPhotoUpload"
            />
            <button
              type="button"
              :disabled="isUploadingWorkerPhoto"
              class="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-mint-500/15 hover:bg-mint-500/25 text-mint-700 dark:text-mint-300 border border-mint-500/30 font-bold text-xs shrink-0 cursor-pointer transition-colors"
              @click="workerPhotoInputRef?.click()"
            >
              <Camera class="w-4 h-4" />
              {{ isUploadingWorkerPhoto ? 'Subiendo...' : selectedPatient.photoUrl ? 'Cambiar Foto' : 'Agregar Foto' }}
            </button>
          </div>

          <!-- Médico, Audiómetro y Fecha -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1 flex items-center gap-1">
                <Stethoscope class="w-3.5 h-3.5 text-mint-500" /> Médico Certificador
              </label>
              <select
                v-model="doctorId"
                class="w-full bg-card border border-border text-foreground text-sm rounded-xl px-3 py-2.5 font-semibold focus:outline-none focus:ring-2 focus:ring-mint-500"
              >
                <option value="">Sin asignar</option>
                <option v-for="doc in doctors" :key="doc.id" :value="doc.id">
                  {{ doc.user.name }}{{ doc.licenseId ? ` (CP ${doc.licenseId})` : '' }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1 flex items-center gap-1">
                <Sliders class="w-3.5 h-3.5 text-mint-500" /> Audiómetro
              </label>
              <select
                v-model="deviceId"
                class="w-full bg-card border border-border text-foreground text-sm rounded-xl px-3 py-2.5 font-semibold focus:outline-none focus:ring-2 focus:ring-mint-500"
              >
                <option value="">Equipo predeterminado</option>
                <option v-for="dev in devices" :key="dev.id" :value="dev.id">
                  {{ dev.brand }} {{ dev.model }}{{ dev.isDefault ? ' ★' : '' }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Fecha de Estudio</label>
              <Input v-model="studyDate" type="date" class="rounded-xl" />
            </div>
          </div>
        </section>

        <!-- SECCIÓN 2: Otoscopía -->
        <section class="p-5 rounded-2xl bg-muted/40 border border-border space-y-3">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <Ear class="w-4 h-4 text-mint-600" />
              <span>2. Otoscopía (Precargada como NORMAL)</span>
            </div>
            <button
              type="button"
              class="text-xs font-bold text-mint-600 hover:underline cursor-pointer"
              @click="otoscopyRight = 'NORMAL'; otoscopyLeft = 'NORMAL'"
            >
              Restablecer a NORMAL
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Oído Derecho (OD)</label>
              <Input v-model="otoscopyRight" placeholder="NORMAL" class="rounded-xl" />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Oído Izquierdo (OI)</label>
              <Input v-model="otoscopyLeft" placeholder="NORMAL" class="rounded-xl" />
            </div>
          </div>
        </section>

        <!-- SECCIÓN 3: Cuestionario de Antecedentes -->
        <section class="p-5 rounded-2xl bg-muted/40 border border-border space-y-5">
          <div class="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <ClipboardList class="w-4 h-4 text-mint-600" />
            <span>3. Antecedentes Personales Patológicos (Llenar solo si refiere)</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] font-bold text-muted-foreground uppercase mb-1">Alergias</label>
              <Input v-model="questionnaire.pathological.allergies" placeholder="Dejar vacío si niega" class="rounded-xl" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-muted-foreground uppercase mb-1">Quirúrgicos</label>
              <Input v-model="questionnaire.pathological.surgical" placeholder="Dejar vacío si niega" class="rounded-xl" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-muted-foreground uppercase mb-1">Traumáticos</label>
              <Input v-model="questionnaire.pathological.traumatic" placeholder="Dejar vacío si niega" class="rounded-xl" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-muted-foreground uppercase mb-1">Toxicomanías</label>
              <Input v-model="questionnaire.pathological.substanceUse" placeholder="Dejar vacío si niega" class="rounded-xl" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-muted-foreground uppercase mb-1">Enfermedades Metabólicas</label>
              <Input v-model="questionnaire.pathological.metabolicDiseases" placeholder="Ej. DM, HTA" class="rounded-xl" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-muted-foreground uppercase mb-1">Otras Patologías</label>
              <Input v-model="questionnaire.pathological.otherPathologies" placeholder="Dejar vacío si niega" class="rounded-xl" />
            </div>
          </div>

          <div class="p-3 rounded-xl bg-card border border-border text-xs text-muted-foreground">
            <span class="font-bold text-foreground">Texto en reporte: </span>
            {{ formattedPathologicalPreview }}
          </div>

          <!-- Antecedentes ORL, EPP y Síntomas -->
          <div class="pt-2 border-t border-border space-y-3">
            <div class="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <Shield class="w-4 h-4 text-mint-600" />
              <span>Antecedentes Otorrinolaringológicos, EPP y Síntomas</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <!-- ORL -->
              <div class="p-3.5 rounded-2xl bg-card border border-border space-y-2">
                <p class="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">Antecedentes ORL</p>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input v-model="questionnaire.orl.chronicOtitisMedia" type="checkbox" class="rounded text-mint-500" />
                  Otitis Media Crónica
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input v-model="questionnaire.orl.ototoxicity" type="checkbox" class="rounded text-mint-500" />
                  Ototoxicidad
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input v-model="questionnaire.orl.workNoiseExposure" type="checkbox" class="rounded text-mint-500" />
                  Exposición al ruido laboral
                </label>
              </div>

              <!-- EPP -->
              <div class="p-3.5 rounded-2xl bg-card border border-border space-y-2">
                <p class="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">Protección Auditiva (EPP)</p>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input v-model="questionnaire.epp.earmuffs" type="checkbox" class="rounded text-mint-500" />
                  Orejeras
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input v-model="questionnaire.epp.earplugs" type="checkbox" class="rounded text-mint-500" />
                  Tapones
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input v-model="questionnaire.epp.cotton" type="checkbox" class="rounded text-mint-500" />
                  Algodones
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input v-model="questionnaire.epp.otherEpp" type="checkbox" class="rounded text-mint-500" />
                  Otros medios de protección
                </label>
              </div>

              <!-- Síntomas -->
              <div class="p-3.5 rounded-2xl bg-card border border-border space-y-2">
                <p class="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">Síntomas Auditivos</p>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer text-mint-700 dark:text-mint-300">
                  <input
                    v-model="questionnaire.symptoms.asymptomatic"
                    type="checkbox"
                    class="rounded text-mint-500"
                    @change="toggleAsymptomatic"
                  />
                  Asintomático (Sin síntomas)
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    v-model="questionnaire.symptoms.tinnitus"
                    type="checkbox"
                    class="rounded text-mint-500"
                    @change="toggleSpecificSymptom"
                  />
                  Acúfenos
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    v-model="questionnaire.symptoms.hearingLoss"
                    type="checkbox"
                    class="rounded text-mint-500"
                    @change="toggleSpecificSymptom"
                  />
                  Hipoacusia
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    v-model="questionnaire.symptoms.vertigo"
                    type="checkbox"
                    class="rounded text-mint-500"
                    @change="toggleSpecificSymptom"
                  />
                  Vértigo
                </label>
              </div>
            </div>

            <div class="p-3 rounded-xl bg-card border border-border text-xs text-muted-foreground">
              <span class="font-bold text-foreground">Texto ORL en reporte: </span>
              {{ formattedOrlPreview }}
            </div>
          </div>
        </section>

        <!-- SECCIÓN 4: Captura de Umbrales Auditivos y Audiogramas OD / OI -->
        <section class="p-5 rounded-2xl bg-muted/40 border border-border space-y-4">
          <div class="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Activity class="w-4 h-4 text-mint-600" />
            <span>4. Medición Audiométrica (Inicio de Audición) y Gráficas Separadas</span>
          </div>

          <ThresholdMatrixInput v-model="thresholdsRight" ear="right" />
          <ThresholdMatrixInput v-model="thresholdsLeft" ear="left" />

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            <AudiogramChart ear="right" :thresholds="thresholdsRight" />
            <AudiogramChart ear="left" :thresholds="thresholdsLeft" />
          </div>
        </section>

        <!-- SECCIÓN 5: Interpretación, Diagnóstico y Recomendaciones Automáticas -->
        <section class="p-5 rounded-2xl bg-muted/40 border border-border space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="flex items-center gap-2 text-sm font-extrabold text-foreground">
                <Sparkles class="w-4 h-4 text-mint-600" />
                <span>5. Interpretación, Diagnóstico y Recomendaciones (NOM-011 / BIAP)</span>
              </div>
              <p class="text-[11px] text-muted-foreground mt-0.5">
                Tabulador activo (3+ frecuencias &gt; 20 dB): <strong>0–20</strong> Normal · <strong>25–40</strong> Leve · <strong>45–55</strong> Moderada · <strong>60–80</strong> Severa · <strong>&gt;80</strong> Profunda
              </p>
            </div>
            <div class="flex items-center gap-2">
              <span
                v-if="isManuallyEdited"
                class="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
              >
                Edición manual activa (recálculo automático pausado)
              </span>
              <button
                type="button"
                class="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-mint-500/10 text-mint-700 dark:text-mint-300 hover:bg-mint-500/20 cursor-pointer transition-colors"
                @click="applyAutoEvaluation"
              >
                <RotateCcw class="w-3.5 h-3.5" /> Recalcular automático
              </button>
            </div>
          </div>

          <div
            v-if="liveEvaluation.right.measuredCount > 0 || liveEvaluation.left.measuredCount > 0"
            class="flex flex-wrap gap-2"
          >
            <span
              v-if="liveEvaluation.right.measuredCount > 0"
              class="px-3 py-1 rounded-xl text-xs font-bold border"
              :class="severityBadgeClass(liveEvaluation.right.severity)"
            >
              OD: {{ liveEvaluation.right.diagnosis }}
            </span>
            <span
              v-if="liveEvaluation.left.measuredCount > 0"
              class="px-3 py-1 rounded-xl text-xs font-bold border"
              :class="severityBadgeClass(liveEvaluation.left.severity)"
            >
              OI: {{ liveEvaluation.left.diagnosis }}
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Diagnóstico Oído Derecho (OD)</label>
              <Input
                v-model="diagnosisRight"
                placeholder="Se calcula automáticamente al ingresar umbrales"
                class="rounded-xl"
                @input="isManuallyEdited = true"
              />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Diagnóstico Oído Izquierdo (OI)</label>
              <Input
                v-model="diagnosisLeft"
                placeholder="Se calcula automáticamente al ingresar umbrales"
                class="rounded-xl"
                @input="isManuallyEdited = true"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Descripción Gráfica OD</label>
              <textarea
                v-model="descriptionRight"
                rows="3"
                placeholder="Interpretación descriptiva de oído derecho..."
                class="w-full bg-card border border-border rounded-xl p-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-mint-500"
                @input="isManuallyEdited = true"
              />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Descripción Gráfica OI</label>
              <textarea
                v-model="descriptionLeft"
                rows="3"
                placeholder="Interpretación descriptiva de oído izquierdo..."
                class="w-full bg-card border border-border rounded-xl p-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-mint-500"
                @input="isManuallyEdited = true"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Recomendaciones Médicas</label>
            <textarea
              v-model="recommendations"
              rows="2"
              placeholder="Recomendaciones según severidad clínica..."
              class="w-full bg-card border border-border rounded-xl p-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-mint-500"
              @input="isManuallyEdited = true"
            />
          </div>
        </section>

        <!-- Acciones -->
        <div class="flex items-center justify-end gap-3 pt-4 border-t border-border">
          <Button type="button" variant="outline" class="rounded-xl cursor-pointer" @click="emit('close')">
            Cancelar
          </Button>
          <Button
            type="submit"
            class="bg-mint-500 hover:bg-mint-600 text-white font-bold rounded-xl gap-2 cursor-pointer"
            :disabled="isSubmitting"
          >
            <Save class="w-4 h-4" />
            {{ isSubmitting ? 'Guardando...' : isEditing ? 'Guardar Cambios' : 'Guardar Estudio' }}
          </Button>
        </div>
      </form>
    </div>
  </div>
</template>
