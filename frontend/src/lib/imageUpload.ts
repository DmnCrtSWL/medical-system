import api from '../services/api';

/**
 * Resuelve rutas relativas de `/uploads/...` a la URL completa del backend.
 */
export const resolveUploadUrl = (url?: string | null): string => {
  if (!url) return '';
  if (url.startsWith('http') || url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  const normalized = url.startsWith('/') ? url : `/${url}`;
  const apiBase = api.defaults.baseURL || '';
  if (apiBase.startsWith('http')) {
    return `${apiBase.replace(/\/api\/?$/, '')}${normalized}`;
  }
  return normalized;
};

/**
 * Comprime y convierte cualquier foto de cámara o galería a un archivo JPEG
 * ligero (máx. 600px) 100% compatible con PDFKit y rápido de subir en red móvil.
 */
export const compressImageToJpeg = async (
  file: File,
  maxDimension = 600,
  quality = 0.85
): Promise<File> => {
  const bitmapOrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objUrl;
  });

  const { naturalWidth: w, naturalHeight: h } = bitmapOrImg;
  const scale = Math.min(1, maxDimension / Math.max(w, h, 1));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(bitmapOrImg, 0, 0, targetW, targetH);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
  );
  if (!blob) return file;

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto-trabajador';
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
};
