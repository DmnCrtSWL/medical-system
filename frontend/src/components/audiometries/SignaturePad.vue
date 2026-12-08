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

const setupCanvas = () => {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(300, Math.floor(rect.width * dpr));
  canvas.height = Math.max(150, Math.floor(rect.height * dpr));
  ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, rect.width, rect.height);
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
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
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
