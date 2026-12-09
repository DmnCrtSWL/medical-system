import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';
import api from '../services/api';

export interface AudiometryDevice {
  id: string;
  brand: string;
  model: string;
  serialNumber?: string | null;
  calibrationDate: string;
  calibrationCert?: string | null;
  isDefault: boolean;
  isActive: boolean;
  expiresAt?: string;
  daysRemaining?: number;
  calibrationStatus?: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
  createdAt: string;
  updatedAt: string;
}

export interface AudiometryDevicePayload {
  brand?: string;
  model: string;
  serialNumber?: string;
  calibrationDate: string;
  calibrationCert?: string;
  isDefault?: boolean;
  isActive?: boolean;
}

export interface ClinicSettings {
  id: string;
  serviceName: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
  consentTemplate?: string | null;
  updatedAt?: string;
}

const extractError = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err) && err.response?.data?.message) {
    return String(err.response.data.message);
  }
  return fallback;
};

export const useAudiometryCatalogStore = defineStore('audiometryCatalog', () => {
  const devices = ref<AudiometryDevice[]>([]);
  const settings = ref<ClinicSettings>({
    id: 'default',
    serviceName: 'Servicios de Salud Ocupacional',
    address: '',
    phone: '',
    email: '',
    consentTemplate: '',
  });
  const isLoadingDevices = ref(false);
  const isLoadingSettings = ref(false);
  const error = ref<string | null>(null);

  const fetchDevices = async () => {
    isLoadingDevices.value = true;
    error.value = null;
    try {
      const response = await api.get('/audiometry-devices');
      devices.value = response.data;
    } catch (err) {
      error.value = extractError(err, 'Error al cargar los audiómetros.');
    } finally {
      isLoadingDevices.value = false;
    }
  };

  const createDevice = async (payload: AudiometryDevicePayload) => {
    error.value = null;
    try {
      const response = await api.post('/audiometry-devices', payload);
      await fetchDevices();
      return response.data.device as AudiometryDevice;
    } catch (err) {
      const msg = extractError(err, 'Error al registrar el audiómetro.');
      error.value = msg;
      throw new Error(msg);
    }
  };

  const updateDevice = async (id: string, payload: Partial<AudiometryDevicePayload>) => {
    error.value = null;
    try {
      const response = await api.put(`/audiometry-devices/${id}`, payload);
      await fetchDevices();
      return response.data.device as AudiometryDevice;
    } catch (err) {
      const msg = extractError(err, 'Error al actualizar el audiómetro.');
      error.value = msg;
      throw new Error(msg);
    }
  };

  const deleteDevice = async (id: string) => {
    error.value = null;
    try {
      await api.delete(`/audiometry-devices/${id}`);
      await fetchDevices();
    } catch (err) {
      const msg = extractError(err, 'Error al eliminar el audiómetro.');
      error.value = msg;
      throw new Error(msg);
    }
  };

  const fetchSettings = async () => {
    isLoadingSettings.value = true;
    error.value = null;
    try {
      const response = await api.get('/clinic-settings');
      settings.value = {
        ...settings.value,
        ...response.data,
      };
    } catch (err) {
      error.value = extractError(err, 'Error al cargar la configuración institucional.');
    } finally {
      isLoadingSettings.value = false;
    }
  };

  const saveSettings = async (payload: Partial<ClinicSettings> | FormData) => {
    error.value = null;
    try {
      const response = await api.put('/clinic-settings', payload, {
        headers: payload instanceof FormData ? { 'Content-Type': undefined } : undefined,
      });
      settings.value = response.data.settings;
      return response.data.settings as ClinicSettings;
    } catch (err) {
      const msg = extractError(err, 'Error al guardar la configuración institucional.');
      error.value = msg;
      throw new Error(msg);
    }
  };

  return {
    devices,
    settings,
    isLoadingDevices,
    isLoadingSettings,
    error,
    fetchDevices,
    createDevice,
    updateDevice,
    deleteDevice,
    fetchSettings,
    saveSettings,
  };
});
