import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.routes';
import companyRoutes from './routes/company.routes';
import doctorRoutes from './routes/doctor.routes';
import contractRoutes from './routes/contract.routes';
import financeRoutes from './routes/finance.routes';
import consultationRoutes from './routes/consultation.routes';
import userRoutes from './routes/user.routes';
import patientRoutes from './routes/patient.routes';
import audiometryDeviceRoutes from './routes/audiometryDevice.routes';
import clinicSettingsRoutes from './routes/clinicSettings.routes';
import audiometryRoutes from './routes/audiometry.routes';
import consentRoutes from './routes/consent.routes';
import multer from 'multer';
import publicRoutes from './routes/public.routes';
import portalRoutes from './routes/portal.routes';
import questionnaireRoutes from './routes/questionnaire.routes';
import { logger, morganStream } from './utils/logger';

dotenv.config();

const app: Express = express();

// Middlewares de Seguridad y Logs
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors());
app.use(
  morgan(
    process.env.NODE_ENV === 'production'
      ? ':remote-addr - :remote-user [:date[clf]] ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent" - :response-time ms'
      : ':method :url :status :res[content-length] - :response-time ms',
    { stream: morganStream }
  )
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Bloquear acceso HTTP público a firmas manuscritas de consentimientos (solo accesibles vía PDF autenticado)
app.use('/uploads/consents', (_req: Request, res: Response) => {
  res.status(404).json({ message: 'Recurso no disponible públicamente' });
});

// Servir archivos estáticos subidos con cabeceras defensivas contra ejecución de scripts
app.use(
  '/uploads',
  express.static(path.join(__dirname, '../uploads'), {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', 'sandbox');
    },
  })
);

// Enrutadores Principales
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/consultations', consultationRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/audiometry-devices', audiometryDeviceRoutes);
app.use('/api/clinic-settings', clinicSettingsRoutes);
app.use('/api/audiometries', audiometryRoutes);
app.use('/api/consents', consentRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/questionnaires', questionnaireRoutes);

// Endpoint de Salud / Prueba
app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    message: 'Medical System Backend API is healthy',
    timestamp: new Date().toISOString(),
  });
});

// Middleware Global de Manejo y Registro de Errores
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ message: `Error al subir archivo: ${err.message}` });
    return;
  }

  if (err.message && (err.message.includes('Formato no soportado') || err.message.includes('deben ser imágenes'))) {
    res.status(400).json({ message: err.message });
    return;
  }

  const sanitizedBody =
    req.body && typeof req.body === 'object'
      ? Object.fromEntries(
          Object.entries(req.body as Record<string, unknown>).map(([k, v]) => [
            k,
            /password|token|signature/i.test(k) ? '[REDACTED]' : v,
          ])
        )
      : undefined;

  logger.error(`Error no controlado en ${req.method} ${req.url}: ${err.message}`, {
    stack: err.stack,
    url: req.url,
    method: req.method,
    body: sanitizedBody,
  });

  res.status(500).json({
    message: 'Error interno del servidor',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

export default app;
