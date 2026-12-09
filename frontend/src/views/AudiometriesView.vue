<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import {
  Activity,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Building,
  FileSpreadsheet,
  Stethoscope,
  Star,
  Calendar,
  Save,
  ArrowLeft,
  ShieldCheck,
  ClipboardList,
  Search,
  FileDown,
  PenTool,
  Upload,
  Image as ImageIcon,
} from 'lucide-vue-next';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/card';
import Button from '../components/ui/Button.vue';
import Input from '../components/ui/Input.vue';
import PatientImportModal from '../components/patients/PatientImportModal.vue';
import AudiometryStudyForm from '../components/audiometries/AudiometryStudyForm.vue';
import ConsentModal from '../components/audiometries/ConsentModal.vue';
import api from '../services/api';
import { openOrDownloadPdf } from '../lib/pdfDownload';
import { useAudiometryCatalogStore, type AudiometryDevice } from '../stores/audiometryCatalog';
import { useAudiometryStore, type AudiometryStudy } from '../stores/audiometries';
import { useCompanyStore } from '../stores/companies';
import { useDoctorStore } from '../stores/doctors';
import { useAuthStore } from '../stores/auth';

const router = useRouter();
const catalogStore = useAudiometryCatalogStore();
const audiometryStore = useAudiometryStore();
const companyStore = useCompanyStore();
const doctorStore = useDoctorStore();
const authStore = useAuthStore();

const activeTab = ref<'studies' | 'devices' | 'settings'>('studies');
const showImportModal = ref(false);
const showStudyModal = ref(false);
const editingStudy = ref<AudiometryStudy | null>(null);
const studySearch = ref('');
const studyCompanyFilter = ref('ALL');
const studyDiagnosisFilter = ref('ALL');
const downloadingPdfId = ref<string | null>(null);
const showConsentModal = ref(false);
const consentStudy = ref<AudiometryStudy | null>(null);
const downloadingConsentId = ref<string | null>(null);
const showDeviceModal = ref(false);
const editingDeviceId = ref<string | null>(null);
const bannerMessage = ref('');
const formError = ref('');
const isSavingDevice = ref(false);
const isSavingSettings = ref(false);

// Campos del modal de Audiómetro
const deviceBrand = ref('Grason-Stadler');
const deviceModel = ref('');
const deviceSerial = ref('');
const deviceCalibrationDate = ref('');
const deviceCalibrationCert = ref('');
const deviceIsDefault = ref(false);

// Campos de configuración institucional
const serviceName = ref('');
const address = ref('');
const phone = ref('');
const email = ref('');
const consentTemplate = ref('');
const clinicLogoFile = ref<File | null>(null);
const clinicLogoPreview = ref<string | null>(null);
const currentClinicLogoUrl = ref<string | null>(null);
const removeClinicLogo = ref(false);
const clinicLogoInputRef = ref<HTMLInputElement | null>(null);

const resolveLogoSrc = (url?: string | null) => {
  if (!url) return '';
  if (url.startsWith('http')) return url;
  const normalized = url.startsWith('/') ? url : `/${url}`;
  const apiBase = api.defaults.baseURL || '';
  if (apiBase.startsWith('http')) {
    return `${apiBase.replace(/\/api\/?$/, '')}${normalized}`;
  }
  return normalized;
};

const handleClinicLogoChange = (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  const file = input.files[0];
  if (!['image/png', 'image/jpeg'].includes(file.type)) {
    alert('El logotipo debe ser una imagen PNG o JPG.');
    input.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    alert('El logotipo supera el máximo de 5 MB.');
    input.value = '';
    return;
  }
  if (clinicLogoPreview.value) URL.revokeObjectURL(clinicLogoPreview.value);
  clinicLogoFile.value = file;
  clinicLogoPreview.value = URL.createObjectURL(file);
  removeClinicLogo.value = false;
};

const clearClinicLogo = () => {
  clinicLogoFile.value = null;
  if (clinicLogoPreview.value) URL.revokeObjectURL(clinicLogoPreview.value);
  clinicLogoPreview.value = null;
  if (clinicLogoInputRef.value) clinicLogoInputRef.value.value = '';
  if (currentClinicLogoUrl.value) {
    currentClinicLogoUrl.value = null;
    removeClinicLogo.value = true;
  }
};

onBeforeUnmount(() => {
  if (clinicLogoPreview.value) URL.revokeObjectURL(clinicLogoPreview.value);
});

const canEditSettings = computed(() => {
  const role = authStore.user?.role?.toUpperCase() || '';
  return role === 'ADMIN' || role === 'OPERATIVE';
});

const canCaptureStudies = computed(() => {
  const role = authStore.user?.role?.toUpperCase() || '';
  return role === 'ADMIN' || role === 'OPERATIVE' || role === 'DOCTOR';
});

const filteredStudies = computed(() => {
  const q = studySearch.value.trim().toLowerCase();
  const diag = studyDiagnosisFilter.value;
  return audiometryStore.studies.filter((s) => {
    const matchesCompany =
      studyCompanyFilter.value === 'ALL' || s.companyId === studyCompanyFilter.value;
    const fullName = `${s.patient.firstName} ${s.patient.lastName}`.toLowerCase();
    const matchesSearch =
      !q ||
      fullName.includes(q) ||
      (s.patient.employeeNumber && s.patient.employeeNumber.toLowerCase().includes(q)) ||
      (s.patient.workArea && s.patient.workArea.toLowerCase().includes(q)) ||
      s.company.name.toLowerCase().includes(q);
    const dRight = (s.diagnosisRight || '').toLowerCase();
    const dLeft = (s.diagnosisLeft || '').toLowerCase();
    const isMild = (d: string) => d.includes('leve');
    const isModerateOnly = (d: string) => d.includes('moderada') && !d.includes('moderadamente grave');
    const isSevereOrHigher = (d: string) =>
      d.includes('moderadamente grave') || d.includes('severa') || d.includes('grave') || d.includes('profunda');

    const matchesDiag =
      diag === 'ALL' ||
      (diag === 'NORMOACUSIA' && dRight.includes('normoacusia') && dLeft.includes('normoacusia')) ||
      (diag === 'LEVE' && (isMild(dRight) || isMild(dLeft))) ||
      (diag === 'MODERADA' && (isModerateOnly(dRight) || isModerateOnly(dLeft))) ||
      (diag === 'SEVERA' && (isSevereOrHigher(dRight) || isSevereOrHigher(dLeft)));
    return matchesCompany && matchesSearch && matchesDiag;
  });
});

const handleDownloadPdf = async (study: AudiometryStudy) => {
  downloadingPdfId.value = study.id;
  try {
    await audiometryStore.downloadStudyPdf(study);
  } catch {
    alert('No se pudo generar el PDF del estudio audiométrico.');
  } finally {
    downloadingPdfId.value = null;
  }
};

const openNewStudy = () => {
  editingStudy.value = null;
  showStudyModal.value = true;
};

const openEditStudy = (study: AudiometryStudy) => {
  editingStudy.value = study;
  showStudyModal.value = true;
};

const handleDeleteStudy = async (study: AudiometryStudy) => {
  if (!confirm(`¿Eliminar el estudio audiométrico de ${study.patient.firstName} ${study.patient.lastName}?`)) return;
  try {
    await audiometryStore.deleteStudy(study.id);
    showBanner('Estudio audiométrico eliminado.');
  } catch (err) {
    alert(err instanceof Error ? err.message : 'Error al eliminar el estudio.');
  }
};

const openConsentModal = (study: AudiometryStudy) => {
  consentStudy.value = study;
  showConsentModal.value = true;
};

const handleConsentSigned = async () => {
  await audiometryStore.fetchStudies();
  showBanner('Consentimiento informado firmado y vinculado al estudio.');
};

const handleDownloadConsentPdf = async (study: AudiometryStudy) => {
  const consentId = study.informedConsent?.id;
  if (!consentId) return;
  downloadingConsentId.value = consentId;
  try {
    const safeTag = (study.patient.employeeNumber || consentId.slice(0, 8)).replace(/[^a-zA-Z0-9_-]/g, '_');
    await openOrDownloadPdf(`/consents/${consentId}/pdf`, `consentimiento-${safeTag}.pdf`);
  } catch {
    alert('No se pudo abrir el PDF del consentimiento.');
  } finally {
    downloadingConsentId.value = null;
  }
};

const handleStudySaved = () => {
  showStudyModal.value = false;
  showBanner(editingStudy.value ? 'Estudio actualizado correctamente.' : 'Estudio audiométrico guardado correctamente.');
};

const doctorsReadyCount = computed(
  () => doctorStore.doctors.filter((d) => Boolean(d.signatureUrl)).length
);

const defaultDevice = computed(
  () => catalogStore.devices.find((d) => d.isDefault) || catalogStore.devices[0] || null
);

const syncSettingsForm = () => {
  serviceName.value = catalogStore.settings.serviceName || 'Servicios de Salud Ocupacional';
  address.value = catalogStore.settings.address || '';
  phone.value = catalogStore.settings.phone || '';
  email.value = catalogStore.settings.email || '';
  consentTemplate.value = catalogStore.settings.consentTemplate || '';
  currentClinicLogoUrl.value = catalogStore.settings.logoUrl || null;
  clinicLogoFile.value = null;
  if (clinicLogoPreview.value) URL.revokeObjectURL(clinicLogoPreview.value);
  clinicLogoPreview.value = null;
  removeClinicLogo.value = false;
};

onMounted(async () => {
  // Sincronizar de inmediato con lo que ya esté en memoria para evitar parpadeos
  syncSettingsForm();
  const tasks: Promise<unknown>[] = [audiometryStore.fetchStudies()];
  if (!catalogStore.devices.length) tasks.push(catalogStore.fetchDevices());
  if (!catalogStore.settings.updatedAt) tasks.push(catalogStore.fetchSettings());
  if (!companyStore.companies.length) tasks.push(companyStore.fetchCompanies());
  if (!doctorStore.doctors.length) tasks.push(doctorStore.fetchDoctors());
  await Promise.all(tasks);
  syncSettingsForm();
});

const showBanner = (msg: string) => {
  bannerMessage.value = msg;
  setTimeout(() => {
    bannerMessage.value = '';
  }, 5000);
};

const openCreateDevice = () => {
  editingDeviceId.value = null;
  deviceBrand.value = 'Grason-Stadler';
  deviceModel.value = 'GSI-18';
  deviceSerial.value = '';
  deviceCalibrationDate.value = new Date().toISOString().slice(0, 10);
  deviceCalibrationCert.value = '';
  deviceIsDefault.value = catalogStore.devices.length === 0;
  formError.value = '';
  showDeviceModal.value = true;
};

const openEditDevice = (device: AudiometryDevice) => {
  editingDeviceId.value = device.id;
  deviceBrand.value = device.brand;
  deviceModel.value = device.model;
  deviceSerial.value = device.serialNumber || '';
  deviceCalibrationDate.value = device.calibrationDate.slice(0, 10);
  deviceCalibrationCert.value = device.calibrationCert || '';
  deviceIsDefault.value = device.isDefault;
  formError.value = '';
  showDeviceModal.value = true;
};

const handleSaveDevice = async () => {
  if (!deviceModel.value.trim() || !deviceCalibrationDate.value) {
    formError.value = 'El modelo del equipo y la fecha de calibración son obligatorios.';
    return;
  }

  isSavingDevice.value = true;
  formError.value = '';

  try {
    const payload = {
      brand: deviceBrand.value.trim() || 'Grason-Stadler',
      model: deviceModel.value.trim(),
      serialNumber: editingDeviceId.value ? deviceSerial.value.trim() : deviceSerial.value.trim() || undefined,
      calibrationDate: deviceCalibrationDate.value,
      calibrationCert: editingDeviceId.value ? deviceCalibrationCert.value.trim() : deviceCalibrationCert.value.trim() || undefined,
      isDefault: deviceIsDefault.value,
    };

    if (editingDeviceId.value) {
      await catalogStore.updateDevice(editingDeviceId.value, payload);
      showBanner('Audiómetro actualizado correctamente.');
    } else {
      await catalogStore.createDevice(payload);
      showBanner('Audiómetro registrado correctamente.');
    }
    showDeviceModal.value = false;
  } catch (err) {
    formError.value = err instanceof Error ? err.message : 'Error al guardar el equipo.';
  } finally {
    isSavingDevice.value = false;
  }
};

const handleMarkDefault = async (device: AudiometryDevice) => {
  try {
    await catalogStore.updateDevice(device.id, { isDefault: true });
    showBanner(`"${device.brand} ${device.model}" quedó configurado como audiómetro predeterminado.`);
  } catch (err) {
    alert(err instanceof Error ? err.message : 'No se pudo actualizar el equipo predeterminado.');
  }
};

const handleDeleteDevice = async (device: AudiometryDevice) => {
  if (!confirm(`¿Eliminar el audiómetro "${device.brand} ${device.model}"?`)) return;
  try {
    await catalogStore.deleteDevice(device.id);
    showBanner('Audiómetro eliminado.');
  } catch (err) {
    alert(err instanceof Error ? err.message : 'Error al eliminar el equipo.');
  }
};

const handleSaveSettings = async () => {
  isSavingSettings.value = true;
  try {
    const formData = new FormData();
    formData.append('serviceName', serviceName.value.trim());
    formData.append('address', address.value.trim());
    formData.append('phone', phone.value.trim());
    formData.append('email', email.value.trim());
    formData.append('consentTemplate', consentTemplate.value.trim());
    if (clinicLogoFile.value) {
      formData.append('logoFile', clinicLogoFile.value);
    } else if (removeClinicLogo.value) {
      formData.append('removeLogoFile', 'true');
    }
    await catalogStore.saveSettings(formData);
    syncSettingsForm();
    showBanner('Configuración institucional guardada correctamente.');
  } catch (err) {
    alert(err instanceof Error ? err.message : 'Error al guardar la configuración.');
  } finally {
    isSavingSettings.value = false;
  }
};

const formatDate = (iso: string) => {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};

const calibrationBadgeClass = (status?: string) => {
  if (status === 'EXPIRED') return 'bg-rose-500/10 text-rose-600 border-rose-500/30';
  if (status === 'EXPIRING_SOON') return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30';
  return 'bg-mint-500/10 text-mint-700 dark:text-mint-300 border-mint-500/30';
};

const calibrationLabel = (device: AudiometryDevice) => {
  if (device.calibrationStatus === 'EXPIRED') return 'Calibración vencida';
  if (device.calibrationStatus === 'EXPIRING_SOON') {
    return `Vence en ${device.daysRemaining ?? 0} días`;
  }
  return 'Calibración vigente';
};
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <header class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-border">
      <div class="flex items-center gap-3">
        <Button variant="ghost" size="sm" class="rounded-xl p-2 text-slate-400 hover:text-foreground cursor-pointer" @click="router.push('/')">
          <ArrowLeft class="w-5 h-5" />
        </Button>
        <div class="w-12 h-12 rounded-2xl bg-mint-500/10 border border-mint-500/20 flex items-center justify-center text-mint-600 shadow-sm">
          <Activity class="w-6 h-6" />
        </div>
        <div>
          <h2 class="text-3xl font-extrabold tracking-tight text-foreground">Módulo de Audiometrías</h2>
          <p class="text-sm font-medium text-muted-foreground mt-0.5">
            Catálogos precargados, calibración de audiómetros y preparación clínica NOM-011-STPS-2001
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <Button
          v-if="canEditSettings"
          variant="outline"
          class="rounded-xl border-mint-500/40 text-mint-700 dark:text-mint-300 hover:bg-mint-500/10 font-bold gap-2 cursor-pointer"
          @click="showImportModal = true"
        >
          <FileSpreadsheet class="w-4 h-4" /> Importar Empleados
        </Button>
        <Button
          v-if="canCaptureStudies"
          class="bg-mint-500 hover:bg-mint-600 text-white rounded-xl font-bold gap-2 shadow-sm cursor-pointer"
          @click="openNewStudy"
        >
          <Plus class="w-4 h-4" /> Nueva Audiometría
        </Button>
      </div>
    </header>

    <!-- Banner -->
    <div
      v-if="bannerMessage"
      class="p-4 bg-mint-500/10 border border-mint-500/30 text-mint-700 dark:text-mint-300 rounded-2xl flex items-center justify-between text-sm font-semibold"
    >
      <span class="flex items-center gap-2">
        <CheckCircle2 class="w-5 h-5 text-mint-600" />
        {{ bannerMessage }}
      </span>
      <button class="text-xs hover:underline cursor-pointer" @click="bannerMessage = ''">Descartar</button>
    </div>

    <!-- KPIs de Preparación -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card class="border-border rounded-2xl shadow-sm bg-card">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-mint-500/10 text-mint-600 flex items-center justify-center">
            <Sliders class="w-6 h-6" />
          </div>
          <div class="min-w-0">
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Equipo Predeterminado</p>
            <h3 class="text-lg font-extrabold text-foreground truncate mt-0.5">
              {{ defaultDevice ? `${defaultDevice.brand} ${defaultDevice.model}` : 'Sin configurar' }}
            </h3>
            <p v-if="defaultDevice" class="text-xs text-muted-foreground">
              Calibrado: {{ formatDate(defaultDevice.calibrationDate) }}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card class="border-border rounded-2xl shadow-sm bg-card cursor-pointer hover:border-mint-500/40 transition-colors" @click="router.push('/doctors')">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
            <Stethoscope class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Médicos con Firma Digital</p>
            <h3 class="text-2xl font-extrabold text-foreground mt-0.5">
              {{ doctorsReadyCount }} / {{ doctorStore.doctors.length }}
            </h3>
            <p class="text-xs text-mint-600 font-semibold">Gestionar firmas y sellos →</p>
          </div>
        </CardContent>
      </Card>

      <Card class="border-border rounded-2xl shadow-sm bg-card cursor-pointer hover:border-mint-500/40 transition-colors" @click="router.push('/patients')">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
            <ShieldCheck class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Empresas B2B Activas</p>
            <h3 class="text-2xl font-extrabold text-foreground mt-0.5">{{ companyStore.companies.length }}</h3>
            <p class="text-xs text-mint-600 font-semibold">Ver padrón de trabajadores →</p>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Navegación de Sub-pestañas -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
      <div class="flex flex-wrap items-center gap-2">
        <button
          class="px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all cursor-pointer"
          :class="activeTab === 'studies' ? 'bg-navy-900 text-white shadow-sm' : 'text-muted-foreground hover:bg-muted'"
          @click="activeTab = 'studies'"
        >
          <ClipboardList class="w-4 h-4" /> Estudios ({{ audiometryStore.studies.length }})
        </button>
        <button
          class="px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all cursor-pointer"
          :class="activeTab === 'devices' ? 'bg-navy-900 text-white shadow-sm' : 'text-muted-foreground hover:bg-muted'"
          @click="activeTab = 'devices'"
        >
          <Sliders class="w-4 h-4" /> Equipos Audiómetros
        </button>
        <button
          class="px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all cursor-pointer"
          :class="activeTab === 'settings' ? 'bg-navy-900 text-white shadow-sm' : 'text-muted-foreground hover:bg-muted'"
          @click="activeTab = 'settings'"
        >
          <Building class="w-4 h-4" /> Pie de Página Institucional
        </button>
      </div>
      <Button
        v-if="activeTab === 'devices' && canEditSettings"
        size="sm"
        class="bg-mint-500 hover:bg-mint-600 text-white rounded-xl font-bold gap-1.5 cursor-pointer"
        @click="openCreateDevice"
      >
        <Plus class="w-4 h-4" /> Registrar Audiómetro
      </Button>
    </div>

    <!-- TAB 0: Listado de Estudios -->
    <Card v-if="activeTab === 'studies'" class="border-border shadow-sm bg-card rounded-2xl overflow-hidden">
      <CardHeader class="p-5 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="relative w-full md:w-80">
          <Search class="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <Input v-model="studySearch" placeholder="Buscar por empleado, ficha o área..." class="pl-9 rounded-xl" />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select
            v-model="studyCompanyFilter"
            class="bg-muted dark:bg-card border border-border rounded-xl px-3 py-2 text-sm font-semibold text-foreground"
          >
            <option value="ALL">Todas las Empresas</option>
            <option v-for="comp in companyStore.companies" :key="comp.id" :value="comp.id">
              {{ comp.name }}
            </option>
          </select>
          <select
            v-model="studyDiagnosisFilter"
            class="bg-muted dark:bg-card border border-border rounded-xl px-3 py-2 text-sm font-semibold text-foreground"
          >
            <option value="ALL">Todos los Diagnósticos</option>
            <option value="NORMOACUSIA">Normoacusia Bilateral</option>
            <option value="LEVE">Hipoacusia Leve</option>
            <option value="MODERADA">Hipoacusia Moderada</option>
            <option value="SEVERA">Hipoacusia Severa / Profunda</option>
          </select>
        </div>
      </CardHeader>
      <CardContent class="p-0">
        <div v-if="audiometryStore.isLoading && audiometryStore.studies.length === 0" class="p-12 text-center text-sm text-muted-foreground">
          Cargando estudios audiométricos...
        </div>
        <div v-else-if="filteredStudies.length === 0" class="p-12 text-center text-muted-foreground space-y-3">
          <ClipboardList class="w-10 h-10 mx-auto text-mint-500/70" />
          <p class="font-semibold text-foreground">No hay estudios audiométricos registrados</p>
          <Button v-if="canCaptureStudies" class="bg-mint-500 hover:bg-mint-600 text-white rounded-xl font-bold cursor-pointer" @click="openNewStudy">
            <Plus class="w-4 h-4 mr-1.5" /> Iniciar Primera Audiometría
          </Button>
        </div>
        <template v-else>
          <!-- Vista de tarjetas táctiles para teléfonos (< md) -->
          <div class="md:hidden divide-y divide-border">
            <div v-for="study in filteredStudies" :key="`m-${study.id}`" class="p-4 space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="font-bold text-foreground text-sm truncate">
                    {{ study.patient.firstName }} {{ study.patient.lastName }}
                  </p>
                  <p class="text-xs text-muted-foreground truncate">
                    {{ study.company.name }} · {{ study.patient.employeeNumber ? `Ficha ${study.patient.employeeNumber}` : 'Sin ficha' }}
                  </p>
                </div>
                <span class="text-[11px] font-semibold text-muted-foreground shrink-0 bg-muted px-2 py-0.5 rounded-lg">
                  {{ formatDate(study.studyDate) }}
                </span>
              </div>

              <div class="grid grid-cols-1 gap-1.5 text-xs bg-muted/60 border border-border rounded-xl p-3">
                <div><span class="font-bold text-foreground">OD:</span> {{ study.diagnosisRight || 'Pendiente' }}</div>
                <div><span class="font-bold text-foreground">OI:</span> {{ study.diagnosisLeft || 'Pendiente' }}</div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  class="flex-1 min-w-[130px] bg-mint-500 hover:bg-mint-600 text-white rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
                  :disabled="downloadingPdfId === study.id"
                  @click="handleDownloadPdf(study)"
                >
                  <FileDown class="w-4 h-4" />
                  {{ downloadingPdfId === study.id ? 'Abriendo PDF...' : 'Abrir PDF' }}
                </Button>

                <Button
                  v-if="study.informedConsent"
                  variant="outline"
                  size="sm"
                  class="rounded-xl text-xs font-bold border-mint-500/35 text-mint-700 dark:text-mint-300 gap-1 cursor-pointer"
                  :disabled="downloadingConsentId === study.informedConsent.id"
                  @click="handleDownloadConsentPdf(study)"
                >
                  <CheckCircle2 class="w-3.5 h-3.5" />
                  {{ downloadingConsentId === study.informedConsent.id ? '...' : 'Consent.' }}
                </Button>
                <Button
                  v-else-if="canCaptureStudies"
                  variant="outline"
                  size="sm"
                  class="rounded-xl text-xs font-bold border-amber-500/40 text-amber-700 dark:text-amber-300 gap-1 cursor-pointer"
                  @click="openConsentModal(study)"
                >
                  <PenTool class="w-3.5 h-3.5" /> Firmar
                </Button>

                <Button
                  v-if="canCaptureStudies"
                  variant="outline"
                  size="sm"
                  class="rounded-xl text-mint-600 dark:text-mint-300 border-border p-2 cursor-pointer"
                  title="Editar estudio"
                  @click="openEditStudy(study)"
                >
                  <Pencil class="w-4 h-4" />
                </Button>
                <Button
                  v-if="canEditSettings"
                  variant="outline"
                  size="sm"
                  class="rounded-xl text-rose-500 border-border p-2 cursor-pointer"
                  title="Eliminar estudio"
                  @click="handleDeleteStudy(study)"
                >
                  <Trash2 class="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

          <!-- Tabla completa para escritorio (>= md) -->
          <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left text-sm text-muted-foreground">
            <thead class="bg-muted text-xs uppercase tracking-wider border-b border-border">
              <tr>
                <th class="py-3.5 px-5 font-bold">Trabajador</th>
                <th class="py-3.5 px-5 font-bold">Empresa & Área</th>
                <th class="py-3.5 px-5 font-bold">Otoscopía</th>
                <th class="py-3.5 px-5 font-bold">Diagnóstico (OD / OI)</th>
                <th class="py-3.5 px-5 font-bold">Consentimiento</th>
                <th class="py-3.5 px-5 font-bold">Fecha</th>
                <th class="py-3.5 px-5 font-bold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border font-medium">
              <tr v-for="study in filteredStudies" :key="study.id" class="hover:bg-muted/50 transition-colors">
                <td class="py-3.5 px-5">
                  <div class="font-bold text-foreground">{{ study.patient.firstName }} {{ study.patient.lastName }}</div>
                  <div class="text-xs font-mono text-muted-foreground">
                    {{ study.patient.employeeNumber ? `Ficha ${study.patient.employeeNumber}` : 'Sin ficha' }}
                  </div>
                </td>
                <td class="py-3.5 px-5 text-xs">
                  <div class="font-semibold text-foreground">{{ study.company.name }}</div>
                  <div class="text-muted-foreground">{{ study.patient.workArea || 'Sin área' }}</div>
                </td>
                <td class="py-3.5 px-5 text-xs">
                  <div><span class="font-bold">OD:</span> {{ study.otoscopyRight }}</div>
                  <div><span class="font-bold">OI:</span> {{ study.otoscopyLeft }}</div>
                </td>
                <td class="py-3.5 px-5 text-xs space-y-0.5">
                  <div><span class="font-bold text-foreground">OD:</span> {{ study.diagnosisRight || 'Pendiente' }}</div>
                  <div><span class="font-bold text-foreground">OI:</span> {{ study.diagnosisLeft || 'Pendiente' }}</div>
                </td>
                <td class="py-3.5 px-5 text-xs whitespace-nowrap">
                  <div v-if="study.informedConsent" class="flex items-center gap-1.5">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-mint-500/15 text-mint-700 dark:text-mint-300 border border-mint-500/30 font-bold">
                      <CheckCircle2 class="w-3 h-3" /> Firmado
                    </span>
                    <button
                      type="button"
                      class="text-mint-600 hover:underline font-bold cursor-pointer"
                      :disabled="downloadingConsentId === study.informedConsent.id"
                      @click="handleDownloadConsentPdf(study)"
                    >
                      PDF
                    </button>
                  </div>
                  <button
                    v-else-if="canCaptureStudies"
                    type="button"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold cursor-pointer transition-colors"
                    @click="openConsentModal(study)"
                  >
                    <PenTool class="w-3 h-3" /> Firmar
                  </button>
                  <span v-else class="text-muted-foreground italic">Pendiente</span>
                </td>
                <td class="py-3.5 px-5 text-xs whitespace-nowrap">{{ formatDate(study.studyDate) }}</td>
                <td class="py-3.5 px-5 text-right whitespace-nowrap">
                  <div class="flex items-center justify-end gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      class="rounded-xl text-xs font-bold text-navy-900 dark:text-mint-300 border-border hover:bg-muted gap-1 cursor-pointer"
                      :disabled="downloadingPdfId === study.id"
                      title="Descargar Reporte PDF Oficial"
                      @click="handleDownloadPdf(study)"
                    >
                      <FileDown class="w-3.5 h-3.5 text-mint-600" />
                      {{ downloadingPdfId === study.id ? '...' : 'PDF' }}
                    </Button>
                    <Button
                      v-if="canCaptureStudies"
                      variant="ghost"
                      size="sm"
                      class="text-mint-600 hover:bg-mint-500/10 rounded-xl p-2 cursor-pointer"
                      title="Editar estudio"
                      @click="openEditStudy(study)"
                    >
                      <Pencil class="w-4 h-4" />
                    </Button>
                    <Button
                      v-if="canEditSettings"
                      variant="ghost"
                      size="sm"
                      class="text-rose-500 hover:bg-rose-500/10 rounded-xl p-2 cursor-pointer"
                      title="Eliminar estudio"
                      @click="handleDeleteStudy(study)"
                    >
                      <Trash2 class="w-4 h-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          </div>
        </template>
      </CardContent>
    </Card>

    <!-- TAB 1: Catálogo de Audiómetros -->
    <Card v-if="activeTab === 'devices'" class="border-border shadow-sm bg-card rounded-2xl overflow-hidden">
      <CardHeader class="p-6 border-b border-border flex flex-row items-center justify-between">
        <div>
          <CardTitle class="text-lg font-bold text-foreground">Audiómetros y Calibración Anual</CardTitle>
          <CardDescription class="text-xs text-muted-foreground mt-0.5">
            El equipo predeterminado se precargará automáticamente en cada examen audiométrico y en el PDF oficial.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent class="p-0">
        <div v-if="catalogStore.isLoadingDevices" class="p-12 text-center text-muted-foreground text-sm">
          Cargando equipos registrados...
        </div>

        <div v-else-if="catalogStore.devices.length === 0" class="p-12 text-center text-muted-foreground space-y-3">
          <Sliders class="w-10 h-10 mx-auto text-mint-500/70" />
          <p class="font-semibold text-foreground">Aún no hay audiómetros registrados</p>
          <p class="text-xs max-w-md mx-auto">
            Registra el modelo del equipo (ej. Grason-Stadler GSI-18) y su fecha de calibración certificada anual.
          </p>
          <Button v-if="canEditSettings" class="bg-mint-500 hover:bg-mint-600 text-white rounded-xl font-bold cursor-pointer" @click="openCreateDevice">
            <Plus class="w-4 h-4 mr-1.5" /> Registrar Primer Audiómetro
          </Button>
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-sm text-muted-foreground">
            <thead class="bg-muted text-xs uppercase tracking-wider border-b border-border">
              <tr>
                <th class="py-3.5 px-6 font-bold">Equipo / Marca</th>
                <th class="py-3.5 px-6 font-bold">Serie / Certificado</th>
                <th class="py-3.5 px-6 font-bold">Fecha Calibración</th>
                <th class="py-3.5 px-6 font-bold">Vigencia Anual</th>
                <th class="py-3.5 px-6 font-bold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border font-medium">
              <tr v-for="device in catalogStore.devices" :key="device.id" class="hover:bg-muted/50 transition-colors">
                <td class="py-4 px-6">
                  <div class="flex items-center gap-2">
                    <span class="font-bold text-foreground">{{ device.brand }} {{ device.model }}</span>
                    <span
                      v-if="device.isDefault"
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-mint-500/15 text-mint-700 dark:text-mint-300 border border-mint-500/30"
                    >
                      <Star class="w-3 h-3 fill-current" /> Predeterminado
                    </span>
                  </div>
                </td>
                <td class="py-4 px-6 text-xs font-mono">
                  <div>{{ device.serialNumber || 'Sin serie' }}</div>
                  <div v-if="device.calibrationCert" class="text-muted-foreground">Cert: {{ device.calibrationCert }}</div>
                </td>
                <td class="py-4 px-6 text-xs text-foreground">
                  <span class="inline-flex items-center gap-1.5">
                    <Calendar class="w-3.5 h-3.5 text-slate-400" />
                    {{ formatDate(device.calibrationDate) }}
                  </span>
                </td>
                <td class="py-4 px-6">
                  <span
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border"
                    :class="calibrationBadgeClass(device.calibrationStatus)"
                  >
                    <AlertTriangle v-if="device.calibrationStatus !== 'VALID'" class="w-3.5 h-3.5" />
                    <CheckCircle2 v-else class="w-3.5 h-3.5" />
                    {{ calibrationLabel(device) }}
                  </span>
                </td>
                <td class="py-4 px-6 text-right">
                  <div v-if="canEditSettings" class="flex items-center justify-end gap-1">
                    <Button
                      v-if="!device.isDefault"
                      variant="ghost"
                      size="sm"
                      class="text-xs font-bold text-mint-600 hover:bg-mint-500/10 rounded-xl cursor-pointer"
                      @click="handleMarkDefault(device)"
                    >
                      Usar por defecto
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      class="text-mint-600 hover:bg-mint-500/10 rounded-xl p-2 cursor-pointer"
                      title="Editar"
                      @click="openEditDevice(device)"
                    >
                      <Pencil class="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      class="text-rose-500 hover:bg-rose-500/10 rounded-xl p-2 cursor-pointer"
                      title="Eliminar"
                      @click="handleDeleteDevice(device)"
                    >
                      <Trash2 class="w-4 h-4" />
                    </Button>
                  </div>
                  <span v-else class="text-xs text-muted-foreground italic">Solo lectura</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>

    <!-- TAB 2: Pie de Página Institucional -->
    <Card v-if="activeTab === 'settings'" class="border-border shadow-sm bg-card rounded-2xl">
      <CardHeader class="p-6 border-b border-border">
        <CardTitle class="text-lg font-bold text-foreground">Datos Institucionales para Reportes PDF</CardTitle>
        <CardDescription class="text-xs text-muted-foreground mt-0.5">
          Estos datos se imprimen automáticamente en el pie de página de cada estudio audiométrico y consentimiento.
        </CardDescription>
      </CardHeader>
      <CardContent class="p-6 space-y-5">
        <form class="space-y-4 max-w-2xl" @submit.prevent="handleSaveSettings">
          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Nombre del Servicio / Clínica</label>
            <Input v-model="serviceName" placeholder="Ej. Servicios de Salud Ocupacional" :disabled="!canEditSettings || isSavingSettings" />
          </div>

          <!-- Logotipo Institucional / Encabezado PDF -->
          <div class="space-y-1.5">
            <label class="block text-xs font-bold text-muted-foreground uppercase flex items-center gap-1.5">
              <ImageIcon class="w-3.5 h-3.5 text-mint-500" /> Logotipo Institucional (Encabezado PDF — PNG/JPG)
            </label>
            <div
              class="border-2 border-dashed border-border hover:border-mint-500/50 rounded-2xl p-4 text-center transition-colors bg-muted/40 flex flex-col items-center justify-center gap-2"
              :class="canEditSettings ? 'cursor-pointer' : 'opacity-70'"
              @click="canEditSettings && clinicLogoInputRef?.click()"
            >
              <input
                ref="clinicLogoInputRef"
                type="file"
                accept="image/png,image/jpeg"
                class="hidden"
                :disabled="!canEditSettings"
                @change="handleClinicLogoChange"
              />
              <template v-if="clinicLogoPreview || currentClinicLogoUrl">
                <img
                  :src="clinicLogoPreview || resolveLogoSrc(currentClinicLogoUrl)"
                  alt="Logotipo institucional"
                  class="max-h-16 object-contain bg-white rounded-xl p-1.5 border border-border"
                />
                <button
                  v-if="canEditSettings"
                  type="button"
                  class="text-rose-500 hover:underline text-xs font-bold cursor-pointer"
                  @click.stop="clearClinicLogo"
                >
                  Quitar logotipo
                </button>
              </template>
              <template v-else>
                <Upload class="w-5 h-5 text-mint-600" />
                <span class="text-xs text-muted-foreground font-medium">
                  Subir logotipo para el encabezado del PDF (PNG o JPG)
                </span>
              </template>
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Domicilio Institucional</label>
            <Input v-model="address" placeholder="Calle, número, colonia, ciudad y estado" :disabled="!canEditSettings || isSavingSettings" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Teléfono de Atención</label>
              <Input v-model="phone" placeholder="Ej. 55 1234 5678" :disabled="!canEditSettings || isSavingSettings" />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Correo de Contacto</label>
              <Input v-model="email" type="email" placeholder="contacto@clinica.com" :disabled="!canEditSettings || isSavingSettings" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">
              Texto Legal de Consentimiento Informado (Opcional)
            </label>
            <textarea
              v-model="consentTemplate"
              rows="4"
              placeholder="Si se deja vacío, se usará la plantilla estándar de consentimiento audiométrico NOM-011-STPS-2001..."
              :disabled="!canEditSettings || isSavingSettings"
              class="w-full bg-card border border-border rounded-xl p-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-mint-500"
            />
          </div>

          <!-- Vista previa del pie de PDF -->
          <div class="p-4 rounded-2xl bg-muted/60 border border-border space-y-1">
            <p class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">Vista previa en pie de página PDF</p>
            <p class="text-xs font-extrabold text-foreground uppercase">{{ serviceName || 'SERVICIOS DE SALUD OCUPACIONAL' }}</p>
            <p class="text-xs text-muted-foreground">Domicilio: {{ address || 'Sin domicilio configurado' }}</p>
            <p class="text-xs text-muted-foreground">
              Teléfono: {{ phone || '—' }} · Correo: {{ email || '—' }}
            </p>
          </div>

          <div v-if="canEditSettings" class="pt-2">
            <Button type="submit" class="bg-mint-500 hover:bg-mint-600 text-white font-bold rounded-xl gap-2 cursor-pointer" :disabled="isSavingSettings">
              <Save class="w-4 h-4" />
              {{ isSavingSettings ? 'Guardando...' : 'Guardar Configuración' }}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>

    <!-- Modal Audiómetro -->
    <div v-if="showDeviceModal" class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-card border border-border rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
        <h3 class="text-lg font-extrabold text-foreground">
          {{ editingDeviceId ? 'Editar Audiómetro' : 'Registrar Audiómetro' }}
        </h3>

        <div v-if="formError" class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-semibold">
          {{ formError }}
        </div>

        <form class="space-y-4" @submit.prevent="handleSaveDevice">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Marca</label>
              <Input v-model="deviceBrand" placeholder="Ej. Grason-Stadler" />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Modelo *</label>
              <Input v-model="deviceModel" placeholder="Ej. GSI-18" required />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Número de Serie</label>
              <Input v-model="deviceSerial" placeholder="Opcional" />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Fecha Calibración Certificada *</label>
              <Input v-model="deviceCalibrationDate" type="date" required />
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Folio / Certificado de Calibración</label>
            <Input v-model="deviceCalibrationCert" placeholder="Opcional" />
          </div>

          <label class="flex items-center gap-2.5 text-sm font-semibold text-foreground cursor-pointer">
            <input v-model="deviceIsDefault" type="checkbox" class="rounded border-border text-mint-500 focus:ring-mint-500" />
            Establecer como equipo predeterminado para nuevos estudios
          </label>

          <div class="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="outline" class="rounded-xl cursor-pointer" @click="showDeviceModal = false">Cancelar</Button>
            <Button type="submit" class="bg-mint-500 hover:bg-mint-600 text-white font-bold rounded-xl cursor-pointer" :disabled="isSavingDevice">
              {{ isSavingDevice ? 'Guardando...' : 'Guardar Equipo' }}
            </Button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Importación Excel -->
    <PatientImportModal
      :open="showImportModal"
      :companies="companyStore.companies"
      @close="showImportModal = false"
      @imported="(res) => showBanner(res.message)"
    />

    <!-- Modal Captura Estudio Audiométrico -->
    <AudiometryStudyForm
      :open="showStudyModal"
      :editing-study="editingStudy"
      :companies="companyStore.companies"
      :doctors="doctorStore.doctors"
      :devices="catalogStore.devices"
      @close="showStudyModal = false"
      @saved="handleStudySaved"
    />

    <!-- Modal Consentimiento Informado con Firma Digital -->
    <ConsentModal
      :open="showConsentModal"
      :study="consentStudy"
      :default-template="catalogStore.settings.consentTemplate"
      @close="showConsentModal = false"
      @signed="handleConsentSigned"
    />
  </div>
</template>
