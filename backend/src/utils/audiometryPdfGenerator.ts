import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { AUDIOMETRY_FREQUENCIES, type EarThresholds } from '../controllers/audiometry.controller';
import { formatQuestionnaireSummary } from './audiometryQuestionnaire';
import { evaluateAudiometry } from '../services/audiometryEngine.service';

export interface AudiometryPdfData {
  id: string;
  studyDate: Date;
  otoscopyRight: string;
  otoscopyLeft: string;
  questionnaire: unknown;
  thresholdsRight: EarThresholds;
  thresholdsLeft: EarThresholds;
  descriptionRight?: string | null;
  descriptionLeft?: string | null;
  diagnosisRight?: string | null;
  diagnosisLeft?: string | null;
  recommendations?: string | null;
  patient: {
    firstName: string;
    lastName: string;
    employeeNumber?: string | null;
    gender?: string | null;
    dateOfBirth?: Date | null;
    workArea?: string | null;
    jobTitle?: string | null;
    photoUrl?: string | null;
  };
  company: {
    name: string;
    legalName?: string | null;
    logoUrl?: string | null;
  };
  doctor?: {
    specialty?: string | null;
    licenseId?: string | null;
    ssaRegistry?: string | null;
    university?: string | null;
    signatureUrl?: string | null;
    stampUrl?: string | null;
    user: {
      name: string;
    };
  } | null;
  device?: {
    brand: string;
    model: string;
    serialNumber?: string | null;
    calibrationCert?: string | null;
    calibrationDate: Date;
  } | null;
  clinicSettings?: {
    serviceName: string;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    logoUrl?: string | null;
  } | null;
}

const formatEsDate = (dt: Date): string =>
  dt.toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

const computeAgeLabel = (dob?: Date | null, refDate: Date = new Date()): string => {
  if (!dob) return 'N/D';
  let age = refDate.getUTCFullYear() - dob.getUTCFullYear();
  const m = refDate.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && refDate.getUTCDate() < dob.getUTCDate())) age--;
  return age >= 0 ? `${age} años` : 'N/D';
};

const resolveSafeUploadImage = (
  url: string | null | undefined,
  allowedPrefix: string,
  subDir: string
): string | null => {
  if (!url || !url.startsWith(allowedPrefix)) return null;
  try {
    const baseDir = path.resolve(__dirname, '../../uploads', subDir);
    const filename = path.basename(url);
    if (!filename || filename === '.' || filename === '..') return null;
    const ext = path.extname(filename).toLowerCase();
    // PDFKit incrusta nativamente PNG y JPEG
    if (!['.png', '.jpg', '.jpeg'].includes(ext)) return null;
    const fullPath = path.resolve(baseDir, filename);
    if (!fullPath.startsWith(baseDir + path.sep)) return null;
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      return fullPath;
    }
  } catch {
    return null;
  }
  return null;
};

const drawAudiogramVector = (
  doc: PDFKit.PDFDocument,
  options: {
    x: number;
    y: number;
    width: number;
    height: number;
    side: 'right' | 'left';
    thresholds: EarThresholds;
  }
) => {
  const { x, y, width, height, side, thresholds } = options;
  const isRight = side === 'right';
  const color = isRight ? '#DC2626' : '#2563EB';
  const title = isRight ? 'OÍDO DERECHO (OD — O)' : 'OÍDO IZQUIERDO (OI — X)';

  const padLeft = 24;
  const padRight = 10;
  const padTop = 24;
  const padBottom = 14;
  const plotX = x + padLeft;
  const plotY = y + padTop;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  // Contenedor y título
  doc.save();
  doc.roundedRect(x, y, width, height, 6).fillAndStroke('#FFFFFF', '#CBD5E1');
  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor(color)
    .text(title, x + 8, y + 5, { width: width - 16, align: 'center' });

  const minDb = -10;
  const maxDb = 120;
  const yForDb = (db: number) => plotY + ((db - minDb) / (maxDb - minDb)) * plotH;
  const xForIdx = (idx: number) =>
    plotX + (idx / (AUDIOMETRY_FREQUENCIES.length - 1)) * plotW;

  // Banda de normalidad 0–20 dB
  const bandTop = yForDb(0);
  const bandH = yForDb(20) - bandTop;
  doc.rect(plotX, bandTop, plotW, bandH).fillOpacity(0.15).fill('#10B981');
  doc.fillOpacity(1);

  // Cuadrícula horizontal (cada 10 dB)
  for (let db = -10; db <= 120; db += 10) {
    const gy = yForDb(db);
    const isLimit = db === 20;
    doc
      .strokeColor(isLimit ? '#10B981' : '#E2E8F0')
      .lineWidth(isLimit ? 0.8 : 0.4);
    if (isLimit) doc.dash(3, { space: 2 });
    doc.moveTo(plotX, gy).lineTo(plotX + plotW, gy).stroke();
    if (isLimit) doc.undash();

    if (db % 20 === 0 || db === -10) {
      doc
        .font('Helvetica')
        .fontSize(5.5)
        .fillColor('#64748B')
        .text(String(db), x + 2, gy - 2.5, { width: padLeft - 5, align: 'right' });
    }
  }

  // Cuadrícula vertical (10 frecuencias 250–8000 Hz)
  AUDIOMETRY_FREQUENCIES.forEach((freq, idx) => {
    const gx = xForIdx(idx);
    doc.strokeColor('#E2E8F0').lineWidth(0.4).moveTo(gx, plotY).lineTo(gx, plotY + plotH).stroke();
    const label = freq >= 1000 ? `${freq / 1000}k` : String(freq);
    doc
      .font('Helvetica-Bold')
      .fontSize(5.5)
      .fillColor('#334155')
      .text(label, gx - 10, plotY - 9, { width: 20, align: 'center' });
  });

  // Borde del área de trazado
  doc.strokeColor('#94A3B8').lineWidth(0.7).rect(plotX, plotY, plotW, plotH).stroke();

  // Puntos medidos
  const pts: { x: number; y: number; noResponse: boolean }[] = [];
  AUDIOMETRY_FREQUENCIES.forEach((freq, idx) => {
    const entry = thresholds?.[String(freq)];
    if (!entry || entry.db === null || entry.db === undefined || !Number.isFinite(entry.db)) return;
    const clamped = Math.max(minDb, Math.min(maxDb, entry.db));
    pts.push({
      x: xForIdx(idx),
      y: yForDb(clamped),
      noResponse: Boolean(entry.noResponse),
    });
  });

  // Línea continua
  if (pts.length >= 2) {
    doc.strokeColor(color).lineWidth(1.3);
    doc.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      doc.lineTo(pts[i].x, pts[i].y);
    }
    doc.stroke();
  }

  // Marcadores O (rojo) o X (azul) + SR
  pts.forEach((pt) => {
    if (isRight) {
      doc.circle(pt.x, pt.y, 2.8).fillAndStroke('#FFFFFF', color);
    } else {
      doc
        .strokeColor(color)
        .lineWidth(1.3)
        .moveTo(pt.x - 2.6, pt.y - 2.6)
        .lineTo(pt.x + 2.6, pt.y + 2.6)
        .moveTo(pt.x + 2.6, pt.y - 2.6)
        .lineTo(pt.x - 2.6, pt.y + 2.6)
        .stroke();
    }

    if (pt.noResponse) {
      const dx = isRight ? -4 : 4;
      doc
        .strokeColor(color)
        .lineWidth(1)
        .moveTo(pt.x, pt.y + 3)
        .lineTo(pt.x + dx, pt.y + 8)
        .stroke();
    }
  });

  doc
    .font('Helvetica')
    .fontSize(5.5)
    .fillColor('#64748B')
    .text('Frecuencia (Hz) · Banda verde = 0–20 dB (Normal)', plotX, plotY + plotH + 3, {
      width: plotW,
      align: 'center',
    });

  doc.restore();
};

export const generateAudiometryPdfBuffer = (data: AudiometryPdfData): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width;
    const margin = 36;
    const contentW = pageW - margin * 2;

    const { formattedPathological, formattedOrl } = formatQuestionnaireSummary(data.questionnaire);
    const fallbackEval = evaluateAudiometry(data.thresholdsRight, data.thresholdsLeft);

    const descRight = data.descriptionRight || fallbackEval.right.description;
    const descLeft = data.descriptionLeft || fallbackEval.left.description;
    const diagRight = data.diagnosisRight || fallbackEval.right.diagnosis;
    const diagLeft = data.diagnosisLeft || fallbackEval.left.diagnosis;
    const recs = data.recommendations || fallbackEval.recommendations;

    // ─── ENCABEZADO COLABORATIVO (TÍTULO + LOCKUP DUAL DE LOGOS) ──────────────
    const headerH = 54;
    doc.roundedRect(margin, margin, contentW, headerH, 8).fill('#0B1F44');
    // Filete dorado corporativo inferior del membrete
    doc.rect(margin + 10, margin + headerH - 2, contentW - 20, 2).fill('#C8942A');

    const clinicLogoPath = resolveSafeUploadImage(data.clinicSettings?.logoUrl, '/uploads/logos/', 'logos');
    const companyLogoPath = resolveSafeUploadImage(data.company?.logoUrl, '/uploads/logos/', 'logos');

    const titleX = margin + 14;
    let textMaxW = contentW - 28;

    const pillH = 40;
    const pillY = margin + 6;
    const slotW = 64;
    const slotH = 34;

    if (clinicLogoPath && companyLogoPath) {
      // Lockup colaborativo equilibrado: ambos logos al mismo nivel con divisor sutil
      const dividerGap = 12;
      const padX = 8;
      const pillW = padX * 2 + slotW * 2 + dividerGap;
      const pillX = margin + contentW - pillW - 8;

      doc.roundedRect(pillX, pillY, pillW, pillH, 7).fill('#FFFFFF');
      // Divisor vertical sutil entre proveedor y empresa cliente
      const dividerX = pillX + padX + slotW + dividerGap / 2;
      doc
        .save()
        .strokeColor('#CBD5E1')
        .lineWidth(0.75)
        .moveTo(dividerX, pillY + 7)
        .lineTo(dividerX, pillY + pillH - 7)
        .stroke()
        .restore();

      try {
        doc.image(clinicLogoPath, pillX + padX, pillY + (pillH - slotH) / 2, {
          fit: [slotW, slotH],
          align: 'center',
          valign: 'center',
        });
      } catch {
        // Ignorar logo incompatible
      }
      try {
        doc.image(companyLogoPath, dividerX + dividerGap / 2, pillY + (pillH - slotH) / 2, {
          fit: [slotW, slotH],
          align: 'center',
          valign: 'center',
        });
      } catch {
        // Ignorar logo incompatible
      }
      textMaxW = pillX - titleX - 12;
    } else if (clinicLogoPath || companyLogoPath) {
      const singleLogo = clinicLogoPath || companyLogoPath;
      const pillW = slotW + 16;
      const pillX = margin + contentW - pillW - 8;
      doc.roundedRect(pillX, pillY, pillW, pillH, 7).fill('#FFFFFF');
      if (singleLogo) {
        try {
          doc.image(singleLogo, pillX + 8, pillY + (pillH - slotH) / 2, {
            fit: [slotW, slotH],
            align: 'center',
            valign: 'center',
          });
        } catch {
          // Ignorar logo incompatible
        }
      }
      textMaxW = pillX - titleX - 12;
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(13.5)
      .fillColor('#FFFFFF')
      .text('EXAMEN AUDIOMÉTRICO', titleX, margin + 8, {
        width: Math.max(160, textMaxW),
        ellipsis: true,
        lineBreak: false,
      });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.6)
      .fillColor('#E0BC6B')
      .text(
        (data.clinicSettings?.serviceName || 'SERVICIOS DE SALUD OCUPACIONAL').toUpperCase(),
        titleX,
        margin + 25,
        { width: Math.max(160, textMaxW), ellipsis: true, lineBreak: false }
      );
    doc
      .font('Helvetica')
      .fontSize(7.6)
      .fillColor('#CBD5E1')
      .text(`Fecha de estudio: ${formatEsDate(data.studyDate)}`, titleX, margin + 37, {
        width: Math.max(160, textMaxW),
        ellipsis: true,
        lineBreak: false,
      });

    let y = margin + headerH + 8;

    // ─── FICHA DE IDENTIFICACIÓN ───────────────────────────────────────────────
    const fullName = `${data.patient.firstName} ${data.patient.lastName}`.trim().toUpperCase();
    const genderLabel =
      data.patient.gender === 'M'
        ? 'MASCULINO'
        : data.patient.gender === 'F'
          ? 'FEMENINO'
          : 'N/D';
    const ageLabel = computeAgeLabel(data.patient.dateOfBirth, data.studyDate);

    const patientPhotoPath = resolveSafeUploadImage(data.patient.photoUrl, '/uploads/photos/', 'photos');
    const cardH = 68;

    doc.roundedRect(margin, y, contentW, cardH, 6).fillAndStroke('#F8FAFC', '#CBD5E1');
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor('#0B1F44')
      .text('FICHA DE IDENTIFICACIÓN', margin + 10, y + 6);

    const textAreaW = patientPhotoPath ? contentW - 72 : contentW - 20;
    const col1X = margin + 10;
    const col1W = Math.round(textAreaW * 0.54);
    const col2X = col1X + col1W + 8;
    const col2W = Math.max(100, textAreaW - col1W - 8);

    const writeField = (label: string, value: string, fx: number, fy: number, w: number) => {
      const prefix = `${label}: `;
      doc.font('Helvetica-Bold').fontSize(7.5);
      const labelW = doc.widthOfString(prefix);
      doc.fillColor('#475569').text(prefix, fx, fy, { lineBreak: false });
      doc
        .font('Helvetica')
        .fillColor('#0F172A')
        .text(value || '—', fx + labelW, fy, {
          width: Math.max(20, w - labelW),
          height: 11,
          ellipsis: true,
          lineBreak: false,
        });
    };

    writeField('NOMBRE', fullName, col1X, y + 19, col1W);
    writeField('EDAD / SEXO', `${ageLabel}  |  ${genderLabel}`, col2X, y + 19, col2W);
    writeField('EMPRESA', data.company.name.toUpperCase(), col1X, y + 32, col1W);
    writeField('NO. EMPLEADO', data.patient.employeeNumber || '—', col2X, y + 32, col2W);
    writeField('ÁREA DE TRABAJO', data.patient.workArea || '—', col1X, y + 45, col1W);
    writeField('PUESTO', data.patient.jobTitle || '—', col2X, y + 45, col2W);

    if (patientPhotoPath) {
      const photoBoxW = 50;
      const photoBoxH = 56;
      const photoBoxX = margin + contentW - photoBoxW - 8;
      const photoBoxY = y + 6;
      doc.roundedRect(photoBoxX, photoBoxY, photoBoxW, photoBoxH, 5).fillAndStroke('#FFFFFF', '#CBD5E1');
      try {
        doc.image(patientPhotoPath, photoBoxX + 2, photoBoxY + 2, {
          fit: [photoBoxW - 4, photoBoxH - 4],
          align: 'center',
          valign: 'center',
        });
      } catch {
        // Ignorar foto incompatible
      }
    }

    y += cardH + 8;

    // ─── ANTECEDENTES Y OTOSCOPÍA ──────────────────────────────────────────────
    const deviceMeta = [
      data.device?.serialNumber ? `Serie: ${data.device.serialNumber}` : null,
      data.device?.calibrationCert ? `Cert.: ${data.device.calibrationCert}` : null,
    ].filter(Boolean);
    const deviceLine = data.device
      ? `Audiómetro ${data.device.brand} ${data.device.model}${deviceMeta.length ? ` (${deviceMeta.join(' · ')})` : ''} con calibración certificada: ${formatEsDate(data.device.calibrationDate)}.`
      : 'Audiómetro con calibración anual vigente.';

    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#0B1F44').text('ANTECEDENTES Y EXPLORACIÓN', margin, y);
    y += 11;

    const infoBlock = [
      { label: 'Antecedentes Patológicos', val: formattedPathological },
      { label: 'Otoscopía', val: `OD: ${data.otoscopyRight || 'NORMAL'}   |   OI: ${data.otoscopyLeft || 'NORMAL'}` },
      { label: 'Antecedentes ORL / EPP / Síntomas', val: formattedOrl },
      { label: 'Equipo Utilizado', val: deviceLine },
    ];

    for (const item of infoBlock) {
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#334155').text(`${item.label}: `, margin, y, {
        continued: true,
        width: contentW,
      });
      doc.font('Helvetica').fillColor('#0F172A').text(item.val, { width: contentW });
      y = doc.y + 3;
    }

    y += 5;

    // ─── AUDIOGRAMAS VECTORIALES SEPARADOS (OD / OI) ───────────────────────────
    const gap = 12;
    const chartW = (contentW - gap) / 2;
    const chartH = 182;

    drawAudiogramVector(doc, {
      x: margin,
      y,
      width: chartW,
      height: chartH,
      side: 'right',
      thresholds: data.thresholdsRight,
    });

    drawAudiogramVector(doc, {
      x: margin + chartW + gap,
      y,
      width: chartW,
      height: chartH,
      side: 'left',
      thresholds: data.thresholdsLeft,
    });

    y += chartH + 10;

    // ─── DESCRIPCIÓN, DIAGNÓSTICO Y RECOMENDACIONES ────────────────────────────
    const halfW = (contentW - gap) / 2;

    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#0B1F44').text('DESCRIPCIÓN OÍDO DERECHO:', margin, y);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#0B1F44').text('DESCRIPCIÓN OÍDO IZQUIERDO:', margin + halfW + gap, y);
    y += 10;

    const descStartY = y;
    doc.font('Helvetica').fontSize(7.5).fillColor('#1E293B').text(descRight, margin, descStartY, { width: halfW });
    const rightDescEndY = doc.y;
    doc.font('Helvetica').fontSize(7.5).fillColor('#1E293B').text(descLeft, margin + halfW + gap, descStartY, { width: halfW });
    const leftDescEndY = doc.y;
    y = Math.max(rightDescEndY, leftDescEndY) + 8;

    // Diagnósticos resaltados con altura dinámica (soporta textos largos en 2 líneas sin desbordar)
    doc.font('Helvetica-Bold').fontSize(8.2);
    const diagRightH = doc.heightOfString(diagRight, { width: halfW - 16 });
    const diagLeftH = doc.heightOfString(diagLeft, { width: halfW - 16 });
    const diagBoxH = Math.max(30, Math.max(diagRightH, diagLeftH) + 20);

    const footerY = doc.page.height - 62;
    if (y + diagBoxH + 40 > footerY) {
      doc.addPage();
      y = margin;
    }

    doc.roundedRect(margin, y, halfW, diagBoxH, 5).fillAndStroke('#F1F5F9', '#CBD5E1');
    doc.font('Helvetica-Bold').fontSize(7).fillColor('#475569').text('DIAGNÓSTICO OÍDO DERECHO:', margin + 8, y + 5);
    doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#0B1F44').text(diagRight, margin + 8, y + 15, { width: halfW - 16 });

    doc.roundedRect(margin + halfW + gap, y, halfW, diagBoxH, 5).fillAndStroke('#F1F5F9', '#CBD5E1');
    doc.font('Helvetica-Bold').fontSize(7).fillColor('#475569').text('DIAGNÓSTICO OÍDO IZQUIERDO:', margin + halfW + gap + 8, y + 5);
    doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#0B1F44').text(diagLeft, margin + halfW + gap + 8, y + 15, { width: halfW - 16 });

    y += diagBoxH + 8;

    // Recomendaciones
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#0B1F44').text('RECOMENDACIONES:', margin, y);
    y += 10;
    doc.font('Helvetica').fontSize(7.6).fillColor('#1E293B').text(recs, margin, y, { width: contentW });
    y = doc.y + 10;

    // ─── CERTIFICACIÓN MÉDICA (FIRMA Y SELLO) ──────────────────────────────────
    const sigBlockHeight = 84;
    if (y + sigBlockHeight > footerY - 6) {
      doc.addPage();
      y = margin;
    }

    const sigBoxY = y;
    const sigPath = resolveSafeUploadImage(data.doctor?.signatureUrl, '/uploads/signatures/', 'signatures');
    const stampPath = resolveSafeUploadImage(data.doctor?.stampUrl, '/uploads/stamps/', 'stamps');

    const centerBlockX = margin + contentW * 0.52;
    const centerBlockW = contentW * 0.48;

    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor('#64748B')
      .text('REALIZÓ Y CERTIFICA:', centerBlockX, sigBoxY, { width: centerBlockW, align: 'center' });

    if (sigPath) {
      try {
        doc.image(sigPath, centerBlockX + 24, sigBoxY + 10, { fit: [105, 40], align: 'center', valign: 'center' });
      } catch {
        // Ignorar si la imagen es incompatible
      }
    }
    if (stampPath) {
      try {
        doc.image(stampPath, centerBlockX + centerBlockW - 84, sigBoxY + 9, { fit: [66, 42], align: 'center', valign: 'center' });
      } catch {
        // Ignorar si la imagen es incompatible
      }
    }

    const lineY = sigBoxY + 52;
    doc.strokeColor('#94A3B8').lineWidth(0.7).moveTo(centerBlockX + 20, lineY).lineTo(centerBlockX + centerBlockW - 20, lineY).stroke();

    const docName = data.doctor?.user?.name?.toUpperCase() || 'MÉDICO CERTIFICADOR';
    const specialtyLine = data.doctor?.specialty?.trim() || '';
    const credLine = [
      data.doctor?.licenseId ? `C.P. ${data.doctor.licenseId}` : null,
      data.doctor?.ssaRegistry
        ? /^ssa/i.test(data.doctor.ssaRegistry.trim())
          ? data.doctor.ssaRegistry.trim()
          : `SSA ${data.doctor.ssaRegistry.trim()}`
        : null,
    ]
      .filter(Boolean)
      .join('   ·   ');

    doc
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .fillColor('#0B1F44')
      .text(docName, centerBlockX, lineY + 4, { width: centerBlockW, align: 'center' });
    let docLineY = lineY + 14;
    if (specialtyLine) {
      doc
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .fillColor('#16697A')
        .text(specialtyLine, centerBlockX, docLineY, { width: centerBlockW, align: 'center' });
      docLineY += 9;
    }
    if (credLine) {
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor('#475569')
        .text(credLine, centerBlockX, docLineY, { width: centerBlockW, align: 'center' });
    }

    // ─── PIE DE PÁGINA INSTITUCIONAL Y NORMATIVA ───────────────────────────────
    const prevBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    doc.strokeColor('#E2E8F0').lineWidth(0.7).moveTo(margin, footerY).lineTo(margin + contentW, footerY).stroke();

    const contactBits = [
      data.clinicSettings?.address ? `Domicilio: ${data.clinicSettings.address}` : null,
      data.clinicSettings?.phone ? `Tel: ${data.clinicSettings.phone}` : null,
      data.clinicSettings?.email ? `Correo: ${data.clinicSettings.email}` : null,
    ].filter(Boolean);

    if (contactBits.length > 0) {
      doc
        .font('Helvetica-Bold')
        .fontSize(6.5)
        .fillColor('#334155')
        .text(contactBits.join('   |   '), margin, footerY + 5, { width: contentW, align: 'center', lineBreak: false, ellipsis: true });
    }

    doc
      .font('Helvetica')
      .fontSize(5.8)
      .fillColor('#64748B')
      .text(
        '* Estudio realizado según la NOM-011-STPS-2001: Condiciones de seguridad e higiene en los centros de trabajo donde se genere ruido.\n' +
          '+ Calificación de umbrales de la audición en base a la Clasificación del BIAP (Bureau International d’Audio-Phonologie).',
        margin,
        footerY + 16,
        { width: contentW, align: 'left' }
      );

    doc.page.margins.bottom = prevBottomMargin;

    doc.end();
  });
};
