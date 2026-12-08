<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import {
  Stethoscope,
  Plus,
  Trash2,
  Pencil,
  ArrowLeft,
  AlertCircle,
  Phone,
  Mail,
  Building2,
  Award,
  GraduationCap,
  Upload,
  FileText,
  CheckCircle2,
  FileCheck,
  PenTool,
  Stamp,
} from 'lucide-vue-next';
import { useDoctorStore, type Doctor } from '../stores/doctors';
import api from '../services/api';
import { Card, CardContent } from '../components/ui/card';
import Button from '../components/ui/Button.vue';
import Input from '../components/ui/Input.vue';

const router = useRouter();
const doctorStore = useDoctorStore();

const showModal = ref(false);
const editingDoctorId = ref<string | null>(null);

const name = ref('');
const email = ref('');
const specialty = ref('');
const licenseId = ref('');
const ssaRegistry = ref('');
const university = ref('');
const phone = ref('');
const assignedCompanies = ref<{ id: string; name: string }[]>([]);
const formError = ref('');
const isSubmitting = ref(false);
const successMessage = ref('');

// Gestión de archivo testigo de cédula
const licenseFile = ref<File | null>(null);
const licenseFileName = ref('');
const currentLicenseFileUrl = ref<string | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const removeWitness = ref(false);

// Gestión de firma digital y sello digital (PNG/JPG)
const signatureFile = ref<File | null>(null);
const signaturePreviewUrl = ref<string | null>(null);
const currentSignatureUrl = ref<string | null>(null);
const hadInitialSignature = ref(false);
const signatureInputRef = ref<HTMLInputElement | null>(null);
const removeSignature = ref(false);

const stampFile = ref<File | null>(null);
const stampPreviewUrl = ref<string | null>(null);
const currentStampUrl = ref<string | null>(null);
const hadInitialStamp = ref(false);
const stampInputRef = ref<HTMLInputElement | null>(null);
const removeStamp = ref(false);

const clearSelectedFile = () => {
  licenseFile.value = null;
  licenseFileName.value = '';
  if (fileInputRef.value) fileInputRef.value.value = '';
};

const removeExistingWitness = () => {
  currentLicenseFileUrl.value = null;
  removeWitness.value = true;
};

const clearSelectedSignature = (markRemovedIfCleared = false) => {
  signatureFile.value = null;
  if (signaturePreviewUrl.value) URL.revokeObjectURL(signaturePreviewUrl.value);
  signaturePreviewUrl.value = null;
  if (signatureInputRef.value) signatureInputRef.value.value = '';
  if (markRemovedIfCleared && !currentSignatureUrl.value && hadInitialSignature.value) {
    removeSignature.value = true;
  }
};

const removeExistingSignature = () => {
  currentSignatureUrl.value = null;
  removeSignature.value = true;
};

const clearSelectedStamp = (markRemovedIfCleared = false) => {
  stampFile.value = null;
  if (stampPreviewUrl.value) URL.revokeObjectURL(stampPreviewUrl.value);
  stampPreviewUrl.value = null;
  if (stampInputRef.value) stampInputRef.value.value = '';
  if (markRemovedIfCleared && !currentStampUrl.value && hadInitialStamp.value) {
    removeStamp.value = true;
  }
};

const removeExistingStamp = () => {
  currentStampUrl.value = null;
  removeStamp.value = true;
};

onBeforeUnmount(() => {
  if (signaturePreviewUrl.value) URL.revokeObjectURL(signaturePreviewUrl.value);
  if (stampPreviewUrl.value) URL.revokeObjectURL(stampPreviewUrl.value);
});

onMounted(() => {
  doctorStore.fetchDoctors();
});

const openCreateModal = () => {
  editingDoctorId.value = null;
  name.value = '';
  email.value = '';
  specialty.value = 'Medicina General';
  licenseId.value = '';
  ssaRegistry.value = '';
  university.value = '';
  phone.value = '';
  assignedCompanies.value = [];
  clearSelectedFile();
  currentLicenseFileUrl.value = null;
  removeWitness.value = false;
  clearSelectedSignature();
  currentSignatureUrl.value = null;
  hadInitialSignature.value = false;
  removeSignature.value = false;
  clearSelectedStamp();
  currentStampUrl.value = null;
  hadInitialStamp.value = false;
  removeStamp.value = false;
  formError.value = '';
  showModal.value = true;
};

const openEditModal = (doctor: Doctor) => {
  editingDoctorId.value = doctor.id;
  name.value = doctor.user.name;
  email.value = doctor.user.email;
  specialty.value = doctor.specialty || 'Medicina General';
  licenseId.value = doctor.licenseId || '';
  ssaRegistry.value = doctor.ssaRegistry || '';
  university.value = doctor.university || '';
  phone.value = doctor.phone || '';
  if (doctor.companies && doctor.companies.length > 0) {
    assignedCompanies.value = doctor.companies;
  } else if (doctor.company) {
    assignedCompanies.value = [doctor.company];
  } else {
    assignedCompanies.value = [];
  }
  clearSelectedFile();
  currentLicenseFileUrl.value = doctor.licenseFileUrl || null;
  removeWitness.value = false;
  clearSelectedSignature();
  currentSignatureUrl.value = doctor.signatureUrl || null;
  hadInitialSignature.value = Boolean(doctor.signatureUrl);
  removeSignature.value = false;
  clearSelectedStamp();
  currentStampUrl.value = doctor.stampUrl || null;
  hadInitialStamp.value = Boolean(doctor.stampUrl);
  removeStamp.value = false;
  formError.value = '';
  showModal.value = true;
};

const closeModal = () => {
  showModal.value = false;
  editingDoctorId.value = null;
  clearSelectedFile();
  currentLicenseFileUrl.value = null;
  removeWitness.value = false;
  clearSelectedSignature();
  currentSignatureUrl.value = null;
  removeSignature.value = false;
  clearSelectedStamp();
  currentStampUrl.value = null;
  removeStamp.value = false;
};

// Optimización y compresión ligera de imágenes en canvas antes de subir
const compressImage = (file: File): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDim = 1600;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No se pudo inicializar canvas'));
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Fallo en compresión de imagen'));
          },
          'image/jpeg',
          0.8
        );
      };
      img.onerror = reject;
    };
    reader.onerror = reject;
  });
};

const handleFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) {
    licenseFile.value = null;
    licenseFileName.value = '';
    return;
  }

  const file = input.files[0];
  const validTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

  if (!validTypes.includes(file.type)) {
    formError.value = 'Formato no válido. Únicamente se admiten documentos PDF o imágenes (JPEG, PNG, WEBP).';
    input.value = '';
    return;
  }

  if (file.size > 3 * 1024 * 1024) {
    formError.value = 'El archivo supera el tamaño máximo permitido de 3 MB.';
    input.value = '';
    return;
  }

  removeWitness.value = false;

  // Si es imagen mayor a 400KB, comprimirla en el navegador para ahorrar ancho de banda y almacenamiento
  if (file.type.startsWith('image/') && file.size > 400 * 1024) {
    try {
      const compressedBlob = await compressImage(file);
      licenseFile.value = new File([compressedBlob], file.name, { type: 'image/jpeg' });
      licenseFileName.value = `${file.name} (optimizado)`;
    } catch {
      licenseFile.value = file;
      licenseFileName.value = file.name;
    }
  } else {
    licenseFile.value = file;
    licenseFileName.value = file.name;
  }
  formError.value = '';
};

const handleAssetImageChange = (event: Event, kind: 'signature' | 'stamp') => {
  const input = event.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;

  const file = input.files[0];
  const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    formError.value = 'La firma y el sello deben ser imágenes PNG, JPG o WEBP.';
    input.value = '';
    return;
  }
  if (file.size > 3 * 1024 * 1024) {
    formError.value = 'La imagen supera el máximo permitido de 3 MB.';
    input.value = '';
    return;
  }

  const previewUrl = URL.createObjectURL(file);
  if (kind === 'signature') {
    if (signaturePreviewUrl.value) URL.revokeObjectURL(signaturePreviewUrl.value);
    signatureFile.value = file;
    signaturePreviewUrl.value = previewUrl;
    removeSignature.value = false;
  } else {
    if (stampPreviewUrl.value) URL.revokeObjectURL(stampPreviewUrl.value);
    stampFile.value = file;
    stampPreviewUrl.value = previewUrl;
    removeStamp.value = false;
  }
  formError.value = '';
};

const handleSaveDoctor = async () => {
  const trimmedName = name.value.trim();
  const trimmedEmail = email.value.trim().toLowerCase();
  const trimmedSpecialty = specialty.value.trim();
  const trimmedLicenseId = licenseId.value.trim().replace(/\D/g, '');
  const trimmedUniversity = university.value.trim();
  const trimmedPhone = phone.value.trim().replace(/\D/g, '');

  if (!trimmedName) {
    formError.value = 'El nombre completo del doctor es obligatorio.';
    return;
  }

  if (!trimmedEmail) {
    formError.value = 'El correo electrónico es obligatorio.';
    return;
  }

  if (licenseId.value.trim() && (trimmedLicenseId.length < 7 || trimmedLicenseId.length > 8)) {
    formError.value = 'La cédula profesional debe tener entre 7 y 8 dígitos.';
    return;
  }

  if (phone.value.trim() && trimmedPhone.length !== 10) {
    formError.value = 'El teléfono o celular debe contener exactamente 10 dígitos.';
    return;
  }

  isSubmitting.value = true;
  formError.value = '';

  try {
    const formData = new FormData();
    formData.append('name', trimmedName);
    formData.append('email', trimmedEmail);
    formData.append('specialty', trimmedSpecialty || 'Medicina General');
    if (trimmedLicenseId) formData.append('licenseId', trimmedLicenseId);
    if (ssaRegistry.value.trim()) formData.append('ssaRegistry', ssaRegistry.value.trim());
    else if (editingDoctorId.value) formData.append('ssaRegistry', '');
    if (trimmedUniversity) formData.append('university', trimmedUniversity);
    if (trimmedPhone) formData.append('phone', trimmedPhone);
    if (licenseFile.value) {
      formData.append('licenseFile', licenseFile.value);
    } else if (removeWitness.value) {
      formData.append('removeLicenseFile', 'true');
    }
    if (signatureFile.value) {
      formData.append('signatureFile', signatureFile.value);
    } else if (removeSignature.value) {
      formData.append('removeSignatureFile', 'true');
    }
    if (stampFile.value) {
      formData.append('stampFile', stampFile.value);
    } else if (removeStamp.value) {
      formData.append('removeStampFile', 'true');
    }

    if (editingDoctorId.value) {
      await doctorStore.updateDoctor(editingDoctorId.value, formData);
      successMessage.value = 'Información del médico actualizada exitosamente.';
    } else {
      await doctorStore.createDoctor(formData);
      successMessage.value = 'Médico dado de alta exitosamente. Se ha despachado el correo de activación.';
    }
    closeModal();
    setTimeout(() => {
      successMessage.value = '';
    }, 6000);
  } catch (err) {
    if (err instanceof Error) {
      formError.value = err.message;
    } else {
      formError.value = 'Error al procesar la información del doctor.';
    }
  } finally {
    isSubmitting.value = false;
  }
};

const handleDelete = async (id: string, doctorName: string) => {
  if (confirm(`¿Estás seguro de que deseas eliminar al doctor "${doctorName}" de la plantilla?`)) {
    try {
      await doctorStore.deleteDoctor(id);
      successMessage.value = `Médico "${doctorName}" eliminado exitosamente.`;
      setTimeout(() => {
        successMessage.value = '';
      }, 4000);
    } catch {
      alert('Error al eliminar al doctor');
    }
  }
};

const getFileUrl = (url: string | null | undefined) => {
  if (!url) return '#';
  if (url.startsWith('http')) return url;
  const normalized = url.startsWith('/') ? url : `/${url}`;
  const apiBase = api.defaults.baseURL || '';
  if (apiBase.startsWith('http')) {
    return `${apiBase.replace(/\/api\/?$/, '')}${normalized}`;
  }
  return normalized;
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
        <div class="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 shadow-sm">
          <Stethoscope class="w-6 h-6" />
        </div>
        <div>
          <h2 class="text-3xl font-extrabold tracking-tight text-foreground">Plantilla de Doctores In-House</h2>
          <p class="text-sm font-medium text-muted-foreground mt-0.5">
            Gestión de médicos, testigos de cédula y asignación a clientes corporativos B2B
          </p>
        </div>
      </div>

      <Button class="bg-mint-500 hover:bg-mint-600 text-white rounded-xl flex items-center gap-2 shadow-sm font-bold cursor-pointer" @click="openCreateModal">
        <Plus class="w-4 h-4" /> Nuevo Doctor
      </Button>
    </header>

      <!-- Banner de Notificación de Éxito -->
      <div
        v-if="successMessage"
        class="p-4 bg-mint-500/10 border border-mint-500/30 text-mint-700 dark:text-mint-300 rounded-2xl flex items-center justify-between text-sm font-semibold shadow-sm"
      >
        <div class="flex items-center gap-2">
          <CheckCircle2 class="w-5 h-5 text-mint-600 dark:text-mint-400" />
          <span>{{ successMessage }}</span>
        </div>
        <button class="text-xs hover:underline cursor-pointer" @click="successMessage = ''">Descartar</button>
      </div>

      <!-- Main Content Card -->
      <Card class="bg-card border border-border shadow-sm rounded-2xl overflow-hidden">
        <CardContent class="p-0">
          <!-- Loading State -->
          <div v-if="doctorStore.isLoading && doctorStore.doctors.length === 0" class="p-12 text-center text-muted-foreground">
            <div class="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-mint-500 mb-3"></div>
            <p>Cargando plantilla de doctores...</p>
          </div>

          <!-- Empty State -->
          <div v-else-if="doctorStore.doctors.length === 0" class="p-12 text-center text-muted-foreground space-y-3">
            <div class="w-16 h-16 rounded-2xl bg-muted/80 flex items-center justify-center mx-auto text-mint-500">
              <Stethoscope class="w-8 h-8" />
            </div>
            <h3 class="text-lg font-semibold text-foreground">No hay doctores registrados aún</h3>
            <p class="text-sm max-w-sm mx-auto">Comienza agregando el primer médico a la plantilla para asignarlo a consultorios corporativos.</p>
            <Button variant="default" class="mt-2 bg-mint-500 hover:bg-mint-600 text-white rounded-xl cursor-pointer" @click="openCreateModal">
              <Plus class="w-4 h-4 mr-1.5" />
              Agregar Doctor
            </Button>
          </div>

          <!-- Table -->
          <div v-else class="w-full">
            <table class="w-full text-left text-sm text-muted-foreground">
              <thead class="bg-muted text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border">
                <tr>
                  <th class="px-4 py-3.5 font-bold">Médico / Contacto</th>
                  <th class="px-4 py-3.5 font-bold">Especialidad & Universidad</th>
                  <th class="px-4 py-3.5 font-bold">Cédula & Testigo</th>
                  <th class="px-4 py-3.5 font-bold">Empresa B2B</th>
                  <th class="px-4 py-3.5 font-bold">Fecha Registro</th>
                  <th class="px-4 py-3.5 font-bold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-black font-medium">
                <tr v-for="doctor in doctorStore.doctors" :key="doctor.id" class="hover:bg-muted/60 transition-colors">
                  <td class="px-4 py-3.5">
                    <div class="flex items-center gap-3">
                      <div class="w-9 h-9 rounded-xl bg-mint-100 dark:bg-mint-950 text-mint-600 flex items-center justify-center font-bold text-sm shrink-0">
                        {{ doctor.user.name.charAt(0).toUpperCase() }}
                      </div>
                      <div class="min-w-0">
                        <p class="font-bold text-foreground truncate">{{ doctor.user.name }}</p>
                        <p class="text-xs text-muted-foreground flex items-center gap-1 truncate">
                          <Mail class="w-3 h-3 text-slate-400 shrink-0" />
                          {{ doctor.user.email }}
                        </p>
                        <p v-if="doctor.phone" class="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Phone class="w-3 h-3 text-slate-400 shrink-0" />
                          {{ doctor.phone }}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td class="px-4 py-3.5 space-y-1">
                    <span class="inline-flex items-center gap-1 bg-mint-500/10 text-mint-600 px-2.5 py-0.5 rounded-lg text-xs font-semibold border border-mint-500/20">
                      {{ doctor.specialty }}
                    </span>
                    <div v-if="doctor.university" class="text-xs text-muted-foreground flex items-center gap-1 font-medium">
                      <GraduationCap class="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{{ doctor.university }}</span>
                    </div>
                  </td>
                  <td class="px-4 py-3.5 space-y-1">
                    <div v-if="doctor.licenseId" class="text-xs font-mono font-semibold text-foreground flex items-center gap-1">
                      <Award class="w-3.5 h-3.5 text-slate-400" />
                      {{ doctor.licenseId }}
                    </div>
                    <div v-if="doctor.ssaRegistry" class="text-[11px] font-mono text-muted-foreground">
                      SSA: {{ doctor.ssaRegistry }}
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <a
                        v-if="doctor.licenseFileUrl"
                        :href="getFileUrl(doctor.licenseFileUrl)"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-1 px-2 py-0.5 bg-mint-500/10 hover:bg-mint-500/20 text-mint-700 dark:text-mint-300 border border-mint-500/30 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                        title="Ver o descargar comprobante"
                      >
                        <FileCheck class="w-3 h-3 text-mint-600" />
                        Cédula
                      </a>
                      <a
                        v-if="doctor.signatureUrl"
                        :href="getFileUrl(doctor.signatureUrl)"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                        title="Ver firma digital"
                      >
                        <PenTool class="w-3 h-3" />
                        Firma
                      </a>
                      <a
                        v-if="doctor.stampUrl"
                        :href="getFileUrl(doctor.stampUrl)"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                        title="Ver sello digital"
                      >
                        <Stamp class="w-3 h-3" />
                        Sello
                      </a>
                    </div>
                    <span v-if="!doctor.licenseId && !doctor.ssaRegistry && !doctor.licenseFileUrl && !doctor.signatureUrl && !doctor.stampUrl" class="text-xs text-muted-foreground italic">Sin credenciales</span>
                  </td>
                  <td class="px-4 py-3.5">
                    <div v-if="(doctor.companies && doctor.companies.length > 0) || doctor.company" class="flex flex-wrap gap-1.5 max-w-xs">
                      <div
                        v-for="comp in (doctor.companies && doctor.companies.length > 0 ? doctor.companies : [doctor.company!])"
                        :key="comp.id"
                        class="inline-flex items-center gap-1.5 text-xs text-foreground bg-muted/80 px-2.5 py-1 rounded-xl border border-border"
                      >
                        <Building2 class="w-3.5 h-3.5 text-mint-500 shrink-0" />
                        <span class="font-medium">{{ comp.name }}</span>
                      </div>
                    </div>
                    <span v-else class="text-xs text-slate-400 italic flex items-center gap-1">
                      <Building2 class="w-3.5 h-3.5 text-slate-300" />
                      Sin asignar
                    </span>
                  </td>
                  <td class="px-4 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                    {{ new Date(doctor.createdAt).toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric' }) }}
                  </td>
                  <td class="px-4 py-3.5 text-right whitespace-nowrap">
                    <div class="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        class="text-mint-600 hover:text-mint-700 hover:bg-mint-500/10 rounded-xl p-2 h-8 w-8 inline-flex items-center justify-center cursor-pointer transition-colors"
                        title="Editar Doctor"
                        @click="openEditModal(doctor)"
                      >
                        <Pencil class="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        class="text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 rounded-xl p-2 h-8 w-8 inline-flex items-center justify-center cursor-pointer transition-colors"
                        title="Eliminar Doctor"
                        @click="handleDelete(doctor.id, doctor.user.name)"
                      >
                        <Trash2 class="w-4 h-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

    <!-- Modal Form (Nuevo / Editar Doctor) -->
    <div v-if="showModal" class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-card border border-border rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-border pb-3">
          <h2 class="text-xl font-bold text-foreground flex items-center gap-2">
            <Stethoscope class="w-5 h-5 text-mint-500" />
            {{ editingDoctorId ? 'Editar Información Médica' : 'Registrar Nuevo Médico' }}
          </h2>
          <button class="text-slate-400 hover:text-foreground text-lg font-bold cursor-pointer" @click="closeModal">&times;</button>
        </div>

        <form class="space-y-4" @submit.prevent="handleSaveDoctor">
          <div v-if="formError" class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-semibold flex items-center gap-2">
            <AlertCircle class="w-4 h-4 text-rose-500 shrink-0" />
            <span>{{ formError }}</span>
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">
              Nombre Completo <span class="text-mint-500">*</span>
            </label>
            <Input v-model="name" placeholder="Ej. Dr. Carlos Mendoza" :disabled="isSubmitting" required />
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">
              Correo Electrónico <span class="text-mint-500">*</span>
            </label>
            <Input v-model="email" type="email" placeholder="carlos.mendoza@medical.com" :disabled="isSubmitting" required />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Cédula Profesional</label>
              <Input v-model="licenseId" placeholder="Ej. 12345678" maxlength="8" :disabled="isSubmitting" />
            </div>
            <div>
              <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Registro SSA</label>
              <Input v-model="ssaRegistry" placeholder="Ej. SSA-12345" :disabled="isSubmitting" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Especialidad Médica</label>
            <Input v-model="specialty" placeholder="Ej. Medicina del Trabajo" :disabled="isSubmitting" />
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Universidad de Egreso</label>
            <Input v-model="university" placeholder="Ej. UNAM Facultad de Medicina" :disabled="isSubmitting" />
          </div>

          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">Teléfono de Contacto (10 dígitos)</label>
            <Input v-model="phone" placeholder="Ej. 5551234567" maxlength="10" :disabled="isSubmitting" />
          </div>

          <!-- Asignación de Empresas (Solo Lectura, gestionada por Contratos B2B) -->
          <div v-if="editingDoctorId && assignedCompanies.length > 0" class="p-3.5 rounded-xl bg-muted/60 border border-border space-y-2">
            <div class="flex items-center justify-between">
              <span class="block text-[11px] font-bold text-muted-foreground uppercase">Empresas Asignadas (Vía Contratos)</span>
              <span class="text-xs text-mint-600 bg-mint-500/10 font-medium px-2 py-0.5 rounded-lg border border-mint-500/20">
                {{ assignedCompanies.length }} {{ assignedCompanies.length === 1 ? 'Contrato Activo' : 'Contratos Activos' }}
              </span>
            </div>
            <div class="flex flex-wrap gap-2 pt-1">
              <div
                v-for="comp in assignedCompanies"
                :key="comp.id"
                class="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-xl bg-background border border-border shadow-xs"
              >
                <Building2 class="w-3.5 h-3.5 text-mint-600" />
                <span>{{ comp.name }}</span>
              </div>
            </div>
          </div>

          <div v-else-if="!editingDoctorId" class="text-xs text-muted-foreground bg-muted/30 p-3 rounded-xl border border-dashed border-border flex items-center gap-2">
            <Building2 class="w-4 h-4 text-muted-foreground shrink-0" />
            <span>La asignación a empresas se realiza formalmente al generar un <strong>Contrato B2B</strong>.</span>
          </div>

          <!-- Subida de Testigo de Cédula Profesional (Foto o PDF) -->
          <div>
            <label class="block text-xs font-bold text-muted-foreground uppercase mb-1">
              Testigo de Cédula (Foto o PDF)
            </label>
            <div
              class="border-2 border-dashed border-border hover:border-mint-500/50 rounded-2xl p-4 text-center cursor-pointer transition-colors bg-muted/40"
              @click="fileInputRef?.click()"
            >
              <input
                ref="fileInputRef"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                class="hidden"
                @change="handleFileChange"
              />
              <div class="flex flex-col items-center justify-center gap-1.5">
                <div class="w-10 h-10 rounded-xl bg-mint-500/10 text-mint-600 flex items-center justify-center">
                  <Upload class="w-5 h-5" />
                </div>
                <div v-if="licenseFileName" class="text-xs font-bold text-mint-600 flex items-center justify-between w-full px-3 py-1.5 bg-mint-500/10 rounded-xl border border-mint-500/20">
                  <span class="flex items-center gap-1.5 truncate">
                    <FileCheck class="w-4 h-4 shrink-0" /> {{ licenseFileName }}
                  </span>
                  <button
                    type="button"
                    class="text-rose-500 hover:text-rose-700 text-xs font-bold ml-2 hover:underline cursor-pointer shrink-0"
                    title="Quitar archivo seleccionado"
                    @click.stop="clearSelectedFile"
                  >
                    Eliminar
                  </button>
                </div>
                <div v-else class="text-xs text-muted-foreground">
                  <span class="font-semibold text-foreground">Haz clic para adjuntar comprobante</span> o arrastra el archivo aquí
                  <p class="text-[11px] text-slate-400 mt-0.5">Formatos admitidos: PDF, JPG, PNG o WEBP (máx. 3MB)</p>
                </div>
              </div>
            </div>

            <div v-if="currentLicenseFileUrl && !licenseFileName" class="mt-2 flex items-center justify-between text-xs p-2.5 rounded-xl bg-muted border border-border">
              <span class="text-muted-foreground flex items-center gap-1.5 font-medium">
                <FileText class="w-4 h-4 text-mint-500" /> Cédula cargada previamente
              </span>
              <div class="flex items-center gap-3">
                <a
                  :href="getFileUrl(currentLicenseFileUrl)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-mint-600 hover:underline font-semibold"
                >
                  Ver Documento
                </a>
                <button
                  type="button"
                  class="text-rose-500 hover:text-rose-700 font-bold text-xs flex items-center gap-1 hover:underline cursor-pointer"
                  title="Eliminar documento del médico"
                  @click="removeExistingWitness"
                >
                  <Trash2 class="w-3.5 h-3.5" /> Eliminar
                </button>
              </div>
            </div>
          </div>

          <!-- Firma Digital y Sello Digital (para Certificación de Audiometrías) -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <!-- Firma Digital -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-muted-foreground uppercase flex items-center gap-1.5">
                <PenTool class="w-3.5 h-3.5 text-mint-500" /> Firma Digital (PNG/JPG)
              </label>
              <div
                class="border-2 border-dashed border-border hover:border-mint-500/50 rounded-2xl p-3 text-center cursor-pointer transition-colors bg-muted/40 min-h-[112px] flex flex-col items-center justify-center gap-2"
                @click="signatureInputRef?.click()"
              >
                <input
                  ref="signatureInputRef"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  class="hidden"
                  @change="(e) => handleAssetImageChange(e, 'signature')"
                />
                <template v-if="signaturePreviewUrl || currentSignatureUrl">
                  <img
                    :src="signaturePreviewUrl || getFileUrl(currentSignatureUrl)"
                    alt="Vista previa de firma"
                    class="max-h-16 object-contain bg-white rounded-lg p-1 border border-border"
                  />
                  <button
                    type="button"
                    class="text-rose-500 hover:underline text-[11px] font-bold cursor-pointer"
                    @click.stop="signaturePreviewUrl ? clearSelectedSignature(true) : removeExistingSignature()"
                  >
                    Quitar firma
                  </button>
                </template>
                <template v-else>
                  <Upload class="w-4 h-4 text-mint-600" />
                  <span class="text-[11px] text-muted-foreground font-medium">Subir firma (ideal PNG transparente)</span>
                </template>
              </div>
            </div>

            <!-- Sello Digital -->
            <div class="space-y-2">
              <label class="block text-xs font-bold text-muted-foreground uppercase flex items-center gap-1.5">
                <Stamp class="w-3.5 h-3.5 text-mint-500" /> Sello Digital (PNG/JPG)
              </label>
              <div
                class="border-2 border-dashed border-border hover:border-mint-500/50 rounded-2xl p-3 text-center cursor-pointer transition-colors bg-muted/40 min-h-[112px] flex flex-col items-center justify-center gap-2"
                @click="stampInputRef?.click()"
              >
                <input
                  ref="stampInputRef"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  class="hidden"
                  @change="(e) => handleAssetImageChange(e, 'stamp')"
                />
                <template v-if="stampPreviewUrl || currentStampUrl">
                  <img
                    :src="stampPreviewUrl || getFileUrl(currentStampUrl)"
                    alt="Vista previa de sello"
                    class="max-h-16 object-contain bg-white rounded-lg p-1 border border-border"
                  />
                  <button
                    type="button"
                    class="text-rose-500 hover:underline text-[11px] font-bold cursor-pointer"
                    @click.stop="stampPreviewUrl ? clearSelectedStamp(true) : removeExistingStamp()"
                  >
                    Quitar sello
                  </button>
                </template>
                <template v-else>
                  <Upload class="w-4 h-4 text-mint-600" />
                  <span class="text-[11px] text-muted-foreground font-medium">Subir sello médico (PNG/JPG)</span>
                </template>
              </div>
            </div>
          </div>

          <!-- Leyenda Informativa de Activación por Correo -->
          <div class="p-3.5 bg-mint-500/10 border border-mint-500/20 rounded-xl text-xs text-mint-700 dark:text-mint-300 space-y-1">
            <p class="font-bold flex items-center gap-1.5">
              <Mail class="w-4 h-4 text-mint-600 dark:text-mint-400" /> Invitación Segura por Correo
            </p>
            <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
              El sistema generará un token con validez de 24 horas y le enviará un correo de bienvenida para que el médico configure su propia contraseña confidencial.
            </p>
          </div>

          <div class="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              class="rounded-xl cursor-pointer"
              :disabled="isSubmitting"
              @click="closeModal"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="default"
              class="bg-mint-500 hover:bg-mint-600 text-white font-bold rounded-xl shadow-md cursor-pointer"
              :disabled="isSubmitting"
            >
              <span v-if="isSubmitting">Guardando...</span>
              <span v-else>{{ editingDoctorId ? 'Guardar Cambios' : 'Guardar Médico' }}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
