<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router';
import { Building2, FileText, TrendingUp, Stethoscope, DollarSign, Activity, UserCheck, Users, Ear, X } from 'lucide-vue-next';
import { useAuthStore } from '../../stores/auth';
import { useAudiometryCatalogStore } from '../../stores/audiometryCatalog';
import api from '../../services/api';
import { computed, onMounted } from 'vue';

defineProps<{
  mobile?: boolean;
}>();

const emit = defineEmits<{
  (e: 'navigate'): void;
  (e: 'close'): void;
}>();

const route = useRoute();
const authStore = useAuthStore();
const catalogStore = useAudiometryCatalogStore();
const isAdmin = computed(() => authStore.user?.role?.toUpperCase() === 'ADMIN');

onMounted(() => {
  if (authStore.token && !catalogStore.settings.updatedAt) {
    catalogStore.fetchSettings().catch(() => {});
  }
});

const clinicLogoSrc = computed(() => {
  const url = catalogStore.settings.logoUrl;
  if (!url) return '';
  if (url.startsWith('http')) return url;
  const normalized = url.startsWith('/') ? url : `/${url}`;
  const apiBase = api.defaults.baseURL || '';
  if (apiBase.startsWith('http')) {
    return `${apiBase.replace(/\/api\/?$/, '')}${normalized}`;
  }
  return normalized;
});

const isActive = (path: string, startsWith = false) =>
  startsWith ? route.path.startsWith(path) : route.path === path;

const linkClass = (active: boolean) =>
  active
    ? 'bg-mint-500/20 text-white border border-mint-400/25 shadow-sm'
    : 'text-slate-300/85 border border-transparent hover:bg-navy-800/80 hover:text-white';

const iconClass = (active: boolean) =>
  active ? 'text-gold-400' : 'text-slate-400 group-hover:text-mint-300';
</script>

<template>
  <aside class="w-64 bg-gradient-to-b from-navy-900 via-navy-900 to-navy-950 text-white flex flex-col shadow-2xl border-r border-navy-800/80 z-20 flex-shrink-0">
    <!-- Brand Header -->
    <div class="h-16 px-4 flex items-center justify-between gap-2 flex-shrink-0">
      <div
        v-if="clinicLogoSrc"
        class="flex-1 h-11 rounded-xl bg-white px-2.5 py-1 flex items-center justify-center shadow-sm ring-1 ring-white/20 overflow-hidden"
        :title="catalogStore.settings.serviceName || 'Panel Médico Corporativo'"
      >
        <img
          :src="clinicLogoSrc"
          :alt="catalogStore.settings.serviceName || 'Logo institucional'"
          class="max-h-full max-w-full object-contain"
        />
      </div>
      <h1 v-else class="flex-1 text-lg font-extrabold tracking-tight text-white flex items-center justify-center gap-2.5 truncate">
        <span class="w-8 h-8 rounded-xl bg-navy-800 border border-gold-400/35 flex items-center justify-center shrink-0 shadow-sm">
          <Building2 class="w-4 h-4 text-gold-400" />
        </span>
        <span class="truncate">MedSys <span class="text-gold-400 font-semibold">Admin</span></span>
      </h1>
      <button
        v-if="mobile"
        type="button"
        aria-label="Cerrar menú"
        class="w-9 h-9 rounded-xl bg-navy-800/80 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
        @click="emit('close')"
      >
        <X class="w-5 h-5" />
      </button>
    </div>
    <!-- Subtle Corporate Gold-to-Teal Hairline -->
    <div class="h-px mx-4 bg-gradient-to-r from-gold-500/75 via-mint-400/40 to-transparent flex-shrink-0"></div>

    <div class="p-4 flex-1 overflow-y-auto">
      <p class="text-[10px] uppercase tracking-widest text-mint-300/70 mb-3.5 px-2.5 font-bold">Módulos</p>
      <nav class="space-y-1.5" @click="emit('navigate')">
        <RouterLink to="/" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/'))">
          <TrendingUp class="w-4 h-4 transition-colors" :class="iconClass(isActive('/'))" /> Panel Principal
        </RouterLink>
        <RouterLink to="/analytics" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/analytics'))">
          <Activity class="w-4 h-4 transition-colors" :class="iconClass(isActive('/analytics'))" /> Estadísticas
        </RouterLink>
        <RouterLink to="/users" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/users'))">
          <Users class="w-4 h-4 transition-colors" :class="iconClass(isActive('/users'))" /> Usuarios
        </RouterLink>
        <RouterLink to="/doctors" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/doctors'))">
          <Stethoscope class="w-4 h-4 transition-colors" :class="iconClass(isActive('/doctors'))" /> Médicos
        </RouterLink>
        <RouterLink to="/companies" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/companies'))">
          <Building2 class="w-4 h-4 transition-colors" :class="iconClass(isActive('/companies'))" /> Empresas
        </RouterLink>
        <RouterLink to="/patients" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/patients', true))">
          <UserCheck class="w-4 h-4 transition-colors" :class="iconClass(isActive('/patients', true))" /> Pacientes
        </RouterLink>
        <RouterLink to="/audiometries" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/audiometries', true))">
          <Ear class="w-4 h-4 transition-colors" :class="iconClass(isActive('/audiometries', true))" /> Audiometrías
        </RouterLink>
        <RouterLink v-if="isAdmin" to="/contracts" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/contracts'))">
          <FileText class="w-4 h-4 transition-colors" :class="iconClass(isActive('/contracts'))" /> Contratos
        </RouterLink>
        <RouterLink v-if="isAdmin" to="/finance" class="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all font-medium text-sm" :class="linkClass(isActive('/finance'))">
          <DollarSign class="w-4 h-4 transition-colors" :class="iconClass(isActive('/finance'))" /> Caja & Finanzas
        </RouterLink>
      </nav>
    </div>
  </aside>
</template>
