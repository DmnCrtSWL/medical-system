import { Request, Response } from 'express';
import crypto from 'crypto';
import prisma from '../config/db';
import { hashPassword } from '../utils/password';
import { generateSetPasswordToken } from '../utils/token';
import fs from 'fs';
import path from 'path';
import { sendSetPasswordEmail } from '../services/email.service';
import { Prisma } from '@prisma/client';

const doctorInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  },
  company: true,
  contracts: {
    include: {
      company: true,
    },
  },
};

type DoctorWithRelations = Prisma.DoctorGetPayload<{ include: typeof doctorInclude }>;
type CompanyPayload = NonNullable<DoctorWithRelations['company']>;
type DoctorUploadedFiles = {
  licenseFile?: Express.Multer.File[];
  signatureFile?: Express.Multer.File[];
  stampFile?: Express.Multer.File[];
};

const getUploadedFiles = (req: Request): DoctorUploadedFiles => {
  if (req.files && !Array.isArray(req.files)) {
    return req.files as DoctorUploadedFiles;
  }
  return {};
};

const cleanupUploadedFiles = (files: DoctorUploadedFiles, fallbackFile?: Express.Multer.File) => {
  const list = [
    ...(files.licenseFile || []),
    ...(files.signatureFile || []),
    ...(files.stampFile || []),
    ...(fallbackFile ? [fallbackFile] : []),
  ];
  list.forEach((f) => {
    try {
      if (f.path && fs.existsSync(f.path) && fs.statSync(f.path).isFile()) {
        fs.unlinkSync(f.path);
      }
    } catch {
      // Ignorar errores de limpieza best-effort
    }
  });
};

const safeUnlinkUpload = (fileUrl: string | null | undefined, allowedPrefix: string, subDir: string) => {
  if (!fileUrl || !fileUrl.startsWith(allowedPrefix)) return;
  try {
    const baseDir = path.resolve(__dirname, '../../uploads', subDir);
    const filename = path.basename(fileUrl);
    if (!filename || filename === '.' || filename === '..') return;
    const resolved = path.resolve(baseDir, filename);
    if (!resolved.startsWith(baseDir + path.sep)) return;
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Ignorar errores de limpieza best-effort
  }
};

const formatDoctor = (doctor: DoctorWithRelations) => {
  const companiesMap = new Map<string, CompanyPayload>();
  if (doctor.company) {
    companiesMap.set(doctor.company.id, doctor.company);
  }
  if (Array.isArray(doctor.contracts)) {
    doctor.contracts.forEach((contract) => {
      if (contract.company) {
        companiesMap.set(contract.company.id, contract.company);
      }
    });
  }
  return {
    ...doctor,
    companies: Array.from(companiesMap.values()),
  };
};

export const getDoctors = async (_req: Request, res: Response): Promise<void> => {
  try {
    const doctors = await prisma.doctor.findMany({
      orderBy: { createdAt: 'desc' },
      include: doctorInclude,
    });
    res.status(200).json(doctors.map(formatDoctor));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error fetching doctors';
    console.error('Error fetching doctors:', message);
    res.status(500).json({ message: 'Error fetching doctors' });
  }
};

export const getDoctorById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const doctor = await prisma.doctor.findUnique({
      where: { id },
      include: doctorInclude,
    });

    if (!doctor) {
      res.status(404).json({ message: 'Doctor not found' });
      return;
    }

    res.status(200).json(formatDoctor(doctor));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error fetching doctor details';
    console.error('Error fetching doctor by ID:', message);
    res.status(500).json({ message: 'Error fetching doctor details' });
  }
};

export const createDoctor = async (req: Request, res: Response): Promise<void> => {
  const files = getUploadedFiles(req);
  try {
    const { name, email, specialty, licenseId, ssaRegistry, university, phone } = req.body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      cleanupUploadedFiles(files, req.file);
      res.status(400).json({ message: 'El nombre completo del médico es obligatorio' });
      return;
    }

    if (!email || typeof email !== 'string' || email.trim() === '') {
      cleanupUploadedFiles(files, req.file);
      res.status(400).json({ message: 'El correo electrónico es obligatorio' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: { doctor: true },
    });

    if (existingUser?.doctor) {
      cleanupUploadedFiles(files, req.file);
      res.status(409).json({ message: 'Ya existe un perfil médico registrado con este correo electrónico' });
      return;
    }

    const uploadedLicense = files.licenseFile?.[0] || req.file;
    const uploadedSignature = files.signatureFile?.[0];
    const uploadedStamp = files.stampFile?.[0];

    const licenseFileUrl = uploadedLicense ? `/uploads/licenses/${uploadedLicense.filename}` : null;
    const signatureUrl = uploadedSignature ? `/uploads/signatures/${uploadedSignature.filename}` : null;
    const stampUrl = uploadedStamp ? `/uploads/stamps/${uploadedStamp.filename}` : null;

    const hashedPassword = existingUser
      ? null
      : await hashPassword(crypto.randomBytes(24).toString('hex'));

    const { doctor, userId } = await prisma.$transaction(async (tx) => {
      let resolvedUserId = existingUser?.id;

      if (!resolvedUserId) {
        const newUser = await tx.user.create({
          data: {
            name: name.trim(),
            email: cleanEmail,
            password: hashedPassword!,
            role: 'DOCTOR',
          },
        });
        resolvedUserId = newUser.id;
      }

      const createdDoctor = await tx.doctor.create({
        data: {
          userId: resolvedUserId,
          specialty: specialty && typeof specialty === 'string' ? specialty.trim() : 'Medicina General',
          licenseId: licenseId ? String(licenseId).trim() : null,
          ssaRegistry: ssaRegistry ? String(ssaRegistry).trim() : null,
          university: university ? String(university).trim() : null,
          licenseFileUrl,
          signatureUrl,
          stampUrl,
          phone: phone ? String(phone).trim() : null,
          companyId: null,
        },
        include: doctorInclude,
      });

      return { doctor: createdDoctor, userId: resolvedUserId };
    });

    try {
      const activationToken = generateSetPasswordToken(userId, cleanEmail);
      await sendSetPasswordEmail({
        to: cleanEmail,
        name: name.trim(),
        token: activationToken,
        roleOrEntity: 'Médico',
      });
    } catch (emailError) {
      console.error('Error enviando correo de activación al médico:', emailError);
    }

    res.status(201).json({
      message: 'Médico dado de alta exitosamente. Se ha enviado el enlace de activación por correo electrónico.',
      doctor: formatDoctor(doctor),
    });
  } catch (error: unknown) {
    cleanupUploadedFiles(files, req.file);
    const message = error instanceof Error ? error.message : 'Error interno al registrar al médico';
    console.error('Error creating doctor:', message);
    res.status(500).json({ message: 'Error interno al registrar al médico' });
  }
};

export const updateDoctor = async (req: Request, res: Response): Promise<void> => {
  const files = getUploadedFiles(req);
  try {
    const { id } = req.params;
    const { name, email, specialty, licenseId, ssaRegistry, university, phone } = req.body;

    const existingDoctor = await prisma.doctor.findUnique({
      where: { id },
      include: { user: true },
    });

    if (!existingDoctor) {
      cleanupUploadedFiles(files, req.file);
      res.status(404).json({ message: 'Doctor not found' });
      return;
    }

    if (email && email.trim().toLowerCase() !== existingDoctor.user.email) {
      const emailCheck = await prisma.user.findUnique({
        where: { email: email.trim().toLowerCase() },
      });
      if (emailCheck) {
        cleanupUploadedFiles(files, req.file);
        res.status(409).json({ message: 'El correo electrónico ya está en uso por otro usuario' });
        return;
      }
    }

    const uploadedLicense = files.licenseFile?.[0] || req.file;
    const uploadedSignature = files.signatureFile?.[0];
    const uploadedStamp = files.stampFile?.[0];

    const filesToDeleteAfterCommit: Array<{ url: string | null | undefined; prefix: string; subDir: string }> = [];

    let updatedLicenseFileUrl = existingDoctor.licenseFileUrl;
    if (uploadedLicense) {
      filesToDeleteAfterCommit.push({
        url: existingDoctor.licenseFileUrl,
        prefix: '/uploads/licenses/',
        subDir: 'licenses',
      });
      updatedLicenseFileUrl = `/uploads/licenses/${uploadedLicense.filename}`;
    } else if (req.body.removeLicenseFile === 'true' || req.body.removeLicenseFile === true) {
      filesToDeleteAfterCommit.push({
        url: existingDoctor.licenseFileUrl,
        prefix: '/uploads/licenses/',
        subDir: 'licenses',
      });
      updatedLicenseFileUrl = null;
    }

    let updatedSignatureUrl = existingDoctor.signatureUrl;
    if (uploadedSignature) {
      filesToDeleteAfterCommit.push({
        url: existingDoctor.signatureUrl,
        prefix: '/uploads/signatures/',
        subDir: 'signatures',
      });
      updatedSignatureUrl = `/uploads/signatures/${uploadedSignature.filename}`;
    } else if (req.body.removeSignatureFile === 'true' || req.body.removeSignatureFile === true) {
      filesToDeleteAfterCommit.push({
        url: existingDoctor.signatureUrl,
        prefix: '/uploads/signatures/',
        subDir: 'signatures',
      });
      updatedSignatureUrl = null;
    }

    let updatedStampUrl = existingDoctor.stampUrl;
    if (uploadedStamp) {
      filesToDeleteAfterCommit.push({
        url: existingDoctor.stampUrl,
        prefix: '/uploads/stamps/',
        subDir: 'stamps',
      });
      updatedStampUrl = `/uploads/stamps/${uploadedStamp.filename}`;
    } else if (req.body.removeStampFile === 'true' || req.body.removeStampFile === true) {
      filesToDeleteAfterCommit.push({
        url: existingDoctor.stampUrl,
        prefix: '/uploads/stamps/',
        subDir: 'stamps',
      });
      updatedStampUrl = null;
    }

    const updatedDoctor = await prisma.$transaction(async (tx) => {
      if (name || email) {
        await tx.user.update({
          where: { id: existingDoctor.userId },
          data: {
            name: name !== undefined ? name.trim() : existingDoctor.user.name,
            email: email !== undefined ? email.trim().toLowerCase() : existingDoctor.user.email,
          },
        });
      }

      return tx.doctor.update({
        where: { id },
        data: {
          specialty: specialty !== undefined ? specialty.trim() : existingDoctor.specialty,
          licenseId: licenseId !== undefined ? (licenseId ? String(licenseId).trim() : null) : existingDoctor.licenseId,
          ssaRegistry:
            ssaRegistry !== undefined ? (ssaRegistry ? String(ssaRegistry).trim() : null) : existingDoctor.ssaRegistry,
          university: university !== undefined ? (university ? String(university).trim() : null) : existingDoctor.university,
          licenseFileUrl: updatedLicenseFileUrl,
          signatureUrl: updatedSignatureUrl,
          stampUrl: updatedStampUrl,
          phone: phone !== undefined ? (phone ? String(phone).trim() : null) : existingDoctor.phone,
        },
        include: doctorInclude,
      });
    });

    // Eliminar archivos reemplazados únicamente después de confirmar la transacción en BD
    filesToDeleteAfterCommit.forEach((entry) => safeUnlinkUpload(entry.url, entry.prefix, entry.subDir));

    res.status(200).json({ message: 'Médico actualizado exitosamente', doctor: formatDoctor(updatedDoctor) });
  } catch (error: unknown) {
    cleanupUploadedFiles(files, req.file);
    const message = error instanceof Error ? error.message : 'Error interno al actualizar al médico';
    console.error('Error updating doctor:', message);
    res.status(500).json({ message: 'Error interno al actualizar al médico' });
  }
};

export const deleteDoctor = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const existingDoctor = await prisma.doctor.findUnique({
      where: { id },
    });

    if (!existingDoctor) {
      res.status(404).json({ message: 'Doctor not found' });
      return;
    }

    await prisma.doctor.delete({
      where: { id },
    });

    safeUnlinkUpload(existingDoctor.licenseFileUrl, '/uploads/licenses/', 'licenses');
    safeUnlinkUpload(existingDoctor.signatureUrl, '/uploads/signatures/', 'signatures');
    safeUnlinkUpload(existingDoctor.stampUrl, '/uploads/stamps/', 'stamps');

    res.status(200).json({ message: 'Médico eliminado exitosamente del sistema' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al eliminar al médico';
    console.error('Error deleting doctor:', message);
    res.status(500).json({ message: 'Error al eliminar al médico' });
  }
};
