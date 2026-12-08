<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { RotateCcw } from 'lucide-vue-next';

const emit = defineEmits<{
  (e: 'change', dataUrl: string | null): void;
}>();

const canvasRef = ref<HTMLCanvasElement | null>(null);
const isDrawing = ref(false);
const hasInk = ref(false);
let ctx: CanvasRenderingContext2D | null = null;
let logicalWidth = 300;
let logicalHeight = 176;

const setupCanvas = () => {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  logicalWidth = Math.max(300, Math.round(rect.width || 300));
  logicalHeight = Math.max(150, Math.round(rect.height || 176));
  canvas.width = Math.floor(logicalWidth * dpr);
  canvas.height = Math.floor(logicalHeight * dpr);
  ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);
  ctx.strokeStyle = '#0A2540';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
};

onMounted(() => {
  setupCanvas();
  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
});

const handleResize = () => {
  if (!hasInk.value) {
    setupCanvas();
  }
};

const getRelativePoint = (event: PointerEvent) => {
  const canvas = canvasRef.value;
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  const scaleX = rect.width > 0 ? logicalWidth / rect.width : 1;
  const scaleY = rect.height > 0 ? logicalHeight / rect.height : 1;
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
};

const onPointerDown = (event: PointerEvent) => {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;
  canvas.setPointerCapture(event.pointerId);
  isDrawing.value = true;
  const pt = getRelativePoint(event);
  ctx.beginPath();
  ctx.moveTo(pt.x, pt.y);
  ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
  ctx.stroke();
  hasInk.value = true;
};

const onPointerMove = (event: PointerEvent) => {
  if (!isDrawing.value || !ctx) return;
  const pt = getRelativePoint(event);
  ctx.lineTo(pt.x, pt.y);
  ctx.stroke();
};

const onPointerUp = (event: PointerEvent) => {
  if (!isDrawing.value) return;
  isDrawing.value = false;
  const canvas = canvasRef.value;
  if (canvas) {
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer already released
    }
    emit('change', hasInk.value ? canvas.toDataURL('image/png') : null);
  }
};

const clear = () => {
  hasInk.value = false;
  setupCanvas();
  emit('change', null);
};

defineExpose({ clear });
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center justify-between">
      <span class="text-xs font-bold uppercase text-muted-foreground">
        Firma Digital del Trabajador (mouse o pantalla táctil)
      </span>
      <button
        type="button"
        class="inline-flex items-center gap-1 text-xs font-bold text-rose-500 hover:underline cursor-pointer"
        @click="clear"
      >
        <RotateCcw class="w-3.5 h-3.5" /> Limpiar firma
      </button>
    </div>

    <div class="relative rounded-2xl border-2 border-dashed border-border bg-white overflow-hidden">
      <canvas
        ref="canvasRef"
        class="w-full h-44 touch-none cursor-crosshair block"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      />
      <div
        v-if="!hasInk"
        class="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-semibold text-slate-400"
      >
        Firme aquí dentro del recuadro
      </div>
    </div>
  </div>
</template>
