<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import {
  Users,
  Search,
  Plus,
  Building2,
  UserCheck,
  ArrowLeft,
  Phone,
  Mail,
  FileText,
  ChevronRight,
  Filter,
  FileSpreadsheet,
  Briefcase,
  CheckCircle2,
  Camera,
  Trash2,
} from 'lucide-vue-next';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/card';
import Button from '../components/ui/Button.vue';
import Input from '../components/ui/Input.vue';
import PatientImportModal from '../components/patients/PatientImportModal.vue';
import { useCompanyStore } from '../stores/companies';
import { compressImageToJpeg, resolveUploadUrl } from '../lib/imageUpload';
import api from '../services/api';
import axios from 'axios';

export interface Patient {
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
  };
  createdAt: string;
}

const router = useRouter();
const companyStore = useCompanyStore();

const patients = ref<Patient[]>([]);
const isLoading = ref(false);
const loadError = ref('');
const successBanner = ref('');
const searchQuery = ref('');
const selectedCompanyId = ref<string>('ALL');

// Modal de Creación
const showModal = ref(false);
const showImportModal = ref(false);
const isSubmitting = ref(false);
const formError = ref('');
const formFirstName = ref('');
const formLastName = ref('');
const formEmployeeNumber = ref('');
const formGender = ref('');
const formDateOfBirth = ref('');
const formWorkArea = ref('');
const formJobTitle = ref('');
const formEmail = ref('');
const formPhone = ref('');
const formCompanyId = ref('');
const formPhotoFile = ref<File | null>(null);
const formPhotoPreview = ref<string | null>(null);
const formPhotoInputRef = ref<HTMLInputElement | null>(null);

const clearFormPhoto = () => {
  formPhotoFile.value = null;
  if (formPhotoPreview.value) URL.revokeObjectURL(formPhotoPreview.value);
  formPhotoPreview.value = null;
  if (formPhotoInputRef.value) formPhotoInputRef.value.value = '';
};

const handleFormPhotoChange = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  try {
    const compressed = await compressImageToJpeg(input.files[0]);
    if (formPhotoPreview.value) URL.revokeObjectURL(formPhotoPreview.value);
    formPhotoFile.value = compressed;
    formPhotoPreview.value = URL.createObjectURL(compressed);
  } catch {
    formError.value = 'No se pudo procesar la fotografía seleccionada.';
  }
};

const loadPatients = async () => {
  isLoading.value = true;
  loadError.value = '';
  try {
    const res = await api.get('/patients');
    if (res.data && Array.isArray(res.data)) {
      patients.value = res.data;
    }
  } catch (err) {
    loadError.value =
      axios.isAxiosError(err) && err.response?.data?.message
        ? String(err.response.data.message)
        : 'No se pudo cargar el padrón de pacientes.';
  } finally {
    isLoading.value = false;
  }
};

onMounted(async () => {
  await Promise.all([companyStore.fetchCompanies(), loadPatients()]);
  if (companyStore.companies.length > 0) {
    formCompanyId.value = companyStore.companies[0].id;
  }
});

const totalPatients = computed(() => patients.value.length);
const totalCompanies = computed(() => companyStore.companies.length);
const uniqueCompaniesWithPatients = computed(() => {
  const set = new Set(patients.value.map((p) => p.companyId));
  return set.size;
});
const uniqueWorkAreas = computed(() => {
  const set = new Set(patients.value.map((p) => p.workArea).filter(Boolean));
  return set.size;
});

const filteredPatients = computed(() => {
  return patients.value.filter((p) => {
    const fullName = `${p.firstName} ${p.lastName}`.toLowerCase();
    const query = searchQuery.value.toLowerCase().trim();
    const matchesSearch =
      !query ||
      fullName.includes(query) ||
      (p.employeeNumber && p.employeeNumber.toLowerCase().includes(query)) ||
      (p.workArea && p.workArea.toLowerCase().includes(query)) ||
      (p.jobTitle && p.jobTitle.toLowerCase().includes(query)) ||
      (p.email && p.email.toLowerCase().includes(query));

    const matchesCompany =
      selectedCompanyId.value === 'ALL' || p.companyId === selectedCompanyId.value;

    return matchesSearch && matchesCompany;
  });
});

const computeAge = (dob?: string | null): string => {
  if (!dob) return '—';
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return '—';
  const today = new Date();
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const m = today.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < birth.getUTCDate())) {
    age--;
  }
  return age >= 0 ? `${age} años` : '—';
};

const openCreateModal = () => {
  formFirstName.value = '';
  formLastName.value = '';
  formEmployeeNumber.value = '';
  formGender.value = '';
  formDateOfBirth.value = '';
  formWorkArea.value = '';
  formJobTitle.value = '';
  formEmail.value = '';
  formPhone.value = '';
  formCompanyId.value =
    selectedCompanyId.value !== 'ALL'
      ? selectedCompanyId.value
      : companyStore.companies[0]?.id || '';
  clearFormPhoto();
  formError.value = '';
  showModal.value = true;
};

const handleSavePatient = async () => {
  if (!formFirstName.value.trim() || !formLastName.value.trim() || !formCompanyId.value) {
    formError.value = 'Nombre, apellido y empresa asignada son campos obligatorios.';
    return;
  }

  isSubmitting.value = true;
  formError.value = '';

  try {
    const formData = new FormData();
    formData.append('firstName', formFirstName.value.trim());
    formData.append('lastName', formLastName.value.trim());
    formData.append('companyId', formCompanyId.value);
    if (formEmployeeNumber.value.trim()) formData.append('employeeNumber', formEmployeeNumber.value.trim());
    if (formGender.value) formData.append('gender', formGender.value);
    if (formDateOfBirth.value) formData.append('dateOfBirth', formDateOfBirth.value);
    if (formWorkArea.value.trim()) formData.append('workArea', formWorkArea.value.trim());
    if (formJobTitle.value.trim()) formData.append('jobTitle', formJobTitle.value.trim());
    if (formEmail.value.trim()) formData.append('email', formEmail.value.trim());
    if (formPhone.value.trim()) formData.append('phone', formPhone.value.trim());
    if (formPhotoFile.value) formData.append('photoFile', formPhotoFile.value);

    const res = await api.post('/patients', formData);
    if (res.data) {
      patients.value.unshift(res.data);
    }
    clearFormPhoto();
    showModal.value = false;
    successBanner.value = 'Paciente registrado exitosamente.';
    setTimeout(() => (successBanner.value = ''), 5000);
  } catch (err) {
    formError.value =
      axios.isAxiosError(err) && err.response?.data?.message
        ? String(err.response.data.message)
        : 'Error al registrar el paciente.';
  } finally {
    isSubmitting.value = false;
  }
};

const handleImported = async (result: { message: string }) => {
  successBanner.value = result.message;
  await loadPatients();
  setTimeout(() => (successBanner.value = ''), 7000);
};

const goToProfile = (patientId: string) => {
  router.push(`/patients/${patientId}`);
};
</script>

<template>
  <div class="space-y-6">
    <!-- Header de Sección -->
    <header class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-border">
      <div class="flex items-center gap-3">
        <Button variant="ghost" size="sm" class="rounded-xl p-2 text-slate-400 hover:text-foreground cursor-pointer" @click="router.push('/')">
          <ArrowLeft class="w-5 h-5" />
        </Button>
        <div class="w-12 h-12 rounded-2xl bg-mint-500/10 border border-mint-500/20 flex items-center justify-center text-mint-600 shadow-sm">
          <UserCheck class="w-6 h-6" />
        </div>
        <div>
          <h2 class="text-3xl font-extrabold tracking-tight text-foreground">Directorio de Pacientes</h2>
          <p class="text-sm font-medium text-muted-foreground mt-0.5">
            Padrón laboral y expediente de colaboradores de empresas B2B
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <Button
          variant="outline"
          class="rounded-xl flex items-center gap-2 font-bold border-mint-500/40 text-mint-700 dark:text-mint-300 hover:bg-mint-500/10 cursor-pointer"
          @click="showImportModal = true"
        >
          <FileSpreadsheet class="w-4 h-4" /> Importar Excel / CSV
        </Button>
        <Button class="bg-mint-500 hover:bg-mint-600 text-white rounded-xl flex items-center gap-2 shadow-sm font-bold cursor-pointer" @click="openCreateModal">
          <Plus class="w-4 h-4" /> Nuevo Paciente
        </Button>
      </div>
    </header>

    <div
      v-if="successBanner"
      class="p-4 bg-mint-500/10 border border-mint-500/30 text-mint-700 dark:text-mint-300 rounded-2xl flex items-center justify-between text-sm font-semibold"
    >
      <span class="flex items-center gap-2">
        <CheckCircle2 class="w-5 h-5 text-mint-600" />
        {{ successBanner }}
      </span>
      <button class="text-xs hover:underline cursor-pointer" @click="successBanner = ''">Descartar</button>
    </div>

    <!-- Métricas Rápidas -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <Card class="border-border rounded-2xl shadow-sm bg-card">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-mint-500/10 text-mint-600 flex items-center justify-center">
            <Users class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Pacientes Registrados</p>
            <h3 class="text-2xl font-extrabold text-foreground mt-0.5">{{ totalPatients }}</h3>
          </div>
        </CardContent>
      </Card>

      <Card class="border-border rounded-2xl shadow-sm bg-card">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
            <Building2 class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Empresas con Plantilla</p>
            <h3 class="text-2xl font-extrabold text-foreground mt-0.5">{{ uniqueCompaniesWithPatients }} / {{ totalCompanies }}</h3>
          </div>
        </CardContent>
      </Card>

      <Card class="border-border rounded-2xl shadow-sm bg-card">
        <CardContent class="p-5 flex items-center gap-4">
          <div class="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
            <Briefcase class="w-6 h-6" />
          </div>
          <div>
            <p class="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Áreas de Trabajo</p>
            <h3 class="text-2xl font-extrabold text-foreground mt-0.5">{{ uniqueWorkAreas }}</h3>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Filtros y Búsqueda -->
    <Card class="border-border shadow-sm bg-card rounded-2xl">
      <CardContent class="p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div class="relative w-full sm:w-96">
          <Search class="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
          <Input
            v-model="searchQuery"
            type="text"
            placeholder="Buscar por nombre, ficha, área o puesto..."
            class="pl-10 rounded-xl"
          />
        </div>

        <div class="flex items-center gap-3 w-full sm:w-auto">
          <Filter class="w-4 h-4 text-slate-400 hidden sm:block" />
          <select
            v-model="selectedCompanyId"
            class="w-full sm:w-auto bg-muted dark:bg-card border border-border text-foreground text-sm rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-mint-500 font-semibold cursor-pointer"
          >
            <option value="ALL">Todas las Empresas Clientes</option>
            <option v-for="comp in companyStore.companies" :key="comp.id" :value="comp.id">
              {{ comp.name }}
            </option>
          </select>
        </div>
      </CardContent>
    </Card>

    <!-- Tabla de Pacientes -->
    <Card class="border-border shadow-sm bg-card rounded-2xl overflow-hidden">
      <CardHeader class="p-6 border-b border-border">
        <CardTitle class="text-lg font-bold text-foreground">Plantilla Laboral Evaluada</CardTitle>
        <CardDescription class="text-xs text-muted-foreground mt-0.5">
          {{ filteredPatients.length }} trabajadores encontrados en el padrón
        </CardDescription>
      </CardHeader>
      <CardContent class="p-0">
        <div v-if="isLoading" class="p-12 text-center text-muted-foreground text-sm">
          <div class="inline-block animate-spin rounded-full h-7 w-7 border-b-2 border-mint-500 mb-2"></div>
          <p>Cargando padrón de trabajadores...</p>
        </div>

        <div v-else-if="loadError" class="p-12 text-center text-rose-500 text-sm font-semibold">
          {{ loadError }}
        </div>

        <div v-else-if="filteredPatients.length === 0" class="p-12 text-center text-muted-foreground text-sm space-y-3">
          <p>No se encontraron pacientes registrados con los filtros aplicados.</p>
          <Button
            variant="outline"
            class="rounded-xl border-mint-500/40 text-mint-700 dark:text-mint-300 font-bold cursor-pointer"
            @click="showImportModal = true"
          >
            <FileSpreadsheet class="w-4 h-4 mr-1.5" /> Importar padrón desde Excel
          </Button>
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-sm text-muted-foreground">
            <thead class="bg-muted text-muted-foreground uppercase text-xs tracking-wider border-b border-border">
              <tr>
                <th class="py-3.5 px-6 font-bold">Paciente (Trabajador)</th>
                <th class="py-3.5 px-6 font-bold">Ficha</th>
                <th class="py-3.5 px-6 font-bold">Empresa & Área</th>
                <th class="py-3.5 px-6 font-bold">Perfil / Contacto</th>
                <th class="py-3.5 px-6 font-bold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-black font-medium">
              <tr v-for="patient in filteredPatients" :key="patient.id" class="hover:bg-muted/60 transition-colors">
                <td class="py-4 px-6 flex items-center gap-3">
                  <img
                    v-if="patient.photoUrl"
                    :src="resolveUploadUrl(patient.photoUrl)"
                    :alt="`${patient.firstName} ${patient.lastName}`"
                    class="w-10 h-10 rounded-xl object-cover shadow-sm border border-border shrink-0 bg-muted"
                  />
                  <div
                    v-else
                    class="w-10 h-10 rounded-xl bg-mint-500/10 text-mint-600 font-bold flex items-center justify-center text-sm shadow-sm border border-mint-500/20 shrink-0"
                  >
                    {{ patient.firstName.charAt(0) }}{{ (patient.lastName || '').charAt(0) }}
                  </div>
                  <div>
                    <div class="font-bold text-foreground">{{ patient.firstName }} {{ patient.lastName }}</div>
                    <div class="text-xs text-slate-400">
                      {{ patient.gender === 'M' ? 'Masculino' : patient.gender === 'F' ? 'Femenino' : 'Sexo N/D' }}
                      · {{ computeAge(patient.dateOfBirth) }}
                    </div>
                  </div>
                </td>

                <td class="py-4 px-6 font-mono text-xs">
                  <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-muted border border-border text-foreground font-semibold">
                    <FileText class="w-3.5 h-3.5 text-mint-500" />
                    {{ patient.employeeNumber || 'Sin Ficha' }}
                  </span>
                </td>

                <td class="py-4 px-6 space-y-1">
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl text-xs font-semibold bg-blue-500/10 text-blue-600 border border-blue-500/20">
                    <Building2 class="w-3.5 h-3.5" />
                    {{ patient.company?.name || 'Sin empresa' }}
                  </span>
                  <div v-if="patient.workArea || patient.jobTitle" class="text-xs text-muted-foreground">
                    <span v-if="patient.workArea" class="font-semibold text-foreground">{{ patient.workArea }}</span>
                    <span v-if="patient.workArea && patient.jobTitle"> · </span>
                    <span v-if="patient.jobTitle">{{ patient.jobTitle }}</span>
                  </div>
                </td>

                <td class="py-4 px-6 text-foreground text-xs space-y-1">
                  <div v-if="patient.email" class="flex items-center gap-1.5">
                    <Mail class="w-3.5 h-3.5 text-slate-400" />
                    {{ patient.email }}
                  </div>
                  <div v-if="patient.phone" class="flex items-center gap-1.5">
                    <Phone class="w-3.5 h-3.5 text-slate-400" />
                    {{ patient.phone }}
                  </div>
                  <span v-if="!patient.email && !patient.phone" class="text-slate-400 italic">Sin contacto</span>
                </td>

                <td class="py-4 px-6 text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    class="rounded-xl border-border hover:bg-muted text-mint-600 hover:text-mint-700 font-bold gap-1 px-3 cursor-pointer"
                    @click="goToProfile(patient.id)"
                  >
                    Ver Perfil <ChevronRight class="w-4 h-4" />
                  </Button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>

    <!-- Modal de Creación de Paciente -->
    <div v-if="showModal" class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-card border border-border rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <h3 class="text-lg font-bold text-foreground">Dar de Alta Paciente</h3>
        <p class="text-xs text-muted-foreground">Ingresa los datos del colaborador y asígnalo a su empresa cliente.</p>

        <div v-if="formError" class="p-3 bg-rose-50 border border-rose-200 text-rose-600 rounded-xl text-xs font-semibold">
          {{ formError }}
        </div>

        <form @submit.prevent="handleSavePatient" class="space-y-4">
          <!-- Fotografía del Trabajador (Cámara móvil o archivo) -->
          <div class="flex items-center gap-4 p-3.5 rounded-2xl bg-muted/50 border border-border">
            <div class="w-16 h-16 rounded-2xl bg-card border border-border overflow-hidden flex items-center justify-center shrink-0">
              <img
                v-if="formPhotoPreview"
                :src="formPhotoPreview"
                alt="Vista previa"
                class="w-full h-full object-cover"
              />
              <Camera v-else class="w-6 h-6 text-muted-foreground" />
            </div>
            <div class="flex-1 min-w-0 space-y-1.5">
              <p class="text-xs font-bold text-foreground">Fotografía del Trabajador (para PDF)</p>
              <p class="text-[11px] text-muted-foreground">Toma una foto con tu teléfono o selecciona una imagen JPG/PNG.</p>
              <div class="flex flex-wrap items-center gap-2">
                <input
                  ref="formPhotoInputRef"
                  type="file"
                  accept="image/*"
                  capture="user"
                  class="hidden"
                  @change="handleFormPhotoChange"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="rounded-xl text-xs font-bold border-mint-500/40 text-mint-700 dark:text-mint-300 gap-1.5 cursor-pointer"
                  @click="formPhotoInputRef?.click()"
                >
                  <Camera class="w-3.5 h-3.5" /> {{ formPhotoPreview ? 'Cambiar Foto' : 'Tomar / Subir Foto' }}
                </Button>
                <Button
                  v-if="formPhotoPreview"
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="rounded-xl text-xs text-rose-500 hover:bg-rose-500/10 gap-1 cursor-pointer"
                  @click="clearFormPhoto"
                >
                  <Trash2 class="w-3.5 h-3.5" /> Quitar
                </Button>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Nombre(s) *</label>
              <Input v-model="formFirstName" placeholder="Ej. Juan Carlos" required />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Apellidos *</label>
              <Input v-model="formLastName" placeholder="Ej. Pérez López" required />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Nº Empleado / Ficha</label>
              <Input v-model="formEmployeeNumber" placeholder="Ej. 1024" />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Empresa B2B Asignada *</label>
              <select
                v-model="formCompanyId"
                class="w-full bg-muted dark:bg-card border border-border text-foreground text-sm rounded-xl px-3 py-2.5 focus:ring-2 focus:ring-mint-500 font-semibold"
                required
              >
                <option v-for="comp in companyStore.companies" :key="comp.id" :value="comp.id">
                  {{ comp.name }}
                </option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Sexo</label>
              <select
                v-model="formGender"
                class="w-full bg-muted dark:bg-card border border-border text-foreground text-sm rounded-xl px-3 py-2.5 focus:ring-2 focus:ring-mint-500 font-semibold"
              >
                <option value="">Sin especificar</option>
                <option value="M">Masculino</option>
                <option value="F">Femenino</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Fecha de Nacimiento</label>
              <Input v-model="formDateOfBirth" type="date" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Área de Trabajo</label>
              <Input v-model="formWorkArea" placeholder="Ej. Estampado / Soldadura" />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Puesto de Trabajo</label>
              <Input v-model="formJobTitle" placeholder="Ej. Operador de Producción" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Correo Electrónico</label>
              <Input v-model="formEmail" type="email" placeholder="colaborador@empresa.com" />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Teléfono</label>
              <Input v-model="formPhone" placeholder="Ej. 5551234567" />
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" type="button" class="rounded-xl cursor-pointer" @click="showModal = false">Cancelar</Button>
            <Button type="submit" class="bg-mint-500 hover:bg-mint-600 text-white font-bold rounded-xl cursor-pointer" :disabled="isSubmitting">
              Guardar Paciente
            </Button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal de Importación Masiva Excel/CSV -->
    <PatientImportModal
      :open="showImportModal"
      :companies="companyStore.companies"
      :default-company-id="selectedCompanyId !== 'ALL' ? selectedCompanyId : undefined"
      @close="showImportModal = false"
      @imported="handleImported"
    />
  </div>
</template>
