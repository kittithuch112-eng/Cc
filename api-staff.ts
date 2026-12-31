import type { NextApiRequest, NextApiResponse } from 'next';
import { createSign } from 'node:crypto';
import { supabaseAdmin } from './supabase-server';

const ALLOWED_ROLES = ['admin', 'nurse', 'teacher', 'pharmacist'] as const;
const REVIEW_STATUSES = ['รอผู้ดูแลตรวจสอบ', 'กำลังตรวจสอบ', 'ตรวจสอบแล้ว', 'ส่งต่อเพื่อรับการดูแล', 'ปิดรายการ'] as const;

type StaffRow = {
  id: string;
  full_name: string;
  role: string;
  active: boolean;
};

let cachedGoogleToken: { value: string; expiresAt: number } | null = null;

function getGoogleConfig() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  const serviceEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const sheetName = process.env.GOOGLE_SHEETS_SHEET_NAME || 'ServiceRecords';

  if (!spreadsheetId || !/^[A-Za-z0-9_-]+$/.test(spreadsheetId)) {
    throw new Error('Google spreadsheet ID is missing or invalid');
  }
  if (!serviceEmail || !privateKey?.includes('BEGIN PRIVATE KEY')) {
    throw new Error('Google service account credentials are missing');
  }

  return { spreadsheetId, serviceEmail, privateKey, sheetName };
}

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString('base64url');
}

async function getGoogleAccessToken(email: string, privateKey: string) {
  if (cachedGoogleToken && cachedGoogleToken.expiresAt > Date.now() + 60_000) {
    return cachedGoogleToken.value;
  }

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
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const assertion = `${unsigned}.${signer.sign(privateKey).toString('base64url')}`;

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });

  if (!response.ok) throw new Error(`Google OAuth token request failed (${response.status})`);
  const data = await response.json() as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error('Google OAuth response did not include an access token');

  cachedGoogleToken = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000
  };
  return data.access_token;
}

async function googleRequest(
  path: string,
  token: string,
  init?: RequestInit
) {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {})
    }
  });

  if (!response.ok) {
    throw new Error(`Google Sheets request failed (${response.status})`);
  }
  return response;
}

async function getSheetContext() {
  const config = getGoogleConfig();
  const token = await getGoogleAccessToken(config.serviceEmail, config.privateKey);
  return { ...config, token };
}

async function readAssessmentRows() {
  const { spreadsheetId, sheetName, token } = await getSheetContext();
  const range = `${sheetName}!A:G`;
  const encodedRange = encodeURIComponent(range);
  const response = await googleRequest(
    `${spreadsheetId}/values/${encodedRange}`,
    token
  );
  const data = await response.json() as { values?: string[][] };
  const rows = data.values || [];

  // Row 1 is the header. Keep the original Google Sheets row number.
  return rows.slice(1).map((cells, index) => ({
    rowNumber: index + 2,
    createdAt: cells[0] || '',
    studentCode: cells[1] || '',
    symptom: cells[2] || '',
    details: cells[3] || '',
    emergencyStatus: cells[4] || '',
    reviewStatus: cells[5] || '',
    source: cells[6] || ''
  })).reverse();
}

function validRowNumber(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 2 && (value as number) <= 1000000;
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

async function authenticateStaff(
  req: NextApiRequest
): Promise<StaffRow | null> {
  const authorization = req.headers.authorization || '';

  const token = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : '';

  if (!token) {
    console.error('STAFF AUTH: Missing bearer token');
    return null;
  }

  // 1. ตรวจสอบ Supabase Auth
  const {
    data: { user },
    error: authError
  } = await supabaseAdmin.auth.getUser(token);

  if (authError) {
    console.error('STAFF AUTH: Token verification failed', {
      message: authError.message,
      code: authError.code
    });
    return null;
  }

  if (!user) {
    console.error('STAFF AUTH: User not found');
    return null;
  }

  // 2. ตรวจสอบข้อมูลในตาราง staff
  const {
    data: staff,
    error
  } = await supabaseAdmin
    .from('staff')
    .select('id, full_name, role, active')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (error) {
    console.error('STAFF AUTH: Staff query failed', {
      message: error.message,
      code: error.code
    });
    return null;
  }

  if (!staff) {
    console.error('STAFF AUTH: No matching staff record');
    return null;
  }

  // 3. ตรวจสอบสถานะบัญชี
  if (staff.active !== true) {
    console.error('STAFF AUTH: Staff account inactive');
    return null;
  }

  if (
    !ALLOWED_ROLES.includes(
      staff.role as typeof ALLOWED_ROLES[number]
    )
  ) {
    console.error('STAFF AUTH: Invalid staff role', {
      role: staff.role
    });
    return null;
  }

  console.log('STAFF AUTH: Authentication successful');

  return staff as StaffRow;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!sameOrigin(req)) {
    return res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
  }

  try {
    const staff = await authenticateStaff(req);
    if (!staff) {
      return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบเจ้าหน้าที่ใหม่ หรือบัญชีไม่มีสิทธิ์ใช้งาน' });
    }

    const action = req.body?.action;

    if (action === 'profile') {
      return res.status(200).json({
        success: true,
        staff: { id: staff.id, fullName: staff.full_name, role: staff.role }
      });
    }

    if (action === 'list') {
      const rows = await readAssessmentRows();
      return res.status(200).json({ success: true, assessments: rows.slice(0, 200) });
    }

    if (action === 'detail') {
      const rowNumber = req.body?.rowNumber;
      if (!validRowNumber(rowNumber)) {
        return res.status(400).json({ error: 'หมายเลขรายการไม่ถูกต้อง' });
      }
      const rows = await readAssessmentRows();
      const assessment = rows.find(row => row.rowNumber === rowNumber);
      if (!assessment) return res.status(404).json({ error: 'ไม่พบรายการประเมิน' });
      return res.status(200).json({ success: true, assessment });
    }

    if (action === 'update') {
      const rowNumber = req.body?.rowNumber;
      const reviewStatus = typeof req.body?.reviewStatus === 'string' ? req.body.reviewStatus : '';
      if (!validRowNumber(rowNumber) || !REVIEW_STATUSES.includes(reviewStatus as typeof REVIEW_STATUSES[number])) {
        return res.status(400).json({ error: 'ข้อมูลสถานะหรือหมายเลขรายการไม่ถูกต้อง' });
      }

      const { spreadsheetId, sheetName, token } = await getSheetContext();
      const range = encodeURIComponent(`${sheetName}!F${rowNumber}`);
      await googleRequest(
        `${spreadsheetId}/values/${range}?valueInputOption=RAW`,
        token,
        {
          method: 'PUT',
          body: JSON.stringify({ range: `${sheetName}!F${rowNumber}`, majorDimension: 'ROWS', values: [[reviewStatus]] })
        }
      );

      return res.status(200).json({ success: true, reviewStatus });
    }

    return res.status(400).json({ error: 'ไม่รู้จักคำสั่งที่ร้องขอ' });
  } catch (error) {
    console.error(
      'School MedSafe staff API error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return res.status(500).json({ error: 'ไม่สามารถดำเนินการได้ในขณะนี้ กรุณาติดต่อผู้ดูแลระบบ' });
  }
}
