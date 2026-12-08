<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import axios from 'axios';
import { X, PenTool, CheckCircle2, FileDown, AlertCircle } from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import SignaturePad from './SignaturePad.vue';
import api from '../../services/api';
import type { AudiometryStudy } from '../../stores/audiometries';

const DEFAULT_LEGAL_TEXT =
  'Por medio del presente documento, declaro que he sido informado(a) de manera clara y comprensible sobre la realización del estudio de Audiometría Ocupacional, su propósito preventivo conforme a la NOM-011-STPS-2001 y el carácter confidencial de los resultados médicos obtenidos. Otorgo mi consentimiento libre y voluntario para la práctica del estudio y el resguardo de la información clínica correspondiente.';

const props = defineProps<{
  open: boolean;
  study: AudiometryStudy | null;
  defaultTemplate?: string | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'signed'): void;
}>();

const consentText = ref(DEFAULT_LEGAL_TEXT);
const signatureDataUrl = ref<string | null>(null);
const isSubmitting = ref(false);
const errorMessage = ref('');
const savedConsentId = ref<string | null>(null);
const isDownloading = ref(false);

const workerFullName = computed(() =>
  props.study ? `${props.study.patient.firstName} ${props.study.patient.lastName}`.trim() : ''
);

const workerAge = computed(() => {
  const dob = props.study?.patient.dateOfBirth;
  if (!dob) return 'N/D';
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 'N/D';
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
  return age >= 0 ? `${age} años` : 'N/D';
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      consentText.value = props.defaultTemplate?.trim() || DEFAULT_LEGAL_TEXT;
      signatureDataUrl.value = null;
      errorMessage.value = '';
      savedConsentId.value = null;
    }
  }
);

const handleSign = async () => {
  if (!props.study) return;
  if (!signatureDataUrl.value) {
    errorMessage.value = 'El trabajador debe plasmar su firma en el recuadro antes de guardar.';
    return;
  }

  isSubmitting.value = true;
  errorMessage.value = '';

  try {
    const res = await api.post('/consents', {
      patientId: props.study.patientId,
      audiometryStudyId: props.study.id,
      consentText: consentText.value.trim() || DEFAULT_LEGAL_TEXT,
      signatureDataUrl: signatureDataUrl.value,
    });
    savedConsentId.value = res.data.consent?.id || null;
    emit('signed');
  } catch (err) {
    errorMessage.value =
      axios.isAxiosError(err) && err.response?.data?.message
        ? String(err.response.data.message)
        : 'No se pudo guardar el consentimiento informado.';
  } finally {
    isSubmitting.value = false;
  }
};

const downloadPdf = async () => {
  const id = savedConsentId.value || props.study?.informedConsent?.id;
  if (!id) return;
  isDownloading.value = true;
  try {
    const res = await api.get(`/consents/${id}/pdf`, { responseType: 'blob' });
    const blob = new Blob([res.data], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeTag = (props.study?.patient.employeeNumber || id.slice(0, 8)).replace(/[^a-zA-Z0-9_-]/g, '_');
    link.download = `consentimiento-${safeTag}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    errorMessage.value = 'No se pudo descargar el PDF del consentimiento.';
  } finally {
    isDownloading.value = false;
  }
};
</script>

<template>
  <div v-if="open && study" class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-card border border-border rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
      <div class="flex items-center justify-between border-b border-border pb-3">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-mint-500/10 text-mint-600 flex items-center justify-center border border-mint-500/20">
            <PenTool class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-lg font-extrabold text-foreground">Consentimiento Informado Digital</h3>
            <p class="text-xs text-muted-foreground">Firma electrónica de conformidad para estudio audiométrico</p>
          </div>
        </div>
        <button class="text-slate-400 hover:text-foreground p-1 rounded-xl cursor-pointer" @click="emit('close')">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Datos del trabajador precargados -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-muted/60 border border-border text-xs">
        <div class="col-span-2">
          <span class="block text-[10px] uppercase font-bold text-muted-foreground">Trabajador</span>
          <span class="font-extrabold text-foreground">{{ workerFullName }}</span>
        </div>
        <div>
          <span class="block text-[10px] uppercase font-bold text-muted-foreground">Edad</span>
          <span class="font-bold text-foreground">{{ workerAge }}</span>
        </div>
        <div>
          <span class="block text-[10px] uppercase font-bold text-muted-foreground">Ficha</span>
          <span class="font-mono font-bold text-foreground">{{ study.patient.employeeNumber || '—' }}</span>
        </div>
      </div>

      <div
        v-if="errorMessage"
        class="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2"
      >
        <AlertCircle class="w-4 h-4 shrink-0" />
        <span>{{ errorMessage }}</span>
      </div>

      <!-- Estado firmado -->
      <div
        v-if="savedConsentId"
        class="p-5 rounded-2xl bg-mint-500/10 border border-mint-500/30 text-center space-y-3"
      >
        <CheckCircle2 class="w-10 h-10 text-mint-600 mx-auto" />
        <div>
          <h4 class="text-base font-extrabold text-foreground">Consentimiento firmado exitosamente</h4>
          <p class="text-xs text-muted-foreground">El documento quedó resguardado en el expediente del trabajador.</p>
        </div>
        <div class="flex items-center justify-center gap-3 pt-1">
          <Button
            class="bg-mint-500 hover:bg-mint-600 text-white font-bold rounded-xl gap-2 cursor-pointer"
            :disabled="isDownloading"
            @click="downloadPdf"
          >
            <FileDown class="w-4 h-4" />
            {{ isDownloading ? 'Generando PDF...' : 'Descargar PDF Firmado' }}
          </Button>
          <Button variant="outline" class="rounded-xl cursor-pointer" @click="emit('close')">
            Cerrar
          </Button>
        </div>
      </div>

      <!-- Formulario de firma -->
      <template v-else>
        <div class="p-4 rounded-2xl bg-muted/40 border border-border text-xs text-foreground leading-relaxed whitespace-pre-line">
          {{ consentText }}
        </div>

        <SignaturePad @change="(url) => (signatureDataUrl = url)" />

        <div class="flex items-center justify-end gap-3 pt-3 border-t border-border">
          <Button type="button" variant="outline" class="rounded-xl cursor-pointer" @click="emit('close')">
            Cancelar
          </Button>
          <Button
            type="button"
            class="bg-mint-500 hover:bg-mint-600 text-white font-bold rounded-xl gap-2 cursor-pointer"
            :disabled="!signatureDataUrl || isSubmitting"
            @click="handleSign"
          >
            <PenTool class="w-4 h-4" />
            {{ isSubmitting ? 'Guardando firma...' : 'Confirmar y Guardar Firma' }}
          </Button>
        </div>
      </template>
    </div>
  </div>
</template>
