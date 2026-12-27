
import type { NextApiRequest, NextApiResponse } from 'next';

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

const attempts = new Map<string, { count: number; resetAt: number }>();

function allowed(ip: string) {
  const now = Date.now();
  const current = attempts.get(ip);

  if (!current || current.resetAt <= now) {
    attempts.set(ip, {
      count: 1,
      resetAt: now + 10 * 60 * 1000
    });
    return true;
  }

  current.count++;
  return current.count <= 12;
}

function getConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('Supabase configuration missing');
  }

  return { url: url.replace(/\/$/, ''), key };
}

function sameOrigin(req: NextApiRequest) {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;

  if (!origin || !host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function findStudentId(studentCode: string) {
  const { url, key } = getConfig();

  const query = new URLSearchParams({
    student_code: `eq.${studentCode}`,
    active: 'eq.true',
    select: 'id',
    limit: '2'
  });

  const response = await fetch(
    `${url}/rest/v1/students?${query}`,
    {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`
      },
      cache: 'no-store'
    }
  );

  if (!response.ok) {
    throw new Error('Student lookup failed');
  }

  const rows = await response.json() as Array<{ id: string }>;

  return rows.length === 1 ? rows[0].id : null;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!sameOrigin(req)) {
    return res.status(403).json({
      error: 'คำขอไม่ถูกต้อง'
    });
  }

  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (Array.isArray(forwarded)
      ? forwarded[0]
      : forwarded?.split(',')[0]) ||
    req.socket.remoteAddress ||
    'unknown';

  if (!allowed(ip.trim())) {
    return res.status(429).json({
      error: 'ใช้งานบ่อยเกินไป กรุณารอสักครู่'
    });
  }

  const action = req.body?.action;
  const studentCode =
    typeof req.body?.studentCode === 'string'
      ? req.body.studentCode.trim()
      : '';

  if (!/^[A-Za-z0-9-]{3,30}$/.test(studentCode)) {
    return res.status(400).json({
      error: 'กรุณาตรวจสอบรหัสนักเรียน'
    });
  }

  try {
    const studentId = await findStudentId(studentCode);

    if (!studentId) {
      return res.status(404).json({
        error: 'ไม่พบรหัสนักเรียนที่ใช้งานได้'
      });
    }

    if (action === 'verify') {
      return res.status(200).json({ ok: true });
    }

    if (action !== 'submit') {
      return res.status(400).json({
        error: 'คำขอไม่ถูกต้อง'
      });
    }

    const symptomId =
      typeof req.body?.symptomId === 'string'
        ? req.body.symptomId
        : '';

    const symptomLabel = SYMPTOMS[symptomId];

    const details =
      typeof req.body?.details === 'string'
        ? req.body.details.slice(0, 3000)
        : '';

    const emergencyFlag =
      req.body?.emergencyFlag === true;

    if (!symptomLabel || !details) {
      return res.status(400).json({
        error: 'ข้อมูลแบบประเมินไม่ครบถ้วน'
      });
    }

    const { url, key } = getConfig();

    const response = await fetch(
      `${url}/rest/v1/symptom_assessments`,
      {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify({
          student_id: studentId,
          symptoms: [symptomLabel],
          symptom_details: details,
          emergency_flag: emergencyFlag,
          assessment_status: 'pending'
        })
      }
    );

    if (!response.ok) {
      return res.status(502).json({
        error: 'ไม่สามารถบันทึกข้อมูลได้ กรุณาติดต่อผู้ดูแล'
      });
    }

    const rows = await response.json() as Array<{
      id: string;
      created_at: string;
    }>;

    return res.status(201).json({
      id: rows[0]?.id,
      createdAt: rows[0]?.created_at
    });

  } catch {
    return res.status(500).json({
      error: 'ระบบยังไม่พร้อมใช้งาน'
    });
  }
}
