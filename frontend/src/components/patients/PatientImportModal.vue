<script setup lang="ts">
import { ref, watch } from 'vue';
import axios from 'axios';
import {
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  Building2,
  Layers,
  Users,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import api from '../../services/api';
import type { Company } from '../../stores/companies';

interface SampleRow {
  rowNumber: number;
  employeeNumber?: string | null;
  firstName: string;
  lastName: string;
  gender?: string | null;
  dateOfBirth?: string | null;
  workArea?: string | null;
  jobTitle?: string | null;
}

interface PreviewResponse {
  sheetName: string;
  availableSheets: string[];
  headerRow: number;
  detectedColumns: Record<string, string>;
  totalRows: number;
  errorCount: number;
  errors: { row: number; reason: string }[];
  sample: SampleRow[];
}

interface ImportResult {
  message: string;
  sheetName: string;
  totalRows: number;
  created: number;
  updated: number;
  skipped: number;
  errorCount: number;
  errors: { row: number; reason: string }[];
}

const props = defineProps<{
  open: boolean;
  companies: Company[];
  defaultCompanyId?: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'imported', result: ImportResult): void;
}>();

const selectedCompanyId = ref('');
const selectedFile = ref<File | null>(null);
const selectedSheet = ref('');
const fileInputRef = ref<HTMLInputElement | null>(null);

const isPreviewing = ref(false);
const isImporting = ref(false);
const errorMessage = ref('');
const preview = ref<PreviewResponse | null>(null);
const importResult = ref<ImportResult | null>(null);

const resetState = () => {
  selectedFile.value = null;
  selectedSheet.value = '';
  preview.value = null;
  importResult.value = null;
  errorMessage.value = '';
  if (fileInputRef.value) fileInputRef.value.value = '';
};

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetState();
      selectedCompanyId.value = props.defaultCompanyId || props.companies[0]?.id || '';
    }
  }
);

watch(
  () => props.companies,
  (list) => {
    if (props.open && !selectedCompanyId.value && list.length > 0) {
      selectedCompanyId.value = props.defaultCompanyId || list[0].id;
    }
  },
  { deep: true }
);

const runPreview = async (sheetOverride?: string) => {
  if (!selectedFile.value) return;
  if (!selectedCompanyId.value) {
    errorMessage.value = 'Selecciona primero la empresa cliente destino antes de cargar el archivo.';
    return;
  }
  isPreviewing.value = true;
  errorMessage.value = '';
  importResult.value = null;

  try {
    const formData = new FormData();
    formData.append('file', selectedFile.value);
    formData.append('dryRun', 'true');
    if (sheetOverride) {
      formData.append('sheetName', sheetOverride);
    }

    const res = await api.post(`/companies/${selectedCompanyId.value}/patients/import`, formData, {
      headers: { 'Content-Type': undefined },
    });

    preview.value = res.data;
    selectedSheet.value = res.data.sheetName;
  } catch (err) {
    preview.value = null;
    if (axios.isAxiosError(err) && err.response?.data) {
      const data = err.response.data as { message?: string; availableSheets?: string[]; sheetName?: string };
      errorMessage.value = data.message || 'No se pudo leer el archivo seleccionado.';
      if (data.availableSheets && data.availableSheets.length > 1) {
        preview.value = {
          sheetName: data.sheetName || data.availableSheets[0],
          availableSheets: data.availableSheets,
          headerRow: 0,
          detectedColumns: {},
          totalRows: 0,
          errorCount: 0,
          errors: [],
          sample: [],
        };
        selectedSheet.value = data.sheetName || data.availableSheets[0];
      }
    } else {
      errorMessage.value = 'Error inesperado al analizar el archivo.';
    }
  } finally {
    isPreviewing.value = false;
  }
};

const handleFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;

  const file = input.files[0];
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
    errorMessage.value = 'Formato no soportado. Sube un archivo .xlsx o .csv.';
    input.value = '';
    return;
  }

  selectedFile.value = file;
  selectedSheet.value = '';
  await runPreview();
};

const handleSheetChange = async () => {
  if (!selectedSheet.value) return;
  await runPreview(selectedSheet.value);
};

const confirmImport = async () => {
  if (!selectedFile.value || !selectedCompanyId.value) return;
  isImporting.value = true;
  errorMessage.value = '';

  try {
    const formData = new FormData();
    formData.append('file', selectedFile.value);
    if (selectedSheet.value) {
      formData.append('sheetName', selectedSheet.value);
    }

    const res = await api.post(`/companies/${selectedCompanyId.value}/patients/import`, formData, {
      headers: { 'Content-Type': undefined },
    });

    importResult.value = res.data;
    emit('imported', res.data);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.data?.message) {
      errorMessage.value = String(err.response.data.message);
    } else {
      errorMessage.value = 'Error al importar el padrón de empleados.';
    }
  } finally {
    isImporting.value = false;
  }
};

const formatDate = (iso?: string | null) => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' });
};
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-card border border-border rounded-3xl max-w-3xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
      <div class="flex items-center justify-between border-b border-border pb-3">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-mint-500/10 text-mint-600 flex items-center justify-center border border-mint-500/20">
            <FileSpreadsheet class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-lg font-extrabold text-foreground">Importar Padrón de Empleados</h3>
            <p class="text-xs text-muted-foreground">Precarga colaboradores desde Excel (.xlsx) o CSV para audiometrías</p>
          </div>
        </div>
        <button class="text-slate-400 hover:text-foreground p-1 rounded-xl cursor-pointer" @click="emit('close')">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Selector de empresa -->
      <div>
        <label class="block text-xs font-bold text-muted-foreground uppercase mb-1.5">
          Empresa Cliente Destino <span class="text-mint-500">*</span>
        </label>
        <div class="relative">
          <Building2 class="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <select
            v-model="selectedCompanyId"
            class="w-full pl-10 pr-4 py-2.5 bg-muted dark:bg-card border border-border rounded-xl text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-mint-500"
            :disabled="isImporting"
          >
            <option value="" disabled>Selecciona una empresa cliente...</option>
            <option v-for="comp in companies" :key="comp.id" :value="comp.id">
              {{ comp.name }}
            </option>
          </select>
        </div>
      </div>

      <!-- Zona de subida -->
      <div
        class="border-2 border-dashed border-border hover:border-mint-500/60 rounded-2xl p-5 text-center cursor-pointer transition-colors bg-muted/40"
        @click="fileInputRef?.click()"
      >
        <input
          ref="fileInputRef"
          type="file"
          accept=".xlsx,.csv"
          class="hidden"
          @change="handleFileChange"
        />
        <div class="flex flex-col items-center gap-2">
          <div class="w-11 h-11 rounded-2xl bg-mint-500/10 text-mint-600 flex items-center justify-center">
            <Upload class="w-5 h-5" />
          </div>
          <p v-if="selectedFile" class="text-sm font-bold text-mint-600">
            {{ selectedFile.name }}
          </p>
          <p v-else class="text-sm font-semibold text-foreground">
            Haz clic para seleccionar archivo Excel (.xlsx) o CSV
          </p>
          <p class="text-xs text-muted-foreground">
            Detecta automáticamente columnas como NN / # Empleado, Nombre(s), Sexo, Fecha de Nacimiento, Área y Puesto.
          </p>
        </div>
      </div>

      <!-- Error -->
      <div
        v-if="errorMessage"
        class="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2"
      >
        <AlertCircle class="w-4 h-4 shrink-0" />
        <span>{{ errorMessage }}</span>
      </div>

      <!-- Loading Preview -->
      <div v-if="isPreviewing" class="py-6 text-center text-sm text-muted-foreground">
        <div class="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-mint-500 mb-2"></div>
        <p>Analizando hojas y columnas del archivo...</p>
      </div>

      <!-- Selector de hoja y vista previa -->
      <div v-if="preview && !isPreviewing" class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-muted/60 border border-border">
          <div class="flex items-center gap-2 text-xs font-bold text-foreground">
            <Layers class="w-4 h-4 text-mint-600" />
            <span>Hoja seleccionada:</span>
            <select
              v-if="preview.availableSheets.length > 1"
              v-model="selectedSheet"
              class="bg-card border border-border rounded-xl px-2.5 py-1 text-xs font-semibold"
              @change="handleSheetChange"
            >
              <option v-for="sheet in preview.availableSheets" :key="sheet" :value="sheet">
                {{ sheet }}
              </option>
            </select>
            <span v-else class="px-2 py-0.5 rounded-lg bg-card border border-border">{{ preview.sheetName }}</span>
          </div>
          <div class="flex items-center gap-2 text-xs font-bold text-mint-700 dark:text-mint-300">
            <Users class="w-4 h-4" />
            <span>{{ preview.totalRows }} empleados detectados</span>
          </div>
        </div>

        <!-- Columnas detectadas -->
        <div v-if="Object.keys(preview.detectedColumns).length > 0" class="flex flex-wrap gap-1.5">
          <span
            v-for="(headerLabel, role) in preview.detectedColumns"
            :key="role"
            class="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-mint-500/10 text-mint-700 dark:text-mint-300 border border-mint-500/20"
          >
            {{ headerLabel }}
          </span>
        </div>

        <!-- Tabla muestra -->
        <div v-if="preview.sample.length > 0" class="overflow-x-auto border border-border rounded-2xl">
          <table class="w-full text-left text-xs">
            <thead class="bg-muted text-muted-foreground uppercase border-b border-border">
              <tr>
                <th class="py-2.5 px-3 font-bold">Ficha</th>
                <th class="py-2.5 px-3 font-bold">Nombre</th>
                <th class="py-2.5 px-3 font-bold">Sexo</th>
                <th class="py-2.5 px-3 font-bold">Nacimiento</th>
                <th class="py-2.5 px-3 font-bold">Área</th>
                <th class="py-2.5 px-3 font-bold">Puesto</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="row in preview.sample" :key="row.rowNumber">
                <td class="py-2 px-3 font-mono font-semibold text-foreground">{{ row.employeeNumber || '—' }}</td>
                <td class="py-2 px-3 font-semibold text-foreground">{{ row.firstName }} {{ row.lastName }}</td>
                <td class="py-2 px-3">{{ row.gender || '—' }}</td>
                <td class="py-2 px-3">{{ formatDate(row.dateOfBirth) }}</td>
                <td class="py-2 px-3">{{ row.workArea || '—' }}</td>
                <td class="py-2 px-3">{{ row.jobTitle || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <!-- Alertas de filas omitidas en vista previa -->
        <div
          v-if="preview.errors.length > 0"
          class="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs space-y-1 max-h-28 overflow-y-auto"
        >
          <p class="font-bold">Filas con observaciones ({{ preview.errorCount }}):</p>
          <ul class="list-disc pl-4 space-y-0.5">
            <li v-for="e in preview.errors" :key="`${e.row}-${e.reason}`">
              Fila {{ e.row }}: {{ e.reason }}
            </li>
          </ul>
        </div>
      </div>

      <!-- Resultado final -->
      <div
        v-if="importResult"
        class="p-4 rounded-2xl bg-mint-500/10 border border-mint-500/30 text-mint-800 dark:text-mint-200 space-y-2"
      >
        <div class="flex items-center gap-2 font-bold text-sm">
          <CheckCircle2 class="w-5 h-5 text-mint-600" />
          <span>{{ importResult.message }}</span>
        </div>
        <div class="grid grid-cols-3 gap-2 text-xs font-semibold pt-1">
          <div class="p-2 rounded-xl bg-card/80 border border-border text-center">
            <span class="block text-lg font-extrabold text-mint-600">{{ importResult.created }}</span>
            Creados
          </div>
          <div class="p-2 rounded-xl bg-card/80 border border-border text-center">
            <span class="block text-lg font-extrabold text-blue-600">{{ importResult.updated }}</span>
            Actualizados
          </div>
          <div class="p-2 rounded-xl bg-card/80 border border-border text-center">
            <span class="block text-lg font-extrabold text-amber-600">{{ importResult.skipped + importResult.errorCount }}</span>
            Omitidos / Alertas
          </div>
        </div>
        <div
          v-if="importResult.errors.length > 0"
          class="mt-2 p-2.5 rounded-xl bg-card/80 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs max-h-28 overflow-y-auto"
        >
          <p class="font-bold mb-1">Detalle de alertas ({{ importResult.errorCount }}):</p>
          <ul class="list-disc pl-4 space-y-0.5">
            <li v-for="e in importResult.errors" :key="`${e.row}-${e.reason}`">
              Fila {{ e.row }}: {{ e.reason }}
            </li>
          </ul>
        </div>
      </div>

      <!-- Acciones -->
      <div class="flex items-center justify-end gap-3 pt-3 border-t border-border">
        <Button variant="outline" class="rounded-xl cursor-pointer" @click="emit('close')">
          {{ importResult ? 'Cerrar' : 'Cancelar' }}
        </Button>
        <Button
          v-if="!importResult"
          class="bg-mint-500 hover:bg-mint-600 text-white font-bold rounded-xl cursor-pointer"
          :disabled="!preview || preview.totalRows === 0 || !selectedCompanyId || isPreviewing || isImporting"
          @click="confirmImport"
        >
          {{ isImporting ? 'Importando empleados...' : `Importar ${preview?.totalRows || 0} Empleados` }}
        </Button>
      </div>
    </div>
  </div>
</template>
