import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import prisma from '../config/db';

const SETTINGS_ID = 'default';
const LOGOS_DIR = path.resolve(__dirname, '../../uploads/logos');

const safeUnlinkLogo = (url: string | null | undefined) => {
  if (!url || !url.startsWith('/uploads/logos/')) return;
  try {
    const filename = path.basename(url);
    if (!filename || filename === '.' || filename === '..') return;
    const resolved = path.resolve(LOGOS_DIR, filename);
    if (!resolved.startsWith(LOGOS_DIR + path.sep)) return;
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Best-effort cleanup
  }
};

export const getClinicSettings = async (_req: Request, res: Response): Promise<void> => {
  try {
    let settings = await prisma.clinicSettings.findUnique({
      where: { id: SETTINGS_ID },
    });

    if (!settings) {
      settings = {
        id: SETTINGS_ID,
        serviceName: 'Servicios de Salud Ocupacional',
        address: null,
        phone: null,
        email: null,
        logoUrl: null,
        consentTemplate: null,
        updatedAt: new Date(),
      };
    }

    res.status(200).json(settings);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener configuración institucional';
    console.error('Error fetching clinic settings:', message);
    res.status(500).json({ message: 'Error al obtener configuración institucional' });
  }
};

export const updateClinicSettings = async (req: Request, res: Response): Promise<void> => {
  try {
    const { serviceName, address, phone, email, consentTemplate } = req.body;

    const existing = await prisma.clinicSettings.findUnique({ where: { id: SETTINGS_ID } });
    const resolvedServiceName =
      serviceName !== undefined
        ? typeof serviceName === 'string' && serviceName.trim()
          ? serviceName.trim()
          : existing?.serviceName || 'Servicios de Salud Ocupacional'
        : existing?.serviceName || 'Servicios de Salud Ocupacional';

    let resolvedLogoUrl = existing?.logoUrl ?? null;
    let oldLogoToDelete: string | null = null;

    if (req.file) {
      oldLogoToDelete = existing?.logoUrl ?? null;
      resolvedLogoUrl = `/uploads/logos/${req.file.filename}`;
    } else if (req.body.removeLogoFile === 'true' || req.body.removeLogoFile === true) {
      oldLogoToDelete = existing?.logoUrl ?? null;
      resolvedLogoUrl = null;
    }

    const settings = await prisma.clinicSettings.upsert({
      where: { id: SETTINGS_ID },
      create: {
        id: SETTINGS_ID,
        serviceName: resolvedServiceName,
        address: address ? String(address).trim() : null,
        phone: phone ? String(phone).trim() : null,
        email: email ? String(email).trim().toLowerCase() : null,
        logoUrl: resolvedLogoUrl,
        consentTemplate: consentTemplate ? String(consentTemplate).trim() : null,
      },
      update: {
        serviceName: resolvedServiceName,
        address: address !== undefined ? (address ? String(address).trim() : null) : undefined,
        phone: phone !== undefined ? (phone ? String(phone).trim() : null) : undefined,
        email: email !== undefined ? (email ? String(email).trim().toLowerCase() : null) : undefined,
        logoUrl: resolvedLogoUrl,
        consentTemplate:
          consentTemplate !== undefined ? (consentTemplate ? String(consentTemplate).trim() : null) : undefined,
      },
    });

    if (oldLogoToDelete) {
      safeUnlinkLogo(oldLogoToDelete);
    }

    res.status(200).json({
      message: 'Configuración institucional guardada exitosamente',
      settings,
    });
  } catch (error: unknown) {
    if (req.file?.path) {
      try {
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      } catch {
        // Ignore
      }
    }
    const message = error instanceof Error ? error.message : 'Error al guardar configuración institucional';
    console.error('Error updating clinic settings:', message);
    res.status(500).json({ message: 'Error al guardar configuración institucional' });
  }
};
