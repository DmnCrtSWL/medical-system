<script setup lang="ts">
import { computed } from 'vue';
import { AUDIOMETRY_FREQUENCIES, type EarThresholds } from '../../stores/audiometries';

const props = defineProps<{
  ear: 'right' | 'left';
  modelValue: EarThresholds;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: EarThresholds): void;
}>();

const isRight = computed(() => props.ear === 'right');

const getDbValue = (freq: number): string => {
  const entry = props.modelValue?.[String(freq)];
  if (!entry || entry.db === null || entry.db === undefined) return '';
  return String(entry.db);
};

const isNoResponse = (freq: number): boolean => {
  return Boolean(props.modelValue?.[String(freq)]?.noResponse);
};

const updateFrequencyDb = (freq: number, raw: string) => {
  const key = String(freq);
  const next: EarThresholds = { ...props.modelValue };

  if (raw.trim() === '') {
    delete next[key];
    emit('update:modelValue', next);
    return;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return;
  const clamped = Math.max(-10, Math.min(120, Math.round(parsed)));
  next[key] = {
    db: clamped,
    noResponse: Boolean(next[key]?.noResponse),
  };
  emit('update:modelValue', next);
};

const toggleNoResponse = (freq: number) => {
  const key = String(freq);
  const next: EarThresholds = { ...props.modelValue };
  const current = next[key];
  const nextFlag = !current?.noResponse;
  const resolvedDb = nextFlag
    ? current?.db !== null && current?.db !== undefined && current.db >= 60
      ? current.db
      : 80
    : (current?.db ?? 80);
  next[key] = {
    db: resolvedDb,
    noResponse: nextFlag,
  };
  emit('update:modelValue', next);
};

const fillNormalBaseline = () => {
  const next: EarThresholds = {};
  AUDIOMETRY_FREQUENCIES.forEach((f) => {
    next[String(f)] = { db: 15, noResponse: false };
  });
  emit('update:modelValue', next);
};

const clearAll = () => {
  emit('update:modelValue', {});
};
</script>

<template>
  <div
    class="p-4 rounded-2xl border bg-card space-y-3"
    :class="isRight ? 'border-rose-500/25' : 'border-blue-500/25'"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <span
          class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-black border-2"
          :class="
            isRight
              ? 'border-rose-600 text-rose-600 bg-rose-50 dark:bg-rose-950/40'
              : 'border-blue-600 text-blue-600 bg-blue-50 dark:bg-blue-950/40'
          "
        >
          {{ isRight ? 'O' : 'X' }}
        </span>
        <div>
          <h4 class="text-sm font-extrabold text-foreground">
            {{ isRight ? 'Oído Derecho (OD)' : 'Oído Izquierdo (OI)' }}
          </h4>
          <p class="text-[11px] text-muted-foreground">Umbral de inicio de audición en dB (-10 a 120, pasos de 5)</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-mint-500/10 text-mint-700 dark:text-mint-300 hover:bg-mint-500/20 cursor-pointer transition-colors"
          @click="fillNormalBaseline"
        >
          Base normal (15 dB)
        </button>
        <button
          type="button"
          class="text-[11px] font-bold px-2 py-1 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer transition-colors"
          @click="clearAll"
        >
          Limpiar
        </button>
      </div>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
      <div
        v-for="freq in AUDIOMETRY_FREQUENCIES"
        :key="freq"
        class="p-2 rounded-xl bg-muted/50 border border-border flex flex-col items-center gap-1.5"
      >
        <span class="text-[11px] font-extrabold text-muted-foreground">{{ freq }} Hz</span>
        <input
          type="number"
          :value="getDbValue(freq)"
          min="-10"
          max="120"
          step="5"
          placeholder="dB"
          class="w-full text-center text-sm font-bold rounded-lg border px-1.5 py-1.5 bg-card text-foreground focus:outline-none focus:ring-2"
          :class="
            Number(getDbValue(freq)) > 20 || isNoResponse(freq)
              ? 'border-amber-500/60 focus:ring-amber-500 text-amber-700 dark:text-amber-300'
              : 'border-border focus:ring-mint-500'
          "
          @input="(e) => updateFrequencyDb(freq, (e.target as HTMLInputElement).value)"
        />
        <button
          type="button"
          class="w-full text-[10px] font-bold py-0.5 rounded-md border transition-colors cursor-pointer"
          :class="
            isNoResponse(freq)
              ? 'bg-rose-500 text-white border-rose-600'
              : 'bg-card text-muted-foreground border-border hover:border-rose-400'
          "
          title="Marcar sin respuesta en esta frecuencia"
          @click="toggleNoResponse(freq)"
        >
          {{ isNoResponse(freq) ? 'SR ✓' : 'SR' }}
        </button>
      </div>
    </div>
  </div>
</template>
