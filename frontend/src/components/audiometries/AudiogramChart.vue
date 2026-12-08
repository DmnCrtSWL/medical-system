<script setup lang="ts">
import { computed } from 'vue';
import { AUDIOMETRY_FREQUENCIES, type EarThresholds } from '../../stores/audiometries';

const props = defineProps<{
  ear: 'right' | 'left';
  thresholds: EarThresholds;
  title?: string;
}>();

const isRight = computed(() => props.ear === 'right');
const strokeColor = computed(() => (isRight.value ? '#DC2626' : '#2563EB'));

// Dimensiones SVG del audiograma clínico
const W = 440;
const H = 290;
const PAD_LEFT = 46;
const PAD_RIGHT = 18;
const PAD_TOP = 28;
const PAD_BOTTOM = 24;
const PLOT_W = W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = H - PAD_TOP - PAD_BOTTOM;

const MIN_DB = -10;
const MAX_DB = 120;
const DB_TICKS = [-10, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120];

const xForIndex = (idx: number) => {
  const step = PLOT_W / (AUDIOMETRY_FREQUENCIES.length - 1);
  return PAD_LEFT + idx * step;
};

const yForDb = (db: number) => {
  const ratio = (db - MIN_DB) / (MAX_DB - MIN_DB);
  return PAD_TOP + ratio * PLOT_H;
};

const normalBandY = yForDb(0);
const normalBandH = yForDb(20) - yForDb(0);

interface PlotPoint {
  freq: number;
  db: number;
  x: number;
  y: number;
  noResponse: boolean;
}

const points = computed<PlotPoint[]>(() => {
  const list: PlotPoint[] = [];
  AUDIOMETRY_FREQUENCIES.forEach((freq, idx) => {
    const entry = props.thresholds?.[String(freq)];
    if (!entry || entry.db === null || entry.db === undefined || Number.isNaN(entry.db)) return;
    const clamped = Math.max(MIN_DB, Math.min(MAX_DB, entry.db));
    list.push({
      freq,
      db: clamped,
      x: xForIndex(idx),
      y: yForDb(clamped),
      noResponse: Boolean(entry.noResponse),
    });
  });
  return list;
});

const polylinePoints = computed(() =>
  points.value.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
);
</script>

<template>
  <div class="p-4 rounded-2xl bg-card border border-border space-y-2">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span
          class="w-3 h-3 rounded-full"
          :class="isRight ? 'bg-rose-600' : 'bg-blue-600'"
        ></span>
        <h5 class="text-xs font-extrabold uppercase tracking-wider text-foreground">
          {{ title || (isRight ? 'Audiograma Oído Derecho (OD)' : 'Audiograma Oído Izquierdo (OI)') }}
        </h5>
      </div>
      <span class="text-[11px] font-semibold text-muted-foreground">
        {{ isRight ? 'Símbolo: O (Rojo)' : 'Símbolo: X (Azul)' }}
      </span>
    </div>

    <svg :viewBox="`0 0 ${W} ${H}`" class="w-full h-auto select-none" role="img" :aria-label="isRight ? 'Audiograma Oído Derecho' : 'Audiograma Oído Izquierdo'">
      <!-- Fondo de gráfica -->
      <rect :x="PAD_LEFT" :y="PAD_TOP" :width="PLOT_W" :height="PLOT_H" fill="#ffffff" stroke="#CBD5E1" stroke-width="1" rx="4" />

      <!-- Banda visual de normalidad (0 a 20 dB) -->
      <rect
        :x="PAD_LEFT"
        :y="normalBandY"
        :width="PLOT_W"
        :height="normalBandH"
        fill="#34D399"
        fill-opacity="0.16"
      />
      <line
        :x1="PAD_LEFT"
        :y1="yForDb(20)"
        :x2="PAD_LEFT + PLOT_W"
        :y2="yForDb(20)"
        stroke="#10B981"
        stroke-width="1.2"
        stroke-dasharray="4 3"
      />

      <!-- Cuadrícula horizontal (dB) -->
      <g v-for="db in DB_TICKS" :key="db">
        <line
          :x1="PAD_LEFT"
          :y1="yForDb(db)"
          :x2="PAD_LEFT + PLOT_W"
          :y2="yForDb(db)"
          stroke="#E2E8F0"
          stroke-width="0.8"
        />
        <text
          :x="PAD_LEFT - 6"
          :y="yForDb(db) + 3"
          text-anchor="end"
          font-size="9"
          fill="#64748B"
          font-weight="600"
        >
          {{ db }}
        </text>
      </g>

      <!-- Etiqueta eje Y -->
      <text
        :x="12"
        :y="PAD_TOP + PLOT_H / 2"
        text-anchor="middle"
        font-size="9"
        fill="#475569"
        font-weight="700"
        :transform="`rotate(-90, 12, ${PAD_TOP + PLOT_H / 2})`"
      >
        Intensidad (dB HL)
      </text>

      <!-- Cuadrícula vertical (Frecuencias Hz) -->
      <g v-for="(freq, idx) in AUDIOMETRY_FREQUENCIES" :key="freq">
        <line
          :x1="xForIndex(idx)"
          :y1="PAD_TOP"
          :x2="xForIndex(idx)"
          :y2="PAD_TOP + PLOT_H"
          stroke="#E2E8F0"
          stroke-width="0.8"
        />
        <text
          :x="xForIndex(idx)"
          :y="PAD_TOP - 8"
          text-anchor="middle"
          font-size="8.5"
          fill="#334155"
          font-weight="700"
        >
          {{ freq }}
        </text>
      </g>

      <!-- Etiqueta eje X -->
      <text
        :x="PAD_LEFT + PLOT_W / 2"
        :y="H - 6"
        text-anchor="middle"
        font-size="9"
        fill="#475569"
        font-weight="700"
      >
        Frecuencia (Hz) · Banda verde = Normoacusia (0–20 dB)
      </text>

      <!-- Trazo lineal continuo -->
      <polyline
        v-if="points.length >= 2"
        :points="polylinePoints"
        fill="none"
        :stroke="strokeColor"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
      />

      <!-- Puntos y símbolos clínicos (O / X) -->
      <g v-for="pt in points" :key="pt.freq">
        <template v-if="isRight">
          <circle
            :cx="pt.x"
            :cy="pt.y"
            r="4.5"
            fill="#ffffff"
            :stroke="strokeColor"
            stroke-width="2"
          />
        </template>
        <template v-else>
          <line :x1="pt.x - 4.2" :y1="pt.y - 4.2" :x2="pt.x + 4.2" :y2="pt.y + 4.2" :stroke="strokeColor" stroke-width="2" stroke-linecap="round" />
          <line :x1="pt.x + 4.2" :y1="pt.y - 4.2" :x2="pt.x - 4.2" :y2="pt.y + 4.2" :stroke="strokeColor" stroke-width="2" stroke-linecap="round" />
        </template>

        <!-- Flecha clínica de Sin Respuesta (SR) -->
        <g v-if="pt.noResponse">
          <line
            :x1="pt.x"
            :y1="pt.y + 5"
            :x2="isRight ? pt.x - 7 : pt.x + 7"
            :y2="pt.y + 13"
            :stroke="strokeColor"
            stroke-width="1.6"
          />
          <text
            :x="pt.x"
            :y="pt.y + 22"
            text-anchor="middle"
            font-size="7.5"
            :fill="strokeColor"
            font-weight="800"
          >
            SR
          </text>
        </g>
      </g>
    </svg>
  </div>
</template>
