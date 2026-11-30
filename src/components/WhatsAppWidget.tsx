import React, { useEffect, useState } from 'react';
import { MessageCircle, X, Clock, ArrowUpRight, GraduationCap, BookOpen, Building2, LifeBuoy } from 'lucide-react';
import type { WhatsAppConfigData } from '../types.ts';

export function WhatsAppWidget({ config }: { config?: WhatsAppConfigData }) {
  const enabled = config?.enabled !== false;
  const digits = (config?.phoneNumber || '919854023410').replace(/\D/g, '') || '919854023410';
  const delaySec = Number(config?.popupDelaySeconds ?? 8);

  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!enabled || dismissed) return;
    try {
      if (window.sessionStorage.getItem('sp_wa_dismissed') === '1') {
        setDismissed(true);
        return;
      }
    } catch {
      // Ignore storage access restriction
    }
    const timer = window.setTimeout(() => {
      setOpen(true);
    }, Math.max(2, delaySec) * 1000);
    return () => window.clearTimeout(timer);
  }, [enabled, delaySec, dismissed]);

  if (!enabled) return null;

  function handleClose() {
    setOpen(false);
    setDismissed(true);
    try {
      window.sessionStorage.setItem('sp_wa_dismissed', '1');
    } catch {
      // Ignore storage error
    }
  }

  function waUrl(message: string): string {
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  const quickActions = [
    {
      label: 'Admission Enquiry',
      icon: GraduationCap,
      href: waUrl(config?.admissionMessage || 'Hello Success Point Dhubri, I would like admission guidance for 2026-27.'),
    },
    {
      label: 'Course & Fee Details',
      icon: BookOpen,
      href: waUrl(config?.courseMessage || 'Hello Success Point, please share course syllabus and fee details.'),
    },
    {
      label: 'Franchise Partner Desk',
      icon: Building2,
      href: waUrl(config?.franchiseMessage || 'Hello, I want to apply for an authorized Success Point Franchise Centre in Assam.'),
    },
    {
      label: 'Student Help & Documents',
      icon: LifeBuoy,
      href: waUrl(config?.supportMessage || 'Hello Success Point Helpdesk, I need support with my Student ID / Admit Card / Certificate.'),
    },
  ];

  return (
    <div className="fixed bottom-5 left-5 z-40 flex flex-col items-start gap-3">
      {open && (
        <div className="w-80 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-2xl">
          <div className="flex items-start justify-between gap-2 bg-[#075E54] px-4 py-3.5 text-white">
            <div>
              <p className="font-display text-sm font-bold">
                {config?.welcomeTitle || 'Success Point Helpdesk'}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-100">
                <Clock className="h-3 w-3" />
                {config?.workingHoursText || 'Mon–Sat · 9:00 AM – 6:00 PM IST'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close WhatsApp welcome popup"
              className="rounded-lg p-1 text-emerald-100 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 p-4">
            <p className="rounded-xl bg-emerald-50/70 p-3 text-xs leading-relaxed text-slate-700">
              {config?.welcomeMessage ||
                'Namaskar! Connect directly with Success Point Educational Institute, Dhubri on WhatsApp for admissions, courses, or district franchise support.'}
            </p>

            <div className="space-y-1.5">
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <a
                    key={act.label}
                    href={act.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-emerald-600 hover:bg-emerald-50/50"
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5 text-emerald-700" />
                      {act.label}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Chat on WhatsApp"
        className="flex items-center gap-2 rounded-full bg-[#128C7E] px-4 py-3 text-xs font-semibold text-white shadow-lg transition-transform hover:scale-105 hover:bg-[#075E54]"
      >
        <MessageCircle className="h-4 w-4" />
        <span>WhatsApp</span>
      </button>
    </div>
  );
}
