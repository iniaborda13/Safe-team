import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Load Firebase web config for verifying caller ID tokens via Google Identity Toolkit
interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

let firebaseApiKey = '';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseAppletConfig;
    firebaseApiKey = parsed.apiKey || '';
  }
} catch {
  firebaseApiKey = '';
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_SCAN_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

async function verifyFirebaseIdToken(authHeader?: string): Promise<{ uid: string; email?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !firebaseApiKey) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  try {
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; phoneNumber?: string }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    const isUsernameAccount = Boolean(
      user.email && user.email.toLowerCase().endsWith('@usuarios.canchamed.app')
    );
    if (!user.emailVerified && !user.phoneNumber && !isUsernameAccount) return null;
    return { uid: user.localId, email: user.email };
  } catch {
    return null;
  }
}

const SCAN_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    firstName: { type: 'string', description: 'Nombre/s de la jugadora o jugador. Vacío si no figura.' },
    lastName: { type: 'string', description: 'Apellido/s de la jugadora o jugador. Vacío si no figura.' },
    birthDate: { type: 'string', description: 'Fecha de nacimiento en formato YYYY-MM-DD si aparece, sino cadena vacía.' },
    dniNumber: { type: 'string', description: 'Número de DNI / documento sin espacios innecesarios. Vacío si no figura.' },
    bloodType: {
      type: 'string',
      enum: ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'No especificado'],
      description: 'Grupo sanguíneo y factor si aparece.',
    },
    heightCm: { type: 'number', description: 'Altura en centímetros (ej. 162) si aparece, sino 0.' },
    weightKg: { type: 'number', description: 'Peso en kilogramos (ej. 51.5) si aparece, sino 0.' },
    wingspanCm: { type: 'number', description: 'Envergadura en centímetros (ej. 165) si aparece, sino 0.' },
    allergies: { type: 'string', description: 'Alergias mencionadas (medicamentos, alimentos, picaduras, etc.).' },
    specialDiet: { type: 'string', description: 'Dietas especiales o restricciones alimentarias.' },
    medications: { type: 'string', description: 'Medicaciones habituales o diagnosticadas.' },
    chronicConditions: { type: 'string', description: 'Condiciones médicas o antecedentes (asma, diabetes, epilepsia, cardiopatías, etc.).' },
    previousInjuries: { type: 'string', description: 'Lesiones previas, fracturas, esguinces o cirugías.' },
    allowedMedications: { type: 'string', description: 'Analgésicos o antifebriles autorizados por la familia.' },
    emergencyProtocol: { type: 'string', description: 'Indicaciones ante descompensación o emergencia.' },
    healthInsurance: { type: 'string', description: 'Obra social o prepaga y número de afiliado.' },
    preferredHospital: { type: 'string', description: 'Clínica u hospital de referencia.' },
    pediatricianInfo: { type: 'string', description: 'Nombre y teléfono del pediatra o médico de cabecera.' },
    medicalClearanceExpiry: { type: 'string', description: 'Fecha de vencimiento del apto físico en formato YYYY-MM-DD si figura.' },
    emergencyContacts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          relation: { type: 'string' },
          phone: { type: 'string' },
        },
        required: ['name', 'relation', 'phone'],
      },
    },
    notes: { type: 'string', description: 'Otras observaciones relevantes del documento.' },
  },
  required: [
    'firstName',
    'lastName',
    'birthDate',
    'dniNumber',
    'bloodType',
    'allergies',
    'specialDiet',
    'medications',
    'chronicConditions',
    'previousInjuries',
    'emergencyContacts',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/premium/verify', (req, res) => {
    const rawEnvKeys = process.env.PREMIUM_ACTIVATION_KEYS || '';
    const validKeys = rawEnvKeys
      .split(',')
      .map((k) => k.trim().toUpperCase())
      .filter((k) => k.length >= 6);

    if (validKeys.length === 0) {
      res.status(503).json({
        valid: false,
        error:
          'Todavía no hay claves configuradas en el servidor. Agregá PREMIUM_ACTIVATION_KEYS en Settings > Secrets (separadas por coma).',
      });
      return;
    }

    const body = req.body as { key?: unknown };
    const candidate = typeof body?.key === 'string' ? body.key.trim().toUpperCase() : '';
    if (!candidate || candidate.length > 80) {
      res.status(400).json({ valid: false, error: 'Ingresá una clave de activación válida.' });
      return;
    }

    const candidateHash = crypto.createHash('sha256').update(candidate).digest();
    const matched = validKeys.some((expected) => {
      const expectedHash = crypto.createHash('sha256').update(expected).digest();
      return crypto.timingSafeEqual(candidateHash, expectedHash);
    });

    if (!matched) {
      res.status(403).json({
        valid: false,
        error: 'La clave ingresada no es válida. Revisá que esté escrita correctamente.',
      });
      return;
    }

    res.json({
      valid: true,
      plan: 'premium',
      keyLast4: candidate.slice(-4),
    });
  });

  app.post('/api/scan-medical', async (req, res) => {
    const caller = await verifyFirebaseIdToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Necesitás iniciar sesión con una cuenta verificada para escanear fichas.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'El servicio de escaneo no está configurado. Verificá GEMINI_API_KEY en Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { dataUrl?: unknown; mimeType?: unknown };
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl : '';
    const requestedMime = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';

    const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'El archivo enviado no tiene un formato válido.' });
      return;
    }

    const mimeType = ALLOWED_SCAN_MIME_TYPES.has(requestedMime)
      ? requestedMime
      : match[1].toLowerCase();

    if (!ALLOWED_SCAN_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'Solo se admiten imágenes (JPG, PNG, WebP) o archivos PDF.' });
      return;
    }

    const base64Data = match[2];
    const estimatedBytes = Math.floor((base64Data.length * 3) / 4);
    if (estimatedBytes > 6 * 1024 * 1024) {
      res.status(413).json({ error: 'El archivo supera los 6 MB permitidos para escanear.' });
      return;
    }

    try {
      const contentType = mimeType === 'application/pdf' ? 'document' : 'image';
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Sos un asistente especializado en leer fichas médicas deportivas y DNI argentinos/hispanos manuscritos o impresos. Extraé únicamente los datos que sean legibles en la imagen o PDF; nunca inventes valores faltantes (dejá cadenas vacías o 0 en números si no aparecen). Convertí fechas al formato YYYY-MM-DD (si un DNI dice 15/03/2014 devolvé 2014-03-15). Si una talla está en metros (ej. 1.62 m) convertila a centímetros (162).',
        input: [
          {
            type: contentType,
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: 'Extraé todos los datos personales, medidas físicas (altura en cm, peso en kg, envergadura en cm), datos médicos, vencimiento del apto y contactos de emergencia presentes en este documento.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SCAN_RESPONSE_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({ extracted: parsed });
    } catch (err) {
      console.error('Medical scan error:', err);
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        res.status(502).json({
          error: 'No se pudo autenticar el servicio de lectura automática. Revisá GEMINI_API_KEY en Settings > Secrets.',
        });
        return;
      }
      res.status(502).json({
        error: 'No se pudo leer la ficha automáticamente. Probá con una foto más nítida e iluminada.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Safe Team server listening on port ${PORT}`);
  });
}

void startServer();
