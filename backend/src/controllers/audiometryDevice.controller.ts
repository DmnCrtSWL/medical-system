import { Request, Response } from 'express';
import prisma from '../config/db';

const parseStrictBoolean = (val: unknown): boolean | undefined => {
  if (typeof val === 'boolean') return val;
  if (val === 'true') return true;
  if (val === 'false') return false;
  return undefined;
};

const computeCalibrationStatus = (calibrationDate: Date) => {
  const expiresAt = new Date(calibrationDate);
  expiresAt.setUTCFullYear(expiresAt.getUTCFullYear() + 1);
  const daysRemaining = Math.ceil((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const status = daysRemaining < 0 ? 'EXPIRED' : daysRemaining <= 30 ? 'EXPIRING_SOON' : 'VALID';
  return {
    expiresAt: expiresAt.toISOString(),
    daysRemaining,
    calibrationStatus: status,
  };
};

export const getAudiometryDevices = async (_req: Request, res: Response): Promise<void> => {
  try {
    const devices = await prisma.audiometryDevice.findMany({
      orderBy: [{ isDefault: 'desc' }, { isActive: 'desc' }, { createdAt: 'desc' }],
    });

    res.status(200).json(
      devices.map((device) => ({
        ...device,
        ...computeCalibrationStatus(device.calibrationDate),
      }))
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al consultar audiómetros';
    console.error('Error fetching audiometry devices:', message);
    res.status(500).json({ message: 'Error al consultar audiómetros' });
  }
};

export const createAudiometryDevice = async (req: Request, res: Response): Promise<void> => {
  try {
    const { brand, model, serialNumber, calibrationDate, calibrationCert, isDefault, isActive } = req.body;

    if (!model || typeof model !== 'string' || !model.trim()) {
      res.status(400).json({ message: 'El modelo del audiómetro es obligatorio' });
      return;
    }

    if (!calibrationDate) {
      res.status(400).json({ message: 'La fecha de calibración certificada es obligatoria' });
      return;
    }

    const parsedDate = new Date(calibrationDate);
    if (Number.isNaN(parsedDate.getTime())) {
      res.status(400).json({ message: 'La fecha de calibración no tiene un formato válido' });
      return;
    }

    const requestedDefault = parseStrictBoolean(isDefault) ?? false;
    const requestedActive = parseStrictBoolean(isActive) ?? true;

    const device = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.audiometryDevice.count();
      const shouldBeDefault = requestedDefault || existingCount === 0;

      if (shouldBeDefault) {
        await tx.audiometryDevice.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.audiometryDevice.create({
        data: {
          brand: brand && typeof brand === 'string' && brand.trim() ? brand.trim() : 'Grason-Stadler',
          model: model.trim(),
          serialNumber: serialNumber ? String(serialNumber).trim() : null,
          calibrationDate: parsedDate,
          calibrationCert: calibrationCert ? String(calibrationCert).trim() : null,
          isDefault: shouldBeDefault,
          isActive: requestedActive,
        },
      });
    });

    res.status(201).json({
      message: 'Audiómetro registrado exitosamente',
      device: {
        ...device,
        ...computeCalibrationStatus(device.calibrationDate),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al registrar audiómetro';
    console.error('Error creating audiometry device:', message);
    res.status(500).json({ message: 'Error al registrar audiómetro' });
  }
};

export const updateAudiometryDevice = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.audiometryDevice.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ message: 'Audiómetro no encontrado' });
      return;
    }

    const { brand, model, serialNumber, calibrationDate, calibrationCert, isDefault, isActive } = req.body;

    let parsedDate = existing.calibrationDate;
    if (calibrationDate !== undefined) {
      parsedDate = new Date(calibrationDate);
      if (Number.isNaN(parsedDate.getTime())) {
        res.status(400).json({ message: 'La fecha de calibración no tiene un formato válido' });
        return;
      }
    }

    const parsedDefault = parseStrictBoolean(isDefault);
    const parsedActive = parseStrictBoolean(isActive);

    const updated = await prisma.$transaction(async (tx) => {
      if (parsedDefault === true) {
        await tx.audiometryDevice.updateMany({
          where: { id: { not: id }, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.audiometryDevice.update({
        where: { id },
        data: {
          brand: brand !== undefined ? String(brand).trim() || existing.brand : existing.brand,
          model: model !== undefined ? String(model).trim() || existing.model : existing.model,
          serialNumber:
            serialNumber !== undefined
              ? serialNumber
                ? String(serialNumber).trim()
                : null
              : existing.serialNumber,
          calibrationDate: parsedDate,
          calibrationCert:
            calibrationCert !== undefined
              ? calibrationCert
                ? String(calibrationCert).trim()
                : null
              : existing.calibrationCert,
          isDefault: parsedDefault !== undefined ? parsedDefault : existing.isDefault,
          isActive: parsedActive !== undefined ? parsedActive : existing.isActive,
        },
      });
    });

    res.status(200).json({
      message: 'Audiómetro actualizado exitosamente',
      device: {
        ...updated,
        ...computeCalibrationStatus(updated.calibrationDate),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al actualizar audiómetro';
    console.error('Error updating audiometry device:', message);
    res.status(500).json({ message: 'Error al actualizar audiómetro' });
  }
};

export const deleteAudiometryDevice = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.audiometryDevice.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ message: 'Audiómetro no encontrado' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.audiometryDevice.delete({ where: { id } });

      if (existing.isDefault) {
        const nextDevice = await tx.audiometryDevice.findFirst({
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
        });
        if (nextDevice) {
          await tx.audiometryDevice.update({
            where: { id: nextDevice.id },
            data: { isDefault: true },
          });
        }
      }
    });

    res.status(200).json({ message: 'Audiómetro eliminado exitosamente' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al eliminar audiómetro';
    console.error('Error deleting audiometry device:', message);
    res.status(500).json({ message: 'Error al eliminar audiómetro' });
  }
};
