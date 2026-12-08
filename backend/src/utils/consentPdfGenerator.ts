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
  };
  clinicSettings?: {
    serviceName: string;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
}

const formatEsDateTime = (dt: Date): string =>
  dt.toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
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

export const generateConsentPdfBuffer = (data: ConsentPdfData): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const margin = 48;
    const contentW = doc.page.width - margin * 2;

    // Encabezado
    doc.roundedRect(margin, margin, contentW, 50, 8).fill('#0A2540');
    doc
      .font('Helvetica-Bold')
      .fontSize(13.5)
      .fillColor('#FFFFFF')
      .text('CONSENTIMIENTO INFORMADO — ESTUDIO AUDIOMÉTRICO', margin + 16, margin + 12, {
        width: contentW - 32,
      });
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#34D399')
      .text(
        (data.clinicSettings?.serviceName || 'SERVICIOS DE SALUD OCUPACIONAL').toUpperCase(),
        margin + 16,
        margin + 31
      );

    let y = margin + 68;

    // Datos del trabajador
    const fullName = `${data.patient.firstName} ${data.patient.lastName}`.trim().toUpperCase();
    const ageLabel = computeAge(data.patient.dateOfBirth, data.signedAt);

    doc.roundedRect(margin, y, contentW, 74, 8).fillAndStroke('#F8FAFC', '#CBD5E1');
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor('#0A2540')
      .text('DATOS DEL TRABAJADOR', margin + 14, y + 10);

    const writeField = (label: string, val: string, fx: number, fy: number, w: number) => {
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475569').text(`${label}: `, fx, fy, {
        continued: true,
        width: w,
      });
      doc.font('Helvetica').fillColor('#0F172A').text(val || '—');
    };

    writeField('NOMBRE COMPLETO', fullName, margin + 14, y + 26, contentW * 0.58);
    writeField('EDAD', ageLabel, margin + contentW * 0.64, y + 26, contentW * 0.32);
    writeField('EMPRESA', data.company.name.toUpperCase(), margin + 14, y + 42, contentW * 0.58);
    writeField('NO. EMPLEADO', data.patient.employeeNumber || '—', margin + contentW * 0.64, y + 42, contentW * 0.32);
    writeField('ÁREA DE TRABAJO', data.patient.workArea || '—', margin + 14, y + 57, contentW * 0.58);
    writeField('FECHA DE FIRMA', formatEsDateTime(data.signedAt), margin + contentW * 0.64, y + 57, contentW * 0.32);

    y += 96;

    // Texto legal de consentimiento
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#0A2540')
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

    y = doc.y + 44;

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
      .fillColor('#0A2540')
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
      .text(`Folio de consentimiento: ${data.id} · Registrado el ${formatEsDateTime(data.signedAt)} UTC`, margin, y + 36, {
        width: contentW,
        align: 'center',
      });

    // Pie de página
    const footerY = doc.page.height - 64;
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
        .text(contactBits.join('   |   '), margin, footerY + 8, { width: contentW, align: 'center' });
    }

    doc.end();
  });
};
