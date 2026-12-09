<script setup lang="ts">
import { useAuthStore } from '../../stores/auth';
import { useRouter } from 'vue-router';
import { LogOut, Sun, Moon, Menu, Ear } from 'lucide-vue-next';
import { useDark, useToggle } from '@vueuse/core';
import Button from '../ui/Button.vue';

const emit = defineEmits<{
  (e: 'toggle-mobile-menu'): void;
}>();

const authStore = useAuthStore();
const router = useRouter();

const isDark = useDark();
const toggleDark = useToggle(isDark);

const handleLogout = () => {
  authStore.logout();
  router.push('/login');
};
</script>

<template>
  <header class="h-16 bg-card border-b border-border transition-colors duration-300 flex items-center justify-between px-3 sm:px-6 shadow-sm z-10 flex-shrink-0">
    <!-- Left Area: Mobile Hamburger + Quick Brand/Shortcut -->
    <div class="flex items-center gap-2 flex-1 min-w-0">
      <button
        type="button"
        aria-label="Abrir menú de navegación"
        class="md:hidden w-10 h-10 flex items-center justify-center rounded-xl bg-navy-900 text-white hover:bg-navy-800 active:scale-95 transition-all shadow-sm shrink-0 cursor-pointer"
        @click="emit('toggle-mobile-menu')"
      >
        <Menu class="w-5 h-5" />
      </button>
      <button
        type="button"
        class="md:hidden inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-mint-500/15 text-mint-700 dark:text-mint-300 border border-mint-500/30 font-bold text-xs active:scale-95 transition-all cursor-pointer truncate"
        @click="router.push('/audiometries')"
      >
        <Ear class="w-4 h-4 shrink-0" />
        <span class="truncate">Audiometrías</span>
      </button>
    </div>

    <!-- Right Area (Profile & Actions) -->
    <div class="flex items-center gap-2 sm:gap-3 shrink-0">
      <div class="flex items-center gap-2 sm:gap-3 pl-1 sm:pl-2">
        
        <button 
          type="button"
          aria-label="Cambiar tema"
          @click="toggleDark()"
          class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground mr-0.5 cursor-pointer"
        >
          <Moon v-if="!isDark" class="w-4 h-4" />
          <Sun v-else class="w-4 h-4 text-amber-300" />
        </button>

        <div class="text-right hidden sm:block">
          <p class="text-sm font-bold text-foreground leading-none mb-1">{{ authStore.user?.name || 'Panel de Control' }}</p>
          <p
            class="text-[11px] font-bold leading-none tracking-wide"
            :class="authStore.user?.role?.toUpperCase() === 'ADMIN' ? 'text-gold-600 dark:text-gold-400' : 'text-mint-600 dark:text-mint-300'"
          >
            {{ authStore.user?.role?.toUpperCase() === 'ADMIN' ? 'ADMINISTRADOR' : 'OPERATIVO' }}
          </p>
        </div>
        <div class="w-9 h-9 rounded-full bg-gradient-to-tr from-navy-900 via-mint-600 to-mint-400 flex items-center justify-center text-white font-bold text-sm shadow-md ring-2 ring-gold-400/35">
          {{ authStore.user?.name?.charAt(0) || 'A' }}
        </div>
        
        <Button
          variant="outline"
          size="sm"
          class="ml-1 sm:ml-3 border-slate-200 dark:border-border text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 transition-all shadow-sm rounded-xl px-2.5 sm:px-3 h-9"
          @click="handleLogout"
        >
          <LogOut class="w-4 h-4 sm:mr-1.5" /> <span class="hidden sm:inline">Salir</span>
        </Button>
      </div>
    </div>
  </header>
</template>
