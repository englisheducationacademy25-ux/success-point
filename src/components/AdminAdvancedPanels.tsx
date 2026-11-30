import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Image as ImageIcon,
  KeyRound,
  Lock,
  MessageCircle,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CERTIFICATE_DOCUMENT_TYPES,
  type BrandingAssetItem,
  type CmsContentData,
  type DocumentTemplateItem,
  type LegalPagesData,
  type MigrationCertificateItem,
  type SecurityPolicyData,
  type SeoConfigData,
  type SubjectMarkItem,
  type TestimonialItem,
  type ThemeConfigData,
  type UserProfile,
  type WhatsAppConfigData,
} from '../types.ts';
import {
  clearDocumentBrandingCache,
  downloadAdmitCard,
  downloadCertificateDocument,
  downloadMarksheetPdf,
  downloadMigrationPdf,
} from './DocumentGenerators.tsx';

export interface SecurityAndOpsData {
  backups: Array<{
    id: number;
    backupCode: string;
    backupType: string;
    recordCounts: Record<string, number>;
    checksumSha256: string;
    createdBy: string;
    status: string;
    lastTestedAt?: string | null;
    createdAt: string;
  }>;
  deletedArchive: Array<{
    id: number;
    tableName: string;
    recordId: string;
    recordLabel: string;
    deletedByEmail: string;
    deletedReason: string;
    restored: boolean;
    deletedAt: string;
  }>;
  activeSessions: Array<{
    id: number;
    sessionId: string;
    userId: number;
    role: string;
    ipAddress: string;
    userAgent: string;
    lastActivityAt: string;
  }>;
  loginAttempts: Array<{
    id: number;
    email: string;
    ipAddress: string;
    success: boolean;
    suspicious: boolean;
    reason: string;
    attemptedAt: string;
  }>;
  templates: DocumentTemplateItem[];
  branding: BrandingAssetItem[];
  migrations: MigrationCertificateItem[];
  testimonials: TestimonialItem[];
  cmsVersions: Array<{
    id: number;
    sectionKey: string;
    versionNo: number;
    summary: string;
    publishedBy: string;
    createdAt: string;
  }>;
  settingsMap: Record<string, unknown>;
}

export interface AdminConsoleSharedData {
  courses: Array<{ id: number; title: string; category: string; duration: string; feesInr: number; mode: string; isActive: boolean }>;
  students: Array<{
    id: number;
    enrollmentNo: string;
    registrationNo?: string;
    fatherName?: string;
    academicSession?: string;
    fullName: string;
    email: string;
    courseTitle: string;
    feeTotal: number;
    feePaid: number;
  }>;
  applications: Array<{ id: number; applicationId: string; fullName: string; status: string }>;
  certificates: Array<{
    id: number;
    certificateNo: string;
    verificationHash: string;
    documentType?: string;
    studentName: string;
    courseTitle: string;
    grade: string;
    issueDate: string;
    status: string;
    reprintCount?: number;
  }>;
  exams: Array<{
    id: number;
    studentId: number;
    courseId: number;
    examName: string;
    academicSession?: string;
    rollNumber: string;
    examDate: string;
    examTiming?: string;
    examCenter?: string;
    admitCardCode?: string;
    admitApproved?: boolean;
    resultApproved?: boolean;
    resultVersion?: number;
    subjects?: SubjectMarkItem[];
    obtainedMarks: number;
    maxMarks: number;
    percentage?: number;
    grade: string;
    resultStatus: string;
    marksheetNo?: string;
    marksheetVerificationHash?: string;
    correctionHistory?: Array<{ version: number; editedBy: string; editedAt: string; previousTotal: number; newTotal: number; reason: string }>;
  }>;
  auditLogs: Array<{
    id: number;
    actorEmail: string;
    action: string;
    entityType: string;
    entityId: string;
    previousValue?: string;
    updatedValue?: string;
    ipAddress?: string;
    details: string;
  }>;
}

type AuthFetch = (url: string, options?: RequestInit) => Promise<Response>;

function readImageAsDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 1_900_000) {
      reject(new Error('Image exceeds 1.9 MB limit.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

// ==================== 1. VISUAL CMS, THEME, SEO, BRANDING & WHATSAPP ====================

export function AdminCmsAndBrandingPanel({
  ops,
  authFetch,
  onRefresh,
  setMsg,
}: {
  ops: SecurityAndOpsData;
  authFetch: AuthFetch;
  onRefresh: () => void;
  setMsg: (m: string) => void;
}) {
  const initialCms = (ops.settingsMap.cms_content || {}) as CmsContentData;
  const initialTheme = (ops.settingsMap.theme_config || {}) as ThemeConfigData;
  const initialSeo = (ops.settingsMap.seo_config || {}) as SeoConfigData;
  const initialLegal = (ops.settingsMap.legal_pages || {}) as LegalPagesData;
  const initialWa = (ops.settingsMap.whatsapp_config || {}) as WhatsAppConfigData;

  const [cms, setCms] = useState<CmsContentData>(initialCms);
  const [theme, setTheme] = useState<ThemeConfigData>(initialTheme);
  const [seo, setSeo] = useState<SeoConfigData>(initialSeo);
  const [legal, setLegal] = useState<LegalPagesData>(initialLegal);
  const [wa, setWa] = useState<WhatsAppConfigData>({
    enabled: initialWa.enabled !== false,
    phoneNumber: initialWa.phoneNumber || '919854023410',
    welcomeTitle: initialWa.welcomeTitle || 'Success Point Helpdesk',
    welcomeMessage: initialWa.welcomeMessage || '',
    popupDelaySeconds: initialWa.popupDelaySeconds ?? 8,
    workingHoursText: initialWa.workingHoursText || 'Mon–Sat · 9:00 AM – 6:00 PM IST',
    admissionMessage: initialWa.admissionMessage || '',
    courseMessage: initialWa.courseMessage || '',
    franchiseMessage: initialWa.franchiseMessage || '',
    supportMessage: initialWa.supportMessage || '',
  });
  const [showPreview, setShowPreview] = useState(false);

  const [testiForm, setTestiForm] = useState({ studentName: '', courseTitle: '', districtName: 'Dhubri', quote: '' });
  const [selectedTpl, setSelectedTpl] = useState<DocumentTemplateItem>(
    ops.templates[0] || {
      id: 1,
      templateType: 'certificate',
      title: 'Digital Certificate Template',
      paperSize: 'A4',
      orientation: 'landscape',
      accentColor: '#1D4ED8',
      borderColor: '#0B1E3D',
      fontFamily: 'times',
      headerText: 'SUCCESS POINT EDUCATIONAL INSTITUTE',
      footerText: 'Verify online at Success Point Certificate Verification Desk.',
      signatoryTitle: 'Director, Success Point Educational Institute',
      showQr: true,
      showSeal: true,
      showSignature: true,
    }
  );

  async function publishSection(sectionKey: string, data: unknown, summary: string) {
    const res = await authFetch('/api/admin/cms', {
      method: 'PATCH',
      body: JSON.stringify({ sectionKey, data, summary }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Published ${sectionKey} (v${json.version?.versionNo ?? 'new'}).`);
      onRefresh();
    } else {
      setMsg(json.error || 'Unable to publish CMS update.');
    }
  }

  async function restoreVersion(versionId: number) {
    const res = await authFetch(`/api/admin/cms/restore/${versionId}`, { method: 'POST' });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) onRefresh();
  }

  async function uploadBrandingSlot(slot: string, label: string, file: File) {
    try {
      const dataUri = await readImageAsDataUri(file);
      const res = await authFetch(`/api/admin/branding/${encodeURIComponent(slot)}`, {
        method: 'PUT',
        body: JSON.stringify({ label, dataUri }),
      });
      const json = await res.json();
      if (res.ok) {
        clearDocumentBrandingCache();
        setMsg(`Updated branding asset "${label}".`);
        onRefresh();
      } else {
        setMsg(json.error || 'Upload rejected.');
      }
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Image upload failed.');
    }
  }

  async function saveTemplate(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch(`/api/admin/templates/${encodeURIComponent(selectedTpl.templateType)}`, {
      method: 'PUT',
      body: JSON.stringify(selectedTpl),
    });
    const json = await res.json();
    if (res.ok) {
      clearDocumentBrandingCache();
      setMsg(`Saved PDF template settings for ${selectedTpl.templateType}.`);
      onRefresh();
    } else {
      setMsg(json.error || 'Failed to update template.');
    }
  }

  async function addTestimonial(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/testimonials', {
      method: 'POST',
      body: JSON.stringify(testiForm),
    });
    if (res.ok) {
      setTestiForm({ studentName: '', courseTitle: '', districtName: 'Dhubri', quote: '' });
      setMsg('Student testimonial published.');
      onRefresh();
    }
  }

  async function deleteTestimonial(id: number) {
    const res = await authFetch(`/api/admin/testimonials/${id}`, { method: 'DELETE' });
    if (res.ok) onRefresh();
  }

  return (
    <div className="space-y-6">
      {/* Live Preview Drawer */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <Palette className="h-4 w-4 text-blue-700" />
              Visual Website CMS, Theme & SEO Editor
            </h2>
            <p className="text-xs text-slate-500">
              Edit homepage hero, about, vision/mission, director message, social links, legal pages, theme & SEO without touching code.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" />
            {showPreview ? 'Hide Draft Preview' : 'Preview Draft Before Publish'}
          </button>
        </div>

        {showPreview && (
          <div
            className="mt-4 rounded-xl border border-slate-300 p-5 text-white"
            style={{ backgroundColor: theme.primaryNavy || '#0B1E3D' }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              {cms.heroEyebrow}
            </p>
            <h3 className="mt-1 font-display text-xl font-bold">{cms.heroTitle}</h3>
            <p className="mt-1 text-xs text-slate-200">{cms.heroSubtitle}</p>
            <p className="mt-3 border-t border-white/15 pt-2 text-[11px] text-slate-300">
              SEO Preview: {seo.metaTitle} · {cms.footerTagline}
            </p>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2.5 text-xs">
            <label className="block font-semibold text-slate-700">Hero Eyebrow & Main Headline</label>
            <input
              type="text"
              value={cms.heroEyebrow || ''}
              onChange={(e) => setCms({ ...cms, heroEyebrow: e.target.value })}
              placeholder="Hero Eyebrow"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={cms.heroTitle || ''}
              onChange={(e) => setCms({ ...cms, heroTitle: e.target.value })}
              placeholder="Hero Title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
            />
            <textarea
              rows={2}
              value={cms.heroSubtitle || ''}
              onChange={(e) => setCms({ ...cms, heroSubtitle: e.target.value })}
              placeholder="Hero Subtitle"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <label className="block pt-1 font-semibold text-slate-700">About & Vision / Mission</label>
            <textarea
              rows={2}
              value={cms.aboutSummary || ''}
              onChange={(e) => setCms({ ...cms, aboutSummary: e.target.value })}
              placeholder="About Summary"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <textarea
                rows={2}
                value={cms.visionText || ''}
                onChange={(e) => setCms({ ...cms, visionText: e.target.value })}
                placeholder="Vision Statement"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <textarea
                rows={2}
                value={cms.missionText || ''}
                onChange={(e) => setCms({ ...cms, missionText: e.target.value })}
                placeholder="Mission Statement"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="block font-semibold text-slate-700">Director Message & Social Links</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={cms.directorName || ''}
                onChange={(e) => setCms({ ...cms, directorName: e.target.value })}
                placeholder="Director Name"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                type="text"
                value={cms.directorTitle || ''}
                onChange={(e) => setCms({ ...cms, directorTitle: e.target.value })}
                placeholder="Director Title"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <textarea
              rows={2}
              value={cms.directorMessage || ''}
              onChange={(e) => setCms({ ...cms, directorMessage: e.target.value })}
              placeholder="Director's Message"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={cms.admissionNote || ''}
              onChange={(e) => setCms({ ...cms, admissionNote: e.target.value })}
              placeholder="Admissions Banner / Instructions Note"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={cms.facebookUrl || ''}
                onChange={(e) => setCms({ ...cms, facebookUrl: e.target.value })}
                placeholder="Facebook URL"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                type="text"
                value={cms.youtubeUrl || ''}
                onChange={(e) => setCms({ ...cms, youtubeUrl: e.target.value })}
                placeholder="YouTube URL"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                type="text"
                value={cms.instagramUrl || ''}
                onChange={(e) => setCms({ ...cms, instagramUrl: e.target.value })}
                placeholder="Instagram URL"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <button
              type="button"
              onClick={() => void publishSection('cms_content', cms, 'Published homepage & institutional copy')}
              className="w-full rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800"
            >
              Publish Website Content (Creates Version Snapshot)
            </button>
          </div>
        </div>

        {/* Theme + SEO + Legal */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 lg:grid-cols-3 text-xs">
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="font-bold text-slate-900">Theme Colours & Fonts</p>
            <div className="flex items-center gap-2">
              <label className="w-24 text-slate-600">Primary Navy</label>
              <input
                type="color"
                value={theme.primaryNavy || '#0B1E3D'}
                onChange={(e) => setTheme({ ...theme, primaryNavy: e.target.value })}
              />
              <span className="font-mono">{theme.primaryNavy || '#0B1E3D'}</span>
            </div>
            <div className="flex items-center gap-2">
              <label className="w-24 text-slate-600">Royal Accent</label>
              <input
                type="color"
                value={theme.accentBlue || '#1D4ED8'}
                onChange={(e) => setTheme({ ...theme, accentBlue: e.target.value })}
              />
              <span className="font-mono">{theme.accentBlue || '#1D4ED8'}</span>
            </div>
            <button
              type="button"
              onClick={() => void publishSection('theme_config', theme, 'Updated theme palette')}
              className="mt-2 w-full rounded bg-slate-900 py-1.5 font-semibold text-white"
            >
              Save Theme
            </button>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="font-bold text-slate-900">SEO Metadata Manager</p>
            <input
              type="text"
              value={seo.metaTitle || ''}
              onChange={(e) => setSeo({ ...seo, metaTitle: e.target.value })}
              placeholder="HTML <title>"
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <input
              type="text"
              value={seo.metaDescription || ''}
              onChange={(e) => setSeo({ ...seo, metaDescription: e.target.value })}
              placeholder="Meta Description"
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <button
              type="button"
              onClick={() => void publishSection('seo_config', seo, 'Updated SEO metadata')}
              className="w-full rounded bg-slate-900 py-1.5 font-semibold text-white"
            >
              Save SEO Settings
            </button>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="font-bold text-slate-900">Legal Pages (Privacy & Terms)</p>
            <textarea
              rows={2}
              value={legal.privacyPolicy || ''}
              onChange={(e) => setLegal({ ...legal, privacyPolicy: e.target.value })}
              placeholder="Privacy Policy summary"
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <button
              type="button"
              onClick={() => void publishSection('legal_pages', legal, 'Updated privacy & legal text')}
              className="w-full rounded bg-slate-900 py-1.5 font-semibold text-white"
            >
              Save Legal Pages
            </button>
          </div>
        </div>
      </div>

      {/* WhatsApp Integration Settings + Testimonials */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <MessageCircle className="h-4 w-4 text-emerald-700" />
            WhatsApp Floating Button & Welcome Popup Manager
          </h2>
          <div className="mt-4 space-y-2.5">
            <label className="flex items-center gap-2 font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={wa.enabled}
                onChange={(e) => setWa({ ...wa, enabled: e.target.checked })}
              />
              Enable WhatsApp Floating Widget & Timed Welcome Popup
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={wa.phoneNumber}
                onChange={(e) => setWa({ ...wa, phoneNumber: e.target.value })}
                placeholder="WhatsApp Number (e.g. 919854023410)"
                className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
              <input
                type="number"
                min={2}
                max={60}
                value={wa.popupDelaySeconds}
                onChange={(e) => setWa({ ...wa, popupDelaySeconds: Number(e.target.value) })}
                placeholder="Popup Delay (sec)"
                className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <input
              type="text"
              value={wa.welcomeTitle}
              onChange={(e) => setWa({ ...wa, welcomeTitle: e.target.value })}
              placeholder="Popup Title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <textarea
              rows={2}
              value={wa.welcomeMessage}
              onChange={(e) => setWa({ ...wa, welcomeMessage: e.target.value })}
              placeholder="Welcome Greeting"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={wa.workingHoursText}
              onChange={(e) => setWa({ ...wa, workingHoursText: e.target.value })}
              placeholder="Working Hours Display"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <button
              type="button"
              onClick={() => void publishSection('whatsapp_config', wa, 'Updated WhatsApp widget settings')}
              className="w-full rounded-lg bg-[#128C7E] px-4 py-2 font-semibold text-white hover:bg-[#075E54]"
            >
              Save WhatsApp Settings
            </button>
          </div>
        </div>

        {/* Testimonials + CMS Version History */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs">
            <h2 className="font-display text-base font-bold text-slate-950">Student Testimonials Manager</h2>
            <form onSubmit={addTestimonial} className="mt-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="text"
                  placeholder="Student Name"
                  value={testiForm.studentName}
                  onChange={(e) => setTestiForm({ ...testiForm, studentName: e.target.value })}
                  className="rounded border border-slate-300 px-2.5 py-1.5"
                />
                <input
                  required
                  type="text"
                  placeholder="Course"
                  value={testiForm.courseTitle}
                  onChange={(e) => setTestiForm({ ...testiForm, courseTitle: e.target.value })}
                  className="rounded border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <textarea
                required
                rows={2}
                placeholder="Student review / feedback quote"
                value={testiForm.quote}
                onChange={(e) => setTestiForm({ ...testiForm, quote: e.target.value })}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
              <button type="submit" className="rounded bg-blue-700 px-3 py-1.5 font-semibold text-white">
                Add Testimonial
              </button>
            </form>
            <div className="mt-3 space-y-2 max-h-36 overflow-y-auto">
              {ops.testimonials.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                  <div>
                    <p className="font-bold text-slate-900">
                      {t.studentName} ({t.courseTitle})
                    </p>
                    <p className="text-slate-600 truncate max-w-xs">{t.quote}</p>
                  </div>
                  <button type="button" onClick={() => void deleteTestimonial(t.id)} className="text-red-700 p-1">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <History className="h-4 w-4 text-blue-700" />
              CMS Version History & 1-Click Restore
            </h2>
            <div className="mt-3 max-h-40 space-y-2 overflow-y-auto">
              {ops.cmsVersions.map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                  <div>
                    <p className="font-mono font-bold text-blue-700">
                      {v.sectionKey} · v{v.versionNo}
                    </p>
                    <p className="text-slate-600">{v.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void restoreVersion(v.id)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Logo & Branding Library + PDF Template Editor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <ImageIcon className="h-4 w-4 text-blue-700" />
            Institutional Logo & Branding Library ({ops.branding.length} Slots)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Upload PNG, JPG, WEBP, or sanitized SVG logos per usage (Header, Favicon, ID Card, Admit Card, Marksheet, Certificate, Seal, Signature, Banner).
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ops.branding.map((asset) => (
              <div key={asset.slot} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={asset.dataUri}
                    alt={asset.label}
                    className="h-10 w-10 shrink-0 rounded border border-slate-200 bg-slate-50 object-contain p-1"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">{asset.label}</p>
                    <p className="font-mono text-[10px] text-slate-500">{asset.slot}</p>
                  </div>
                </div>
                <label className="cursor-pointer shrink-0 inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800">
                  <Upload className="h-3 w-3" />
                  Replace
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadBrandingSlot(asset.slot, asset.label, f);
                    }}
                  />
                </label>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={saveTemplate} className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 text-xs lg:col-span-5">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <FileText className="h-4 w-4 text-blue-700" />
            A4 & CR80 Document Template Designer
          </h2>
          <select
            value={selectedTpl.templateType}
            onChange={(e) => {
              const found = ops.templates.find((t) => t.templateType === e.target.value);
              if (found) setSelectedTpl(found);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
          >
            {ops.templates.map((t) => (
              <option key={t.templateType} value={t.templateType}>
                {t.title} ({t.templateType})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedTpl.paperSize}
              onChange={(e) => setSelectedTpl({ ...selectedTpl, paperSize: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="CR80">CR80 Pocket ID</option>
            </select>
            <select
              value={selectedTpl.orientation}
              onChange={(e) => setSelectedTpl({ ...selectedTpl, orientation: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 rounded border border-slate-200 px-2.5 py-1.5">
              <span>Border:</span>
              <input
                type="color"
                value={selectedTpl.borderColor}
                onChange={(e) => setSelectedTpl({ ...selectedTpl, borderColor: e.target.value })}
              />
            </label>
            <label className="flex items-center gap-2 rounded border border-slate-200 px-2.5 py-1.5">
              <span>Accent:</span>
              <input
                type="color"
                value={selectedTpl.accentColor}
                onChange={(e) => setSelectedTpl({ ...selectedTpl, accentColor: e.target.value })}
              />
            </label>
          </div>
          <input
            type="text"
            value={selectedTpl.headerText}
            onChange={(e) => setSelectedTpl({ ...selectedTpl, headerText: e.target.value })}
            placeholder="Document Header Title"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            type="text"
            value={selectedTpl.signatoryTitle}
            onChange={(e) => setSelectedTpl({ ...selectedTpl, signatoryTitle: e.target.value })}
            placeholder="Signatory Title"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <textarea
            rows={2}
            value={selectedTpl.footerText}
            onChange={(e) => setSelectedTpl({ ...selectedTpl, footerText: e.target.value })}
            placeholder="Footer Legal Disclaimer"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={selectedTpl.showQr}
                onChange={(e) => setSelectedTpl({ ...selectedTpl, showQr: e.target.checked })}
              />
              Show QR
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={selectedTpl.showSeal}
                onChange={(e) => setSelectedTpl({ ...selectedTpl, showSeal: e.target.checked })}
              />
              Show Seal
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={selectedTpl.showSignature}
                onChange={(e) => setSelectedTpl({ ...selectedTpl, showSignature: e.target.checked })}
              />
              Show Signature
            </label>
          </div>
          <button type="submit" className="w-full rounded-lg bg-blue-700 py-2 font-semibold text-white">
            Save Document Template
          </button>
        </form>
      </div>
    </div>
  );
}

// ==================== 2. EXAMS, ADMIT CARDS, MARKSHEETS, MIGRATIONS & BULK CERTIFICATES ====================

export function AdminExamMarksheetCertPanel({
  data,
  ops,
  authFetch,
  onRefresh,
  setMsg,
}: {
  data: AdminConsoleSharedData;
  ops: SecurityAndOpsData;
  authFetch: AuthFetch;
  onRefresh: () => void;
  setMsg: (m: string) => void;
}) {
  const [examForm, setExamForm] = useState({
    courseId: data.courses[0]?.id ? String(data.courses[0].id) : '',
    examName: 'Mid-Term Skill Evaluation 2026',
    examDate: '2026-12-20',
    examTiming: '10:00 AM – 01:00 PM IST',
    examCenter: 'Dhubri Head Office — Exam Hall A',
  });

  const [bulkCsv, setBulkCsv] = useState('');
  const [bulkCertForm, setBulkCertForm] = useState({
    courseId: data.courses[0]?.id ? String(data.courses[0].id) : '',
    documentType: CERTIFICATE_DOCUMENT_TYPES[0] as string,
    grade: 'A+',
  });

  // Active marksheet editor
  const [editingExamId, setEditingExamId] = useState<number | null>(null);
  const [editSubjects, setEditSubjects] = useState<SubjectMarkItem[]>([]);
  const [editReason, setEditReason] = useState('Final evaluation marks entry');

  async function scheduleBulkExam(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/exams', {
      method: 'POST',
      body: JSON.stringify({
        courseId: Number(examForm.courseId),
        examName: examForm.examName,
        examDate: examForm.examDate,
        examTiming: examForm.examTiming,
        examCenter: examForm.examCenter,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Scheduled exam and generated ${json.count} admit cards.`);
      onRefresh();
    } else {
      setMsg(json.error || 'Failed to schedule exam.');
    }
  }

  async function toggleAdmit(id: number, admitApproved: boolean) {
    const res = await authFetch(`/api/admin/exams/${id}/approve-admit`, {
      method: 'PATCH',
      body: JSON.stringify({ admitApproved }),
    });
    if (res.ok) {
      setMsg(admitApproved ? 'Admit card approved for download.' : 'Admit card placed on hold.');
      onRefresh();
    }
  }

  async function saveMarks(id: number, approveAndPublish: boolean) {
    const res = await authFetch(`/api/admin/exams/${id}/marks`, {
      method: 'PATCH',
      body: JSON.stringify({ subjects: editSubjects, approveAndPublish, reason: editReason }),
    });
    const json = await res.json();
    if (res.ok) {
      setEditingExamId(null);
      setMsg(approveAndPublish ? 'Marksheet approved and published for student PDF download.' : 'Marks saved to draft.');
      onRefresh();
    } else {
      setMsg(json.error || 'Marks update failed.');
    }
  }

  async function handleBulkCsvImport(e: React.FormEvent) {
    e.preventDefault();
    const rows = bulkCsv
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [rollNumber, marksStr] = line.split(/[,\t]/).map((p) => p.trim());
        return { rollNumber, obtainedMarks: Number(marksStr) };
      })
      .filter((r) => r.rollNumber && Number.isFinite(r.obtainedMarks));

    if (rows.length === 0) {
      setMsg('Enter Roll Number, Obtained Marks pairs (one per line).');
      return;
    }
    const res = await authFetch('/api/admin/exams/bulk-marks', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) {
      setBulkCsv('');
      onRefresh();
    }
  }

  async function updateMigration(
    id: number,
    payload: { status?: string; feeCleared?: boolean; documentVerified?: boolean; legalMode?: string }
  ) {
    const res = await authFetch(`/api/admin/migrations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Migration ${json.migration.migrationNo} updated (${json.migration.status}).`);
      onRefresh();
    } else {
      setMsg(json.error || 'Failed to update migration.');
    }
  }

  async function issueBulkCertificates(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/certificates/bulk', {
      method: 'POST',
      body: JSON.stringify({
        courseId: Number(bulkCertForm.courseId),
        documentType: bulkCertForm.documentType,
        grade: bulkCertForm.grade,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Issued ${json.count} ${bulkCertForm.documentType} records.`);
      onRefresh();
    } else {
      setMsg(json.error || 'Bulk issuance failed.');
    }
  }

  async function reprintCertificate(id: number) {
    const res = await authFetch(`/api/admin/certificates/${id}/reprint`, { method: 'POST' });
    const json = await res.json();
    if (res.ok && json.certificate) {
      await downloadCertificateDocument(json.certificate);
      setMsg(`Recorded official reprint #${json.certificate.reprintCount}.`);
      onRefresh();
    }
  }

  async function correctCertificate(id: number, currName: string, currGrade: string) {
    const newName = window.prompt('Corrected Student Name:', currName);
    if (!newName) return;
    const newGrade = window.prompt('Corrected Grade:', currGrade) || currGrade;
    const res = await authFetch(`/api/admin/certificates/${id}/correct`, {
      method: 'POST',
      body: JSON.stringify({ studentName: newName, grade: newGrade, correctionNotes: 'Verified spelling/grade correction' }),
    });
    if (res.ok) {
      setMsg('Certificate record corrected and audited.');
      onRefresh();
    }
  }

  async function updateCertStatus(id: number, status: string) {
    const res = await authFetch(`/api/admin/certificates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) onRefresh();
  }

  const studentById = new Map(data.students.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      {/* Row 1: Exam Scheduler + Bulk CSV Marks Import */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={scheduleBulkExam} className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <h2 className="font-display text-base font-bold text-slate-950">
            Schedule Exam & Bulk Generate Admit Cards
          </h2>
          <select
            value={examForm.courseId}
            onChange={(e) => setExamForm({ ...examForm, courseId: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          >
            {data.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <input
            required
            type="text"
            value={examForm.examName}
            onChange={(e) => setExamForm({ ...examForm, examName: e.target.value })}
            placeholder="Examination Name"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              type="date"
              value={examForm.examDate}
              onChange={(e) => setExamForm({ ...examForm, examDate: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              required
              type="text"
              value={examForm.examTiming}
              onChange={(e) => setExamForm({ ...examForm, examTiming: e.target.value })}
              placeholder="Exam Timing"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <input
            required
            type="text"
            value={examForm.examCenter}
            onChange={(e) => setExamForm({ ...examForm, examCenter: e.target.value })}
            placeholder="Exam Centre"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <button type="submit" className="w-full rounded-lg bg-blue-700 py-2 font-semibold text-white">
            Schedule & Generate Admit Cards for All Course Students
          </button>
        </form>

        <form onSubmit={handleBulkCsvImport} className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <FileSpreadsheet className="h-4 w-4 text-blue-700" />
            Bulk CSV / Excel Marks Import (Approval-Gated)
          </h2>
          <p className="text-slate-600">
            Paste rows in <span className="font-mono font-semibold">ROLL_NUMBER, OBTAINED_MARKS</span> format. Imported scores remain in <span className="font-mono">review_pending</span> until approved.
          </p>
          <textarea
            rows={4}
            value={bulkCsv}
            onChange={(e) => setBulkCsv(e.target.value)}
            placeholder={'ROLL-2026-44102, 88\nROLL-2026-44105, 79'}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
          />
          <button type="submit" className="w-full rounded-lg bg-slate-900 py-2 font-semibold text-white">
            Import Marks Batch
          </button>
        </form>
      </div>

      {/* Row 2: Subject-wise Marks Evaluation, Admit Card Approval & Marksheet PDF */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-bold text-slate-950">
          Admit Cards & Subject-Wise Marksheet Evaluation Engine
        </h2>
        <div className="mt-4 space-y-3 text-xs">
          {data.exams.map((ex) => {
            const stu = studentById.get(ex.studentId);
            const isEditing = editingExamId === ex.id;
            return (
              <div key={ex.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono font-bold text-blue-700">
                      {ex.rollNumber} · Admit: {ex.admitCardCode || 'GEN'} · {stu?.fullName || `Student #${ex.studentId}`}
                    </p>
                    <p className="mt-0.5 font-bold text-slate-900">{ex.examName}</p>
                    <p className="text-slate-600">
                      {ex.examDate} · Score: {ex.obtainedMarks}/{ex.maxMarks} ({ex.percentage ?? 0}%, Grade {ex.grade}) · Status:{' '}
                      <strong className="uppercase">{ex.resultStatus}</strong> · Version v{ex.resultVersion || 1}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleAdmit(ex.id, ex.admitApproved === false)}
                      className={`rounded px-2.5 py-1 font-semibold ${
                        ex.admitApproved !== false
                          ? 'border border-amber-300 text-amber-800'
                          : 'bg-emerald-700 text-white'
                      }`}
                    >
                      {ex.admitApproved !== false ? 'Hold Admit' : 'Approve Admit'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadAdmitCard({
                          studentName: stu?.fullName || `Student #${ex.studentId}`,
                          enrollmentNo: stu?.enrollmentNo || 'SPI-ID',
                          fatherName: stu?.fatherName,
                          courseTitle: stu?.courseTitle,
                          academicSession: ex.academicSession,
                          examName: ex.examName,
                          examDate: ex.examDate,
                          examTiming: ex.examTiming,
                          examCenter: ex.examCenter || 'Dhubri Centre',
                          rollNumber: ex.rollNumber,
                          admitCardCode: ex.admitCardCode || ex.rollNumber,
                          subjects: ex.subjects,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold"
                    >
                      <Download className="h-3 w-3" />
                      Admit PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingExamId(isEditing ? null : ex.id);
                        setEditSubjects(
                          ex.subjects && ex.subjects.length > 0
                            ? ex.subjects
                            : [{ name: 'Core Paper', maxMarks: ex.maxMarks || 100, passingMarks: 40, obtainedMarks: ex.obtainedMarks }]
                        );
                      }}
                      className="rounded bg-slate-900 px-2.5 py-1 font-semibold text-white"
                    >
                      {isEditing ? 'Close Marks' : 'Enter / Edit Marks'}
                    </button>
                    {ex.resultApproved && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadMarksheetPdf({
                            marksheetNo: ex.marksheetNo || `SPI-MKS-${ex.rollNumber}`,
                            verificationHash: ex.marksheetVerificationHash || ex.rollNumber,
                            studentName: stu?.fullName || `Student #${ex.studentId}`,
                            fatherName: stu?.fatherName,
                            enrollmentNo: stu?.enrollmentNo || 'SPI-ID',
                            registrationNo: stu?.registrationNo,
                            courseTitle: stu?.courseTitle || ex.examName,
                            examName: ex.examName,
                            academicSession: ex.academicSession,
                            rollNumber: ex.rollNumber,
                            examDate: ex.examDate,
                            subjects: ex.subjects || [],
                            maxMarks: ex.maxMarks,
                            obtainedMarks: ex.obtainedMarks,
                            percentage: ex.percentage || 0,
                            grade: ex.grade,
                            resultStatus: ex.resultStatus,
                            resultVersion: ex.resultVersion,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 font-semibold text-white"
                      >
                        <Download className="h-3 w-3" />
                        Marksheet PDF
                      </button>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-4 space-y-2 rounded-lg border border-blue-200 bg-blue-50/40 p-3">
                    {editSubjects.map((sub, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={sub.name}
                          onChange={(e) => {
                            const next = [...editSubjects];
                            next[idx] = { ...sub, name: e.target.value };
                            setEditSubjects(next);
                          }}
                          className="col-span-6 rounded border border-slate-300 bg-white px-2 py-1"
                        />
                        <span className="col-span-2 text-slate-600">Max: {sub.maxMarks}</span>
                        <input
                          type="number"
                          min={0}
                          max={sub.maxMarks}
                          value={sub.obtainedMarks}
                          onChange={(e) => {
                            const next = [...editSubjects];
                            next[idx] = { ...sub, obtainedMarks: Number(e.target.value) };
                            setEditSubjects(next);
                          }}
                          className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                        />
                      </div>
                    ))}
                    <input
                      type="text"
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      placeholder="Evaluation / correction audit note"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void saveMarks(ex.id, false)}
                        className="rounded border border-slate-300 bg-white px-3 py-1.5 font-semibold"
                      >
                        Save Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveMarks(ex.id, true)}
                        className="rounded bg-emerald-700 px-3 py-1.5 font-semibold text-white"
                      >
                        Approve & Publish Marksheet
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Row 3: Migration Certificate Governance + 12-Type Bulk Certificate Engine */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <h2 className="font-display text-base font-bold text-slate-950">
            Migration Certificate Approval & Referral Desk
          </h2>
          <div className="mt-4 space-y-3">
            {ops.migrations.map((m) => (
              <div key={m.id} className="rounded-lg border border-slate-200 p-3.5">
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-blue-700">{m.migrationNo}</span>
                  <span className="font-semibold uppercase">{m.status}</span>
                </div>
                <p className="mt-1 font-bold text-slate-900">
                  {m.studentName} ({m.studentCode}) · {m.courseTitle}
                </p>
                <p className="text-slate-600">
                  Mode: {m.legalMode === 'awarding_body_referral' ? 'Awarding-Body Referral' : 'Direct Institutional Issue'}
                </p>
                <div className="mt-2 flex flex-wrap gap-3">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={m.feeCleared}
                      onChange={(e) => void updateMigration(m.id, { feeCleared: e.target.checked })}
                    />
                    Fee Cleared
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={m.documentVerified}
                      onChange={(e) => void updateMigration(m.id, { documentVerified: e.target.checked })}
                    />
                    Docs Verified
                  </label>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void updateMigration(m.id, { status: 'issued' })}
                    className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white"
                  >
                    Approve & Issue
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadMigrationPdf(m)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold"
                  >
                    <Download className="h-3 w-3" />
                    A4 PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateMigration(m.id, { status: 'rejected' })}
                    className="rounded border border-red-200 px-2.5 py-1 text-red-700"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <Award className="h-4 w-4 text-blue-700" />
            Bulk Digital Certificates (12 Types) & Reprint Log
          </h2>
          <form onSubmit={issueBulkCertificates} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <select
              value={bulkCertForm.courseId}
              onChange={(e) => setBulkCertForm({ ...bulkCertForm, courseId: e.target.value })}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
            >
              {data.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={bulkCertForm.documentType}
                onChange={(e) => setBulkCertForm({ ...bulkCertForm, documentType: e.target.value })}
                className="col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5"
              >
                {CERTIFICATE_DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={bulkCertForm.grade}
                onChange={(e) => setBulkCertForm({ ...bulkCertForm, grade: e.target.value })}
                placeholder="Grade"
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <button type="submit" className="w-full rounded bg-blue-700 py-1.5 font-semibold text-white">
              Bulk Generate Certificates for Enrolled Batch
            </button>
          </form>

          <div className="max-h-96 space-y-2.5 overflow-y-auto">
            {data.certificates.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-blue-700">{c.certificateNo}</span>
                  <span className="font-semibold uppercase">
                    {c.status} · Reprints: {c.reprintCount ?? 0}
                  </span>
                </div>
                <p className="mt-0.5 font-bold text-slate-900">
                  {c.studentName} · {c.documentType || 'Certificate'}
                </p>
                <p className="text-slate-600">{c.courseTitle} · Grade {c.grade}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void reprintCertificate(c.id)}
                    className="rounded bg-slate-900 px-2 py-1 font-semibold text-white"
                  >
                    Reprint PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => void correctCertificate(c.id, c.studentName, c.grade)}
                    className="rounded border border-slate-300 px-2 py-1 font-semibold"
                  >
                    Correct
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateCertStatus(c.id, c.status === 'issued' ? 'revoked' : 'issued')}
                    className="rounded border border-red-200 px-2 py-1 text-red-700"
                  >
                    {c.status === 'issued' ? 'Revoke' : 'Authorize'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================== 3. SECURITY POLICY, SESSIONS, ENCRYPTED BACKUPS & SOFT-DELETE VAULT ====================

export function AdminSecurityBackupVaultPanel({
  data,
  ops,
  authFetch,
  onRefresh,
  setMsg,
  user,
}: {
  data: AdminConsoleSharedData;
  ops: SecurityAndOpsData;
  authFetch: AuthFetch;
  onRefresh: () => void;
  setMsg: (m: string) => void;
  user: UserProfile | null;
}) {
  const rawPolicy = (ops.settingsMap.security_policy || {}) as Partial<SecurityPolicyData>;
  const [policy, setPolicy] = useState<SecurityPolicyData>({
    inactivityTimeoutMinutes: rawPolicy.inactivityTimeoutMinutes ?? 10,
    warningBeforeSeconds: rawPolicy.warningBeforeSeconds ?? 60,
    maxFailedLoginAttempts: rawPolicy.maxFailedLoginAttempts ?? 5,
    lockoutDurationMinutes: rawPolicy.lockoutDurationMinutes ?? 15,
    enforceAdmin2FA: rawPolicy.enforceAdmin2FA !== false,
    idFormatPattern: rawPolicy.idFormatPattern || 'SPI/{DIST}/{YEAR}/{SEQ5}',
    academicSession: rawPolicy.academicSession || '2026-27',
  });

  async function savePolicy(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/security/policy', {
      method: 'PATCH',
      body: JSON.stringify(policy),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg('Security & inactivity auto-logout policy updated.');
      onRefresh();
    } else {
      setMsg(json.error || 'Only Super Admin / Admin can update security policy.');
    }
  }

  async function terminateAllSessions(keepCurrent: boolean) {
    const res = await authFetch('/api/admin/security/terminate-all-sessions', {
      method: 'POST',
      body: JSON.stringify({ keepCurrent }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) onRefresh();
  }

  async function createBackup() {
    const res = await authFetch('/api/admin/backups/create', {
      method: 'POST',
      body: JSON.stringify({ backupType: 'manual' }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Encrypted AES-256-GCM snapshot ${json.backup.backupCode} created.`);
      onRefresh();
    } else {
      setMsg(json.error || 'Backup creation failed.');
    }
  }

  async function testBackup(id: number) {
    const res = await authFetch(`/api/admin/backups/${id}/test`, { method: 'POST' });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) onRefresh();
  }

  async function exportBackup(id: number, code: string) {
    const res = await authFetch(`/api/admin/backups/${id}/export`);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setMsg(j.error || 'Export restricted to Super Admin.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${code}.enc.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setMsg(`Downloaded encrypted backup ${code}.enc.json`);
  }

  async function softDeleteRecord(tableName: 'students' | 'applications', recordId: number) {
    const res = await authFetch('/api/admin/soft-delete', {
      method: 'POST',
      body: JSON.stringify({ tableName, recordId, reason: 'Archived via Admin Recovery Vault' }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) onRefresh();
  }

  async function restoreDeleted(archiveId: number) {
    const res = await authFetch(`/api/admin/restore-deleted/${archiveId}`, { method: 'POST' });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Security Policy */}
        <form onSubmit={savePolicy} className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <KeyRound className="h-4 w-4 text-blue-700" />
            Inactivity Auto-Logout, Lockout & Student ID Policy
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700">Auto-Logout Inactivity (min)</label>
              <input
                type="number"
                min={2}
                max={240}
                value={policy.inactivityTimeoutMinutes}
                onChange={(e) => setPolicy({ ...policy, inactivityTimeoutMinutes: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Expiry Warning Lead (sec)</label>
              <input
                type="number"
                min={15}
                max={180}
                value={policy.warningBeforeSeconds}
                onChange={(e) => setPolicy({ ...policy, warningBeforeSeconds: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Max Failed Logins</label>
              <input
                type="number"
                min={3}
                max={15}
                value={policy.maxFailedLoginAttempts}
                onChange={(e) => setPolicy({ ...policy, maxFailedLoginAttempts: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Lockout Duration (min)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={policy.lockoutDurationMinutes}
                onChange={(e) => setPolicy({ ...policy, lockoutDurationMinutes: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700">Student ID Pattern</label>
              <input
                type="text"
                value={policy.idFormatPattern}
                onChange={(e) => setPolicy({ ...policy, idFormatPattern: e.target.value })}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Academic Session</label>
              <input
                type="text"
                value={policy.academicSession}
                onChange={(e) => setPolicy({ ...policy, academicSession: e.target.value })}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 font-mono"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={policy.enforceAdmin2FA}
              onChange={(e) => setPolicy({ ...policy, enforceAdmin2FA: e.target.checked })}
            />
            Enforce 2FA Verification for Super Admin Sign-Ins
          </label>
          <button type="submit" className="w-full rounded-lg bg-blue-700 py-2 font-semibold text-white">
            Save Security Policy
          </button>
        </form>

        {/* Active Sessions & Kill Switch */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <Lock className="h-4 w-4 text-blue-700" />
              Active User Sessions ({ops.activeSessions.length})
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void terminateAllSessions(true)}
                className="rounded border border-red-300 bg-red-50 px-2.5 py-1 font-semibold text-red-800 hover:bg-red-100"
              >
                Terminate Other Sessions
              </button>
              <button
                type="button"
                onClick={() => void terminateAllSessions(false)}
                className="rounded bg-red-700 px-2.5 py-1 font-semibold text-white hover:bg-red-800"
              >
                Terminate All Sessions
              </button>
            </div>
          </div>
          <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">
            {ops.activeSessions.map((s) => (
              <div key={s.id} className="rounded border border-slate-200 p-2.5">
                <div className="flex justify-between font-mono font-bold text-slate-800">
                  <span>{s.role.toUpperCase()}</span>
                  <span>{s.ipAddress || 'Web'}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {s.sessionId.slice(0, 22)}... · Active: {new Date(s.lastActivityAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          <h3 className="mt-4 flex items-center gap-1.5 font-bold text-slate-900">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
            Recent Login Attempt Monitor ({ops.loginAttempts.length})
          </h3>
          <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
            {ops.loginAttempts.map((la) => (
              <div
                key={la.id}
                className={`flex justify-between rounded border px-2.5 py-1.5 ${
                  la.suspicious
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : la.success
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50/50 text-amber-900'
                }`}
              >
                <span className="truncate font-medium">
                  {la.email} ({la.reason})
                </span>
                <span className="font-mono shrink-0">{la.ipAddress}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Encrypted Backups & Soft-Delete Recovery Vault */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <Database className="h-4 w-4 text-blue-700" />
              Encrypted Backups (AES-256-GCM + SHA-256)
            </h2>
            <button
              type="button"
              onClick={() => void createBackup()}
              className="rounded-lg bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800"
            >
              Create Snapshot Now
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {ops.backups.map((b) => (
              <div key={b.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-blue-700">{b.backupCode}</span>
                  <span className="inline-flex items-center gap-1 font-semibold uppercase text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    {b.status}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-500 truncate">
                  SHA-256: {b.checksumSha256}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void testBackup(b.id)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Test Integrity
                  </button>
                  {user?.role === 'super_admin' && (
                    <button
                      type="button"
                      onClick={() => void exportBackup(b.id, b.backupCode)}
                      className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 font-semibold text-white"
                    >
                      <Download className="h-3 w-3" />
                      Download Encrypted Export
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <RotateCcw className="h-4 w-4 text-blue-700" />
            Soft-Delete & Recovery Vault (Non-Reusable Student IDs)
          </h2>
          <p className="mt-1 text-slate-600">
            Soft-deleting removes a student/application from active rosters without ever releasing or reusing its sequential ID.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.students.slice(0, 3).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => void softDeleteRecord('students', s.id)}
                className="rounded border border-red-200 px-2.5 py-1 text-[11px] text-red-700 hover:bg-red-50"
              >
                Archive {s.enrollmentNo}
              </button>
            ))}
          </div>

          <div className="mt-4 max-h-60 space-y-2 overflow-y-auto">
            {ops.deletedArchive.length === 0 ? (
              <p className="text-slate-500">No archived/soft-deleted records in vault.</p>
            ) : (
              ops.deletedArchive.map((rec) => (
                <div key={rec.id} className="flex items-center justify-between rounded border border-slate-200 p-2.5">
                  <div>
                    <p className="font-mono font-bold text-slate-900">
                      {rec.tableName}: {rec.recordLabel}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      By {rec.deletedByEmail} · {rec.restored ? 'RESTORED' : 'ARCHIVED'}
                    </p>
                  </div>
                  {!rec.restored && (
                    <button
                      type="button"
                      onClick={() => void restoreDeleted(rec.id)}
                      className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white"
                    >
                      Restore
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Detailed Audit Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
          <ShieldCheck className="h-4 w-4 text-blue-700" />
          Immutable Institutional Audit Logs (With Diff & IP Tracking)
        </h2>
        <div className="mt-3 max-h-72 overflow-y-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2">Action</th>
                <th className="py-2">Actor</th>
                <th className="py-2">Target</th>
                <th className="py-2">Diff / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 font-mono font-semibold text-blue-700">{log.action}</td>
                  <td className="py-2 text-slate-700">{log.actorEmail}</td>
                  <td className="py-2 font-mono text-slate-500">
                    {log.entityType}:{log.entityId}
                  </td>
                  <td className="py-2 text-slate-600">
                    {log.details}
                    {log.updatedValue ? ` [${log.previousValue || '—'} → ${log.updatedValue}]` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
