<script setup lang="ts">
import { ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { TrendingUp, Ear, UserCheck, Building2, Menu } from 'lucide-vue-next';
import Sidebar from '../components/layout/Sidebar.vue';
import Header from '../components/layout/Header.vue';

const route = useRoute();
const isMobileMenuOpen = ref(false);

watch(
  () => route.fullPath,
  () => {
    isMobileMenuOpen.value = false;
  }
);

const isActive = (path: string, startsWith = false) =>
  startsWith ? route.path.startsWith(path) : route.path === path;
</script>

<template>
  <div class="min-h-screen bg-background text-foreground flex h-screen overflow-hidden font-sans">
    <!-- Desktop Sidebar (Left) -->
    <Sidebar class="hidden md:flex" />

    <!-- Mobile Slide-Over Sidebar Drawer -->
    <transition name="drawer">
      <div
        v-if="isMobileMenuOpen"
        class="fixed inset-0 z-50 md:hidden flex"
        role="dialog"
        aria-modal="true"
      >
        <div
          class="fixed inset-0 bg-navy-950/70 backdrop-blur-xs"
          @click="isMobileMenuOpen = false"
        ></div>
        <div class="relative z-10 flex h-full max-w-[82vw]">
          <Sidebar
            mobile
            class="flex h-full"
            @navigate="isMobileMenuOpen = false"
            @close="isMobileMenuOpen = false"
          />
        </div>
      </div>
    </transition>

    <!-- Main Wrapper (Right) -->
    <div class="flex-1 flex flex-col h-screen overflow-hidden bg-background text-foreground min-w-0">
      <!-- Top Header -->
      <Header @toggle-mobile-menu="isMobileMenuOpen = !isMobileMenuOpen" />

      <!-- Scrollable Content Area -->
      <main class="flex-1 p-4 sm:p-6 md:p-8 pb-24 md:pb-8 overflow-y-auto relative">
        <!-- Floating shapes for aesthetics (Breathing room) -->
        <div class="absolute top-0 left-0 w-full h-40 bg-gradient-to-b from-navy-50/90 dark:from-navy-900/40 to-transparent pointer-events-none -z-10"></div>
        
        <!-- Max width container for consistent spacing -->
        <div class="max-w-7xl mx-auto w-full">
          <router-view v-slot="{ Component }">
            <transition name="fade" mode="out-in">
              <component :is="Component" />
            </transition>
          </router-view>
        </div>
      </main>

      <!-- Mobile Bottom Navigation Bar (Always visible on phones) -->
      <nav
        aria-label="Navegación rápida móvil"
        class="md:hidden fixed bottom-0 inset-x-0 z-40 bg-navy-900/95 backdrop-blur-md border-t border-navy-800 px-2 py-1.5 shadow-2xl"
      >
        <div class="grid grid-cols-5 gap-1">
          <RouterLink
            to="/"
            class="flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition-colors"
            :class="isActive('/') ? 'bg-mint-500/20 text-white' : 'text-slate-300'"
          >
            <TrendingUp class="w-4 h-4 mb-0.5" :class="isActive('/') ? 'text-gold-400' : 'text-slate-400'" />
            <span>Inicio</span>
          </RouterLink>
          <RouterLink
            to="/audiometries"
            class="flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition-colors"
            :class="isActive('/audiometries', true) ? 'bg-mint-500/25 text-white ring-1 ring-mint-400/30' : 'text-slate-300'"
          >
            <Ear class="w-4 h-4 mb-0.5" :class="isActive('/audiometries', true) ? 'text-gold-400' : 'text-mint-300'" />
            <span>Audiom.</span>
          </RouterLink>
          <RouterLink
            to="/patients"
            class="flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition-colors"
            :class="isActive('/patients', true) ? 'bg-mint-500/20 text-white' : 'text-slate-300'"
          >
            <UserCheck class="w-4 h-4 mb-0.5" :class="isActive('/patients', true) ? 'text-gold-400' : 'text-slate-400'" />
            <span>Pacientes</span>
          </RouterLink>
          <RouterLink
            to="/companies"
            class="flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition-colors"
            :class="isActive('/companies') ? 'bg-mint-500/20 text-white' : 'text-slate-300'"
          >
            <Building2 class="w-4 h-4 mb-0.5" :class="isActive('/companies') ? 'text-gold-400' : 'text-slate-400'" />
            <span>Empresas</span>
          </RouterLink>
          <button
            type="button"
            class="flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold text-slate-300 active:bg-navy-800 cursor-pointer"
            @click="isMobileMenuOpen = true"
          >
            <Menu class="w-4 h-4 mb-0.5 text-slate-400" />
            <span>Menú</span>
          </button>
        </div>
      </nav>
    </div>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 0.2s ease;
}

.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}
</style>
