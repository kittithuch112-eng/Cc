import type { NextApiRequest, NextApiResponse } from 'next';
import { createHmac, timingSafeEqual } from 'node:crypto';

const SYMPTOMS: Record<string, string> = {
  fever: 'มีไข้ / ตัวร้อน',
  headache: 'ปวดศีรษะ',
  stomach: 'ปวดท้อง',
  cough: 'ไอ / เจ็บคอ',
  allergy: 'น้ำมูก / จาม',
  pain: 'ปวดเมื่อย',
  nausea: 'คลื่นไส้ / อาเจียน',
  wound: 'แผล / บาดเจ็บ'
};

const COOKIE_NAME = 'medsafe_assessment_session';
const SESSION_TTL_SECONDS = 30 * 60;
const attempts = new Map<string, { count: number; resetAt: number }>();

type AssessmentSession = { studentId: string; exp: number; purpose: 'assessment' };

function allowed(ip: string, limit = 12) {
  const now = Date.now();
  const current = attempts.get(ip);

  if (!current || current.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }

  current.count++;
  return current.count <= limit;
}

function getConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const sessionSecret = process.env.MEDSAFE_SESSION_SECRET;

  if (!url || !key || !sessionSecret || sessionSecret.length < 32) {
    throw new Error('Server configuration missing or invalid');
  }

  return { url: url.replace(/\/$/, ''), key, sessionSecret };
}

function sameOrigin(req: NextApiRequest) {
  const origin = req.headers.origin;
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;

  if (!origin || !host) return false;

  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

function signSession(session: AssessmentSession, secret: string) {
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function readCookie(req: NextApiRequest, name: string) {
  const cookieHeader = req.headers.cookie || '';
  const prefix = `${name}=`;
  const item = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return item ? decodeURIComponent(item.slice(prefix.length)) : null;
}

function verifySession(token: string | null, secret: string): AssessmentSession | null {
  if (!token) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;

  const expected = createHmac('sha256', secret).update(payload).digest();
  let received: Buffer;
  try {
    received = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AssessmentSession;
    if (
      typeof session.studentId !== 'string' ||
      session.purpose !== 'assessment' ||
      typeof session.exp !== 'number' ||
      session.exp <= Math.floor(Date.now() / 1000)
    ) return null;
    return session;
  } catch {
    return null;
  }
}

function setSessionCookie(res: NextApiResponse, token: string) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/api/assessments; Max-Age=${SESSION_TTL_SECONDS}${secure}`);
}

function clearSessionCookie(res: NextApiResponse) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/api/assessments; Max-Age=0${secure}`);
}

async function supabaseRequest(path: string, init: RequestInit = {}) {
  const { url, key } = getConfig();
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      ...(init.headers || {})
    },
    cache: 'no-store'
  });
}

async function findActiveStudentId(studentCode: string) {
  const query = new URLSearchParams({
    student_code: `eq.${studentCode}`,
    active: 'eq.true',
    select: 'id',
    limit: '2'
  });
  const response = await supabaseRequest(`students?${query}`);
  if (!response.ok) throw new Error('Student lookup failed');
  const rows = await response.json() as Array<{ id: string }>;
  return rows.length === 1 ? rows[0].id : null;
}

async function isStudentStillActive(studentId: string) {
  const query = new URLSearchParams({
    id: `eq.${studentId}`,
    active: 'eq.true',
    select: 'id',
    limit: '1'
  });
  const response = await supabaseRequest(`students?${query}`);
  if (!response.ok) throw new Error('Student status lookup failed');
  const rows = await response.json() as Array<{ id: string }>;
  return rows.length === 1;
}

export const config = {
  api: { bodyParser: { sizeLimit: '16kb' } }
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!sameOrigin(req)) return res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });

  const forwarded = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]) || req.socket.remoteAddress || 'unknown';
  if (!allowed(ip.trim())) {
    return res.status(429).json({ error: 'ใช้งานบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' });
  }

  try {
    const { sessionSecret } = getConfig();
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

      const studentId = await findActiveStudentId(studentCode);
      if (!studentId) {
        return res.status(400).json({ error: 'ไม่สามารถเข้าสู่ระบบได้ กรุณาตรวจสอบรหัสนักเรียนหรือติดต่อครูผู้ดูแล' });
      }

      const session: AssessmentSession = {
        studentId,
        exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
        purpose: 'assessment'
      };
      setSessionCookie(res, signSession(session, sessionSecret));
      return res.status(200).json({ ok: true, expiresIn: SESSION_TTL_SECONDS });
    }

    if (action !== 'submit') return res.status(400).json({ error: 'คำขอไม่ถูกต้อง' });

    const token = readCookie(req, COOKIE_NAME);
    const session = verifySession(token, sessionSecret);
    if (!session) return res.status(401).json({ error: 'หมดเวลาการใช้งาน กรุณากรอกรหัสนักเรียนอีกครั้ง' });

    if (!allowed(`${ip.trim()}:${session.studentId}`, 5)) {
      return res.status(429).json({ error: 'ส่งแบบประเมินบ่อยเกินไป กรุณารอสักครู่' });
    }

    if (!(await isStudentStillActive(session.studentId))) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'บัญชีนักเรียนนี้ไม่สามารถใช้งานได้ กรุณาติดต่อครูผู้ดูแล' });
    }

    const symptomId = typeof req.body?.symptomId === 'string' ? req.body.symptomId : '';
    const symptomLabel = SYMPTOMS[symptomId];
    const details = typeof req.body?.details === 'string' ? req.body.details.trim() : '';
    const emergencyFlag = req.body?.emergencyFlag === true;

    if (!symptomLabel || !details || details.length > 3000) {
      return res.status(400).json({ error: 'ข้อมูลแบบประเมินไม่ครบถ้วนหรือยาวเกินกำหนด' });
    }

    const response = await supabaseRequest('symptom_assessments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify({
        student_id: session.studentId,
        symptoms: [symptomLabel],
        symptom_details: details,
        emergency_flag: emergencyFlag,
        assessment_status: 'pending'
      })
    });

    if (!response.ok) {
      return res.status(502).json({ error: 'ไม่สามารถบันทึกข้อมูลได้ กรุณาติดต่อผู้ดูแล' });
    }

    const rows = await response.json() as Array<{ id: string; created_at: string }>;
    if (!rows[0]) return res.status(502).json({ error: 'ระบบไม่ได้รับการยืนยันการบันทึกข้อมูล' });

    return res.status(201).json({ id: rows[0].id, createdAt: rows[0].created_at });
  } catch {
    return res.status(500).json({ error: 'ระบบยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแล' });
  }
}
