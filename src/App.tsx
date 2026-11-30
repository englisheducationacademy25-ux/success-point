import React, { useEffect, useState, useCallback } from 'react';
import { GraduationCap, Menu, ShieldCheck, X } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { PublicViews, type PublicAppData } from './components/PublicViews.tsx';
import { PortalRouter } from './components/PortalAuthAndStudent.tsx';
import { QuickInquiryWidget } from './components/QuickInquiryModal.tsx';
import { WhatsAppWidget } from './components/WhatsAppWidget.tsx';
import { TRANSLATIONS } from './i18n/translations.ts';
import type { LanguageCode, PageView } from './types.ts';

function AppShell() {
  const { user } = useAuth();
  const [view, setView] = useState<PageView>('home');
  const [lang, setLang] = useState<LanguageCode>('en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [preselectedCourseId, setPreselectedCourseId] = useState<number | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const [publicData, setPublicData] = useState<PublicAppData | null>(null);
  const [loadError, setLoadError] = useState('');

  // Listen to Google Maps Platform quota events
  useEffect(() => {
    const handler = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const fetchHomeData = useCallback(async () => {
    try {
      const res = await fetch('/api/public/home');
      if (!res.ok) throw new Error('Unable to load institution data.');
      const json = (await res.json()) as PublicAppData;
      setPublicData(json);
      setLoadError('');
    } catch {
      setLoadError('Could not connect to the Success Point database. Please refresh shortly.');
    }
  }, []);

  useEffect(() => {
    void fetchHomeData();
  }, [fetchHomeData]);

  // Dynamically apply SEO metadata and uploaded Favicon
  useEffect(() => {
    if (!publicData) return;
    if (publicData.seoConfig?.metaTitle) {
      document.title = publicData.seoConfig.metaTitle;
    }
    if (publicData.seoConfig?.metaDescription) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', publicData.seoConfig.metaDescription);
    }
    const fav = publicData.branding?.find((b) => b.slot === 'favicon')?.dataUri;
    if (fav) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = fav;
    }
  }, [publicData]);

  const navigate = useCallback((nextView: PageView) => {
    setView(nextView);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleApplyForCourse = useCallback(
    (courseId: number) => {
      setPreselectedCourseId(courseId);
      navigate('admissions');
    },
    [navigate]
  );

  const t = TRANSLATIONS[lang];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Google Maps Platform Demo Key Quota Banner */}
      {gmpQuotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Announcement & Utility Strip (Non-sticky to preserve mobile viewport) */}
      <div className="border-b border-slate-800 bg-[#0B1E3D] text-slate-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
          <p className="truncate font-medium text-slate-200">
            {publicData?.settings.announcementText ||
              'Admissions Open 2026–27 across Dhubri Head Office & Assam District Centres.'}
          </p>
          <div className="flex shrink-0 items-center gap-3">
            <div className="flex items-center gap-1.5 text-slate-300">
              {(['en', 'hi', 'as'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-1.5 py-0.5 text-xs transition-colors ${
                    lang === code ? 'font-bold text-white underline' : 'hover:text-white'
                  }`}
                >
                  {code === 'en' ? 'EN' : code === 'hi' ? 'हिन्दी' : 'অসমীয়া'}
                </button>
              ))}
            </div>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigate('verify')}
              className="whitespace-nowrap font-medium text-blue-200 hover:text-white"
            >
              Verify Certificate
            </button>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigate('portal')}
              className="whitespace-nowrap font-semibold text-white hover:underline"
            >
              {user ? `Portal (${user.role.replace('_', ' ')})` : t.portalLogin}
            </button>
          </div>
        </div>
      </div>

      {/* Main Sticky Header — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            {publicData?.branding?.find((b) => b.slot === 'main_logo')?.dataUri ? (
              <img
                src={publicData.branding.find((b) => b.slot === 'main_logo')?.dataUri}
                alt="Success Point Logo"
                className="h-9 w-9 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B1E3D] text-white">
                <GraduationCap className="h-4 w-4" />
              </span>
            )}
            <span className="font-display text-lg font-bold tracking-tight text-slate-950">
              Success Point
            </span>
          </button>

          {/* Zone 2: 5 Single-Line Navigation Links */}
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            {[
              { id: 'home', label: t.navHome },
              { id: 'about', label: t.navAbout },
              { id: 'courses', label: t.navCourses },
              { id: 'notifications', label: t.navNotices },
              { id: 'franchise', label: t.navFranchise },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id as PageView)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-950 ${
                  view === item.id ? 'border-b-2 border-blue-700 font-semibold text-slate-950' : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA + Mobile Trigger */}
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('admissions')}
              className="whitespace-nowrap shrink-0 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
            >
              {t.applyNow}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 md:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <div className="grid grid-cols-2 gap-2 text-sm font-medium">
              {[
                { id: 'home', label: t.navHome },
                { id: 'about', label: t.navAbout },
                { id: 'courses', label: t.navCourses },
                { id: 'admissions', label: t.applyNow },
                { id: 'notifications', label: t.navNotices },
                { id: 'gallery', label: 'Gallery' },
                { id: 'franchise', label: t.navFranchise },
                { id: 'contact', label: 'Contact Us' },
                { id: 'verify', label: 'Verify QR' },
                { id: 'portal', label: t.portalLogin },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id as PageView)}
                  className={`rounded-lg px-3 py-2.5 text-left ${
                    view === item.id
                      ? 'bg-blue-50 font-semibold text-blue-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {loadError && (
          <div className="mx-auto mt-6 max-w-4xl rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {loadError}
          </div>
        )}

        {!publicData ? (
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="h-80 animate-pulse rounded-xl bg-slate-200" />
          </div>
        ) : view === 'portal' ? (
          <PortalRouter districts={publicData.districts} onNavigate={navigate} />
        ) : (
          <PublicViews
            view={view}
            lang={lang}
            data={publicData}
            onNavigate={navigate}
            preselectedCourseId={preselectedCourseId}
            onSelectCourseForApply={handleApplyForCourse}
          />
        )}
      </main>

      {/* Quiet Authoritative Institutional Footer */}
      <footer
        className="border-t border-slate-800 text-slate-300"
        style={{ backgroundColor: publicData?.themeConfig?.primaryNavy || '#0B1E3D' }}
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="flex items-center gap-2.5 text-white">
                <GraduationCap className="h-5 w-5 text-blue-400" />
                <span className="font-display text-lg font-bold">
                  Success Point Educational Institute
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                Head Office: {publicData?.settings.headOfficeAddress || 'GTB Road, Ward No. 12, Dhubri, Assam 783301'} · Tel:{' '}
                {publicData?.settings.phone || '+91 3662 230410'}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                {publicData?.settings.complianceNotice ||
                  'Academic coaching, computer & vocational skill training, and transparent educational consultancy. Statutory degrees are awarded solely by recognized universities/boards.'}
              </p>
            </div>

            <div className="md:col-span-3">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-white">
                Institution
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <button type="button" onClick={() => navigate('about')} className="hover:text-white">
                    About Us & Director's Message
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('courses')} className="hover:text-white">
                    11 Course Categories
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('gallery')} className="hover:text-white">
                    Campus & Event Gallery
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('contact')} className="hover:text-white">
                    Contact Us & Policies
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-white">
                Portals & Network
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <button type="button" onClick={() => navigate('admissions')} className="hover:text-white">
                    Online Admission & Application Tracker
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('portal')} className="hover:text-white">
                    Student, Staff, Franchise & Admin Login
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('franchise')} className="hover:text-white">
                    Assam Multi-District Franchise Locator
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('verify')}
                    className="inline-flex items-center gap-1.5 text-blue-300 hover:text-white"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Universal Document & QR Verification Desk
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-6 text-xs text-slate-400">
            <p>{publicData?.cmsContent?.footerTagline || '© 2026 Success Point Educational Institute, Dhubri, Assam. All rights reserved.'}</p>
            <p>Dhubri · Kokrajhar · Bongaigaon · Goalpara · Barpeta · Kamrup · Guwahati · Nalbari</p>
          </div>
        </div>
      </footer>

      {publicData && (
        <>
          <WhatsAppWidget config={publicData.whatsapp} />
          <QuickInquiryWidget
            courses={publicData.courses}
            districts={publicData.districts}
            defaultCourseId={preselectedCourseId}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
