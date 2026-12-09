import api from '../services/api';

const isMobileDevice = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isTouchMac =
    typeof document !== 'undefined' &&
    /Macintosh/i.test(ua) &&
    'ontouchend' in document;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua) || isTouchMac;
};

const renderLoadingTab = (tab: Window, filename: string) => {
  try {
    tab.document.open();
    tab.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Cargando PDF...</title>
  <style>
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:#0B1F44; color:#F8FAFC; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; text-align:center; }
    .card { background:#0F1D36; border:1px solid #1E3256; border-radius:20px; padding:28px 24px; max-width:340px; width:100%; box-shadow:0 20px 45px rgba(0,0,0,.35); }
    .spinner { width:38px; height:38px; border:3px solid rgba(79,164,184,.25); border-top-color:#D4A53E; border-radius:50%; margin:0 auto 16px; animation:spin .8s linear infinite; }
    h1 { font-size:16px; margin:0 0 6px; font-weight:700; }
    p { font-size:13px; margin:0; color:#94A3B8; word-break:break-word; }
    @keyframes spin { to { transform:rotate(360deg); } }
  </style>
</head>
<body>
  <div class="card">
    <div class="spinner"></div>
    <h1>Generando documento PDF...</h1>
    <p>${filename.replace(/[<>&"']/g, '')}</p>
  </div>
</body>
</html>`);
    tab.document.close();
  } catch {
    // Algunos navegadores móviles restringen escritura en about:blank; no es crítico
  }
};

/**
 * Descarga o abre un PDF protegido por JWT de forma segura tanto en escritorio
 * como en navegadores móviles (iOS Safari, Chrome Android y WebViews).
 *
 * IMPORTANTE: debe invocarse directamente desde el evento click/tap del usuario
 * para preservar el gesto de usuario antes del `await` en dispositivos móviles.
 */
export const openOrDownloadPdf = async (endpoint: string, filename: string): Promise<void> => {
  const mobile = isMobileDevice();
  // En móvil abrimos la pestaña de forma síncrona ANTES del await para que
  // iOS Safari / Chrome Mobile no bloqueen la apertura del visor PDF nativo.
  let previewTab: Window | null = null;
  if (mobile) {
    previewTab = window.open('', '_blank');
    if (previewTab) {
      renderLoadingTab(previewTab, filename);
    }
  }

  try {
    const response = await api.get(endpoint, {
      responseType: 'blob',
      timeout: 45000,
    });

    const contentType = String(response.headers?.['content-type'] || 'application/pdf').toLowerCase();
    const rawBlob = response.data instanceof Blob
      ? response.data
      : new Blob([response.data], { type: 'application/pdf' });

    // Si el servidor devolvió JSON de error dentro de un blob, extraer el mensaje
    if (contentType.includes('application/json')) {
      const text = await rawBlob.text();
      let message = 'No se pudo generar el documento PDF.';
      try {
        const parsed = JSON.parse(text);
        if (parsed?.message) message = String(parsed.message);
      } catch {
        // Ignorar JSON inválido
      }
      throw new Error(message);
    }

    const pdfBlob = new Blob([rawBlob], { type: 'application/pdf' });
    const blobUrl = URL.createObjectURL(pdfBlob);

    if (mobile) {
      if (previewTab && !previewTab.closed) {
        previewTab.location.replace(blobUrl);
      } else {
        // Fallback si el navegador in-app bloqueó window.open: navegar o abrir enlace directo
        const link = document.createElement('a');
        link.href = blobUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } else {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    // Mantener vivo el blob URL 5 minutos para que visores móviles / gestores de descarga
    // puedan leer y compartir el PDF sin toparse con un recurso revocado prematuramente.
    setTimeout(() => URL.revokeObjectURL(blobUrl), 300_000);
  } catch (err) {
    if (previewTab && !previewTab.closed) {
      previewTab.close();
    }
    throw err;
  }
};
