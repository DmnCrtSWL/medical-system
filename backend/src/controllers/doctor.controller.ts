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

const safeUnlinkUpload = (fileUrl: string | null | undefined, allowedPrefix: string, subDir: string) => {
  if (!fileUrl || !fileUrl.startsWith(allowedPrefix)) return;
  const oldPath = path.join(__dirname, '../../uploads', subDir, path.basename(fileUrl));
  if (fs.existsSync(oldPath)) {
    fs.unlinkSync(oldPath);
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
  try {
    const { name, email, specialty, licenseId, ssaRegistry, university, phone } = req.body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      res.status(400).json({ message: 'El nombre completo del médico es obligatorio' });
      return;
    }

    if (!email || typeof email !== 'string' || email.trim() === '') {
      res.status(400).json({ message: 'El correo electrónico es obligatorio' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: { doctor: true },
    });

    if (existingUser?.doctor) {
      res.status(409).json({ message: 'Ya existe un perfil médico registrado con este correo electrónico' });
      return;
    }

    let userId: string;

    if (existingUser) {
      userId = existingUser.id;
    } else {
      const randomPassword = crypto.randomBytes(24).toString('hex');
      const hashedPassword = await hashPassword(randomPassword);

      const newUser = await prisma.user.create({
        data: {
          name: name.trim(),
          email: cleanEmail,
          password: hashedPassword,
          role: 'DOCTOR',
        },
      });
      userId = newUser.id;
    }

    const files = getUploadedFiles(req);
    const uploadedLicense = files.licenseFile?.[0] || req.file;
    const uploadedSignature = files.signatureFile?.[0];
    const uploadedStamp = files.stampFile?.[0];

    let licenseFileUrl: string | null = null;
    if (uploadedLicense) {
      licenseFileUrl = `/uploads/licenses/${uploadedLicense.filename}`;
    } else if (req.body.licenseFileUrl || req.body.licenseUrl) {
      licenseFileUrl = String(req.body.licenseFileUrl || req.body.licenseUrl).trim();
    }

    const signatureUrl = uploadedSignature
      ? `/uploads/signatures/${uploadedSignature.filename}`
      : req.body.signatureUrl
        ? String(req.body.signatureUrl).trim()
        : null;

    const stampUrl = uploadedStamp
      ? `/uploads/stamps/${uploadedStamp.filename}`
      : req.body.stampUrl
        ? String(req.body.stampUrl).trim()
        : null;

    const doctor = await prisma.doctor.create({
      data: {
        userId,
        specialty: specialty && typeof specialty === 'string' ? specialty.trim() : 'Medicina General',
        licenseId: licenseId ? String(licenseId).trim() : null,
        ssaRegistry: ssaRegistry ? String(ssaRegistry).trim() : null,
        university: university ? String(university).trim() : null,
        licenseFileUrl,
        signatureUrl,
        stampUrl,
        phone: phone ? String(phone).trim() : null,
        companyId: null, // Asignado exclusivamente mediante contratos B2B
      },
      include: doctorInclude,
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
    const message = error instanceof Error ? error.message : 'Error interno al registrar al médico';
    console.error('Error creating doctor:', message);
    res.status(500).json({ message: 'Error interno al registrar al médico' });
  }
};

export const updateDoctor = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, email, specialty, licenseId, ssaRegistry, university, phone } = req.body;

    const existingDoctor = await prisma.doctor.findUnique({
      where: { id },
      include: { user: true },
    });

    if (!existingDoctor) {
      res.status(404).json({ message: 'Doctor not found' });
      return;
    }

    if (email && email.trim().toLowerCase() !== existingDoctor.user.email) {
      const emailCheck = await prisma.user.findUnique({
        where: { email: email.trim().toLowerCase() },
      });
      if (emailCheck) {
        res.status(409).json({ message: 'El correo electrónico ya está en uso por otro usuario' });
        return;
      }
    }

    if (name || email) {
      await prisma.user.update({
        where: { id: existingDoctor.userId },
        data: {
          name: name !== undefined ? name.trim() : existingDoctor.user.name,
          email: email !== undefined ? email.trim().toLowerCase() : existingDoctor.user.email,
        },
      });
    }

    const files = getUploadedFiles(req);
    const uploadedLicense = files.licenseFile?.[0] || req.file;
    const uploadedSignature = files.signatureFile?.[0];
    const uploadedStamp = files.stampFile?.[0];

    let updatedLicenseFileUrl = existingDoctor.licenseFileUrl;
    if (uploadedLicense) {
      safeUnlinkUpload(existingDoctor.licenseFileUrl, '/uploads/licenses/', 'licenses');
      updatedLicenseFileUrl = `/uploads/licenses/${uploadedLicense.filename}`;
    } else if (req.body.removeLicenseFile === 'true' || req.body.removeLicenseFile === true) {
      safeUnlinkUpload(existingDoctor.licenseFileUrl, '/uploads/licenses/', 'licenses');
      updatedLicenseFileUrl = null;
    } else if (req.body.licenseFileUrl !== undefined || req.body.licenseUrl !== undefined) {
      const providedUrl = req.body.licenseFileUrl || req.body.licenseUrl;
      updatedLicenseFileUrl = providedUrl ? String(providedUrl).trim() : null;
    }

    let updatedSignatureUrl = existingDoctor.signatureUrl;
    if (uploadedSignature) {
      safeUnlinkUpload(existingDoctor.signatureUrl, '/uploads/signatures/', 'signatures');
      updatedSignatureUrl = `/uploads/signatures/${uploadedSignature.filename}`;
    } else if (req.body.removeSignatureFile === 'true' || req.body.removeSignatureFile === true) {
      safeUnlinkUpload(existingDoctor.signatureUrl, '/uploads/signatures/', 'signatures');
      updatedSignatureUrl = null;
    } else if (req.body.signatureUrl !== undefined) {
      updatedSignatureUrl = req.body.signatureUrl ? String(req.body.signatureUrl).trim() : null;
    }

    let updatedStampUrl = existingDoctor.stampUrl;
    if (uploadedStamp) {
      safeUnlinkUpload(existingDoctor.stampUrl, '/uploads/stamps/', 'stamps');
      updatedStampUrl = `/uploads/stamps/${uploadedStamp.filename}`;
    } else if (req.body.removeStampFile === 'true' || req.body.removeStampFile === true) {
      safeUnlinkUpload(existingDoctor.stampUrl, '/uploads/stamps/', 'stamps');
      updatedStampUrl = null;
    } else if (req.body.stampUrl !== undefined) {
      updatedStampUrl = req.body.stampUrl ? String(req.body.stampUrl).trim() : null;
    }

    const updatedDoctor = await prisma.doctor.update({
      where: { id },
      data: {
        specialty: specialty !== undefined ? specialty.trim() : existingDoctor.specialty,
        licenseId: licenseId !== undefined ? (licenseId ? String(licenseId).trim() : null) : existingDoctor.licenseId,
        ssaRegistry: ssaRegistry !== undefined ? (ssaRegistry ? String(ssaRegistry).trim() : null) : existingDoctor.ssaRegistry,
        university: university !== undefined ? (university ? String(university).trim() : null) : existingDoctor.university,
        licenseFileUrl: updatedLicenseFileUrl,
        signatureUrl: updatedSignatureUrl,
        stampUrl: updatedStampUrl,
        phone: phone !== undefined ? (phone ? String(phone).trim() : null) : existingDoctor.phone,
      },
      include: doctorInclude,
    });

    res.status(200).json({ message: 'Médico actualizado exitosamente', doctor: formatDoctor(updatedDoctor) });
  } catch (error: unknown) {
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

    safeUnlinkUpload(existingDoctor.licenseFileUrl, '/uploads/licenses/', 'licenses');
    safeUnlinkUpload(existingDoctor.signatureUrl, '/uploads/signatures/', 'signatures');
    safeUnlinkUpload(existingDoctor.stampUrl, '/uploads/stamps/', 'stamps');

    await prisma.doctor.delete({
      where: { id },
    });

    res.status(200).json({ message: 'Médico eliminado exitosamente del sistema' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al eliminar al médico';
    console.error('Error deleting doctor:', message);
    res.status(500).json({ message: 'Error al eliminar al médico' });
  }
};
