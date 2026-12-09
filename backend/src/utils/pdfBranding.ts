import fs from 'fs';
import path from 'path';

export const PDF_BRAND = {
  navy: '#0B1F44',
  navyMid: '#112D63',
  petrol: '#16697A',
  gold: '#C8942A',
  goldLight: '#E0BC6B',
  slateDark: '#0F172A',
  slateBody: '#334155',
  slateMuted: '#64748B',
  surfaceLight: '#F8FAFC',
  border: '#CBD5E1',
} as const;

export interface PdfClinicBranding {
  serviceName?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
}

export const resolveSafeLogoFile = (url: string | null | undefined): string | null => {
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

export interface CollaborativeHeaderOptions {
  x: number;
  y: number;
  width: number;
  height?: number;
  title: string;
  titleFontSize?: number;
  subtitle: string;
  metaLine?: string;
  clinicLogoUrl?: string | null;
  companyLogoUrl?: string | null;
  slotWidth?: number;
  slotHeight?: number;
}

/**
 * Dibuja el membrete corporativo unificado con paleta ejecutiva (Marino Real + filete Dorado)
 * e integra los logotipos del proveedor médico y de la empresa cliente lado a lado al mismo nivel
 * dentro de un lockup colaborativo equilibrado.
 */
export const drawCollaborativePdfHeader = (
  doc: PDFKit.PDFDocument,
  opts: CollaborativeHeaderOptions
): number => {
  const {
    x,
    y,
    width,
    height = 54,
    title,
    titleFontSize = 13,
    subtitle,
    metaLine,
    clinicLogoUrl,
    companyLogoUrl,
    slotWidth = 62,
    slotHeight = 34,
  } = opts;

  doc.roundedRect(x, y, width, height, 8).fill(PDF_BRAND.navy);
  // Filete dorado corporativo inferior del membrete
  doc.rect(x + 10, y + height - 2, width - 20, 2).fill(PDF_BRAND.gold);

  const clinicLogoPath = resolveSafeLogoFile(clinicLogoUrl);
  const companyLogoPath = resolveSafeLogoFile(companyLogoUrl);

  const titleX = x + 14;
  let textMaxW = width - 28;

  const pillH = Math.min(40, height - 14);
  const pillY = y + Math.round((height - 2 - pillH) / 2);

  if (clinicLogoPath && companyLogoPath) {
    const dividerGap = 12;
    const padX = 8;
    const pillW = padX * 2 + slotWidth * 2 + dividerGap;
    const pillX = x + width - pillW - 8;

    doc.roundedRect(pillX, pillY, pillW, pillH, 7).fill('#FFFFFF');
    const dividerX = pillX + padX + slotWidth + dividerGap / 2;
    doc
      .save()
      .strokeColor(PDF_BRAND.border)
      .lineWidth(0.75)
      .moveTo(dividerX, pillY + 7)
      .lineTo(dividerX, pillY + pillH - 7)
      .stroke()
      .restore();

    const imgY = pillY + (pillH - slotHeight) / 2;
    try {
      doc.image(clinicLogoPath, pillX + padX, imgY, {
        fit: [slotWidth, slotHeight],
        align: 'center',
        valign: 'center',
      });
    } catch {
      // Ignorar logo incompatible
    }
    try {
      doc.image(companyLogoPath, dividerX + dividerGap / 2, imgY, {
        fit: [slotWidth, slotHeight],
        align: 'center',
        valign: 'center',
      });
    } catch {
      // Ignorar logo incompatible
    }
    textMaxW = pillX - titleX - 12;
  } else if (clinicLogoPath || companyLogoPath) {
    const singleLogo = clinicLogoPath || companyLogoPath;
    const pillW = slotWidth + 16;
    const pillX = x + width - pillW - 8;

    doc.roundedRect(pillX, pillY, pillW, pillH, 7).fill('#FFFFFF');
    if (singleLogo) {
      try {
        doc.image(singleLogo, pillX + 8, pillY + (pillH - slotHeight) / 2, {
          fit: [slotWidth, slotHeight],
          align: 'center',
          valign: 'center',
        });
      } catch {
        // Ignorar logo incompatible
      }
    }
    textMaxW = pillX - titleX - 12;
  }

  const safeW = Math.max(150, textMaxW);

  if (metaLine) {
    doc
      .font('Helvetica-Bold')
      .fontSize(titleFontSize)
      .fillColor('#FFFFFF')
      .text(title, titleX, y + 8, { width: safeW, ellipsis: true, lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.6)
      .fillColor(PDF_BRAND.goldLight)
      .text(subtitle.toUpperCase(), titleX, y + 25, { width: safeW, ellipsis: true, lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#CBD5E1')
      .text(metaLine, titleX, y + 37, { width: safeW, ellipsis: true, lineBreak: false });
  } else {
    doc
      .font('Helvetica-Bold')
      .fontSize(titleFontSize)
      .fillColor('#FFFFFF')
      .text(title, titleX, y + 12, { width: safeW, ellipsis: true, lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .fillColor(PDF_BRAND.goldLight)
      .text(subtitle.toUpperCase(), titleX, y + 31, { width: safeW, ellipsis: true, lineBreak: false });
  }

  return y + height;
};
