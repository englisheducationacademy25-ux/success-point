import React, { useState, useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  COURSE_CATEGORIES,
  NOTIFICATION_CATEGORIES,
  type BlogPostItem,
  type CourseItem,
  type DistrictItem,
  type FranchiseCentre,
  type GalleryItem,
  type LanguageCode,
  type NotificationItem,
  type PageView,
  type SiteSettingsData,
} from '../types.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { MapsLocator } from './MapsLocator.tsx';
import { CertificateVerifierBox, downloadProspectus } from './DocumentGenerators.tsx';
import { GalleryShowcase } from './GalleryShowcase.tsx';

import type {
  BrandingAssetItem,
  CmsContentData,
  LegalPagesData,
  SeoConfigData,
  TestimonialItem,
  ThemeConfigData,
  WhatsAppConfigData,
} from '../types.ts';

export interface PublicAppData {
  settings: SiteSettingsData;
  whatsapp?: WhatsAppConfigData;
  cmsContent?: CmsContentData;
  themeConfig?: ThemeConfigData;
  seoConfig?: SeoConfigData;
  legalPages?: LegalPagesData;
  testimonials?: TestimonialItem[];
  branding?: BrandingAssetItem[];
  districts: DistrictItem[];
  courses: CourseItem[];
  notifications: NotificationItem[];
  gallery: GalleryItem[];
  blogs: BlogPostItem[];
  centres: FranchiseCentre[];
}

interface PublicViewsProps {
  view: PageView;
  lang: LanguageCode;
  data: PublicAppData;
  onNavigate: (view: PageView) => void;
  preselectedCourseId: number | null;
  onSelectCourseForApply: (courseId: number) => void;
}

function ImageWithFallback({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-blue-900 p-6 text-center text-white ${className}`}
      >
        <GraduationCap className="h-8 w-8 text-blue-300" />
        <span className="mt-2 text-xs font-medium text-slate-200">{alt}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function readFileAsBase64(file: File, maxBytes = 1_800_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error('File exceeds 1.8 MB limit. Please upload a smaller image or PDF.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

const FAQS = [
  {
    q: 'Does Success Point Educational Institute issue statutory university degrees?',
    a: 'No. Success Point provides academic coaching, computer & vocational skill certificates, and transparent educational consultancy. Statutory degrees and board qualifications are awarded solely by recognized universities and boards.',
  },
  {
    q: 'How can I track my online admission application?',
    a: 'Immediately after submitting the online admission form, you receive a unique Application ID (e.g., SPEI-2026-1001). Enter that ID in the Application Tracker on the Home or Admissions page to view real-time verification status.',
  },
  {
    q: 'Can students outside Dhubri apply or join a district centre?',
    a: 'Yes. We operate a multi-district network covering Dhubri (Head Office), Kokrajhar, Bongaigaon, Goalpara, Barpeta, Kamrup, Guwahati, Nalbari, South Salmara-Mankachar, and wider Assam.',
  },
  {
    q: 'How do employers verify Success Point computer and skill certificates?',
    a: 'Every issued certificate includes a unique Certificate Number and a QR verification hash. Anyone can scan the QR code or enter the code in the Certificate Verification Desk.',
  },
];

export function PublicViews({
  view,
  lang,
  data,
  onNavigate,
  preselectedCourseId,
  onSelectCourseForApply,
}: PublicViewsProps) {
  const t = TRANSLATIONS[lang];
  const [courseSearch, setCourseSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeCourseModal, setActiveCourseModal] = useState<CourseItem | null>(null);
  const [noticeCategory, setNoticeCategory] = useState<string>('All');
  const [galleryCategory, setGalleryCategory] = useState<string>('All');
  const [locatorDistrict, setLocatorDistrict] = useState<string>('All');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [activeBlog, setActiveBlog] = useState<BlogPostItem | null>(null);

  // Quick Application Tracker state
  const [trackIdInput, setTrackIdInput] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackedApp, setTrackedApp] = useState<{
    applicationId: string;
    fullName: string;
    courseTitle: string;
    courseCategory: string;
    districtName: string;
    state: string;
    status: string;
    remarks: string;
  } | null>(null);

  // Newsletter state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');

  async function handleTrackApplication(e: React.FormEvent) {
    e.preventDefault();
    if (!trackIdInput.trim()) return;
    setTrackLoading(true);
    setTrackError('');
    setTrackedApp(null);
    try {
      const res = await fetch(`/api/applications/track/${encodeURIComponent(trackIdInput.trim())}`);
      const json = await res.json();
      if (!res.ok) setTrackError(json.error || 'Application not found.');
      else setTrackedApp(json.application);
    } catch {
      setTrackError('Unable to check application status right now.');
    } finally {
      setTrackLoading(false);
    }
  }

  async function handleNewsletterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail }),
      });
      const json = await res.json();
      setNewsletterMsg(json.message || json.error || 'Done');
      if (res.ok) setNewsletterEmail('');
    } catch {
      setNewsletterMsg('Unable to subscribe right now.');
    }
  }

  const filteredCourses = useMemo(() => {
    return data.courses.filter((c) => {
      const catMatch = selectedCategory === 'All' || c.category === selectedCategory;
      const q = courseSearch.trim().toLowerCase();
      const qMatch =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [data.courses, selectedCategory, courseSearch]);

  const filteredNotices = useMemo(() => {
    return data.notifications.filter(
      (n) => noticeCategory === 'All' || n.category === noticeCategory
    );
  }, [data.notifications, noticeCategory]);

  // ==================== COURSE DETAIL MODAL ====================
  const courseDetailModal = activeCourseModal && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-medium text-blue-700">
              {activeCourseModal.category} · {activeCourseModal.mode} · {activeCourseModal.duration}
            </p>
            <h3 className="mt-1 font-display text-2xl font-bold text-slate-900">
              {activeCourseModal.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setActiveCourseModal(null)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close course details"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-700">
          {activeCourseModal.description}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Eligibility</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {activeCourseModal.eligibility}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Duration</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {activeCourseModal.duration}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Program Fees</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-blue-700 tabular-nums">
              INR {activeCourseModal.feesInr.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900">
              Admission Requirements
            </h4>
            <p className="mt-1 text-sm text-slate-600">{activeCourseModal.admissionRequirements}</p>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold text-slate-900">Syllabus Modules</h4>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
              {activeCourseModal.syllabus.map((mod, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-blue-700">
                    0{idx + 1}.
                  </span>
                  <span>{mod}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold text-slate-900">
              Career & Academic Pathways
            </h4>
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {activeCourseModal.careerOpportunities.map((item, idx) => (
                <li key={idx} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
            <strong className="text-slate-800">Program Authority:</strong>{' '}
            {activeCourseModal.authorizedBy}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => setActiveCourseModal(null)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectCourseForApply(activeCourseModal.id);
              setActiveCourseModal(null);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Apply Now for This Course
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  // ==================== BLOG MODAL ====================
  const blogDetailModal = activeBlog && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs text-slate-500">
              {activeBlog.category} · {activeBlog.publishedAt} · {activeBlog.authorName}
            </p>
            <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
              {activeBlog.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setActiveBlog(null)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-700">{activeBlog.content}</p>
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => setActiveBlog(null)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Close Article
          </button>
        </div>
      </div>
    </div>
  );

  // ==================== HOME VIEW ====================
  if (view === 'home') {
    const featuredCourses = data.courses.filter((c) => c.featured).slice(0, 6);
    return (
      <div>
        {courseDetailModal}
        {blogDetailModal}

        {/* HERO SPLIT SECTION */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="text-xs font-semibold tracking-wide text-blue-700">
                  {lang === 'en' && data.cmsContent?.heroEyebrow ? data.cmsContent.heroEyebrow : t.heroKicker}
                </p>
                <h1
                  className="mt-3 font-display font-extrabold tracking-tight text-slate-950"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)', lineHeight: 1.12, textWrap: 'balance' }}
                >
                  {lang === 'en' && data.cmsContent?.heroTitle ? data.cmsContent.heroTitle : t.heroTitle}
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                  {lang === 'en' && data.cmsContent?.heroSubtitle ? data.cmsContent.heroSubtitle : t.heroSubtitle}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('admissions')}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
                  >
                    {t.applyNow}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('courses')}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
                  >
                    {t.exploreCourses}
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadProspectus()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm font-medium text-slate-700 hover:text-blue-700"
                  >
                    <Download className="h-4 w-4" />
                    Prospectus
                  </button>
                </div>

                {/* Inline Application Status Tracker */}
                <form
                  onSubmit={handleTrackApplication}
                  className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <label className="block text-xs font-semibold text-slate-700">
                    Application Status Tracker
                  </label>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={trackIdInput}
                      onChange={(e) => setTrackIdInput(e.target.value)}
                      placeholder={t.trackPlaceholder}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={trackLoading}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Search className="h-3.5 w-3.5" />
                      {trackLoading ? 'Checking...' : t.trackBtn}
                    </button>
                  </div>
                  {trackError && <p className="mt-2 text-xs text-red-700">{trackError}</p>}
                  {trackedApp && (
                    <div className="mt-3 rounded-lg border border-blue-200 bg-white p-3 text-xs text-slate-700">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-blue-700">
                          {trackedApp.applicationId}
                        </span>
                        <span className="font-semibold uppercase text-slate-900">
                          {trackedApp.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 font-medium text-slate-900">
                        {trackedApp.fullName} · {trackedApp.courseTitle} ({trackedApp.districtName})
                      </p>
                      <p className="mt-1 text-slate-600">{trackedApp.remarks}</p>
                    </div>
                  )}
                </form>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[340px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                  <ImageWithFallback
                    src={
                      data.branding?.find((b) => b.slot === 'website_banner')?.dataUri ||
                      '/src/assets/images/hero_campus_1795701927746.jpg'
                    }
                    alt="Success Point Educational Institute campus in Dhubri, Assam"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-6 text-white">
                    <p className="text-xs font-medium text-blue-200">
                      Head Office · GTB Road, Dhubri, Assam
                    </p>
                    <p className="mt-1 font-display text-lg font-bold">
                      {t.admissionOpenTitle}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Column Institutional KPI Strip below Hero */}
            <div className="mt-10 grid grid-cols-2 gap-4 border-t border-slate-200 pt-8 lg:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="font-mono text-2xl font-bold text-slate-950 tabular-nums">
                  {data.courses.length}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-600">
                  Authorized Academic & Skill Programs
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="font-mono text-2xl font-bold text-slate-950 tabular-nums">
                  {data.districts.length}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-600">
                  Assam Districts & Expansion Hubs
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="font-mono text-2xl font-bold text-slate-950 tabular-nums">
                  {data.centres.length}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-600">
                  Active Head Office & Franchise Centres
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums">QR</p>
                <p className="mt-1 text-xs font-medium text-slate-600">
                  Online Verifiable Skill Certificates
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* WELCOME & WHY CHOOSE US (Editorial Numbered Layout) */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold text-blue-700">Welcome to Success Point</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950">
                {t.whyChooseTitle}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Founded in Dhubri, Assam, Success Point Educational Institute bridges school academics,
                practical computing, competitive test readiness, and transparent higher-education counselling
                under one structured multi-district roof.
              </p>
              <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold text-slate-900">
                  Institutional Transparency & Legal Integrity
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {data.settings.complianceNotice}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
                >
                  Read Our Philosophy & Partnerships
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {[
                {
                  num: '01.',
                  title: 'School, College & University Support',
                  desc: 'Dedicated academic coaching from Class VIII–X and HS (Arts, Science, Commerce) through FYUGP college semesters.',
                },
                {
                  num: '02.',
                  title: 'Job-Ready Computer & Skill Labs',
                  desc: 'Hands-on DCA, PGDCA, Tally Prime GST, Python, Full-Stack Web, and Hardware servicing labs.',
                },
                {
                  num: '03.',
                  title: 'Competitive Exam Readiness',
                  desc: 'Focused OMR and CBT test practice for ADRE Grade III & IV, Assam Police, SSC, and Banking.',
                },
                {
                  num: '04.',
                  title: 'Unified Student & District Portal',
                  desc: 'Digital ID cards, online fee receipts, admit cards, attendance tracking, and QR-verified certificates.',
                },
              ].map((item) => (
                <div
                  key={item.num}
                  className="rounded-xl border border-slate-200 bg-white p-6"
                >
                  <span className="font-mono text-sm font-bold text-blue-700">{item.num}</span>
                  <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FEATURED COURSES */}
        <section className="border-y border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-blue-700">11 Academic & Skill Categories</p>
                <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
                  {t.featuredCoursesTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
              >
                View All {data.courses.length} Programs
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {featuredCourses.map((course) => (
                <div
                  key={course.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-6 transition-colors hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-medium text-blue-700">{course.category}</span>
                      <span>{course.mode}</span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold text-slate-950">
                      {course.title}
                    </h3>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">
                      {course.description}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-slate-200 pt-4">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>{course.duration}</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        INR {course.feesInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveCourseModal(course)}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Syllabus & Details
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectCourseForApply(course.id)}
                        className="flex-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        Apply Now
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* NOTICES + GALLERY SPLIT */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-blue-700">Live Institutional Updates</p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-slate-950">
                    {t.latestNoticesTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('notifications')}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  All Notices
                </button>
              </div>
              <div className="mt-5 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {data.notifications.slice(0, 5).map((notice) => (
                  <div key={notice.id} className="p-4">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-blue-700">{notice.category}</span>
                      <span>·</span>
                      <span className="font-mono">{notice.publishedAt}</span>
                      {notice.isPinned && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-slate-800">Pinned</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-sm font-bold text-slate-900">
                      {notice.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{notice.summary}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-blue-700">Campus & Activities</p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-slate-950">
                    Photo Gallery & Events
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('gallery')}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Full Gallery
                </button>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {data.gallery.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate('gallery')}
                    className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-colors hover:border-blue-300"
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                      <ImageWithFallback
                        src={item.mediaUrl}
                        alt={item.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="p-3.5">
                      <p className="text-xs text-slate-500">
                        {item.category} · {item.eventDate}
                      </p>
                      <h3 className="mt-1 font-display text-sm font-bold text-slate-900 group-hover:text-blue-700">
                        {item.title}
                      </h3>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* MULTI-DISTRICT EXPANSION & FRANCHISE CTA */}
        <section className="bg-slate-950 py-16 text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="text-xs font-semibold text-blue-300">
                  Centralized Head Office in Dhubri · Assam & Pan-India Expansion
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">
                  {t.franchiseTitle}
                </h2>
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300">
                  Establish an authorized Success Point academic coaching and computer skill centre in your
                  district. Our central portal manages district admissions, student records, fee ledgers, and
                  HQ-authorized QR certificates across Assam.
                </p>
                <div className="mt-6 flex flex-wrap gap-2 text-xs text-slate-200">
                  {data.districts.slice(0, 9).map((d) => (
                    <span
                      key={d.id}
                      className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5"
                    >
                      {d.name}
                      {d.isHeadOffice ? ' (HQ)' : ''}
                    </span>
                  ))}
                </div>
                <div className="mt-7 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('franchise')}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Become a Franchise Partner
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('verify')}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-900"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Verify Certificate QR
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 lg:col-span-5">
                <h3 className="font-display text-lg font-bold">
                  Student & Alumni Stories
                </h3>
                <div className="mt-4 space-y-4">
                  {(data.testimonials && data.testimonials.length > 0
                    ? data.testimonials.slice(0, 3)
                    : [
                        {
                          id: 1,
                          studentName: 'Raktim Roy',
                          courseTitle: 'DCA & ADRE Batch',
                          districtName: 'Dhubri',
                          quote:
                            'Weekly OMR mocks and hands-on lab mentoring at Dhubri HQ helped me score 89% in practicals and clear my Grade III written stage.',
                        },
                      ]
                  ).map((tm) => (
                    <div key={tm.id} className="border-b border-slate-800 pb-4 last:border-0 last:pb-0">
                      <p className="text-sm leading-relaxed text-slate-200">"{tm.quote}"</p>
                      <p className="mt-2 text-xs text-slate-400">
                        {tm.studentName} · {tm.courseTitle} · {tm.districtName}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* BLOG & FAQ & NEWSLETTER */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            {/* Blogs */}
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold text-blue-700">Educational News & Guidance</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-950">
                Career Updates & Academic Articles
              </h2>
              <div className="mt-5 space-y-4">
                {data.blogs.map((blog) => (
                  <div
                    key={blog.id}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <p className="text-xs text-slate-500">
                      {blog.category} · {blog.publishedAt}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900">
                      {blog.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600">{blog.excerpt}</p>
                    <button
                      type="button"
                      onClick={() => setActiveBlog(blog)}
                      className="mt-3 text-xs font-semibold text-blue-700 hover:underline"
                    >
                      Read Full Article
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* FAQ + Newsletter */}
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold text-blue-700">Help Centre</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-950">
                Frequently Asked Questions
              </h2>
              <div className="mt-5 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {FAQS.map((item, idx) => (
                  <div key={idx} className="p-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(openFaqIdx === idx ? null : idx)}
                      className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-slate-900"
                    >
                      <span>{item.q}</span>
                      {openFaqIdx === idx ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                    </button>
                    {openFaqIdx === idx && (
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{item.a}</p>
                    )}
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleNewsletterSubmit}
                className="mt-6 rounded-xl border border-slate-200 bg-slate-100 p-5"
              >
                <h3 className="font-display text-base font-bold text-slate-900">
                  Subscribe to Admission & Job Notifications
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Receive verified exam calendars, scholarship dates, and regional job bulletins.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Subscribe
                  </button>
                </div>
                {newsletterMsg && (
                  <p className="mt-2 text-xs font-medium text-blue-800">{newsletterMsg}</p>
                )}
              </form>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ==================== ABOUT US VIEW ====================
  if (view === 'about') {
    return (
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold text-blue-700">About Success Point · Dhubri, Assam</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Building Accessible Academic & Skill Pathways Across Assam
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            {data.cmsContent?.aboutSummary ||
              'Headquartered in Dhubri, Assam, Success Point Educational Institute serves school students, college and university learners, teachers, job aspirants, and district educational partners through structured instruction, practical computer training, and transparent academic consultancy.'}
          </p>
        </div>

        {/* Director's Message */}
        <div className="mt-10 grid grid-cols-1 items-center gap-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12">
          <div className="overflow-hidden rounded-xl border border-slate-200 lg:col-span-4">
            <ImageWithFallback
              src="/src/assets/images/director_portrait_1795701928718.jpg"
              alt="Dr. Anirban Choudhury, Academic Director"
              className="aspect-square w-full object-cover"
            />
          </div>
          <div className="lg:col-span-8">
            <p className="text-xs font-semibold text-blue-700">Director's Message</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-950">
              Discipline, Practical Skills, and Honest Guidance
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">
              "{data.cmsContent?.directorMessage ||
                'Every student in Lower Assam and across the state deserves clear mentorship without false promises. Whether a learner joins us for Class X Mathematics, Higher Secondary Science, DCA & Tally Prime, ADRE competitive coaching, or Distance Education academic counselling, our faculty commits to measurable progress and ethical standards.'}"
            </p>
            <p className="mt-4 text-sm font-bold text-slate-900">
              {data.cmsContent?.directorName || 'Dr. Anirban Choudhury'}
            </p>
            <p className="text-xs text-slate-500">
              {data.cmsContent?.directorTitle || 'Founder & Academic Director · Success Point Educational Institute, Dhubri'}
            </p>
          </div>
        </div>

        {/* Vision, Mission, Philosophy, Infrastructure */}
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-950">Our Vision & Mission</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {data.cmsContent?.visionText ||
                'To establish reliable, technology-enabled academic coaching and skill centres in every district of Assam.'}{' '}
              {data.cmsContent?.missionText || ''}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-950">Our Educational Philosophy</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              We combine bilingual conceptual clarity (English, Assamese, Hindi), continuous weekly
              testing, hands-on computer laboratory hours, and individualized academic mentorship.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-950">Campus Infrastructure</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Dhubri Head Office houses smart classrooms, a 30-workstation computer lab, high-speed
              internet, an OMR/CBT practice lab, reference library, and student counselling cabins.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-950">
              Verified Partnerships & Regulatory Clarity
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {data.settings.complianceNotice} We strictly guide learners only toward statutory,
              UGC/board-recognized universities when facilitating distance or higher education admissions.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // ==================== COURSES VIEW ====================
  if (view === 'courses') {
    return (
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {courseDetailModal}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold text-blue-700">Course Catalog</p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
              Explore All 11 Academic & Skill Categories
            </h1>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
              placeholder="Search courses, DCA, ADRE, HS..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-2">
          {COURSE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedCategory === cat
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => (
            <div
              key={course.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-blue-700">{course.category}</span>
                  <span>{course.mode}</span>
                </div>
                <h2 className="mt-2 font-display text-lg font-bold text-slate-950">
                  {course.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{course.description}</p>
                <div className="mt-4 space-y-1 text-xs text-slate-600">
                  <p>
                    <strong className="text-slate-800">Eligibility:</strong> {course.eligibility}
                  </p>
                  <p>
                    <strong className="text-slate-800">Duration:</strong> {course.duration}
                  </p>
                  <p>
                    <strong className="text-slate-800">Authority:</strong> {course.authorizedBy}
                  </p>
                </div>
              </div>
              <div className="mt-5 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Program Fee</span>
                  <span className="font-mono text-base font-bold text-slate-950 tabular-nums">
                    INR {course.feesInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveCourseModal(course)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    View Syllabus
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectCourseForApply(course.id)}
                    className="flex-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Apply Now
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // ==================== ADMISSIONS VIEW ====================
  if (view === 'admissions') {
    return (
      <AdmissionPage
        data={data}
        preselectedCourseId={preselectedCourseId}
        onNavigate={onNavigate}
      />
    );
  }

  // ==================== NOTIFICATIONS VIEW ====================
  if (view === 'notifications') {
    return (
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-xs font-semibold text-blue-700">Digital Notice Board</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
          Notifications, Exam Schedules, Scholarships & Job Alerts
        </h1>

        <div className="mt-6 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-2">
          {NOTIFICATION_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setNoticeCategory(cat)}
              className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                noticeCategory === cat
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="mt-8 space-y-4">
          {filteredNotices.map((n) => (
            <article key={n.id} className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-blue-700">{n.category}</span>
                <span>·</span>
                <span className="font-mono">{n.publishedAt}</span>
                <span>·</span>
                <span>{n.publishedBy}</span>
              </div>
              <h2 className="mt-2 font-display text-xl font-bold text-slate-950">{n.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{n.content}</p>
            </article>
          ))}
        </div>
      </section>
    );
  }

  // ==================== GALLERY VIEW ====================
  if (view === 'gallery') {
    return (
      <GalleryShowcase
        items={data.gallery}
        selectedCategory={galleryCategory}
        onSelectCategory={setGalleryCategory}
      />
    );
  }

  // ==================== FRANCHISE & LOCATOR VIEW ====================
  if (view === 'franchise') {
    return (
      <FranchisePublicPage
        data={data}
        selectedDistrict={locatorDistrict}
        onSelectDistrict={setLocatorDistrict}
      />
    );
  }

  // ==================== CERTIFICATE VERIFY VIEW ====================
  if (view === 'verify') {
    return (
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <CertificateVerifierBox />
      </section>
    );
  }

  // ==================== CONTACT US & LEGAL VIEW ====================
  return <ContactPublicPage data={data} />;
}

// ==================== DEDICATED ADMISSION FORM & TRACKER SUBCOMPONENT ====================
function AdmissionPage({
  data,
  preselectedCourseId,
  onNavigate,
}: {
  data: PublicAppData;
  preselectedCourseId: number | null;
  onNavigate: (view: PageView) => void;
}) {
  const [form, setForm] = useState({
    fullName: '',
    fatherName: '',
    motherName: '',
    dob: '',
    gender: 'Male',
    mobile: '',
    email: '',
    address: '',
    state: 'Assam',
    districtName: 'Dhubri',
    pinCode: '783301',
    qualification: 'HSLC Passed',
    courseId: preselectedCourseId || data.courses[0]?.id || 1,
    franchiseId: '',
    photoData: '',
    documentName: '',
    documentData: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedApp, setSubmittedApp] = useState<{
    applicationId: string;
    fullName: string;
    courseTitle: string;
    districtName: string;
    status: string;
    remarks: string;
  } | null>(null);

  const [trackCode, setTrackCode] = useState('');
  const [trackResult, setTrackResult] = useState<{
    applicationId: string;
    fullName: string;
    courseTitle: string;
    districtName: string;
    status: string;
    remarks: string;
  } | null>(null);
  const [trackErr, setTrackErr] = useState('');

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>, field: 'photo' | 'doc') {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const b64 = await readFileAsBase64(file);
      if (field === 'photo') {
        setForm((prev) => ({ ...prev, photoData: b64 }));
      } else {
        setForm((prev) => ({ ...prev, documentName: file.name, documentData: b64 }));
      }
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'File upload error');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          courseId: Number(form.courseId),
          franchiseId: form.franchiseId ? Number(form.franchiseId) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Unable to submit application.');
      } else {
        setSubmittedApp(json.application);
        setTrackCode(json.application.applicationId);
      }
    } catch {
      setError('Network error while submitting application.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    setTrackErr('');
    setTrackResult(null);
    const res = await fetch(`/api/applications/track/${encodeURIComponent(trackCode.trim())}`);
    const json = await res.json();
    if (!res.ok) setTrackErr(json.error || 'Application ID not found.');
    else setTrackResult(json.application);
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <p className="text-xs font-semibold text-blue-700">Online Admission System · 2026–27</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
            Student Admission Application Form
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Submit your admission details below to generate a unique Application ID and queue your
            file for Dhubri Head Office or district centre verification.
          </p>

          {submittedApp ? (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/50 p-6">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5" />
                <span>Admission Application Submitted Successfully</span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-emerald-200 bg-white p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Unique Application ID</p>
                  <p className="font-mono text-lg font-bold text-blue-700">
                    {submittedApp.applicationId}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Current Status</p>
                  <p className="text-sm font-bold uppercase text-slate-900">{submittedApp.status}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Applicant</p>
                  <p className="text-sm font-semibold text-slate-900">{submittedApp.fullName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Selected Program & District</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {submittedApp.courseTitle} ({submittedApp.districtName})
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-700">{submittedApp.remarks}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setSubmittedApp(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Submit Another Application
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('portal')}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Open Student Portal
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="mt-6 space-y-5 rounded-xl border border-slate-200 bg-white p-6"
            >
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Student Full Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Father's Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.fatherName}
                    onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Mother's Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.motherName}
                    onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Date of Birth *
                    </label>
                    <input
                      required
                      type="date"
                      value={form.dob}
                      onChange={(e) => setForm({ ...form, dob: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Gender *</label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                    >
                      <option>Male</option>
                      <option>Female</option>
                      <option>Other</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    10-Digit Mobile Number *
                  </label>
                  <input
                    required
                    type="tel"
                    placeholder="9864011220"
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Email Address *
                  </label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Full Address *</label>
                <input
                  required
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">State *</label>
                  <input
                    required
                    type="text"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">District *</label>
                  <select
                    value={form.districtName}
                    onChange={(e) => setForm({ ...form, districtName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  >
                    {data.districts.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">PIN Code *</label>
                  <input
                    required
                    type="text"
                    maxLength={6}
                    value={form.pinCode}
                    onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Highest Qualification *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.qualification}
                    onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Preferred Study Centre
                  </label>
                  <select
                    value={form.franchiseId}
                    onChange={(e) => setForm({ ...form, franchiseId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  >
                    <option value="">Dhubri Head Office / Direct</option>
                    {data.centres.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.organizationName} ({c.districtName})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Selected Course / Program *
                </label>
                <select
                  value={form.courseId}
                  onChange={(e) => setForm({ ...form, courseId: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                >
                  {data.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.category} — {c.title} (INR {c.feesInr.toLocaleString('en-IN')})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Upload className="h-4 w-4 text-blue-700" />
                    Photograph Upload (JPG/PNG, max 1.8MB)
                  </label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleFileUpload(e, 'photo')}
                    className="mt-2 block w-full text-xs text-slate-600"
                  />
                  {form.photoData && (
                    <p className="mt-1 text-xs font-medium text-emerald-700">Photo attached</p>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <FileText className="h-4 w-4 text-blue-700" />
                    Qualification Document (PDF/JPG/PNG)
                  </label>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg"
                    onChange={(e) => handleFileUpload(e, 'doc')}
                    className="mt-2 block w-full text-xs text-slate-600"
                  />
                  {form.documentName && (
                    <p className="mt-1 text-xs font-medium text-emerald-700">
                      Attached: {form.documentName}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {submitting ? 'Submitting Application...' : 'Submit Admission Application'}
              </button>
            </form>
          )}
        </div>

        {/* Side Application Tracker & Verification */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold text-slate-950">
              Track Application Status
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Sample IDs: SPEI-2026-1001, SPEI-2026-1002, SPEI-2026-1003
            </p>
            <form onSubmit={handleTrack} className="mt-4 space-y-3">
              <input
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="SPEI-2026-XXXX"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Check Status
              </button>
            </form>
            {trackErr && <p className="mt-3 text-xs text-red-700">{trackErr}</p>}
            {trackResult && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                <p className="font-mono font-bold text-blue-700">{trackResult.applicationId}</p>
                <p className="mt-1 font-bold text-slate-900">{trackResult.fullName}</p>
                <p className="text-slate-600">{trackResult.courseTitle}</p>
                <p className="mt-2 font-semibold uppercase text-slate-900">
                  Status: {trackResult.status.replace('_', ' ')}
                </p>
                <p className="mt-1 text-slate-600">{trackResult.remarks}</p>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
            <h3 className="font-display text-base font-bold text-slate-950">Need Help?</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Contact the Dhubri Admissions Desk on {data.settings.phone} or download the official
              2026–27 Prospectus for fee structures.
            </p>
            <button
              type="button"
              onClick={() => void downloadProspectus()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Download Prospectus
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

// ==================== FRANCHISE PUBLIC & LOCATOR SUBCOMPONENT ====================
function FranchisePublicPage({
  data,
  selectedDistrict,
  onSelectDistrict,
}: {
  data: PublicAppData;
  selectedDistrict: string;
  onSelectDistrict: (d: string) => void;
}) {
  const [form, setForm] = useState({
    applicantName: '',
    organizationName: '',
    mobile: '',
    email: '',
    address: '',
    districtName: 'Barpeta',
    state: 'Assam',
    proposedLocation: '',
    infrastructureDetails: '',
    experienceYears: 2,
    documentName: '',
    documentData: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdCode, setCreatedCode] = useState('');

  async function handleDocUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const b64 = await readFileAsBase64(f);
      setForm((p) => ({ ...p, documentName: f.name, documentData: b64 }));
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload error');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/franchises/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || 'Submission failed.');
      else setCreatedCode(json.franchise.centerCode);
    } catch {
      setError('Unable to submit franchise application.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold text-blue-700">
          Multi-District Educational Network · Assam & Pan-India
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
          Authorized Franchise Partner Program & Centre Locator
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Partner with Success Point Educational Institute (Dhubri HQ) to launch an authorized academic
          coaching and computer skill centre in your district. All franchise activations are reviewed
          and approved by Head Office Administrators.
        </p>
      </div>

      {/* Interactive Google Maps Franchise Locator */}
      <div className="mt-8">
        <h2 className="mb-4 font-display text-xl font-bold text-slate-950">
          District Centre Locator (Dhubri HQ & Assam Network)
        </h2>
        <MapsLocator
          centres={data.centres}
          mode="locator"
          selectedDistrict={selectedDistrict}
          onSelectDistrict={onSelectDistrict}
        />
      </div>

      {/* Benefits, Eligibility, Requirements */}
      <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-base font-bold text-slate-950">Franchise Benefits</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>· Standardized academic & computer syllabi</li>
            <li>· Centralized student portal, admit cards & QR certificates</li>
            <li>· Transparent 20%+ centre fee commission tracking</li>
            <li>· District coordinator & marketing guidance</li>
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-base font-bold text-slate-950">Partner Eligibility</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>· Registered trust, society, proprietorship, or educator</li>
            <li>· Minimum 2 years academic or training experience preferred</li>
            <li>· Commitment to ethical academic & non-misleading claims</li>
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-base font-bold text-slate-950">
            Infrastructure Requirements
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>· 1,000+ sq. ft. accessible commercial/academic premises</li>
            <li>· Minimum 2 classrooms + 10–15 networked PCs</li>
            <li>· Broadband internet, power backup & reception desk</li>
          </ul>
        </div>
      </div>

      {/* Franchise Registration Form */}
      <div className="mt-12 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <h2 className="font-display text-2xl font-bold text-slate-950">
          Franchise Partnership Application
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Submitted centres remain in Pending Review until inspected and approved by Dhubri Head Office.
        </p>

        {createdCode ? (
          <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
            <p className="font-bold">Franchise Application Received</p>
            <p className="mt-1">
              Reference Code: <span className="font-mono font-bold">{createdCode}</span> · Status:
              Pending Head Office Approval.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Applicant Name *</label>
                <input
                  required
                  type="text"
                  value={form.applicantName}
                  onChange={(e) => setForm({ ...form, applicantName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Organization / Proposed Centre Name *
                </label>
                <input
                  required
                  type="text"
                  value={form.organizationName}
                  onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Mobile Number *</label>
                <input
                  required
                  type="tel"
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Email *</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">District *</label>
                <select
                  value={form.districtName}
                  onChange={(e) => setForm({ ...form, districtName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                >
                  {data.districts.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">State *</label>
                <input
                  required
                  type="text"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Proposed Centre Location / Town *
                </label>
                <input
                  required
                  type="text"
                  value={form.proposedLocation}
                  onChange={(e) => setForm({ ...form, proposedLocation: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Years of Experience *
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={form.experienceYears}
                  onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Address *</label>
              <input
                required
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Infrastructure Details (Sq. Ft., Classrooms, Computers) *
              </label>
              <textarea
                required
                rows={3}
                value={form.infrastructureDetails}
                onChange={(e) => setForm({ ...form, infrastructureDetails: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Supporting Document Upload (Registration / Premise Proof — PDF/JPG/PNG)
              </label>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                onChange={handleDocUpload}
                className="mt-1 block text-xs text-slate-600"
              />
              {form.documentName && (
                <p className="mt-1 text-xs text-emerald-700">Attached: {form.documentName}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? 'Submitting Application...' : 'Submit Franchise Application'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

// ==================== CONTACT US & LEGAL SUBCOMPONENT ====================
function ContactPublicPage({ data }: { data: PublicAppData }) {
  const [form, setForm] = useState({
    name: '',
    mobile: '',
    email: '',
    districtName: 'Dhubri',
    subject: '',
    message: '',
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [legalTab, setLegalTab] = useState<'none' | 'privacy' | 'terms'>('none');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg('');
    setErrMsg('');
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) setErrMsg(json.error || 'Failed to send enquiry.');
      else {
        setStatusMsg(json.message);
        setForm({ name: '', mobile: '', email: '', districtName: 'Dhubri', subject: '', message: '' });
      }
    } catch {
      setErrMsg('Unable to submit message.');
    }
  }

  const waNumber = data.settings.whatsapp || '919435011223';

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold text-blue-700">Contact Head Office</p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
              Success Point Educational Institute
            </h1>
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <p className="font-semibold text-slate-900">Head Office Address</p>
                <p className="text-slate-600">{data.settings.headOfficeAddress}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <p className="font-semibold text-slate-900">Telephone</p>
                <p className="font-mono text-slate-600">{data.settings.phone}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <p className="font-semibold text-slate-900">Official Email</p>
                <p className="text-slate-600">{data.settings.email}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <p className="font-semibold text-slate-900">Office Working Hours</p>
                <p className="text-slate-600">{data.settings.workingHours}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
                'Hello Success Point Educational Institute, I would like admission & course information.'
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp Admissions Desk
            </a>
            <button
              type="button"
              onClick={() => void downloadProspectus()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Download Prospectus
            </button>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-xl font-bold text-slate-950">Send an Enquiry</h2>
            {errMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
                {errMsg}
              </div>
            )}
            {statusMsg && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
                {statusMsg}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input
                required
                type="text"
                placeholder="Your Full Name *"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
              <input
                required
                type="tel"
                placeholder="10-Digit Mobile *"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                className="rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
              <input
                type="email"
                placeholder="Email Address"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
              <select
                value={form.districtName}
                onChange={(e) => setForm({ ...form, districtName: e.target.value })}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {data.districts.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              type="text"
              placeholder="Subject *"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
            <textarea
              required
              rows={4}
              placeholder="Your message or course question *"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Send className="h-4 w-4" />
              Send Message
            </button>
          </form>
        </div>
      </div>

      {/* Google Maps Campus Map */}
      <div className="mt-10">
        <h2 className="mb-4 font-display text-xl font-bold text-slate-950">
          Dhubri Head Office Location Map
        </h2>
        <MapsLocator centres={data.centres} mode="dhubri-campus" />
      </div>

      {/* Privacy Policy & Terms */}
      <div className="mt-10 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setLegalTab(legalTab === 'privacy' ? 'none' : 'privacy')}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Privacy & Student Data Protection Policy
          </button>
          <span className="text-slate-300">·</span>
          <button
            type="button"
            onClick={() => setLegalTab(legalTab === 'terms' ? 'none' : 'terms')}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Terms & Conditions / Academic Disclaimer
          </button>
        </div>
        {legalTab === 'privacy' && (
          <p className="mt-3 text-xs leading-relaxed text-slate-600">
            Student records, photographs, uploaded documents, and fee receipts are used strictly for
            admission verification, examination administration, and certificate authentication. Passwords
            are hashed server-side and sensitive PII is accessible only to authorized staff and Head Office
            administrators.
          </p>
        )}
        {legalTab === 'terms' && (
          <p className="mt-3 text-xs leading-relaxed text-slate-600">
            {data.settings.complianceNotice} All franchise centres operate under written authorization
            from Success Point Educational Institute, Dhubri, and are bound by transparent fee and
            academic integrity standards.
          </p>
        )}
      </div>
    </section>
  );
}
