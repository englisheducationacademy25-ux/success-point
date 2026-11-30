import type { LanguageCode } from '../types.ts';

interface TranslationDict {
  navHome: string;
  navAbout: string;
  navCourses: string;
  navNotices: string;
  navFranchise: string;
  applyNow: string;
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  exploreCourses: string;
  trackPlaceholder: string;
  trackBtn: string;
  admissionOpenTitle: string;
  whyChooseTitle: string;
  featuredCoursesTitle: string;
  latestNoticesTitle: string;
  franchiseTitle: string;
  contactTitle: string;
  portalLogin: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationDict> = {
  en: {
    navHome: 'Home',
    navAbout: 'About',
    navCourses: 'Courses',
    navNotices: 'Notices',
    navFranchise: 'Franchise',
    applyNow: 'Apply Now',
    heroKicker: 'Dhubri, Assam · Multi-District Learning Network',
    heroTitle: 'Academic Excellence & Practical Skill Education for Assam',
    heroSubtitle:
      'Structured school and college coaching, hands-on computer diplomas, competitive exam preparation, and transparent educational consultancy serving students from Dhubri across Assam.',
    exploreCourses: 'Explore Courses',
    trackPlaceholder: 'Enter Application ID (e.g. SPEI-2026-1001)',
    trackBtn: 'Track Status',
    admissionOpenTitle: 'Admissions Open for 2026–27 Session',
    whyChooseTitle: 'Why Students & Parents Choose Success Point',
    featuredCoursesTitle: 'Featured Academic & Skill Programs',
    latestNoticesTitle: 'Digital Notice Board & Exam Updates',
    franchiseTitle: 'Assam Multi-District & Franchise Network',
    contactTitle: 'Connect with Our Dhubri Head Office',
    portalLogin: 'Portal Sign In',
  },
  hi: {
    navHome: 'होम',
    navAbout: 'हमारे बारे में',
    navCourses: 'पाठ्यक्रम',
    navNotices: 'सूचनाएं',
    navFranchise: 'फ्रैंचाइज़ी',
    applyNow: 'आवेदन करें',
    heroKicker: 'धुबरी, असम · बहु-जिला शैक्षणिक नेटवर्क',
    heroTitle: 'असम के विद्यार्थियों के लिए शैक्षणिक उत्कृष्टता एवं कौशल शिक्षा',
    heroSubtitle:
      'स्कूल व कॉलेज कोचिंग, व्यावहारिक कंप्यूटर डिप्लोमा, प्रतियोगी परीक्षा तैयारी और पारदर्शी शैक्षणिक परामर्श — धुबरी से पूरे असम तक।',
    exploreCourses: 'पाठ्यक्रम देखें',
    trackPlaceholder: 'आवेदन आईडी दर्ज करें (जैसे SPEI-2026-1001)',
    trackBtn: 'स्थिति जांचें',
    admissionOpenTitle: 'सत्र 2026–27 के लिए प्रवेश प्रारंभ',
    whyChooseTitle: 'सक्सेस पॉइंट क्यों चुनें',
    featuredCoursesTitle: 'प्रमुख शैक्षणिक एवं कौशल पाठ्यक्रम',
    latestNoticesTitle: 'डिजिटल सूचना पट्ट एवं परीक्षा अपडेट',
    franchiseTitle: 'असम बहु-जिला एवं फ्रैंचाइज़ी नेटवर्क',
    contactTitle: 'धुबरी मुख्यालय से संपर्क करें',
    portalLogin: 'पोर्टल लॉगिन',
  },
  as: {
    navHome: 'গৃহপৃষ্ঠা',
    navAbout: 'আমাৰ বিষয়ে',
    navCourses: 'পাঠ্যক্ৰম',
    navNotices: 'জাননী',
    navFranchise: 'ফ্ৰেঞ্চাইজি',
    applyNow: 'আবেদন কৰক',
    heroKicker: 'ধুবুৰী, অসম · বহু-জিলা শৈক্ষিক নেটৱৰ্ক',
    heroTitle: 'অসমৰ শিক্ষাৰ্থীৰ বাবে গুণগত শৈক্ষিক আৰু দক্ষতা বিকাশৰ প্ৰতিষ্ঠান',
    heroSubtitle:
      'বিদ্যালয় আৰু মহাবিদ্যালয়ৰ কোচিং, ব্যৱহাৰিক কম্পিউটাৰ ডিপ্লমা, প্ৰতিযোগিতামূলক পৰীক্ষাৰ প্ৰস্তুতি আৰু স্বচ্ছ শৈক্ষিক পৰামৰ্শ — ধুবুৰীৰ পৰা সমগ্ৰ অসমলৈ।',
    exploreCourses: 'পাঠ্যক্ৰম চাওক',
    trackPlaceholder: 'আবেদন আইডি লিখক (যেনে SPEI-2026-1001)',
    trackBtn: 'স্থিতি চাওক',
    admissionOpenTitle: '২০২৬–২৭ শিক্ষাবৰ্ষৰ নামভৰ্তি চলি আছে',
    whyChooseTitle: 'ছাত্ৰ-ছাত্ৰী আৰু অভিভাৱকে কিয় বাছি লয়',
    featuredCoursesTitle: 'প্ৰধান শৈক্ষিক আৰু দক্ষতা পাঠ্যক্ৰম',
    latestNoticesTitle: 'ডিজিটেল জাননী ফলক আৰু পৰীক্ষাৰ খবৰ',
    franchiseTitle: 'অসম বহু-জিলা আৰু ফ্ৰেঞ্চাইজি নেটৱৰ্ক',
    contactTitle: 'ধুবুৰী মুখ্য কাৰ্যালয়ৰ সৈতে যোগাযোগ কৰক',
    portalLogin: 'পৰ্টেল লগইন',
  },
};
