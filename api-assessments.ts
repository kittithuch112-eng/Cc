import { createClient } from '@supabase/supabase-js';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createHmac, timingSafeEqual, sign as rsaSign } from 'node:crypto';
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

const SYMPTOMS: Record<string, string> = {
  fever_headache: 'ไข้ / ปวดหัว',
  period_pain: 'ปวดประจำเดือน',
  stomach: 'ปวดท้อง (ไม่ใช่ปวดท้องประจำเดือน)',
  diarrhea: 'ท้องเสีย',
  bloating: 'แน่นท้อง (รู้สึกเหมือนมีลม)',
  wound: 'เป็นแผล',
  allergy: 'ภูมิแพ้',
  nausea: 'คลื่นไส้ / อาเจียน',
  runny_nose: 'น้ำมูก',
  cough: 'ไอ',
  muscle_pain: 'ปวดเมื่อยกล้ามเนื้อ',
  other: 'อื่น ๆ'
};

const COOKIE_NAME = 'medsafe_assessment_session';
const SESSION_TTL_SECONDS = 30 * 60;
let cachedGoogleToken: { value: string; expiresAt: number } | null = null;

type AssessmentSession = { studentCode: string; exp: number; purpose: 'assessment' };

async function allowed(key: string, limit = 12): Promise<boolean> {
  const secret = getSessionSecret();

  // Hash IP/student identifier before storing it in Supabase.
  const rateKey = createHmac('sha256', secret)
    .update(`medsafe-rate:${key}`)
    .digest('hex');

  const { data, error } = await supabaseAdmin.rpc(
    'medsafe_check_rate_limit',
    {
      p_key: rateKey,
      p_limit: limit,
      p_window_seconds: 600
    }
  );

  if (error) {
    console.error('Rate limit database check failed:', error.message);
    throw new Error('Rate limit service unavailable');
  }

  return data === true;
}

function getSessionSecret() {
  const secret = process.env.MEDSAFE_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('MEDSAFE_SESSION_SECRET is missing or too short');
  return secret;
}

function getGoogleConfig() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  const serviceEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const sheetName = process.env.GOOGLE_SHEETS_SHEET_NAME || 'ServiceRecords';
  if (!spreadsheetId || !/^[A-Za-z0-9_-]+$/.test(spreadsheetId)) throw new Error('Google spreadsheet ID is missing or invalid');
  if (!serviceEmail || !privateKey?.includes('BEGIN PRIVATE KEY')) throw new Error('Google service account credentials are missing');
  return { spreadsheetId, serviceEmail, privateKey, sheetName };
}

function sameOrigin(req: NextApiRequest) {
  const origin = req.headers.origin;
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  if (!origin || !host) return false;
  try { return new URL(origin).host.toLowerCase() === host.toLowerCase(); }
  catch { return false; }
}

function readCookie(req: NextApiRequest): string | null {
  const prefix = `${COOKIE_NAME}=`;

  const item = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  if (!item) return null;

  try {
    return decodeURIComponent(item.slice(prefix.length));
  } catch {
    return null;
  }
}

function signSession(session: AssessmentSession, secret: string): string {
  const payload = base64url(JSON.stringify(session));
  const signature = createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

function verifySession(token: string | null, secret: string): AssessmentSession | null {
  if (!token) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;
  const expected = createHmac('sha256', secret).update(payload).digest();
  const received = Buffer.from(signature, 'base64url');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AssessmentSession;
    if (typeof session.studentCode !== 'string' || session.purpose !== 'assessment' ||
        typeof session.exp !== 'number' || session.exp <= Math.floor(Date.now() / 1000)) return null;
    return session;
  } catch { return null; }
}

function setSessionCookie(res: NextApiResponse, token: string) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/api/assessments; Max-Age=${SESSION_TTL_SECONDS}${secure}`);
}

function clearSessionCookie(res: NextApiResponse) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/api/assessments; Max-Age=0${secure}`);
}

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString('base64url');
}

async function getGoogleAccessToken(email: string, privateKey: string) {
  if (cachedGoogleToken && cachedGoogleToken.expiresAt > Date.now() + 60_000) return cachedGoogleToken.value;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64url(JSON.stringify({
    iss: email,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const unsigned = `${header}.${claim}`;
  const signature = rsaSign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url');
  const assertion = `${unsigned}.${signature}`;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  if (!response.ok) throw new Error('Google OAuth token request failed');
  const data = await response.json() as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error('Google OAuth response did not include an access token');
  cachedGoogleToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 };
  return data.access_token;
}

function safeCell(value: string) {
  const cleaned = value.replace(/\u0000/g, '').slice(0, 16000);
  return /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
}

async function appendToGoogleSheet(input: {
  studentCode: string; symptom: string; details: string; emergency: boolean;
}) {
  const { spreadsheetId, serviceEmail, privateKey, sheetName } = getGoogleConfig();
  const token = await getGoogleAccessToken(serviceEmail, privateKey);
  const range = `${sheetName}!A:G`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  const values = [[
    new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).format(new Date()),
    safeCell(input.studentCode),
    safeCell(input.symptom),
    safeCell(input.details),
    input.emergency ? 'เร่งด่วน' : 'รอตรวจสอบ',
    'รอผู้ดูแลตรวจสอบ',
    'Student Health Portal'
  ]];
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ majorDimension: 'ROWS', values })
  });
  if (!response.ok) {
    // Do not return Google response details because they may contain internal configuration.
    throw new Error(`Google Sheets append failed (${response.status})`);
  }
  return await response.json() as { updates?: { updatedRange?: string } };
}
async function saveAssessmentToSupabase(input: {
  requestKey: string;
  studentCode: string;
  symptoms: string[];
  details: string;
  emergency: boolean;
}) {
  const { data, error } = await supabaseAdmin
    .from('symptom_assessments')
    .insert({
      request_key: input.requestKey,
      student_id: null,
      student_code: input.studentCode,
      symptoms: input.symptoms,
      symptom_details: input.details,
      emergency_flag: input.emergency,
      assessment_status: 'pending'
    })
    .select('id')
    .single();

  if (error) {
    console.error('Supabase assessment insert failed:', error.message);
    throw new Error('Supabase assessment insert failed');
  }

  return data;
}

export const config = { api: { bodyParser: { sizeLimit: '32kb' } } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!sameOrigin(req)) return res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });

    try {
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (Array.isArray(forwarded)
      ? forwarded[0]
      : forwarded?.split(',')[0]
    ) || req.socket.remoteAddress || 'unknown';

    if (!(await allowed(ip.trim(), 20))) {
      return res.status(429).json({
        error: 'ใช้งานบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่'
      });
    }

    const sessionSecret = getSessionSecret();
    const action = req.body?.action;

    if (action === 'logout') {
      clearSessionCookie(res);
      return res.status(200).json({ ok: true });
    }

    if (action === 'verify') {
      const studentCode = typeof req.body?.studentCode === 'string' ? req.body.studentCode.trim() : '';
      if (!/^[A-Za-z0-9-]{3,30}$/.test(studentCode)) {
        return res.status(400).json({ error: 'กรุณากรอกรหัสนักเรียนให้ถูกต้อง' });
      }
      if (!(await allowed(`${ip.trim()}:${studentCode}`, 5))) {
        return res.status(429).json({ error: 'ลองกรอกรหัสบ่อยเกินไป กรุณารอสักครู่' });
      }
      const session: AssessmentSession = {
        studentCode,
        exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
        purpose: 'assessment'
      };
      setSessionCookie(res, signSession(session, sessionSecret));
      return res.status(200).json({ ok: true, expiresIn: SESSION_TTL_SECONDS });
    }

    if (action !== 'submit') return res.status(400).json({ error: 'คำขอไม่ถูกต้อง' });

    const session = verifySession(readCookie(req), sessionSecret);
    if (!session) return res.status(401).json({ error: 'หมดเวลาการใช้งาน กรุณากรอกรหัสนักเรียนอีกครั้ง' });
    if (!(await allowed(`${ip.trim()}:${session.studentCode}`, 5))) {
      return res.status(429).json({ error: 'ส่งแบบประเมินบ่อยเกินไป กรุณารอสักครู่' });
    }

    const rawSymptomIds: unknown[] = Array.isArray(req.body?.symptomIds)
      ? req.body.symptomIds
      : typeof req.body?.symptomId === 'string' ? [req.body.symptomId] : [];
    const symptomIds: string[] = Array.from(new Set(rawSymptomIds.filter((id): id is string => typeof id === 'string')));
    const symptomLabels = symptomIds.map(id => SYMPTOMS[id]);
    const details = typeof req.body?.details === 'string' ? req.body.details.trim() : '';
    const emergencyFlag = req.body?.emergencyFlag === true;
    if (symptomIds.length < 1 || symptomIds.length > Object.keys(SYMPTOMS).length || symptomLabels.some(label => !label) || !details || details.length > 16000) {
      return res.status(400).json({ error: 'ข้อมูลแบบประเมินไม่ครบถ้วนหรือยาวเกินกำหนด' });
    }
    const requestKey =
      typeof req.body?.requestKey === 'string'
        ? req.body.requestKey.trim()
        : '';

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(requestKey)) {
      return res.status(400).json({
        error: 'รหัสคำขอไม่ถูกต้อง กรุณาลองส่งข้อมูลใหม่'
      });
    }

    // 1. Claim requestKey before writing to Google Sheets.
    const { error: claimError } = await supabaseAdmin
      .from('medsafe_idempotency')
      .insert({
        request_key: requestKey,
        student_code: session.studentCode,
        status: 'processing'
      });

    if (claimError) {
      // 23505 = duplicate request_key
      if (claimError.code === '23505') {
        const { data: existing, error: lookupError } =
          await supabaseAdmin
            .from('medsafe_idempotency')
            .select('student_code, status, response_data')
            .eq('request_key', requestKey)
            .maybeSingle();

        if (lookupError || !existing) {
          throw new Error('Idempotency lookup failed');
        }

        // Prevent another student from reusing this requestKey.
        if (existing.student_code !== session.studentCode) {
          return res.status(409).json({
            error: 'รหัสคำขอไม่ตรงกับบัญชีผู้ใช้งาน'
          });
        }

        // Already completed: return the previous response.
        if (existing.status === 'completed') {
          return res.status(200).json(
            existing.response_data || { ok: true, duplicate: true }
          );
        }

        // Failed: outcome may be uncertain; do not append again automatically.
        if (existing.status === 'failed') {
          return res.status(409).json({
            error: 'คำขอนี้เกิดข้อผิดพลาด กรุณาติดต่อผู้ดูแลเพื่อตรวจสอบก่อนส่งใหม่'
          });
        }

        // Still processing: do not append again.
        return res.status(409).json({
          error: 'คำขอนี้กำลังดำเนินการ กรุณารอสักครู่แล้วลองอีกครั้ง'
        });
      }

      console.error('Idempotency claim failed:', claimError.message);
      throw new Error('Idempotency claim failed');
    }

    // 2. Save assessment to Supabase first, then Google Sheets.
    let supabaseAssessmentId: string | null = null;

    try {
      const assessment = await saveAssessmentToSupabase({
        requestKey,
        studentCode: session.studentCode,
        symptoms: symptomIds,
        details,
        emergency: emergencyFlag
      });

      supabaseAssessmentId = assessment.id;

      // 3. Append to Google Sheets.
      const result = await appendToGoogleSheet({
        studentCode: session.studentCode,
        symptom: symptomLabels.join(', '),
        details,
        emergency: emergencyFlag
      });

      // 4. Mark the request as completed.
      const responseData = {
        ok: true,
        assessmentId: supabaseAssessmentId,
        createdAt: new Date().toISOString(),
        range: result.updates?.updatedRange || null
      };

      const { data: updatedRows, error: updateError } =
        await supabaseAdmin
          .from('medsafe_idempotency')
          .update({
            status: 'completed',
            response_data: responseData
          })
          .eq('request_key', requestKey)
          .eq('status', 'processing')
          .select('request_key');

      if (updateError || !updatedRows || updatedRows.length !== 1) {
        console.error(
          'Idempotency completion update failed:',
          updateError?.message || 'No row updated'
        );

        return res.status(500).json({
          error: 'บันทึกข้อมูลแล้ว แต่ยืนยันสถานะไม่สำเร็จ กรุณาติดต่อผู้ดูแลและอย่าส่งแบบประเมินซ้ำ'
        });
      }

      return res.status(201).json(responseData);

    } catch (error) {
      const { error: failUpdateError } = await supabaseAdmin
        .from('medsafe_idempotency')
        .update({
          status: 'failed',
          response_data: {
            assessmentId: supabaseAssessmentId,
            stage: supabaseAssessmentId
              ? 'supabase_saved_sheets_uncertain'
              : 'supabase_save_failed'
          }
        })
        .eq('request_key', requestKey)
        .eq('status', 'processing');

      if (failUpdateError) {
        console.error(
          'Idempotency failure update failed:',
          failUpdateError.message
        );
      }

      throw error;
    }

  } catch (error) {
    // Server logs keep a short diagnostic; never send credentials or provider response bodies to the browser.
    console.error('School MedSafe assessment API error:', error instanceof Error ? error.message : 'unknown error');
    return res.status(500).json({ error: 'ระบบยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแล' });
  }
}
