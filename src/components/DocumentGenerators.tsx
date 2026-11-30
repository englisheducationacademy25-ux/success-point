import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Award, Download, CheckCircle2, ShieldCheck, Search, X, Printer } from 'lucide-react';
import type { BrandingAssetItem, DocumentTemplateItem, SubjectMarkItem } from '../types.ts';

interface QrCodeImageProps {
  value: string;
  size?: number;
}

export function QrCodeImage({ value, size = 96 }: QrCodeImageProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, color: { dark: '#0B1E3D', light: '#FFFFFF' } })
      .then((url) => {
        if (mounted) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded border border-slate-200 bg-slate-50 font-mono text-[10px] text-slate-400"
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`Verification QR code for ${value}`}
      width={size}
      height={size}
      className="rounded border border-slate-200 bg-white p-1"
      referrerPolicy="no-referrer"
    />
  );
}

export interface DocumentRenderContext {
  assets?: BrandingAssetItem[];
  templates?: DocumentTemplateItem[];
}

let cachedDocContext: DocumentRenderContext | null = null;

async function resolveContext(ctx?: DocumentRenderContext): Promise<DocumentRenderContext> {
  if (ctx?.assets && ctx.assets.length > 0) return ctx;
  if (cachedDocContext) return cachedDocContext;
  try {
    const res = await fetch('/api/branding');
    if (res.ok) {
      const json = (await res.json()) as DocumentRenderContext;
      cachedDocContext = json;
      return json;
    }
  } catch {
    // Fallback to empty defaults
  }
  return { assets: [], templates: [] };
}

export function clearDocumentBrandingCache() {
  cachedDocContext = null;
}

function getAsset(ctx: DocumentRenderContext, slot: string, fallbackSlot = 'main_logo'): string {
  const assets = ctx.assets || [];
  return (
    assets.find((a) => a.slot === slot)?.dataUri ||
    assets.find((a) => a.slot === fallbackSlot)?.dataUri ||
    assets.find((a) => a.slot === 'svg_logo')?.dataUri ||
    ''
  );
}

function getTemplate(ctx: DocumentRenderContext, templateType: string): Partial<DocumentTemplateItem> {
  return (ctx.templates || []).find((t) => t.templateType === templateType) || {};
}

// Rasterize SVG/PNG/JPEG data URI into crisp PNG data URI via HTML5 Canvas for jsPDF compatibility
async function toPngDataUrl(dataUri?: string): Promise<string | null> {
  if (!dataUri) return null;
  if (dataUri.startsWith('data:image/png;base64,') || dataUri.startsWith('data:image/jpeg;base64,') || dataUri.startsWith('data:image/jpg;base64,')) {
    return dataUri;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || 240;
        const h = img.naturalHeight || 240;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(w, 240);
        canvas.height = Math.max(h, Math.round((240 * h) / w) || 240);
        const c = canvas.getContext('2d');
        if (!c) return resolve(null);
        c.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUri;
  });
}

function hexToRgb(hex = '#0B1E3D'): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 11,
      parseInt(clean[1] + clean[1], 16) || 30,
      parseInt(clean[2] + clean[2], 16) || 61,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 11,
      parseInt(clean.slice(2, 4), 16) || 30,
      parseInt(clean.slice(4, 6), 16) || 61,
    ];
  }
  return [11, 30, 61];
}

function resolveFont(f?: string): 'helvetica' | 'times' | 'courier' {
  if (f === 'times' || f === 'courier') return f;
  return 'helvetica';
}

function drawA4Frame(
  doc: jsPDF,
  opts: {
    borderColor?: string;
    accentColor?: string;
    fontFamily?: string;
    headerText?: string;
    subTitle: string;
    logoPng?: string | null;
    docBadge?: string;
  }
) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const borderRgb = hexToRgb(opts.borderColor || '#0B1E3D');
  const accentRgb = hexToRgb(opts.accentColor || '#1D4ED8');
  const font = resolveFont(opts.fontFamily);

  // Outer & Inner Official A4 Borders
  doc.setDrawColor(...borderRgb);
  doc.setLineWidth(1.2);
  doc.rect(10, 10, w - 20, h - 20);
  doc.setDrawColor(...accentRgb);
  doc.setLineWidth(0.35);
  doc.rect(12.5, 12.5, w - 25, h - 25);

  // Header band
  doc.setFillColor(...borderRgb);
  doc.rect(12.5, 12.5, w - 25, 28, 'F');

  if (opts.logoPng) {
    try {
      doc.addImage(opts.logoPng, 'PNG', 17, 15.5, 22, 22);
    } catch {
      // Ignore image placement failure
    }
  }

  doc.setFont(font, 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(opts.headerText || 'SUCCESS POINT EDUCATIONAL INSTITUTE', opts.logoPng ? 43 : 18, 23);

  doc.setFont(font, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(219, 234, 254);
  doc.text('GTB Road, Ward No. 12, Dhubri, Assam 783301 · Multi-District Skill & Academic Network', opts.logoPng ? 43 : 18, 29.5);
  doc.text(opts.subTitle, opts.logoPng ? 43 : 18, 35.5);

  if (opts.docBadge) {
    doc.setFillColor(...accentRgb);
    doc.roundedRect(w - 64, 18, 47, 10, 1.5, 1.5, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text(opts.docBadge.slice(0, 22), w - 40.5, 24.3, { align: 'center' });
  }
}

async function drawOfficialFooter(
  doc: jsPDF,
  opts: {
    qrValue?: string;
    showQr?: boolean;
    showSeal?: boolean;
    showSignature?: boolean;
    sealPng?: string | null;
    sigPng?: string | null;
    signatoryTitle?: string;
    footerText?: string;
  }
) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const yBase = h - 52;

  if (opts.showQr !== false && opts.qrValue) {
    try {
      const qrData = await QRCode.toDataURL(opts.qrValue, {
        width: 240,
        margin: 1,
        color: { dark: '#0B1E3D', light: '#FFFFFF' },
      });
      doc.addImage(qrData, 'PNG', 18, yBase, 26, 26);
      doc.setFont('courier', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(`Verify: ${opts.qrValue}`, 18, yBase + 30);
    } catch {
      // Ignore QR error
    }
  }

  if (opts.showSeal !== false && opts.sealPng) {
    try {
      doc.addImage(opts.sealPng, 'PNG', w / 2 - 14, yBase - 2, 28, 28);
    } catch {
      // Ignore seal error
    }
  }

  if (opts.showSignature !== false) {
    if (opts.sigPng) {
      try {
        doc.addImage(opts.sigPng, 'PNG', w - 68, yBase + 2, 46, 15);
      } catch {
        // Ignore signature error
      }
    }
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(w - 72, yBase + 20, w - 18, yBase + 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(opts.signatoryTitle || 'Authorized Signatory', w - 45, yBase + 25, { align: 'center' });
  }

  // Disclaimer bar at bottom
  doc.setDrawColor(226, 232, 240);
  doc.line(16, h - 18, w - 16, h - 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  const foot =
    opts.footerText ||
    'Verify online at Success Point Verification Portal. Institute certificates reflect authorized training/coaching only; statutory degrees are awarded solely by recognized universities/boards.';
  const lines = doc.splitTextToSize(foot, w - 34) as string[];
  doc.text(lines.slice(0, 2), 17, h - 14.5);
}

// ==================== 1. STUDENT ID CARD (A4 & CR80) ====================

export async function downloadStudentIdCard(
  params: {
    enrollmentNo: string;
    registrationNo?: string;
    admissionNo?: string;
    courseCode?: string;
    academicSession?: string;
    centreCode?: string;
    fatherName?: string;
    fullName: string;
    courseTitle: string;
    batchName: string;
    admissionDate: string;
    photoData?: string;
    signatureData?: string;
    format?: 'A4' | 'CR80';
  },
  ctx?: DocumentRenderContext
) {
  const c = await resolveContext(ctx);
  const tpl = getTemplate(c, 'id_card');
  const logoPng = await toPngDataUrl(getAsset(c, 'id_card_logo', 'main_logo'));
  const sealPng = await toPngDataUrl(getAsset(c, 'official_seal', ''));
  const sigPng = await toPngDataUrl(getAsset(c, 'director_signature', ''));
  const photoPng = await toPngDataUrl(params.photoData);
  const stuSigPng = await toPngDataUrl(params.signatureData);

  if (params.format === 'CR80') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [85.6, 54] });
    const borderRgb = hexToRgb(tpl.borderColor || '#0B1E3D');
    const accentRgb = hexToRgb(tpl.accentColor || '#1D4ED8');
    doc.setFillColor(...borderRgb);
    doc.rect(0, 0, 85.6, 13, 'F');
    if (logoPng) doc.addImage(logoPng, 'PNG', 3, 2, 9, 9);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('SUCCESS POINT EDUCATIONAL INSTITUTE', 14, 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.text('Dhubri, Assam · Official Student Identity Card', 14, 10);

    if (photoPng) {
      doc.addImage(photoPng, 'PNG', 4, 16, 18, 22);
    } else {
      doc.setDrawColor(203, 213, 225);
      doc.rect(4, 16, 18, 22);
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text('PHOTO', 13, 28, { align: 'center' });
    }

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(params.fullName.slice(0, 28), 25, 19);
    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...accentRgb);
    doc.text(params.enrollmentNo, 25, 23.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(51, 65, 85);
    const meta = [
      `Course: ${params.courseTitle.slice(0, 32)}`,
      `Reg No: ${params.registrationNo || params.enrollmentNo}`,
      `Batch: ${params.batchName} · ${params.academicSession || '2026-27'}`,
      `Centre: ${params.centreCode || 'DHB-HQ'} · Admitted: ${params.admissionDate}`,
    ];
    meta.forEach((line, idx) => doc.text(line, 25, 28 + idx * 3.8));

    try {
      const qr = await QRCode.toDataURL(params.enrollmentNo, { width: 120, margin: 0 });
      doc.addImage(qr, 'PNG', 69, 36, 13, 13);
    } catch {
      // ignore
    }
    if (sigPng) doc.addImage(sigPng, 'PNG', 4, 41, 20, 7);
    doc.setFontSize(5);
    doc.text(tpl.signatoryTitle || 'Director / Authorized Signatory', 4, 51);

    doc.save(`Student_ID_CR80_${params.enrollmentNo.replace(/\//g, '-')}.pdf`);
    return;
  }

  // Standard A4 Official Student ID & Enrollment Dossier Sheet
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawA4Frame(doc, {
    borderColor: tpl.borderColor,
    accentColor: tpl.accentColor,
    fontFamily: tpl.fontFamily,
    headerText: tpl.headerText,
    subTitle: 'Official Student Identity Card & Enrollment Record (A4 Print Format)',
    logoPng,
    docBadge: params.enrollmentNo,
  });

  // Card box inside A4
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(18, 50, 174, 98, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(11, 30, 61);
  doc.text('STUDENT IDENTITY CARD', 24, 60);

  if (photoPng) {
    doc.addImage(photoPng, 'PNG', 148, 56, 36, 44);
  } else {
    doc.setDrawColor(148, 163, 184);
    doc.rect(148, 56, 36, 44);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('STUDENT PHOTO', 166, 79, { align: 'center' });
  }

  const rows: Array<[string, string]> = [
    ['Student ID', params.enrollmentNo],
    ['Full Name', params.fullName],
    ['Father / Guardian', params.fatherName || 'On Institutional File'],
    ['Registration No', params.registrationNo || params.enrollmentNo],
    ['Admission No', params.admissionNo || 'Verified'],
    ['Course / Program', `${params.courseTitle}${params.courseCode ? ` (${params.courseCode})` : ''}`],
    ['Session & Batch', `${params.academicSession || '2026-27'} · ${params.batchName}`],
    ['Study Centre Code', params.centreCode || 'DHB-HQ'],
    ['Date of Admission', params.admissionDate],
  ];

  let y = 69;
  rows.forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`${k}:`, 24, y);
    doc.setFont(k.includes('ID') || k.includes('No') ? 'courier' : 'helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(String(v).slice(0, 52), 62, y);
    y += 7.5;
  });

  if (stuSigPng) {
    doc.addImage(stuSigPng, 'PNG', 148, 106, 36, 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Student Signature', 166, 123, { align: 'center' });
  }

  // Instructions block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(11, 30, 61);
  doc.text('Identity Card Usage & Compliance Guidelines', 18, 165);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const rules = [
    '1. Carry this Identity Card on campus and at all authorized District Centres and Examination Halls.',
    '2. Authenticity of this Student ID can be verified online via QR scan or at the Verification Desk.',
    '3. Loss or damage must be reported immediately to the Dhubri Head Office for audited re-issuance.',
  ];
  rules.forEach((r, idx) => doc.text(r, 18, 174 + idx * 7));

  await drawOfficialFooter(doc, {
    qrValue: params.enrollmentNo,
    showQr: tpl.showQr,
    showSeal: tpl.showSeal,
    showSignature: tpl.showSignature,
    sealPng,
    sigPng,
    signatoryTitle: tpl.signatoryTitle || 'Director / Authorized Signatory',
    footerText: tpl.footerText,
  });

  doc.save(`Student_ID_${params.enrollmentNo.replace(/\//g, '-')}.pdf`);
}

// ==================== 2. ADMIT CARD (A4 PDF) ====================

export async function downloadAdmitCard(
  params: {
    studentName: string;
    enrollmentNo: string;
    fatherName?: string;
    courseTitle?: string;
    academicSession?: string;
    examName: string;
    examDate: string;
    examTiming?: string;
    examCenter: string;
    rollNumber: string;
    admitCardCode: string;
    subjects?: SubjectMarkItem[];
    photoData?: string;
    signatureData?: string;
  },
  ctx?: DocumentRenderContext
) {
  const c = await resolveContext(ctx);
  const tpl = getTemplate(c, 'admit_card');
  const logoPng = await toPngDataUrl(getAsset(c, 'admit_card_logo', 'main_logo'));
  const sealPng = await toPngDataUrl(getAsset(c, 'official_seal', ''));
  const sigPng = await toPngDataUrl(getAsset(c, 'director_signature', ''));
  const photoPng = await toPngDataUrl(params.photoData);
  const stuSigPng = await toPngDataUrl(params.signatureData);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawA4Frame(doc, {
    borderColor: tpl.borderColor,
    accentColor: tpl.accentColor,
    fontFamily: tpl.fontFamily,
    headerText: tpl.headerText,
    subTitle: 'Office of the Controller of Examinations · Official Hall Ticket / Admit Card',
    logoPng,
    docBadge: params.admitCardCode,
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(11, 30, 61);
  doc.text('EXAMINATION ADMIT CARD', 105, 51, { align: 'center' });

  // Candidate photo box
  if (photoPng) {
    doc.addImage(photoPng, 'PNG', 156, 56, 34, 42);
  } else {
    doc.setDrawColor(148, 163, 184);
    doc.rect(156, 56, 34, 42);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('PHOTO', 173, 78, { align: 'center' });
  }
  if (stuSigPng) doc.addImage(stuSigPng, 'PNG', 156, 100, 34, 11);

  const fields: Array<[string, string]> = [
    ['Candidate Name', params.studentName],
    ['Father / Guardian', params.fatherName || 'Verified Record'],
    ['Student ID', params.enrollmentNo],
    ['Exam Roll Number', params.rollNumber],
    ['Admit Card Code', params.admitCardCode],
    ['Program / Course', params.courseTitle || params.examName],
    ['Examination Title', params.examName],
    ['Exam Date & Time', `${params.examDate} · ${params.examTiming || '10:00 AM – 01:00 PM IST'}`],
    ['Examination Centre', params.examCenter],
  ];

  let y = 60;
  fields.forEach(([label, val]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`${label}:`, 18, y);
    doc.setFont(label.includes('Roll') || label.includes('Code') || label.includes('ID') ? 'courier' : 'helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(String(val).slice(0, 48), 58, y);
    y += 7;
  });

  // Subject schedule table
  const subs =
    params.subjects && params.subjects.length > 0
      ? params.subjects
      : [
          { name: 'Paper I: Core Theory Evaluation', maxMarks: 50, passingMarks: 20, obtainedMarks: 0 },
          { name: 'Paper II: Practical & Viva', maxMarks: 50, passingMarks: 20, obtainedMarks: 0 },
        ];

  y = Math.max(y + 6, 128);
  doc.setFillColor(241, 245, 249);
  doc.rect(18, y, 174, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Paper / Subject', 21, y + 5.5);
  doc.text('Exam Date', 112, y + 5.5);
  doc.text('Max Marks', 152, y + 5.5);
  doc.text('Min Pass', 174, y + 5.5);

  y += 8;
  subs.forEach((sub) => {
    doc.setDrawColor(226, 232, 240);
    doc.rect(18, y, 174, 8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(sub.name.slice(0, 45), 21, y + 5.5);
    doc.text(params.examDate, 112, y + 5.5);
    doc.text(String(sub.maxMarks), 158, y + 5.5);
    doc.text(String(sub.passingMarks), 178, y + 5.5);
    y += 8;
  });

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(11, 30, 61);
  doc.text('Mandatory Instructions for Examinees:', 18, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  [
    '• Report to the Examination Centre at least 30 minutes before the scheduled start time.',
    '• Present this printed Admit Card along with your Student ID Card and Government Photo ID.',
    '• Electronic gadgets, smartwatches, and unauthorized reference materials are strictly prohibited.',
  ].forEach((inst, i) => doc.text(inst, 18, y + 6.5 + i * 5.5));

  await drawOfficialFooter(doc, {
    qrValue: params.admitCardCode,
    showQr: tpl.showQr,
    showSeal: tpl.showSeal,
    showSignature: tpl.showSignature,
    sealPng,
    sigPng,
    signatoryTitle: tpl.signatoryTitle || 'Controller of Examinations',
    footerText: tpl.footerText,
  });

  doc.save(`Admit_Card_${params.rollNumber}.pdf`);
}

// ==================== 3. ACADEMIC MARKSHEET (A4 PDF) ====================

export async function downloadMarksheetPdf(
  params: {
    marksheetNo: string;
    verificationHash: string;
    studentName: string;
    fatherName?: string;
    enrollmentNo: string;
    registrationNo?: string;
    courseTitle: string;
    examName: string;
    academicSession?: string;
    rollNumber: string;
    examDate: string;
    subjects: SubjectMarkItem[];
    maxMarks: number;
    obtainedMarks: number;
    percentage: number;
    grade: string;
    resultStatus: string;
    resultVersion?: number;
    issuedDate?: string;
  },
  ctx?: DocumentRenderContext
) {
  const c = await resolveContext(ctx);
  const tpl = getTemplate(c, 'marksheet');
  const logoPng = await toPngDataUrl(getAsset(c, 'marksheet_logo', 'main_logo'));
  const sealPng = await toPngDataUrl(getAsset(c, 'official_seal', ''));
  const sigPng = await toPngDataUrl(getAsset(c, 'director_signature', ''));

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawA4Frame(doc, {
    borderColor: tpl.borderColor,
    accentColor: tpl.accentColor,
    fontFamily: tpl.fontFamily,
    headerText: tpl.headerText,
    subTitle: 'Statement of Marks & Institutional Performance Record',
    logoPng,
    docBadge: params.marksheetNo || params.rollNumber,
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(11, 30, 61);
  doc.text('ACADEMIC STATEMENT OF MARKS', 105, 51, { align: 'center' });

  const info: Array<[string, string, string, string]> = [
    ['Candidate Name', params.studentName, 'Marksheet No', params.marksheetNo || 'PROVISIONAL'],
    ['Father / Guardian', params.fatherName || 'On File', 'Roll Number', params.rollNumber],
    ['Student ID', params.enrollmentNo, 'Session', params.academicSession || '2026-27'],
    ['Course / Program', params.courseTitle.slice(0, 30), 'Exam Date', params.examDate],
  ];

  let y = 60;
  info.forEach(([k1, v1, k2, v2]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`${k1}:`, 18, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v1, 50, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(`${k2}:`, 118, y);
    doc.setFont('courier', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v2, 146, y);
    y += 7;
  });

  y += 4;
  doc.setFillColor(11, 30, 61);
  doc.rect(18, y, 174, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Subject / Paper Name', 21, y + 6);
  doc.text('Max Marks', 112, y + 6);
  doc.text('Passing', 136, y + 6);
  doc.text('Obtained', 156, y + 6);
  doc.text('Status', 177, y + 6);

  y += 9;
  const subs =
    params.subjects && params.subjects.length > 0
      ? params.subjects
      : [{ name: params.examName, maxMarks: params.maxMarks, passingMarks: Math.round(params.maxMarks * 0.4), obtainedMarks: params.obtainedMarks }];

  subs.forEach((sub, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(18, y, 174, 8.5, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(18, y, 174, 8.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sub.name.slice(0, 44), 21, y + 5.7);
    doc.text(String(sub.maxMarks), 118, y + 5.7);
    doc.text(String(sub.passingMarks), 140, y + 5.7);
    doc.setFont('helvetica', 'bold');
    doc.text(String(sub.obtainedMarks), 161, y + 5.7);
    const pass = sub.obtainedMarks >= sub.passingMarks;
    doc.setTextColor(pass ? 4 : 185, pass ? 120 : 28, pass ? 87 : 28);
    doc.text(pass ? 'PASS' : 'FAIL', 177, y + 5.7);
    y += 8.5;
  });

  // Summary box
  y += 6;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(18, y, 174, 24, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(11, 30, 61);
  doc.text(`Grand Total: ${params.obtainedMarks} / ${params.maxMarks}`, 24, y + 9);
  doc.text(`Percentage: ${params.percentage}%`, 92, y + 9);
  doc.text(`Grade: ${params.grade}`, 148, y + 9);
  doc.setFontSize(9);
  doc.text(`Result Declaration: ${params.resultStatus.toUpperCase()}`, 24, y + 17.5);
  doc.setFont('courier', 'normal');
  doc.text(`Version v${params.resultVersion || 1} · Issued ${params.issuedDate || params.examDate}`, 115, y + 17.5);

  await drawOfficialFooter(doc, {
    qrValue: params.verificationHash || params.marksheetNo || params.rollNumber,
    showQr: tpl.showQr,
    showSeal: tpl.showSeal,
    showSignature: tpl.showSignature,
    sealPng,
    sigPng,
    signatoryTitle: tpl.signatoryTitle || 'Controller of Examinations',
    footerText: tpl.footerText,
  });

  doc.save(`Marksheet_${params.marksheetNo || params.rollNumber}.pdf`);
}

// ==================== 4. MIGRATION CERTIFICATE / REFERRAL (A4 PDF) ====================

export async function downloadMigrationPdf(
  params: {
    migrationNo: string;
    verificationHash: string;
    studentName: string;
    fatherName?: string;
    studentCode: string;
    registrationNo: string;
    courseTitle: string;
    academicSession: string;
    lastExamDetails: string;
    legalMode: string;
    issueDate: string;
    authorizedBy: string;
    remarks?: string;
  },
  ctx?: DocumentRenderContext
) {
  const c = await resolveContext(ctx);
  const tpl = getTemplate(c, 'migration');
  const logoPng = await toPngDataUrl(getAsset(c, 'certificate_logo', 'main_logo'));
  const sealPng = await toPngDataUrl(getAsset(c, 'official_seal', ''));
  const sigPng = await toPngDataUrl(getAsset(c, 'director_signature', ''));

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const isReferral = params.legalMode === 'awarding_body_referral';

  drawA4Frame(doc, {
    borderColor: tpl.borderColor,
    accentColor: tpl.accentColor,
    fontFamily: tpl.fontFamily,
    headerText: tpl.headerText,
    subTitle: isReferral
      ? 'Official Institutional Transfer & Awarding-Body Migration Referral'
      : 'Office of Academic Records · Institutional Migration Certificate',
    logoPng,
    docBadge: params.migrationNo,
  });

  doc.setFont('times', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(11, 30, 61);
  doc.text(
    isReferral ? 'TRANSFER & MIGRATION REFERRAL DOCUMENT' : 'INSTITUTIONAL MIGRATION CERTIFICATE',
    105,
    58,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  const bodyPara = isReferral
    ? `This is to certify that ${params.studentName} (C/O ${params.fatherName || 'Guardian On File'}), bearing Student ID ${params.studentCode} and Registration No. ${params.registrationNo}, was enrolled under Success Point Educational Institute for ${params.courseTitle} during Academic Session ${params.academicSession}. Fee clearance and internal document checks are verified complete (${params.lastExamDetails}). Where statutory degree/board authority rests with the parent university/board, this document serves as our No-Objection & Forwarding Referral for official migration issuance by the awarding body.`
    : `This is to certify that ${params.studentName} (C/O ${params.fatherName || 'Guardian On File'}), bearing Student ID ${params.studentCode} and Registration No. ${params.registrationNo}, has completed all academic and fee obligations for the institutional program "${params.courseTitle}" (${params.academicSession}) with examination status: ${params.lastExamDetails}. Success Point Educational Institute has NO OBJECTION to the student's transfer or migration to another recognized institution.`;

  const lines = doc.splitTextToSize(bodyPara, 168) as string[];
  doc.text(lines, 21, 74, { lineHeightFactor: 1.5 });

  let y = 74 + lines.length * 6.5 + 10;
  const tableRows: Array<[string, string]> = [
    ['Document Reference', params.migrationNo],
    ['QR Verification Hash', params.verificationHash],
    ['Student ID', params.studentCode],
    ['Registration No', params.registrationNo],
    ['Academic Session', params.academicSession],
    ['Last Exam Status', params.lastExamDetails],
    ['Issuance Mode', isReferral ? 'Awarding-Body Referral & NOC' : 'Direct Institutional Issue'],
    ['Authorized By', params.authorizedBy || 'Head Office Registrar'],
    ['Issue Date', params.issueDate || new Date().toISOString().slice(0, 10)],
  ];

  tableRows.forEach(([k, v]) => {
    doc.setDrawColor(226, 232, 240);
    doc.rect(21, y, 168, 8.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k, 24, y + 5.7);
    doc.setFont(k.includes('No') || k.includes('ID') || k.includes('Hash') || k.includes('Ref') ? 'courier' : 'helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v.slice(0, 58), 72, y + 5.7);
    y += 8.5;
  });

  await drawOfficialFooter(doc, {
    qrValue: params.verificationHash,
    showQr: tpl.showQr,
    showSeal: tpl.showSeal,
    showSignature: tpl.showSignature,
    sealPng,
    sigPng,
    signatoryTitle: tpl.signatoryTitle || 'Director / Registrar',
    footerText: tpl.footerText,
  });

  doc.save(`Migration_${params.migrationNo}.pdf`);
}

// ==================== 5. CERTIFICATES (ALL 12 DOCUMENT TYPES — A4 PDF) ====================

export async function downloadCertificateDocument(
  params: {
    certificateNo: string;
    verificationHash: string;
    documentType?: string;
    studentName: string;
    courseTitle: string;
    grade: string;
    issueDate: string;
    authorizedSignatory?: string;
    legalAuthorityNote?: string;
    reprintCount?: number;
  },
  ctx?: DocumentRenderContext
) {
  const c = await resolveContext(ctx);
  const tpl = getTemplate(c, 'certificate');
  const logoPng = await toPngDataUrl(getAsset(c, 'certificate_logo', 'main_logo'));
  const sealPng = await toPngDataUrl(getAsset(c, 'official_seal', ''));
  const sigPng = await toPngDataUrl(getAsset(c, 'director_signature', ''));

  const isLandscape = tpl.orientation !== 'portrait';
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const centerX = w / 2;

  drawA4Frame(doc, {
    borderColor: tpl.borderColor || '#0B1E3D',
    accentColor: tpl.accentColor || '#B45309',
    fontFamily: tpl.fontFamily || 'times',
    headerText: tpl.headerText,
    subTitle: 'Authorized Institutional Certification & Skill Verification Network',
    logoPng,
    docBadge: params.certificateNo,
  });

  const docType = (params.documentType || 'Course Completion Certificate').toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...hexToRgb(tpl.accentColor || '#1D4ED8'));
  doc.text(docType, centerX, 54, { align: 'center' });

  doc.setFont('times', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(71, 85, 105);
  doc.text('This is proudly presented to', centerX, 66, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(11, 30, 61);
  doc.text(params.studentName, centerX, 80, { align: 'center' });

  doc.setFont('times', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(51, 65, 85);
  doc.text('for having satisfactorily completed all requirements and evaluation criteria of', centerX, 92, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(29, 78, 216);
  doc.text(params.courseTitle, centerX, 104, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Grade Awarded: ${params.grade}   |   Date of Issue: ${params.issueDate}${
      params.reprintCount && params.reprintCount > 0 ? `   |   Authorized Reprint #${params.reprintCount}` : ''
    }`,
    centerX,
    116,
    { align: 'center' }
  );

  // Verification metadata strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(centerX - 80, Math.min(126, h - 82), 160, 14, 2, 2, 'FD');
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Cert No: ${params.certificateNo}   ·   QR Hash: ${params.verificationHash}`,
    centerX,
    Math.min(134.5, h - 73.5),
    { align: 'center' }
  );

  await drawOfficialFooter(doc, {
    qrValue: params.verificationHash,
    showQr: tpl.showQr,
    showSeal: tpl.showSeal,
    showSignature: tpl.showSignature,
    sealPng,
    sigPng,
    signatoryTitle: params.authorizedSignatory || tpl.signatoryTitle || 'Director, Success Point',
    footerText: params.legalAuthorityNote || tpl.footerText,
  });

  doc.save(`Certificate_${params.certificateNo}.pdf`);
}

// ==================== 6. REGISTRATION CERTIFICATE & OFFICIAL LETTER (A4 PDF) ====================

export async function downloadRegistrationPdf(
  params: {
    registrationNo: string;
    studentId: string;
    studentName: string;
    courseTitle: string;
    academicSession: string;
    centreCode: string;
    admissionDate: string;
  },
  ctx?: DocumentRenderContext
) {
  await downloadCertificateDocument(
    {
      certificateNo: params.registrationNo,
      verificationHash: params.studentId,
      documentType: 'Registration Certificate & Confirmation Letter',
      studentName: params.studentName,
      courseTitle: `${params.courseTitle} (${params.academicSession})`,
      grade: `Active · Centre ${params.centreCode}`,
      issueDate: params.admissionDate,
      legalAuthorityNote:
        'Official institutional enrollment and registration confirmation issued by Success Point Educational Institute, Dhubri, Assam.',
    },
    ctx
  );
}

// ==================== 7. OFFICIAL PROSPECTUS 2026-27 (A4 PDF) ====================

export async function downloadProspectus(ctx?: DocumentRenderContext) {
  const c = await resolveContext(ctx);
  const logoPng = await toPngDataUrl(getAsset(c, 'main_logo'));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawA4Frame(doc, {
    subTitle: 'Official Academic & Skill Prospectus 2026–27',
    logoPng,
    docBadge: 'PROSPECTUS 2026-27',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(11, 30, 61);
  doc.text('SUCCESS POINT EDUCATIONAL INSTITUTE — DHUBRI, ASSAM', 18, 52);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  const intro = doc.splitTextToSize(
    'Headquartered at GTB Road, Ward No. 12, Dhubri, Assam 783301, Success Point Educational Institute delivers structured academic coaching, computer diplomas (DCA/PGDCA), vocational training, competitive examination coaching, and transparent educational consultancy across Assam.',
    174
  ) as string[];
  doc.text(intro, 18, 61, { lineHeightFactor: 1.45 });

  const sections: Array<[string, string]> = [
    [
      '11 Program Categories',
      'School Education (VIII–X), Higher Secondary, College FYUGP Coaching, University-Level Academic Mentorship, Computer Courses, Professional Accounting & GST, Skill Development, Vocational Training, Competitive Exams (ADRE/SSC), Teacher Training, and Distance Education Guidance.',
    ],
    [
      'Admission & Digital ID Workflow',
      'Submit Online Admission Form -> Receive SPEI-2026 Tracking ID -> Document Verification -> Head Office Approval -> Automated Student ID (SPI/DHB/2026/XXXXX), Admit Card & Portal Access.',
    ],
    [
      'Compliance Disclosure',
      'Success Point provides authorized coaching, skill certification, and academic guidance. Statutory degrees and school board certificates are awarded solely by recognized universities and statutory boards.',
    ],
    ['Contact & Head Office', 'GTB Road, Dhubri, Assam 783301 · +91 3662 230410 · admissions@successpointedu.in'],
  ];

  let y = 84;
  sections.forEach(([title, body]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(29, 78, 216);
    doc.text(title, 18, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    const wrapped = doc.splitTextToSize(body, 174) as string[];
    doc.text(wrapped, 18, y, { lineHeightFactor: 1.4 });
    y += wrapped.length * 5 + 8;
  });

  await drawOfficialFooter(doc, {
    qrValue: 'SPEI-DHB-2026-PROSPECTUS',
    showQr: true,
    showSeal: false,
    showSignature: false,
    footerText: 'Success Point Educational Institute · Official Information Prospectus 2026–27',
  });

  doc.save('Success_Point_Prospectus_2026_27.pdf');
}

// ==================== 8. UNIVERSAL QR & DOCUMENT VERIFIER ====================

export function CertificateVerifierBox() {
  const [code, setCode] = useState('SPEI-CERT-2026-0041');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    docType: string;
    verified: boolean;
    record: {
      certificateNo: string;
      verificationHash: string;
      studentName: string;
      courseTitle: string;
      grade: string;
      issueDate: string;
      status: string;
      legalAuthorityNote?: string;
    };
  } | null>(null);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch(`/api/verify/${encodeURIComponent(code.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No matching document found.');
      } else {
        setResult({
          docType: data.type || 'Certificate',
          verified: Boolean(data.verified),
          record: data.record,
        });
      }
    } catch {
      setError('Unable to verify document right now.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
            Universal Document & QR Verification Desk
          </p>
          <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
            Verify Certificates, Marksheets, Migrations, Admit Cards & Student IDs
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Try sample codes: <span className="font-mono text-xs font-semibold">SPEI-CERT-2026-0041</span> ·{' '}
            <span className="font-mono text-xs font-semibold">SPI-MKS-2026-0001</span> ·{' '}
            <span className="font-mono text-xs font-semibold">SPI-MIG-2026-0001</span> ·{' '}
            <span className="font-mono text-xs font-semibold">SPI/DHB/2026/00001</span>
          </p>
        </div>
        <ShieldCheck className="h-7 w-7 shrink-0 text-blue-700" />
      </div>

      <form onSubmit={handleVerify} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Enter Certificate No, Marksheet No, Migration No, Admit Code, or Student ID"
          className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
        >
          <Search className="h-4 w-4" />
          {loading ? 'Verifying...' : 'Verify Document'}
        </button>
      </form>

      {error && (
        <div className="mt-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {result && (
        <div className="mt-5 flex flex-col items-start justify-between gap-5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-5 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {result.docType} · {result.verified ? 'AUTHENTIC RECORD VERIFIED' : 'PENDING / HELD'} (Status:{' '}
                {result.record.status.toUpperCase()})
              </span>
            </div>
            <h4 className="font-display text-lg font-bold text-slate-900">{result.record.studentName}</h4>
            <p className="text-sm font-medium text-slate-700">{result.record.courseTitle}</p>
            <div className="flex flex-wrap gap-3 pt-1 font-mono text-xs text-slate-600">
              <span>Ref: {result.record.certificateNo}</span>
              <span>·</span>
              <span>Details: {result.record.grade}</span>
              <span>·</span>
              <span>Issued: {result.record.issueDate}</span>
            </div>
            {result.record.legalAuthorityNote && (
              <p className="text-[11px] text-slate-500">{result.record.legalAuthorityNote}</p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-center gap-2">
            <QrCodeImage value={result.record.verificationHash || result.record.certificateNo} size={88} />
            <button
              type="button"
              onClick={() => downloadCertificateDocument({ ...result.record, documentType: result.docType })}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Download A4 PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CertificateCardPreview({
  cert,
}: {
  cert: {
    certificateNo: string;
    verificationHash: string;
    documentType?: string;
    studentName: string;
    courseTitle: string;
    grade: string;
    issueDate: string;
    status: string;
    reprintCount?: number;
  };
}) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Award className="h-4 w-4 text-blue-700" />
          <span className="font-mono font-semibold text-slate-700">{cert.certificateNo}</span>
          <span>·</span>
          <span className="font-medium text-blue-700">{cert.documentType || 'Certificate'}</span>
          <span>·</span>
          <span>{cert.status.toUpperCase()}</span>
        </div>
        <h4 className="mt-1.5 font-display text-base font-bold text-slate-900">{cert.courseTitle}</h4>
        <p className="mt-0.5 text-sm text-slate-600">
          Awarded to {cert.studentName} · Grade {cert.grade} · {cert.issueDate}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <QrCodeImage value={cert.verificationHash} size={72} />
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => void downloadCertificateDocument(cert)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            A4 PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3 w-3" />
            Print
          </button>
        </div>
      </div>
    </div>
  );
}
