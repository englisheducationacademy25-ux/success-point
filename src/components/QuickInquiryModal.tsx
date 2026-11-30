import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, MessageSquareText, PhoneCall, X } from 'lucide-react';
import { downloadProspectus } from './DocumentGenerators.tsx';
import type { CourseItem, DistrictItem } from '../types.ts';

interface QuickInquiryWidgetProps {
  courses: CourseItem[];
  districts: DistrictItem[];
  defaultCourseId?: number | null;
}

export function QuickInquiryWidget({ courses, districts, defaultCourseId }: QuickInquiryWidgetProps) {
  const [open, setOpen] = useState(false);
  const [inquiryType, setInquiryType] = useState<'Callback Request' | 'Course Brochure'>('Callback Request');
  const [courseTitle, setCourseTitle] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [districtName, setDistrictName] = useState('Dhubri');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (defaultCourseId) {
      const matched = courses.find((c) => c.id === defaultCourseId);
      if (matched) setCourseTitle(matched.title);
    } else if (!courseTitle && courses.length > 0) {
      setCourseTitle(courses[0].title);
    }
  }, [defaultCourseId, courses, courseTitle]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  function resetForm() {
    setName('');
    setMobile('');
    setNote('');
    setErrorMsg('');
    setSuccessMsg('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);

    const selectedTopic = courseTitle || 'General Academic & Career Guidance';
    const compiledSubject = `${inquiryType}: ${selectedTopic}`.slice(0, 160);
    const compiledMessage =
      note.trim() ||
      (inquiryType === 'Course Brochure'
        ? `Requested digital brochure, fee structure, and batch timings for ${selectedTopic}.`
        : `Requested an academic counselor callback regarding ${selectedTopic}.`);

    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          mobile,
          districtName,
          subject: compiledSubject,
          message: compiledMessage,
          source: 'quick_inquiry',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Unable to send inquiry. Please verify your mobile number.');
      } else {
        setSuccessMsg(json.message || 'Thank you! Our academic desk will contact you shortly.');
      }
    } catch {
      setErrorMsg('Network error. Please try again shortly.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* Floating Quick Inquiry Trigger */}
      <button
        type="button"
        onClick={() => {
          setErrorMsg('');
          setOpen(true);
        }}
        aria-label="Open Quick Inquiry form"
        className="fixed right-5 bottom-5 z-40 inline-flex items-center gap-2.5 rounded-xl border border-blue-500/30 bg-[#0B1E3D] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-900/20 transition-all hover:-translate-y-0.5 hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-700 text-white">
          <MessageSquareText className="h-4 w-4" />
        </span>
        <span>Quick Inquiry</span>
      </button>

      {/* Compact Quick Inquiry Modal */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-inquiry-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-4 backdrop-blur-xs sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-[#0B1E3D] px-5 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                  Admissions & Guidance Desk
                </p>
                <h2 id="quick-inquiry-title" className="mt-0.5 font-display text-lg font-bold">
                  Quick Course Inquiry
                </h2>
                <p className="mt-0.5 text-xs text-slate-300">
                  Request a callback or course brochure — no lengthy form required.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close quick inquiry modal"
                className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {successMsg ? (
              <div className="space-y-4 p-6">
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-semibold">Inquiry Received</p>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-800">{successMsg}</p>
                  </div>
                </div>

                {inquiryType === 'Course Brochure' && (
                  <button
                    type="button"
                    onClick={() => void downloadProspectus()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100"
                  >
                    <Download className="h-4 w-4" />
                    Download Course Prospectus & Fee Guide
                  </button>
                )}

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="flex-1 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    New Inquiry
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setOpen(false);
                    }}
                    className="flex-1 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
                {/* Request Mode Selector */}
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setInquiryType('Callback Request')}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      inquiryType === 'Callback Request'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    Request Callback
                  </button>
                  <button
                    type="button"
                    onClick={() => setInquiryType('Course Brochure')}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      inquiryType === 'Course Brochure'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Get Brochure
                  </button>
                </div>

                {errorMsg && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {errorMsg}
                  </div>
                )}

                <div>
                  <label htmlFor="qi-course" className="block text-xs font-semibold text-slate-700">
                    Program / Course of Interest
                  </label>
                  <select
                    id="qi-course"
                    value={courseTitle}
                    onChange={(e) => setCourseTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    <option value="General Academic & Career Guidance">
                      General Academic & Career Guidance
                    </option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.title}>
                        {c.title} ({c.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="qi-name" className="block text-xs font-semibold text-slate-700">
                      Full Name *
                    </label>
                    <input
                      id="qi-name"
                      required
                      type="text"
                      placeholder="Your full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="qi-mobile" className="block text-xs font-semibold text-slate-700">
                      Mobile Number *
                    </label>
                    <input
                      id="qi-mobile"
                      required
                      type="tel"
                      inputMode="numeric"
                      placeholder="10-digit mobile"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="qi-district" className="block text-xs font-semibold text-slate-700">
                    Preferred District / Centre
                  </label>
                  <select
                    id="qi-district"
                    value={districtName}
                    onChange={(e) => setDistrictName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    {districts.length > 0 ? (
                      districts.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name} ({d.state})
                        </option>
                      ))
                    ) : (
                      <option value="Dhubri">Dhubri (Assam)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="qi-note" className="block text-xs font-semibold text-slate-700">
                    Questions or Preferred Callback Time (Optional)
                  </label>
                  <textarea
                    id="qi-note"
                    rows={2}
                    placeholder="e.g. Fee installments, morning batch timings, or syllabus details..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void downloadProspectus()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Direct Prospectus
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                  >
                    {submitting
                      ? 'Submitting...'
                      : inquiryType === 'Course Brochure'
                      ? 'Send & Get Brochure'
                      : 'Request Callback'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
