'use client';

import { useState } from 'react';
import schoolLogo from './phromkhiri-school-logo.jpeg';
import pharmacyLogo from './walailak-pharmacy-logo.png';
import { supabase } from './Supabase';

type Symptom = { id: string; label: string; icon: string; questions: string[] };
type StaffProfile = {
  id: string;
  fullName: string;
  role: 'admin' | 'nurse' | 'teacher' | 'pharmacist';
};
type StaffAssessment = {
  rowNumber: number;
  createdAt: string;
  studentCode: string;
  symptom: string;
  details: string;
  emergencyStatus: string;
  reviewStatus: string;
  source: string;
};

const REVIEW_STATUSES = [
  'รอผู้ดูแลตรวจสอบ',
  'กำลังตรวจสอบ',
  'ตรวจสอบแล้ว',
  'ส่งต่อเพื่อรับการดูแล',
  'ปิดรายการ'
];

const roleLabels: Record<string, string> = {
  admin: 'ผู้ดูแลระบบ',
  nurse: 'พยาบาล',
  teacher: 'ครู',
  pharmacist: 'เภสัชกร'
};

function formatThaiDateTime(value: string) {
  if (!value) return '-';

  const date = new Date(value);

  // หากเป็นวันที่ที่จัดรูปแบบไว้แล้ว ให้แสดงค่าเดิม
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).format(date) + ' น.';
}

const symptoms: Symptom[] = [
  { id: 'fever_headache', label: 'ไข้ / ปวดหัว', icon: '🌡️', questions: ['เริ่มมีอาการตั้งแต่เมื่อใด', 'วัดอุณหภูมิได้เท่าใด (ถ้าทราบ)', 'มีหนาวสั่น อาเจียน หรือหายใจลำบากร่วมด้วยหรือไม่'] },
  { id: 'period_pain', label: 'ปวดประจำเดือน', icon: '🌸', questions: ['เริ่มปวดตั้งแต่เมื่อใด', 'ปวดมากจนทำกิจกรรมตามปกติไม่ได้หรือไม่', 'มีเลือดออกมากผิดปกติ หน้ามืด หรือเป็นลมหรือไม่'] },
  { id: 'stomach', label: 'ปวดท้อง (ไม่ใช่ปวดท้องประจำเดือน)', icon: '🩺', questions: ['ปวดบริเวณใดของท้อง', 'เริ่มปวดเมื่อใดและปวดต่อเนื่องหรือไม่', 'มีอาเจียน ไข้ หรือถ่ายเป็นเลือดร่วมด้วยหรือไม่'] },
  { id: 'diarrhea', label: 'ท้องเสีย', icon: '🚽', questions: ['ถ่ายเหลวกี่ครั้งในวันนี้', 'มีไข้ ปวดท้อง หรือถ่ายมีมูกเลือดหรือไม่', 'ดื่มน้ำได้ตามปกติหรือมีอาการหน้ามืด ปากแห้งหรือไม่'] },
  { id: 'bloating', label: 'แน่นท้อง (รู้สึกเหมือนมีลม)', icon: '💨', questions: ['เริ่มแน่นท้องเมื่อใด', 'มีปวดท้อง คลื่นไส้ หรืออาเจียนร่วมด้วยหรือไม่', 'ถ่ายอุจจาระหรือผายลมได้ตามปกติหรือไม่'] },
  { id: 'wound', label: 'เป็นแผล', icon: '🩹', questions: ['เกิดแผลจากอะไรและเกิดขึ้นเมื่อใด', 'แผลอยู่บริเวณใดและมีขนาดประมาณเท่าใด', 'มีเลือดออกมาก แผลลึก หรือมีสิ่งแปลกปลอมฝังอยู่หรือไม่'] },
  { id: 'allergy', label: 'ภูมิแพ้', icon: '🤧', questions: ['มีอาการอะไรบ้าง เช่น จาม คัน ผื่น หรือน้ำมูก', 'สงสัยว่าเกิดจากสิ่งใด', 'มีหน้าบวม ลิ้นบวม หรือหายใจลำบากหรือไม่'] },
  { id: 'nausea', label: 'คลื่นไส้ / อาเจียน', icon: '🤢', questions: ['มีอาการคลื่นไส้หรืออาเจียนกี่ครั้ง', 'ดื่มน้ำหรือรับประทานอาหารได้หรือไม่', 'มีเลือดปน ปวดท้องรุนแรง หรือหน้ามืดหรือไม่'] },
  { id: 'runny_nose', label: 'น้ำมูก', icon: '💧', questions: ['น้ำมูกมีลักษณะใสหรือข้น', 'มีจาม คัดจมูก หรือคันจมูกร่วมด้วยหรือไม่', 'เริ่มมีอาการเมื่อใด'] },
  { id: 'cough', label: 'ไอ', icon: '😷', questions: ['เริ่มไอตั้งแต่เมื่อใด', 'ไอแห้งหรือมีเสมหะ', 'มีไข้ เจ็บหน้าอก หรือหายใจลำบากร่วมด้วยหรือไม่'] },
  { id: 'muscle_pain', label: 'ปวดเมื่อยกล้ามเนื้อ', icon: '🦵', questions: ['ปวดเมื่อยบริเวณใด', 'เริ่มมีอาการเมื่อใดหรือหลังทำกิจกรรมใด', 'มีอาการบวม แดง อ่อนแรง หรือเดินลำบากหรือไม่'] },
  { id: 'other', label: 'อื่น ๆ', icon: '💬', questions: ['โปรดอธิบายอาการหรือสิ่งที่ต้องการแจ้ง'] }
];

const emergencySigns = ['หมดสติหรือปลุกไม่ตื่น', 'หายใจลำบาก / หายใจผิดปกติ', 'ชัก', 'เลือดออกมากหรือหยุดไม่ได้', 'หน้าบวม ลิ้นบวม หรือสงสัยแพ้รุนแรง', 'เจ็บหน้าอกรุนแรง', 'ปวดท้องรุนแรงหรือกดเจ็บมาก', 'อาเจียนต่อเนื่อง / ดื่มน้ำไม่ได้', 'เลือดกำเดาไหลหรือเลือดออกตามไรฟัน', 'อาเจียนเป็นเลือดหรือถ่ายดำ', 'ซึมลง กระสับกระส่าย มือเท้าเย็น หรือปัสสาวะน้อยมาก'];

export default function Home() {
  const [view, setView] = useState<
    'portal' | 'login' | 'home' | 'assessment' |
    'result' | 'help' | 'staff-login' | 'staff-dashboard'
  >('portal');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [staffAssessments, setStaffAssessments] = useState<StaffAssessment[]>([]);
  const [selectedStaffAssessment, setSelectedStaffAssessment] =
    useState<StaffAssessment | null>(null);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [newReviewStatus, setNewReviewStatus] = useState('');
  const [loginInput, setLoginInput] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [loading, setLoading] = useState(false);
  const [assessmentRequestKey, setAssessmentRequestKey] = useState<string | null>(null);
  const [apiError, setApiError] = useState('');
  const [selected, setSelected] = useState<Symptom[]>([]);
  const [ageYears, setAgeYears] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [chronicConditions, setChronicConditions] = useState('');
  const [currentMedicines, setCurrentMedicines] = useState('');
  const [allergy, setAllergy] = useState('unknown');
  const [allergyDetail, setAllergyDetail] = useState('');
  const [severity, setSeverity] = useState('mild');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [redFlags, setRedFlags] = useState<string[]>([]);
  const emergency = redFlags.length > 0 || severity === 'severe';
  const hasFever = selected.some(item => item.id === 'fever_headache');
  const urgentReview = emergency;
  const allergyBlocksMedication = allergy !== 'no';
  const requiresClinicianReview = urgentReview || allergyBlocksMedication || selected.some(item => ['other', 'stomach', 'period_pain', 'nausea'].includes(item.id));
  const reviewMedicationOptions = selected.flatMap(item => {
    if (item.id === 'fever_headache' || item.id === 'muscle_pain') return ['Acetaminophen (Paracetamol) — ต้องตรวจสอบข้อห้ามและขนาดยาจากแนวทางที่โรงเรียนอนุมัติ'];
    if (item.id === 'bloating') return ['Simethicone — ต้องตรวจสอบสูตร ความแรง และสาเหตุของอาการก่อน'];
    if (item.id === 'diarrhea') return ['ORS (สารละลายเกลือแร่) — ควรจัดหาและใช้ตามฉลาก/คำแนะนำบุคลากร'];
    if (item.id === 'allergy' || item.id === 'runny_nose') return ['ยาบรรเทาอาการแพ้ — ต้องประเมินอาการง่วงซึมและข้อห้ามใช้ก่อน'];
    if (item.id === 'nausea') return ['ยาบรรเทาคลื่นไส้ — ต้องประเมินสาเหตุและภาวะขาดน้ำก่อน'];
    return [];
  }).filter((item, index, all) => all.indexOf(item) === index);
  const basicCareAdvice: Record<string, string> = {
    fever_headache: 'พักผ่อน ดื่มน้ำ และวัดอุณหภูมิ หากไข้ร่วมกับปวดท้อง อาเจียนต่อเนื่อง เลือดออก หรือซึม ให้รีบพบแพทย์',
    period_pain: 'พักและประคบอุ่นบริเวณท้องน้อย หากปวดรุนแรง เป็นลม หรือเลือดออกมากผิดปกติ ให้ผู้ดูแลประเมิน',
    stomach: 'ระบุตำแหน่งและลักษณะอาการปวด หลีกเลี่ยงการซื้อยากินเอง หากปวดรุนแรงหรือปวดมากขึ้นให้พบแพทย์',
    diarrhea: 'จิบน้ำสะอาดหรือ ORS ที่เตรียมตามฉลากทีละน้อย หากถ่ายเป็นเลือด ซึม หรือดื่มน้ำไม่ได้ให้พบแพทย์',
    bloating: 'รับประทานอาหารมื้อเล็กและสังเกตอาหารกระตุ้น หากปวดท้องมาก อาเจียน หรือไม่ถ่าย/ไม่ผายลมให้รีบประเมิน',
    wound: 'ให้ผู้ใหญ่ช่วยล้างแผลและปิดแผลสะอาด กดห้ามเลือดต่อเนื่อง หากแผลลึก เลือดไม่หยุด หรือมีสิ่งแปลกปลอมให้ส่งต่อ',
    allergy: 'หลีกเลี่ยงสิ่งกระตุ้นและเฝ้าระวังอาการ หากหน้าหรือลิ้นบวม หรือหายใจลำบากให้โทร 1669',
    nausea: 'จิบน้ำหรือ ORS ทีละน้อย หากอาเจียนต่อเนื่อง มีเลือดปน ปวดท้องรุนแรง หรือปัสสาวะน้อยให้พบแพทย์',
    runny_nose: 'พักผ่อน ดื่มน้ำ และใช้ผลิตภัณฑ์น้ำเกลือที่เหมาะสมตามฉลาก หลีกเลี่ยงการใช้ยาร่วมกันเอง',
    cough: 'ดื่มน้ำ พักผ่อน และหลีกเลี่ยงควัน หากหอบ เจ็บหน้าอก หรือหายใจลำบากให้รีบขอความช่วยเหลือ',
    muscle_pain: 'พักบริเวณที่ปวดและหลีกเลี่ยงกิจกรรมที่ทำให้อาการมากขึ้น หากบวมมาก อ่อนแรง หรือมีไข้ร่วมให้ประเมิน',
    other: 'ติดต่อครูหรือผู้ดูแลห้องพยาบาลเพื่อประเมินอาการก่อนใช้ยา'
  };
  const selectedCareAdvice = selected.map(item => ({ id: item.id, label: item.label, advice: basicCareAdvice[item.id] }));

  // Student login: verify student code through the existing assessment API.
  async function login() {
    const code = loginInput.trim();

    if (!/^[A-Za-z0-9-]{3,30}$/.test(code)) {
      setApiError('กรุณากรอกรหัสนักเรียนให้ถูกต้อง');
      return;
    }

    setLoading(true);
    setApiError('');

    try {
      const response = await fetch('/api/assessments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'verify',
          studentCode: code,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'ไม่สามารถตรวจสอบรหัสนักเรียนได้');
      }

      setStudentId(code);
      setIsLoggedIn(true);
      setView('home');

    } catch (error) {
      setApiError(
        error instanceof Error
          ? error.message
          : 'เกิดข้อผิดพลาดในการเชื่อมต่อ'
      );
    } finally {
      setLoading(false);
    }
  }

  // Staff login: authenticate with Supabase, then verify active staff profile via server API.
  
  
  async function staffLogin() {
    const email = staffEmail.trim().toLowerCase();

    if (!email || !staffPassword) {
      setApiError('กรุณากรอกอีเมลและรหัสผ่าน');
      return;
    }

    setLoading(true);
    setApiError('');

    let authenticated = false;
    let currentStep = 'ตรวจสอบข้อมูลเข้าสู่ระบบ';

    try {
    // 1. ตรวจสอบ Supabase URL
      currentStep = 'ตรวจสอบการเชื่อมต่อ Supabase';

      const supabaseUrl =
        process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();

      if (!supabaseUrl) {
        throw new Error('ไม่พบ NEXT_PUBLIC_SUPABASE_URL');
      }

      let parsedUrl: URL;

      try {
        parsedUrl = new URL(supabaseUrl);
      } catch {
        throw new Error('Supabase URL มีรูปแบบไม่ถูกต้อง');
      }

      if (
        parsedUrl.protocol !== 'https:' &&
        parsedUrl.hostname !== 'localhost'
      ) {
        throw new Error('Supabase URL ต้องใช้ HTTPS');
      }

    // 2. ตรวจสอบบัญชี Supabase Auth
      currentStep = 'ตรวจสอบอีเมลและรหัสผ่าน Supabase';

      const { data, error } =
        await supabase.auth.signInWithPassword({
          email,
          password: staffPassword
        });

      if (error) {
        console.error('Supabase Auth error:', error);

        if (error.code === 'invalid_credentials') {
          throw new Error(
            'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
          );
        }

        if (error.code === 'email_not_confirmed') {
          throw new Error('บัญชียังไม่ได้ยืนยันอีเมล');
        }

        throw new Error(error.message);
      }

      if (!data.session || !data.user) {
        throw new Error('ไม่พบ Session หลังเข้าสู่ระบบ');
      }

      authenticated = true;

    // 3. ตรวจสอบสิทธิ์เจ้าหน้าที่
      currentStep = 'ตรวจสอบสิทธิ์เจ้าหน้าที่';

      const response = await fetch('/api/staff', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization:
            `Bearer ${data.session.access_token}`
        },
        body: JSON.stringify({
          action: 'profile'
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success || !result.staff) {
        throw new Error(
          result.error ||
          `ตรวจสอบสิทธิ์ไม่สำเร็จ HTTP ${response.status}`
        );
      }

    // 4. เข้าสู่ระบบสำเร็จ
      setStaffProfile(result.staff as StaffProfile);
      setStaffPassword('');
      setApiError('');
      setSelectedStaffAssessment(null);
      setView('staff-dashboard');

      await loadStaffAssessments();
      
    } catch (error) {
      if (authenticated) {
        await supabase.auth.signOut();
      }

      console.error('Staff login failed:', {
        step: currentStep,
        error
      });

      setApiError(
        `${currentStep}: ${
          error instanceof Error
            ? error.message
            : 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ'
        }`
      );

    } finally {
      setLoading(false);
    }
  }
  
  async function staffApiRequest(
    body: Record<string, unknown>
  ) {
    const {
      data: { session },
      error
    } = await supabase.auth.getSession();

    if (error || !session?.access_token) {
      throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบเจ้าหน้าที่ใหม่');
    }

    const response = await fetch('/api/staff', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify(body)
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.error || `HTTP ${response.status}`);
    }

    return result;
  }

  async function loadStaffAssessments() {
    setStaffLoading(true);
    setStaffError('');

    try {
      const result = await staffApiRequest({
        action: 'list'
      });

      setStaffAssessments(
        Array.isArray(result.assessments)
          ? result.assessments
          : []
      );
    } catch (error) {
      setStaffError(
        error instanceof Error
          ? error.message
          : 'ไม่สามารถโหลดรายการประเมินได้'
      );
    } finally {
      setStaffLoading(false);
    }
  }

  async function openStaffAssessment(rowNumber: number) {
    setStaffLoading(true); 
    setStaffError('');
    setSelectedStaffAssessment(null);
    setNewReviewStatus('');

    try {
      const result = await staffApiRequest({
        action: 'detail',
        rowNumber
      });

      setSelectedStaffAssessment(result.assessment);
      setNewReviewStatus(
        result.assessment.reviewStatus || 'รอผู้ดูแลตรวจสอบ'
      );
    } catch (error) {
      setStaffError(
        error instanceof Error
          ? error.message
          : 'ไม่สามารถเปิดรายละเอียดได้'
      );
    } finally {
      setStaffLoading(false);
    }
  }

  async function saveStaffReviewStatus() {
    if (!selectedStaffAssessment || savingReview) return;

    setSavingReview(true);
    setStaffError('');

    try {
      await staffApiRequest({
        action: 'update',
        rowNumber: selectedStaffAssessment.rowNumber,
        reviewStatus: newReviewStatus
      });

      await loadStaffAssessments();

      setSelectedStaffAssessment(current =>
        current
          ? { ...current, reviewStatus: newReviewStatus }
          : null
      );
    } catch (error) {
      setStaffError(
        error instanceof Error
          ? error.message
          : 'ไม่สามารถบันทึกสถานะได้'
      );
    } finally {
      setSavingReview(false);
    }
  }
  
  async function staffLogout() {
    try {
      // ออกจากระบบ Supabase Auth ของเจ้าหน้าที่
      await supabase.auth.signOut();

      // ล้าง Session การประเมินของนักเรียนด้วย
      await fetch('/api/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' })
      });
    } finally {
      setStaffProfile(null);
      setStaffAssessments([]);
      setSelectedStaffAssessment(null);
      setStaffEmail('');
      setStaffPassword('');
      setStaffError('');
      setApiError('');

      setIsLoggedIn(false);
      setStudentId('');
      setLoginInput('');
      setSelected([]);
      setAnswers({});
      setAgeYears('');
      setWeightKg('');
      setChronicConditions('');
      setCurrentMedicines('');
      setAllergy('unknown');
      setAllergyDetail(''); 
      setRedFlags([]);
      setView('portal');
    }
  }

  function toggleSymptom(item: Symptom) {
    if (!isLoggedIn) { setView('login'); return; }
    setSelected(current => current.some(s => s.id === item.id)
      ? current.filter(s => s.id !== item.id)
      : [...current, item]);
  }

  function beginAssessment() {
    if (!isLoggedIn) { setView('login'); return; }
    if (selected.length === 0) return;
    setAnswers({});
    setRedFlags([]);
    setSeverity('mild');
    setView('assessment');
  }

  async function submitAssessment() {
    if (selected.length === 0 || !isLoggedIn || loading) return;

    const age = Number(ageYears);
    const weight = Number(weightKg);
    if (!Number.isFinite(age) || age < 10 || age > 25) {
      setApiError('กรุณากรอกอายุ 10–25 ปีให้ถูกต้อง หากอายุนอกช่วงนี้ให้ติดต่อผู้ดูแล');
      return;
    }
    if (!Number.isFinite(weight) || weight < 20 || weight > 200) {
      setApiError('กรุณากรอกน้ำหนัก 20–200 กิโลกรัมให้ถูกต้อง');
      return;
    }
    if (allergy === 'yes' && !allergyDetail.trim()) {
      setApiError('กรุณาระบุชื่อยาหรืออาการแพ้ยาเท่าที่ทราบ');
      return;
    }

    const details = [
      `อายุ: ${age} ปี`,
      `น้ำหนัก: ${weight} กิโลกรัม`,
      `โรคประจำตัว: ${chronicConditions.trim() || 'ไม่ได้ระบุ'}`,
      `ยาที่ใช้อยู่: ${currentMedicines.trim() || 'ไม่ได้ระบุ'}`,
      ...selected.flatMap(item => [
        `อาการ: ${item.label}`,
        ...item.questions.map((question, index) =>
          `${question}: ${answers[`${item.id}:${index}`]?.trim() || 'ไม่ได้ระบุ'}`
        )
      ]),
      `ระดับอาการ: ${severity}`,
      `ประวัติแพ้ยา: ${allergy === 'yes' ? `มีประวัติแพ้ยา (${allergyDetail.trim()})` : allergy === 'no' ? 'ผู้กรอกระบุว่าไม่มีประวัติแพ้ยา' : 'ไม่ทราบ / ยังไม่ได้ยืนยัน'}`,
      `สัญญาณอันตราย: ${redFlags.length ? redFlags.join(', ') : 'ไม่มีการระบุ'}`,
    ].join('\n');

    setLoading(true);
    setApiError('');

    const requestKey =
      assessmentRequestKey || crypto.randomUUID();

    setAssessmentRequestKey(requestKey);

    try {
      const response = await fetch('/api/assessments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'submit',
          requestKey,
          symptomIds: selected.map(item => item.id),
          details,
          emergencyFlag: emergency,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'ไม่สามารถบันทึกข้อมูลได้');
      }

      setAssessmentRequestKey(null);
      setView('result');

    } catch (error) {
      setApiError(
        error instanceof Error
          ? error.message
          : 'เกิดข้อผิดพลาดในการส่งข้อมูล'
      );
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setSelected([]);
    setAnswers({});
    setRedFlags([]);
    setAgeYears('');
    setWeightKg('');
    setChronicConditions('');
    setCurrentMedicines('');
    setAllergy('unknown');
    setAllergyDetail('');
    setSeverity('mild');
    setAssessmentRequestKey(null);
    setApiError('');

    if (staffProfile) {
      setView('staff-dashboard');
    } else {
      setView(isLoggedIn ? 'home' : 'portal');
    }
  }

  async function studentLogout() {
    try {
      await fetch('/api/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' })
      });
    } finally {
      setIsLoggedIn(false);
      setStudentId('');
      setLoginInput('');
      setSelected([]);
      setAnswers({});
      setAgeYears('');
      setWeightKg('');
      setChronicConditions('');
      setCurrentMedicines('');
      setAllergy('unknown');
      setAllergyDetail('');
      setRedFlags([]);
      setApiError('');
      setView('portal');
    }
  }

  return <main className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={reset} aria-label="กลับหน้าหลัก">
        <img className="school-logo" src={schoolLogo.src} alt="ตราโรงเรียนพรหมคีรีพิทยาคม" />
        <span className="brand-copy">
          <b>School MedSafe</b>
          <small>STUDENT HEALTH PORTAL</small>
          <strong>โรงเรียนพรหมคีรีพิทยาคม</strong>
        </span>
      </button>
      <div className="topbar-right">
        <div className="sponsor-copy">
          <span>สนับสนุนโดย</span>
          <b>สำนักวิชาเภสัชศาสตร์</b>
          <strong>มหาวิทยาลัยวลัยลักษณ์</strong>
        </div>
        <img className="sponsor-logo" src={pharmacyLogo.src} alt="ตราสำนักวิชาเภสัชศาสตร์ มหาวิทยาลัยวลัยลักษณ์" />
      </div>
    </header>

    <div className="notice"><span>ⓘ</span><span><b>ระบบส่งแบบประเมิน:</b> ข้อมูลจะถูกส่งให้ผู้ดูแลตรวจสอบ ระบบนี้ไม่ใช่การวินิจฉัยโรคและไม่ใช่การอนุมัติจ่ายยา</span></div>

    <div className="layout">
      <aside className="sidebar">
        <div className="student-card">
          <div className="avatar">
            {staffProfile ? 'จ' : isLoggedIn ? 'น' : '?'}
          </div>

          <div>
            <b>
              {staffProfile
                ? staffProfile.fullName
                : isLoggedIn
                  ? 'นักเรียน'
                  : 'ยังไม่ได้เข้าสู่ระบบ'}
            </b>

            <small>
              {staffProfile
                ? roleLabels[staffProfile.role] || staffProfile.role
                : isLoggedIn
                  ? `รหัส ${studentId}`
                  : 'กรุณาเข้าสู่ระบบ'}
            </small>
          </div>
        </div>
        <nav className="nav-list" aria-label="เมนูหลัก">
          {isLoggedIn && <button className={view === 'home' ? 'active' : ''} onClick={reset}>⌂ <span>หน้าหลัก</span></button>}
          {staffProfile && (
            <button
              className={view === 'staff-dashboard' ? 'active' : ''}
              onClick={() => setView('staff-dashboard')}
            >
              ⌂ <span>หน้าหลักเจ้าหน้าที่</span>
            </button>
          )}
          {staffProfile && (
            <button onClick={staffLogout}>
              ↪ <span>ออกจากระบบเจ้าหน้าที่</span>
            </button>
          )}
          <button className={view === 'help' ? 'active' : ''} onClick={() => setView('help')}>♡ <span>ขอความช่วยเหลือ</span></button>
          {isLoggedIn && <button onClick={studentLogout}>↪ <span>ออกจากระบบ</span></button>}
        </nav>
        <div className="sidebar-note"><span>🛡️</span><b>Safety first</b><p>การจ่ายยาต้องมีผู้ใหญ่ที่โรงเรียนมอบหมายเป็นผู้ตรวจสอบและรับผิดชอบ</p></div>
      </aside>

      <section className="content">
        {view === 'portal' && (
          <div className="form-card">
            <div className="page-heading">
              <div>
                <p className="eyebrow">WELCOME TO SCHOOL MEDSAFE</p>
                <h1>ห้องพยาบาลออนไลน์</h1>
                <p className="muted">กรุณาเลือกประเภทผู้ใช้งานเพื่อเข้าสู่ระบบ</p>
              </div>
            </div>
            <div className="portal-options">
              <button type="button" className="portal-option" onClick={() => { setApiError(''); setView('login'); }}>
                <span className="portal-icon">🎓</span>
                <b>นักเรียน</b>
                <small>เข้าสู่ระบบเพื่อประเมินอาการและส่งข้อมูลให้ผู้ดูแล</small>
                <strong>เข้าสู่ระบบนักเรียน →</strong>
              </button>
              <button type="button" className="portal-option" onClick={() => { setApiError(''); setView('staff-login'); }}>
                <span className="portal-icon">🩺</span>
                <b>เจ้าหน้าที่</b>
                <small>สำหรับครู พยาบาล เภสัชกร และผู้ดูแลระบบ</small>
                <strong>เข้าสู่ระบบเจ้าหน้าที่ →</strong>
              </button>
            </div>
            <div className="info-box">
              ระบบนี้ใช้สำหรับคัดกรองอาการและส่งข้อมูลให้ผู้รับผิดชอบตรวจสอบ
              ไม่ใช่ระบบวินิจฉัยโรคหรืออนุมัติการจ่ายยา
            </div>
          </div>
        )}

        {view === 'login' && (
          <div className="form-card">
            <button
              className="back-link"
              onClick={() => {
                setApiError('');
                setView('portal');
              }}
            >
              ← กลับไปเลือกประเภทผู้ใช้งาน
            </button>

            <div className="page-heading">
              <div>
                <p className="eyebrow">STUDENT LOGIN</p>
                <h1>เข้าสู่ระบบนักเรียน</h1>
                <p className="muted">กรุณากรอกรหัสนักเรียนเพื่อเริ่มส่งแบบประเมินอาการ</p>
              </div>
            </div>
            <label>
              รหัสนักเรียน
              <input type="text" value={loginInput} onChange={e => setLoginInput(e.target.value)} placeholder="กรอกรหัสนักเรียน" autoComplete="off" maxLength={30} />
            </label>
            {apiError && <div className="info-box" role="alert">{apiError}</div>}
            <button className="primary-btn full" onClick={login} disabled={loading}>
              {loading ? 'กำลังเริ่มใช้งาน...' : 'เข้าสู่ระบบ →'}
            </button>
            <div className="info-box">
              รหัสนักเรียนใช้เป็นข้อมูลอ้างอิงในแบบประเมินเท่านั้น
            </div>
          </div>
        )}

        {view === 'staff-login' && (
          <div className="form-card">
            <button className="back-link" onClick={() => { setApiError(''); setView('portal'); }}>
              ← กลับไปเลือกประเภทผู้ใช้งาน
            </button>
            <div className="page-heading">
              <div>
                <p className="eyebrow">STAFF LOGIN</p>
                <h1>เข้าสู่ระบบเจ้าหน้าที่</h1>
                <p className="muted">ใช้บัญชีเจ้าหน้าที่ที่ผู้ดูแลระบบกำหนดไว้</p>
              </div>
            </div>
            <label>
              อีเมล
              <input type="email" value={staffEmail} onChange={e => setStaffEmail(e.target.value)} placeholder="กรอกอีเมลเจ้าหน้าที่" autoComplete="username" />
            </label>
            <label>
              รหัสผ่าน
              <input type="password" value={staffPassword} onChange={e => setStaffPassword(e.target.value)} placeholder="กรอกรหัสผ่าน" autoComplete="current-password" />
            </label>
            {apiError && <div className="info-box" role="alert">{apiError}</div>}
            <button className="primary-btn full" onClick={staffLogin} disabled={loading}>
              {loading ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบเจ้าหน้าที่ →'}
            </button>
            <div className="info-box">
              ระบบจะตรวจสอบบัญชี Supabase และสถานะการเปิดใช้งานของเจ้าหน้าที่
              ก่อนอนุญาตให้เข้าสู่ระบบ
            </div>
          </div>
        )}
     
        {view === 'staff-dashboard' && staffProfile && (
          <>
            <div className="page-heading">
              <div>
                <p className="eyebrow">STAFF PORTAL</p>
                <h1>ระบบจัดการห้องพยาบาล</h1>
                <p className="muted">
                  ยินดีต้อนรับ {staffProfile.fullName}
                </p>
              </div>
              <div className="date-chip">
                {roleLabels[staffProfile.role] || staffProfile.role}
              </div>
            </div>

            <div className="section-title">
              <div>
                <h2>รายการแบบประเมินอาการ</h2>
                <p className="muted">
                  รายการข้อมูลที่ส่งมาจาก Google Sheets
                </p>
              </div>
              <button
                className="secondary-btn"
                onClick={loadStaffAssessments}
                disabled={staffLoading}
              >
                {staffLoading ? 'กำลังโหลด...' : '↻ รีเฟรช'}
              </button>
            </div>

            {staffError && (
              <div className="info-box" role="alert">
                {staffError}
              </div>
            )}

            {staffLoading && (
              <div className="form-card">
                กำลังโหลดข้อมูล...
              </div>
            )}

            {!staffLoading && staffAssessments.length === 0 && !staffError && (
              <div className="form-card">
                <h3>ยังไม่มีรายการประเมิน</h3>
                <p className="muted">
                  เมื่อมีนักเรียนส่งแบบประเมิน รายการจะแสดงที่หน้านี้
                </p>
              </div>
            )}

            <div className="form-card">
              <div className="result-detail">
                <span>รายการทั้งหมดที่โหลดได้</span>
                <b>{staffAssessments.length} รายการ</b>
                <span>รายการเร่งด่วน</span>
                <b>
                  {staffAssessments.filter(
                    item => item.emergencyStatus &&
                      !['ไม่มี', 'ปกติ'].includes(item.emergencyStatus)
                  ).length} รายการ
                </b>
              </div>
            </div>

            {staffAssessments.map(item => (
              <div className="form-card" key={item.rowNumber}>
                <div className="result-detail">
                  <span>วันที่ส่ง</span>
                  <b>{formatThaiDateTime(item.createdAt)}</b>

                  <span>รหัสนักเรียน</span>
                  <b>{item.studentCode || '-'}</b>

                  <span>อาการ</span>
                  <b>{item.symptom || '-'}</b>

                  <span>สถานะตรวจสอบ</span>
                  <b>{item.reviewStatus || 'รอผู้ดูแลตรวจสอบ'}</b>

                  <span>สถานะเร่งด่วน</span>
                  <b>{item.emergencyStatus || '-'}</b>
                </div>

                <button
                  className="primary-btn full"
                  onClick={() => openStaffAssessment(item.rowNumber)}
                  disabled={staffLoading}
                >
                  ดูรายละเอียดและตรวจสอบ →
                </button>
              </div>
            ))}

            {selectedStaffAssessment && (
              <div className="form-card">
                <div className="section-title">
                  <div>
                    <p className="eyebrow">ASSESSMENT DETAIL</p>
                    <h2>รายละเอียดแบบประเมิน</h2>
                  </div>
                  <button
                    className="back-link"
                    onClick={() => setSelectedStaffAssessment(null)}
                  >
                    ปิดรายละเอียด
                  </button>
                </div>

                <div className="result-detail">
                  <span>หมายเลขแถวใน Google Sheets</span>
                  <b>{selectedStaffAssessment.rowNumber}</b>

                  <span>วันที่ส่ง</span>
                  <b>{formatThaiDateTime(selectedStaffAssessment.createdAt)}</b>

                  <span>รหัสนักเรียน</span>
                  <b>{selectedStaffAssessment.studentCode || '-'}</b>

                  <span>อาการ</span>
                  <b>{selectedStaffAssessment.symptom || '-'}</b>

                  <span>สถานะเร่งด่วน</span>
                  <b>{selectedStaffAssessment.emergencyStatus || '-'}</b>

                  <span>แหล่งข้อมูล</span>
                  <b>{selectedStaffAssessment.source || '-'}</b>
                </div>

                <div className="form-section">
                  <h3>รายละเอียดอาการและข้อมูลประกอบ</h3>
                  <pre style={{
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                    fontFamily: 'inherit',
                    lineHeight: 1.7
                  }}>
                    {selectedStaffAssessment.details || 'ไม่มีรายละเอียด'}
                  </pre>
                </div>

                <div className="form-section">
                  <h3>ตรวจสอบและเปลี่ยนสถานะ</h3>

                  <label>
                    สถานะการตรวจสอบ
                    <select
                      value={newReviewStatus}
                      onChange={e => setNewReviewStatus(e.target.value)}
                    >
                      {REVIEW_STATUSES.map(status => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    className="primary-btn full"
                    onClick={saveStaffReviewStatus}
                    disabled={
                      savingReview ||
                      !newReviewStatus ||
                      newReviewStatus === selectedStaffAssessment.reviewStatus
                    }
                  >
                    {savingReview ? 'กำลังบันทึก...' : 'บันทึกสถานะการตรวจสอบ'}
                  </button>
                </div>
              </div>
            )}

            <div className="form-card">
              <h3>ข้อมูลบัญชีเจ้าหน้าที่</h3>
              <div className="result-detail">
                <span>ชื่อเจ้าหน้าที่</span>
                <b>{staffProfile.fullName}</b>
                <span>บทบาท</span>
                <b>{roleLabels[staffProfile.role] || staffProfile.role}</b>
                <span>สถานะ</span>
                <b>เข้าสู่ระบบสำเร็จ</b>
              </div>

              <button
                className="secondary-btn"
                onClick={staffLogout}
                disabled={loading}
              >
                ออกจากระบบ
              </button>
            </div>
          </>
        )}

        {view === 'home' && <>
          <div className="page-heading"><div><p className="eyebrow">STUDENT PORTAL</p><h1>ห้องพยาบาลออนไลน์</h1><p className="muted">สวัสดี นักเรียน เลือกเมนูเพื่อเริ่มต้นใช้งาน</p></div><div className="date-chip">✦ ดูแลสุขภาพอย่างปลอดภัย</div></div>
          <div className="welcome-card"><div><span className="welcome-kicker">YOUR HEALTH MATTERS</span><h2>วันนี้รู้สึกไม่สบาย<br />หรือมีอาการอะไรไหม?</h2><p>แจ้งอาการเพื่อให้ระบบช่วยเก็บข้อมูลเบื้องต้นและส่งต่อให้ผู้ดูแล</p><button className="primary-btn" onClick={() => document.getElementById('symptom-list')?.scrollIntoView({ behavior: 'smooth' })}>เริ่มประเมินอาการ <span>→</span></button></div><div className="welcome-art">✚<span>♥</span></div></div>
          <div className="section-title" id="symptom-list"><div><h2>เลือกอาการที่พบ</h2><p className="muted">เลือกได้มากกว่า 1 อาการ แล้วกดดำเนินการต่อ</p></div><span className="step-label">STEP 01</span></div>
          <div className="symptom-grid">{symptoms.map(s => <button type="button" aria-pressed={selected.some(item => item.id === s.id)} className={`symptom-card ${selected.some(item => item.id === s.id) ? 'selected' : ''}`} key={s.id} onClick={() => toggleSymptom(s)}><span className="symptom-icon">{s.icon}</span><b>{s.label}</b><span className="card-arrow">{selected.some(item => item.id === s.id) ? '✓' : '+'}</span></button>)}</div>
          <div className="selection-actions"><span>เลือกแล้ว {selected.length} อาการ</span><button className="primary-btn" onClick={beginAssessment} disabled={selected.length === 0}>ดำเนินการต่อ →</button></div>
          <div className="emergency-banner"><div className="emergency-icon">!</div><div><b>มีอาการรุนแรงหรือฉุกเฉิน?</b><p>อย่ารอกรอกข้อมูล เรียกครูหรือผู้ใหญ่ใกล้ตัวทันที</p></div><button onClick={() => setView('help')}>ดูวิธีขอความช่วยเหลือ →</button></div>
        </>}

        {view === 'assessment' && selected.length > 0 && <>
          <button className="back-link" onClick={() => setView('home')}>← กลับไปแก้ไขการเลือกอาการ</button>
          <div className="page-heading"><div><p className="eyebrow">HEALTH ASSESSMENT · STEP 02</p><h1>แบบประเมินอาการ</h1><p className="muted">ข้อมูลนี้ใช้เพื่อส่งต่อให้ผู้ดูแล ไม่ใช่การวินิจฉัยโรค</p></div></div>
          <div className="form-card">
            <div className="selected-symptom"><span>✚</span><div><small>อาการที่เลือก ({selected.length})</small><b>{selected.map(item => `${item.icon} ${item.label}`).join(' · ')}</b></div></div>
            {selected.some(item => item.id === 'wound') && <div className="info-box" role="note"><b>การปฐมพยาบาลเบื้องต้นเมื่อเป็นแผล</b><br />1. แจ้งครูหรือผู้ใหญ่ที่อยู่ใกล้ตัวให้ช่วยดูแล<br />2. หากมีเลือดออก ให้ใช้ผ้าก๊อซหรือผ้าสะอาดกดบริเวณแผลอย่างต่อเนื่อง<br />3. หากเป็นแผลเล็กและเลือดหยุดแล้ว สามารถล้างด้วยน้ำสะอาดและปิดด้วยผ้าปิดแผลสะอาด โดยให้ผู้ใหญ่ช่วยดูแล<br />4. หากเลือดออกมาก แผลลึก มีสิ่งแปลกปลอมฝัง หรือสงสัยบาดเจ็บรุนแรง อย่าดึงสิ่งแปลกปลอมออกเอง ให้รีบเรียกครูและขอความช่วยเหลือทันที</div>}
            {selected.some(item => item.id === 'other') && <div className="info-box" role="note"><b>อาการอื่น ๆ:</b> กรุณาติดต่ออาจารย์หรือครูที่ดูแลโดยตรง เพื่อแจ้งอาการและขอความช่วยเหลือ</div>}
            <div className="form-section">
              <h3>ข้อมูลพื้นฐานสำหรับประเมินความปลอดภัย</h3>
              <div className="form-grid">
                <label>อายุ (ปี)<input type="number" min="10" max="25" step="1" value={ageYears} onChange={e => setAgeYears(e.target.value)} placeholder="เช่น 15" required /></label>
                <label>น้ำหนัก (กิโลกรัม)<input type="number" min="20" max="200" step="0.1" value={weightKg} onChange={e => setWeightKg(e.target.value)} placeholder="เช่น 48" required /></label>
              </div>
              <label>โรคประจำตัว (ถ้ามี)<textarea value={chronicConditions} onChange={e => setChronicConditions(e.target.value)} placeholder="เช่น หอบหืด โรคตับ โรคไต หรือไม่มี/ไม่ทราบ" rows={2} maxLength={500} /></label>
              <label>ยาหรือผลิตภัณฑ์ที่กำลังใช้อยู่ (ถ้ามี)<textarea value={currentMedicines} onChange={e => setCurrentMedicines(e.target.value)} placeholder="ระบุชื่อยา ขนาด หรือสมุนไพรที่ใช้อยู่ (ถ้าทราบ)" rows={2} maxLength={500} /></label>
              <label>ประวัติแพ้ยา<select value={allergy} onChange={e => setAllergy(e.target.value)}><option value="unknown">ไม่ทราบ / ยังไม่ได้ยืนยัน</option><option value="no">ผู้กรอกระบุว่าไม่มีประวัติแพ้ยา</option><option value="yes">มีประวัติแพ้ยา</option></select></label>
              {allergy === 'yes' && <label>ระบุชื่อยาหรืออาการแพ้<textarea value={allergyDetail} onChange={e => setAllergyDetail(e.target.value)} placeholder="ระบุชื่อยาและอาการที่เคยเกิด (ถ้าทราบ)" rows={2} maxLength={500} /></label>}
              <p className="muted">ข้อมูลอายุและน้ำหนักจำเป็นต่อการตรวจสอบ แต่ระบบนี้ยังไม่คำนวณหรืออนุมัติขนาดยาให้นักเรียนโดยอัตโนมัติ</p>
            </div>
            <div className="form-section">
              <h3>รายละเอียดอาการ</h3>
              <label>ระดับอาการที่รู้สึก<select value={severity} onChange={e => setSeverity(e.target.value)}><option value="mild">เล็กน้อย</option><option value="moderate">ปานกลาง</option><option value="severe">รุนแรง / ทนไม่ไหว</option></select></label>
              {selected.map(item => <div className="symptom-question-group" key={item.id}><h4>{item.icon} {item.label}</h4>{item.questions.map((q, i) => { const key = `${item.id}:${i}`; return <label key={key}>{q}<input value={answers[key] || ''} onChange={e => setAnswers(a => ({ ...a, [key]: e.target.value }))} placeholder="พิมพ์คำตอบ (ถ้าทราบ)" maxLength={500} /></label>; })}</div>)}
            </div>
            <div className="form-section danger-section">
              <h3>ตรวจสอบสัญญาณอันตราย</h3>
              <p className="muted">เลือกทุกข้อที่กำลังเกิดขึ้น หากไม่มีให้เว้นว่าง</p>
              {emergencySigns.map(flag => <label className="check-row" key={flag}><input type="checkbox" checked={redFlags.includes(flag)} onChange={e => setRedFlags(a => e.target.checked ? [...a, flag] : a.filter(x => x !== flag))} /><span>{flag}</span></label>)}
            </div>
            {apiError && <div className="info-box" role="alert">{apiError}</div>}
            <div className="form-actions"><button className="secondary-btn" onClick={reset}>ยกเลิก</button><button className="primary-btn" onClick={submitAssessment} disabled={loading}>{loading ? 'กำลังส่งข้อมูล...' : 'ส่งข้อมูลให้ผู้ดูแลตรวจสอบ →'}</button></div>
          </div>
        </>}

        {view === 'result' && <>
          <div className="page-heading"><div><p className="eyebrow">ASSESSMENT RESULT</p><h1>รับข้อมูลเรียบร้อย</h1><p className="muted">ระบบได้รับแบบประเมินแล้ว โปรดรอผู้ดูแลตรวจสอบ</p></div></div>
          <div className="result-card">
            <div className="result-icon">{emergency ? '!' : '✓'}</div>
            <h2>{emergency ? 'ต้องขอความช่วยเหลือทันที' : 'รอผู้รับผิดชอบตรวจสอบ'}</h2>
            <p>{emergency ? 'เรียกครูหรือผู้ใหญ่ใกล้ตัวทันที หากเป็นเหตุฉุกเฉินให้โทร 1669' : 'ข้อมูลอาการถูกเตรียมเพื่อส่งต่อให้ผู้รับผิดชอบ การประเมินผ่านระบบไม่ใช่การอนุมัติให้ใช้ยา'}</p>
            <div className="result-detail">
              <span>อาการ</span><b>{selected.map(item => item.label).join(' · ')}</b>
              <span>อายุ / น้ำหนัก</span><b>{ageYears} ปี / {weightKg} กก.</b>
              <span>สถานะ</span><b>{emergency ? 'URGENT' : 'ADULT REVIEW REQUIRED'}</b>
              <span>การจ่ายยา</span><b className="blocked">ยังไม่อนุญาต</b>
            </div>
            <div className={`clinical-guidance ${urgentReview ? 'guidance-danger' : requiresClinicianReview ? 'guidance-warning' : 'guidance-info'}`}>
              <h3>{urgentReview ? 'ต้องได้รับการช่วยเหลือเร่งด่วน' : allergyBlocksMedication ? 'ต้องตรวจสอบประวัติแพ้ยาก่อน' : 'แนวทางดูแลเบื้องต้น (รอผู้รับผิดชอบตรวจสอบ)'}</h3>
              <p>{urgentReview ? 'หยุดการพิจารณายา เรียกครูหรือผู้ใหญ่ทันที และประสานหน่วยฉุกเฉิน 1669 เมื่อจำเป็น' : allergyBlocksMedication ? 'ระบบยังไม่แสดงตัวเลือกยา เนื่องจากประวัติแพ้ยายังไม่ยืนยันหรือมีประวัติแพ้ยา' : 'แนวทางต่อไปนี้เป็นรายการเพื่อให้บุคลากรตรวจสอบ ไม่ใช่คำสั่งใช้ยา'}</p>
              <b>การดูแลเบื้องต้น</b>
              <ul>{selectedCareAdvice.map(item => <li key={item.id}><strong>{item.label}:</strong> {item.advice}</li>)}</ul>
              {reviewMedicationOptions.length > 0 && !urgentReview && !allergyBlocksMedication && <><b>รายการที่อาจเกี่ยวข้องกับอาการ (รอตรวจสอบ)</b><ul>{reviewMedicationOptions.map(item => <li key={item}>{item}</li>)}</ul></>}
              {hasFever && <div className="clinical-alert"><b>ข้อควรระวังเรื่องไข้เลือดออก</b><p>หากมีไข้ร่วมกับปวดท้อง อาเจียนต่อเนื่อง เลือดออก ซึม หรือมือเท้าเย็น ต้องรับการประเมินทันที และหลีกเลี่ยง Ibuprofen / Mefenamic acid / Aspirin เมื่อสงสัยโรคจากไวรัสเดงกีหรือ arboviral disease ตามแนวทาง WHO</p></div>}
              <p className="clinical-footnote">ไม่มีการคำนวณขนาดยา/ความถี่ใช้ยาอัตโนมัติ การใช้ยาทุกครั้งต้องตรวจสอบฉลากผลิตภัณฑ์จริง ประวัติสุขภาพ ปฏิกิริยาระหว่างยา และได้รับอนุมัติจากบุคลากรที่รับผิดชอบ</p>
            </div>
            <div className="blocked-note">🛡️ นักเรียนไม่สามารถหยิบหรือรับประทานยาเองได้ ต้องมีผู้ใหญ่ที่โรงเรียนมอบหมายเป็นผู้รับผิดชอบ</div>
            <button className="primary-btn full" onClick={reset}>กลับหน้าหลัก</button>
          </div>
        </>}

        {view === 'help' && <>
          <div className="page-heading"><div><p className="eyebrow">EMERGENCY SUPPORT</p><h1>ขอความช่วยเหลือ</h1><p className="muted">หากมีอาการฉุกเฉิน อย่ารอทำแบบประเมิน</p></div></div>
          <div className="help-card">
            <div className="help-symbol">!</div>
            <h2>เรียกครูหรือผู้ใหญ่ที่อยู่ใกล้ที่สุดทันที</h2>
            <p>หากหมดสติ ชัก หายใจลำบาก แพ้รุนแรง หรือมีเลือดออกมาก ให้ขอความช่วยเหลือฉุกเฉิน</p>
            <a href="tel:1669" className="call-button">โทร 1669</a>
            <small>สายด่วนการแพทย์ฉุกเฉินประเทศไทย</small>
          </div>
        </>}

        <footer className="footer">School MedSafe · Student Health & Medication Safety <span>Assessment Only</span></footer>
      </section>
    </div>
  </main>;
}
