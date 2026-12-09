<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Phone,
  Mail,
  FileText,
  Activity,
  Scale,
  HeartPulse,
  Stethoscope,
  Clock,
  ShieldCheck,
  Ear,
  FileDown,
  Camera,
} from 'lucide-vue-next';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/card';
import Button from '../components/ui/Button.vue';
import api from '../services/api';
import { useAudiometryStore } from '../stores/audiometries';
import { compressImageToJpeg, resolveUploadUrl } from '../lib/imageUpload';

interface ConsultationRecord {
  id: string;
  consultationDate: string;
  chiefComplaint: string;
  diagnosisDescription: string;
  treatmentPlan?: string;
  weight?: number;
  height?: number;
  bmi?: number;
  bloodPressureSystolic?: number;
  bloodPressureDiastolic?: number;
  heartRate?: number;
  status: string;
  doctor?: {
    id: string;
    licenseId?: string;
    user?: {
      name: string;
    };
  };
}

interface AudiometryRecord {
  id: string;
  studyDate: string;
  otoscopyRight: string;
  otoscopyLeft: string;
  diagnosisRight?: string | null;
  diagnosisLeft?: string | null;
  recommendations?: string | null;
  doctor?: {
    user?: { name: string };
  } | null;
  device?: {
    brand: string;
    model: string;
  } | null;
}

interface PatientDetail {
  id: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  employeeNumber?: string | null;
  workArea?: string | null;
  jobTitle?: string | null;
  photoUrl?: string | null;
  companyId: string;
  company?: {
    id: string;
    name: string;
    taxId?: string;
  };
  createdAt: string;
  consultations: ConsultationRecord[];
  audiometries?: AudiometryRecord[];
}

const route = useRoute();
const router = useRouter();
const audiometryStore = useAudiometryStore();
const patientId = computed(() => route.params.id as string);

const patient = ref<PatientDetail | null>(null);
const isLoading = ref(true);
const loadError = ref('');
const downloadingId = ref<string | null>(null);
const isUploadingPhoto = ref(false);
const profilePhotoInputRef = ref<HTMLInputElement | null>(null);

const handleProfilePhotoChange = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (!input.files || input.files.length === 0 || !patient.value) return;
  isUploadingPhoto.value = true;
  try {
    const compressed = await compressImageToJpeg(input.files[0]);
    const formData = new FormData();
    formData.append('photoFile', compressed);
    const res = await api.put(`/patients/${patient.value.id}`, formData);
    if (res.data?.photoUrl) {
      patient.value.photoUrl = res.data.photoUrl;
    }
  } catch {
    alert('No se pudo actualizar la fotografía del trabajador.');
  } finally {
    isUploadingPhoto.value = false;
    input.value = '';
  }
};

const loadPatientData = async () => {
  isLoading.value = true;
  loadError.value = '';
  try {
    const res = await api.get(`/patients/${patientId.value}`);
    if (res.data) {
      patient.value = res.data;
    }
  } catch {
    patient.value = null;
    loadError.value = 'No se pudo cargar el expediente del paciente.';
  } finally {
    isLoading.value = false;
  }
};

const handleDownloadAudiometryPdf = async (study: AudiometryRecord) => {
  downloadingId.value = study.id;
  try {
    await audiometryStore.downloadStudyPdf({
      id: study.id,
      studyDate: study.studyDate,
      patient: patient.value
        ? { employeeNumber: patient.value.employeeNumber, lastName: patient.value.lastName }
        : undefined,
    });
  } catch {
    alert('No se pudo descargar el PDF de la audiometría.');
  } finally {
    downloadingId.value = null;
  }
};

onMounted(() => {
  loadPatientData();
});

watch(patientId, () => {
  loadPatientData();
});

// Última consulta y signos vitales recientes
const latestConsultation = computed(() => {
  if (!patient.value || !patient.value.consultations.length) return null;
  return patient.value.consultations[0];
});

const calculateAge = (dobString?: string | null) => {
  if (!dobString) return 'No registrada';
  const dob = new Date(dobString);
  const diff = Date.now() - dob.getTime();
  const ageDate = new Date(diff);
  return `${Math.abs(ageDate.getUTCFullYear() - 1970)} años`;
};

const getBmiBadge = (bmi?: number) => {
  if (!bmi) return { label: 'Sin datos', class: 'bg-muted text-muted-foreground' };
  if (bmi < 18.5) return { label: 'Bajo Peso', class: 'bg-blue-500/10 text-blue-600 border-blue-500/20' };
  if (bmi < 25.0) return { label: 'Normal (Saludable)', class: 'bg-mint-500/10 text-mint-600 border-mint-500/20' };
  if (bmi < 30.0) return { label: 'Sobrepeso', class: 'bg-amber-500/10 text-amber-600 border-amber-500/20' };
  return { label: 'Obesidad', class: 'bg-rose-500/10 text-rose-600 border-rose-500/20' };
};
</script>

<template>
  <div class="space-y-6">
    <!-- Header de Navegación -->
    <div class="flex items-center justify-between pb-2 border-b border-border">
      <div class="flex items-center gap-3">
        <Button variant="ghost" size="sm" class="rounded-xl p-2 text-slate-400 hover:text-foreground" @click="router.push('/patients')">
          <ArrowLeft class="w-5 h-5" />
        </Button>
        <div>
          <h2 class="text-2xl font-extrabold tracking-tight text-foreground flex items-center gap-2">
            Perfil Clínico del Paciente
          </h2>
          <p class="text-xs font-medium text-muted-foreground">
            Expediente de salud ocupacional y somatometría laboral
          </p>
        </div>
      </div>

      <Button variant="outline" class="rounded-xl border-border font-semibold gap-2" @click="loadPatientData">
        Actualizar Ficha
      </Button>
    </div>

    <!-- Banner Principal del Paciente -->
    <Card class="border-border rounded-3xl bg-card shadow-sm overflow-hidden">
      <CardContent class="p-6">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div class="flex items-center gap-5">
            <div class="relative shrink-0">
              <img
                v-if="patient?.photoUrl"
                :src="resolveUploadUrl(patient.photoUrl)"
                :alt="`${patient.firstName} ${patient.lastName}`"
                class="w-20 h-20 rounded-3xl object-cover shadow-lg border-2 border-gold-400/40 bg-muted"
              />
              <div
                v-else
                class="w-20 h-20 rounded-3xl bg-gradient-to-tr from-navy-900 to-mint-500 text-white font-extrabold text-2xl flex items-center justify-center shadow-lg border-2 border-gold-400/30"
              >
                {{ patient?.firstName.charAt(0) }}{{ patient?.lastName.charAt(0) }}
              </div>
              <input
                ref="profilePhotoInputRef"
                type="file"
                accept="image/*"
                capture="user"
                class="hidden"
                @change="handleProfilePhotoChange"
              />
              <button
                type="button"
                title="Tomar o actualizar fotografía"
                :disabled="isUploadingPhoto"
                class="absolute -bottom-1 -right-1 w-8 h-8 rounded-xl bg-navy-900 text-gold-400 hover:bg-navy-800 border-2 border-card flex items-center justify-center shadow-md cursor-pointer transition-transform active:scale-95"
                @click="profilePhotoInputRef?.click()"
              >
                <Camera class="w-4 h-4" />
              </button>
            </div>
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-2xl font-extrabold text-foreground">{{ patient?.firstName }} {{ patient?.lastName }}</h1>
                <span class="px-2.5 py-0.5 rounded-lg bg-mint-500/10 text-mint-600 border border-mint-500/20 text-xs font-bold">
                  {{ patient?.employeeNumber || 'Sin Ficha' }}
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span class="flex items-center gap-1 font-semibold text-foreground">
                  <Building2 class="w-4 h-4 text-blue-500" />
                  {{ patient?.company?.name || 'In-House' }}
                </span>
                <span class="flex items-center gap-1">
                  <Calendar class="w-4 h-4 text-slate-400" />
                  Edad: {{ calculateAge(patient?.dateOfBirth) }}
                </span>
                <span class="flex items-center gap-1 text-mint-600 font-semibold">
                  <ShieldCheck class="w-4 h-4" /> Expediente Activo
                </span>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-4 text-xs font-medium text-muted-foreground pt-4 md:pt-0 border-t md:border-t-0 border-border">
            <div v-if="patient?.phone" class="flex items-center gap-2 px-3 py-2 rounded-xl bg-muted border border-border text-foreground font-semibold">
              <Phone class="w-4 h-4 text-mint-500" />
              {{ patient.phone }}
            </div>
            <div v-if="patient?.email" class="flex items-center gap-2 px-3 py-2 rounded-xl bg-muted border border-border text-foreground font-semibold">
              <Mail class="w-4 h-4 text-blue-500" />
              {{ patient.email }}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- Métricas de Somatometría Reciente -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <!-- IMC -->
      <Card class="border-border rounded-2xl shadow-sm bg-card">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-mint-500/10 text-mint-600 flex items-center justify-center">
            <Scale class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">IMC Actual</p>
            <div class="flex items-baseline gap-2 mt-0.5">
              <h3 class="text-2xl font-extrabold text-foreground">{{ latestConsultation?.bmi ? `${latestConsultation.bmi}` : 'N/A' }}</h3>
              <span class="text-xs font-bold" :class="getBmiBadge(latestConsultation?.bmi).class">
                {{ getBmiBadge(latestConsultation?.bmi).label }}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Presión Arterial -->
      <Card class="border-border rounded-2xl shadow-sm bg-card">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
            <HeartPulse class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Presión Arterial</p>
            <h3 class="text-2xl font-extrabold text-foreground mt-0.5">
              {{ latestConsultation?.bloodPressureSystolic ? `${latestConsultation.bloodPressureSystolic}/${latestConsultation.bloodPressureDiastolic}` : '120/80' }}
              <span class="text-xs text-muted-foreground font-normal">mmHg</span>
            </h3>
          </div>
        </CardContent>
      </Card>

      <!-- Peso y Talla -->
      <Card class="border-border rounded-2xl shadow-sm bg-card">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
            <Activity class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Peso / Estatura</p>
            <h3 class="text-xl font-extrabold text-foreground mt-0.5">
              {{ latestConsultation?.weight ? `${latestConsultation.weight} kg` : 'N/A' }} / {{ latestConsultation?.height ? `${latestConsultation.height} m` : 'N/A' }}
            </h3>
          </div>
        </CardContent>
      </Card>

      <!-- Consultas Registradas -->
      <Card class="border-border rounded-2xl shadow-sm bg-card">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
            <Stethoscope class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Consultas Totales</p>
            <h3 class="text-2xl font-extrabold text-foreground mt-0.5">{{ patient?.consultations?.length ?? 0 }}</h3>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Historial de Audiometrías Ocupacionales -->
    <Card class="border-border rounded-3xl bg-card shadow-sm overflow-hidden">
      <CardHeader class="p-6 border-b border-border flex flex-row items-center justify-between">
        <div>
          <CardTitle class="text-lg font-bold text-foreground flex items-center gap-2">
            <Ear class="w-5 h-5 text-mint-500" />
            Estudios Audiométricos ({{ patient?.audiometries?.length ?? 0 }})
          </CardTitle>
          <CardDescription class="text-xs text-muted-foreground mt-0.5">
            Evaluaciones auditivas ocupacionales NOM-011-STPS-2001 con reporte PDF oficial
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          class="rounded-xl font-bold text-mint-600 border-mint-500/30 cursor-pointer"
          @click="router.push('/audiometries')"
        >
          Ir a Audiometrías
        </Button>
      </CardHeader>
      <CardContent class="p-0">
        <div v-if="loadError" class="p-8 text-center text-rose-500 text-sm font-semibold">
          {{ loadError }}
        </div>
        <div v-else-if="!patient?.audiometries || patient.audiometries.length === 0" class="p-8 text-center text-muted-foreground text-sm">
          No hay estudios audiométricos registrados aún para este trabajador.
        </div>
        <div v-else class="divide-y divide-border">
          <div
            v-for="study in patient.audiometries"
            :key="study.id"
            class="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/40 transition-colors"
          >
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <span class="font-extrabold text-foreground">
                  {{ new Date(study.studyDate).toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) }}
                </span>
                <span v-if="study.device" class="px-2 py-0.5 rounded-lg bg-muted border border-border text-muted-foreground font-semibold">
                  {{ study.device.brand }} {{ study.device.model }}
                </span>
                <span v-if="study.doctor?.user?.name" class="text-muted-foreground">
                  · {{ study.doctor.user.name }}
                </span>
              </div>
              <div class="text-xs text-foreground">
                <strong>OD:</strong> {{ study.diagnosisRight || 'Sin diagnóstico' }} ·
                <strong>OI:</strong> {{ study.diagnosisLeft || 'Sin diagnóstico' }}
              </div>
              <p v-if="study.recommendations" class="text-xs text-muted-foreground">
                {{ study.recommendations }}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              class="rounded-xl font-bold gap-1.5 shrink-0 cursor-pointer"
              :disabled="downloadingId === study.id"
              @click="handleDownloadAudiometryPdf(study)"
            >
              <FileDown class="w-4 h-4 text-mint-600" />
              {{ downloadingId === study.id ? 'Generando...' : 'Descargar PDF' }}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- Historial Clínico de Consultas -->
    <Card class="border-border rounded-3xl bg-card shadow-sm overflow-hidden">
      <CardHeader class="p-6 border-b border-border">
        <CardTitle class="text-lg font-bold text-foreground flex items-center gap-2">
          <FileText class="w-5 h-5 text-mint-500" />
          Historial Cronológico de Atenciones Médicas
        </CardTitle>
        <CardDescription class="text-xs text-muted-foreground mt-0.5">
          Consultas realizadas en consultorio in-house sincronizadas con la app médica
        </CardDescription>
      </CardHeader>
      <CardContent class="p-0">
        <div v-if="!patient?.consultations || patient.consultations.length === 0" class="p-12 text-center text-muted-foreground text-sm">
          No hay consultas médicas registradas aún para este paciente.
        </div>

        <div v-else class="divide-y divide-slate-100 dark:divide-black">
          <div v-for="c in patient.consultations" :key="c.id" class="p-6 hover:bg-muted/40 transition-colors space-y-3">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span class="w-8 h-8 rounded-xl bg-mint-500/10 text-mint-600 flex items-center justify-center">
                  <Stethoscope class="w-4 h-4" />
                </span>
                <div>
                  <h4 class="text-base font-bold text-foreground">{{ c.diagnosisDescription }}</h4>
                  <p class="text-xs text-muted-foreground font-medium">
                    Atendido por: <strong class="text-foreground">{{ c.doctor?.user?.name || 'Dr. Médico Ocupacional' }}</strong> (Cédula: {{ c.doctor?.licenseId || 'N/A' }})
                  </p>
                </div>
              </div>

              <div class="flex items-center gap-3 text-xs text-muted-foreground">
                <span class="flex items-center gap-1">
                  <Clock class="w-3.5 h-3.5 text-slate-400" />
                  {{ new Date(c.consultationDate).toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }}
                </span>
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-mint-500/10 text-mint-600 border border-mint-500/20">
                  {{ c.status === 'COMPLETED' ? 'Completada' : c.status }}
                </span>
              </div>
            </div>

            <!-- Motivo de Consulta y Plan de Tratamiento -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
              <div class="p-3.5 rounded-2xl bg-muted/70 border border-border space-y-1">
                <span class="font-bold text-foreground uppercase tracking-wide text-[10px] block">Motivo de Consulta / Síntomas:</span>
                <p class="text-muted-foreground font-normal leading-relaxed">{{ c.chiefComplaint }}</p>
              </div>

              <div class="p-3.5 rounded-2xl bg-muted/70 border border-border space-y-1">
                <span class="font-bold text-foreground uppercase tracking-wide text-[10px] block">Plan Terapéutico y Recomendaciones:</span>
                <p class="text-muted-foreground font-normal leading-relaxed">{{ c.treatmentPlan || 'Sin observaciones adicionales registradas.' }}</p>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
