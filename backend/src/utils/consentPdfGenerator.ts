import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';

export const DEFAULT_CONSENT_TEMPLATE =
  'Por medio del presente documento, declaro que he sido informado(a) de manera clara y comprensible sobre la realización del estudio de Audiometría Ocupacional, su propósito preventivo conforme a la NOM-011-STPS-2001 y el carácter confidencial de los resultados médicos obtenidos. Otorgo mi consentimiento libre y voluntario para la práctica del estudio y el resguardo de la información clínica correspondiente.';

export interface ConsentPdfData {
  id: string;
  signedAt: Date;
  consentText: string;
  signatureUrl?: string | null;
  patient: {
    firstName: string;
    lastName: string;
    employeeNumber?: string | null;
    dateOfBirth?: Date | null;
    workArea?: string | null;
    jobTitle?: string | null;
  };
  company: {
    name: string;
    logoUrl?: string | null;
  };
  clinicSettings?: {
    serviceName: string;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    logoUrl?: string | null;
  } | null;
}

const APP_TIMEZONE = process.env.APP_TIMEZONE || 'America/Mexico_City';

const formatEsDateTime = (dt: Date): string =>
  dt.toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: APP_TIMEZONE,
  });

const computeAge = (dob?: Date | null, refDate: Date = new Date()): string => {
  if (!dob) return 'N/D';
  let age = refDate.getUTCFullYear() - dob.getUTCFullYear();
  const m = refDate.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && refDate.getUTCDate() < dob.getUTCDate())) age--;
  return age >= 0 ? `${age} años` : 'N/D';
};

const resolveSafeConsentSignature = (url: string | null | undefined): string | null => {
  if (!url || !url.startsWith('/uploads/consents/')) return null;
  try {
    const baseDir = path.resolve(__dirname, '../../uploads/consents');
    const filename = path.basename(url);
    if (!filename || filename === '.' || filename === '..') return null;
    if (path.extname(filename).toLowerCase() !== '.png') return null;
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

const resolveSafeLogo = (url: string | null | undefined): string | null => {
  if (!url || !url.startsWith('/uploads/logos/')) return null;
  try {
    const baseDir = path.resolve(__dirname, '../../uploads/logos');
    const filename = path.basename(url);
    if (!filename || filename === '.' || filename === '..') return null;
    const ext = path.extname(filename).toLowerCase();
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

export const generateConsentPdfBuffer = (data: ConsentPdfData): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const margin = 48;
    const contentW = doc.page.width - margin * 2;

    // Encabezado colaborativo con lockup dual de logos al mismo nivel
    const headerH = 54;
    doc.roundedRect(margin, margin, contentW, headerH, 8).fill('#0B1F44');
    // Filete dorado corporativo inferior del membrete
    doc.rect(margin + 10, margin + headerH - 2, contentW - 20, 2).fill('#C8942A');

    const clinicLogoPath = resolveSafeLogo(data.clinicSettings?.logoUrl);
    const companyLogoPath = resolveSafeLogo(data.company?.logoUrl);

    const titleX = margin + 14;
    let textMaxW = contentW - 28;

    const pillH = 40;
    const pillY = margin + 6;
    const slotW = 60;
    const slotH = 34;

    if (clinicLogoPath && companyLogoPath) {
      const dividerGap = 12;
      const padX = 8;
      const pillW = padX * 2 + slotW * 2 + dividerGap;
      const pillX = margin + contentW - pillW - 8;

      doc.roundedRect(pillX, pillY, pillW, pillH, 7).fill('#FFFFFF');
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
        // Ignorar
      }
      try {
        doc.image(companyLogoPath, dividerX + dividerGap / 2, pillY + (pillH - slotH) / 2, {
          fit: [slotW, slotH],
          align: 'center',
          valign: 'center',
        });
      } catch {
        // Ignorar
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
          // Ignorar
        }
      }
      textMaxW = pillX - titleX - 12;
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#FFFFFF')
      .text('CONSENTIMIENTO INFORMADO — AUDIOMETRÍA', titleX, margin + 12, {
        width: Math.max(150, textMaxW),
        lineBreak: false,
        ellipsis: true,
      });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .fillColor('#E0BC6B')
      .text(
        (data.clinicSettings?.serviceName || 'SERVICIOS DE SALUD OCUPACIONAL').toUpperCase(),
        titleX,
        margin + 31,
        { width: Math.max(150, textMaxW), lineBreak: false, ellipsis: true }
      );

    let y = margin + headerH + 14;

    // Datos del trabajador
    const fullName = `${data.patient.firstName} ${data.patient.lastName}`.trim().toUpperCase();
    const ageLabel = computeAge(data.patient.dateOfBirth, data.signedAt);

    doc.roundedRect(margin, y, contentW, 82, 8).fillAndStroke('#F8FAFC', '#CBD5E1');
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor('#0B1F44')
      .text('DATOS DEL TRABAJADOR', margin + 14, y + 10);

    const writeField = (label: string, val: string, fx: number, fy: number, w: number) => {
      const prefix = `${label}: `;
      doc.font('Helvetica-Bold').fontSize(8);
      const labelW = doc.widthOfString(prefix);
      doc.fillColor('#475569').text(prefix, fx, fy, { lineBreak: false });
      doc
        .font('Helvetica')
        .fillColor('#0F172A')
        .text(val || '—', fx + labelW, fy, {
          width: Math.max(20, w - labelW),
          height: 12,
          ellipsis: true,
          lineBreak: false,
        });
    };

    writeField('NOMBRE COMPLETO', fullName, margin + 14, y + 26, contentW * 0.56);
    writeField('EDAD', ageLabel, margin + contentW * 0.60, y + 26, contentW * 0.37);
    writeField('EMPRESA', data.company.name.toUpperCase(), margin + 14, y + 43, contentW * 0.56);
    writeField('NO. EMPLEADO', data.patient.employeeNumber || '—', margin + contentW * 0.60, y + 43, contentW * 0.37);
    writeField('ÁREA DE TRABAJO', data.patient.workArea || '—', margin + 14, y + 60, contentW * 0.56);
    writeField('FECHA', formatEsDateTime(data.signedAt), margin + contentW * 0.60, y + 60, contentW * 0.37);

    y += 102;

    // Texto legal de consentimiento
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#0B1F44')
      .text('DECLARACIÓN DE CONSENTIMIENTO', margin, y);
    y += 16;

    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#1E293B')
      .text(data.consentText || DEFAULT_CONSENT_TEMPLATE, margin, y, {
        width: contentW,
        align: 'justify',
        lineGap: 4,
      });

    y = doc.y + 32;

    const footerY = doc.page.height - 64;
    if (y + 160 > footerY - 10) {
      doc.addPage();
      y = margin;
    }

    // Bloque de firma digital
    const sigBoxW = 280;
    const sigBoxX = (doc.page.width - sigBoxW) / 2;
    const sigPath = resolveSafeConsentSignature(data.signatureUrl);

    doc.roundedRect(sigBoxX, y, sigBoxW, 100, 8).fillAndStroke('#FFFFFF', '#CBD5E1');
    if (sigPath) {
      try {
        doc.image(sigPath, sigBoxX + 20, y + 10, {
          fit: [sigBoxW - 40, 78],
          align: 'center',
          valign: 'center',
        });
      } catch {
        // Ignorar imagen incompatible
      }
    }

    y += 112;
    doc
      .strokeColor('#64748B')
      .lineWidth(0.8)
      .moveTo(sigBoxX + 20, y)
      .lineTo(sigBoxX + sigBoxW - 20, y)
      .stroke();

    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#0B1F44')
      .text(fullName, sigBoxX, y + 6, { width: sigBoxW, align: 'center' });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#475569')
      .text('FIRMA DIGITAL DE CONFORMIDAD DEL TRABAJADOR', sigBoxX, y + 19, {
        width: sigBoxW,
        align: 'center',
      });
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor('#64748B')
      .text(
        `Folio de consentimiento: ${data.id} · Registrado el ${formatEsDateTime(data.signedAt)} (${APP_TIMEZONE})`,
        margin,
        y + 36,
        {
          width: contentW,
          align: 'center',
        }
      );

    // Pie de página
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
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#475569')
        .text(contactBits.join('   |   '), margin, footerY + 8, { width: contentW, align: 'center', lineBreak: false, ellipsis: true });
    }

    doc.page.margins.bottom = prevBottomMargin;

    doc.end();
  });
};
