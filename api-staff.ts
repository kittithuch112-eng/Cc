
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from './supabase-server';

const allowedRoles = ['admin', 'nurse', 'teacher', 'pharmacist'];

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method not allowed'
    });
  }

  try {
    const authorization = req.headers.authorization || '';
    const token = authorization.startsWith('Bearer ')
      ? authorization.slice(7)
      : '';

    if (!token) {
      return res.status(401).json({
        error: 'กรุณาเข้าสู่ระบบใหม่'
      });
    }

    const {
      data: { user },
      error: authError
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return res.status(401).json({
        error: 'บัญชีเข้าสู่ระบบไม่ถูกต้อง'
      });
    }

    const { data: staff, error: staffError } = await supabaseAdmin
      .from('staff')
      .select('id, full_name, role, active')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (staffError) {
      return res.status(500).json({
        error: 'ไม่สามารถตรวจสอบข้อมูลเจ้าหน้าที่ได้'
      });
    }

    if (!staff || staff.active !== true) {
      return res.status(403).json({
        error: 'บัญชีนี้ไม่มีสิทธิ์เข้าใช้งานระบบเจ้าหน้าที่'
      });
    }

    if (!allowedRoles.includes(staff.role)) {
      return res.status(403).json({
        error: 'ไม่พบสิทธิ์การใช้งานที่รองรับ'
      });
    }

    return res.status(200).json({
      success: true,
      staff: {
        id: staff.id,
        fullName: staff.full_name,
        role: staff.role
      }
    });

  } catch {
    return res.status(500).json({
      error: 'เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์'
    });
  }
}
