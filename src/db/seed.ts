import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  applications,
  assignments,
  attendanceLogs,
  auditLogs,
  blogPosts,
  brandingAssets,
  certificates,
  cmsContentVersions,
  courses,
  databaseBackups,
  districts,
  documentTemplates,
  enquiries,
  examsAndResults,
  franchises,
  galleryItems,
  idSequences,
  migrationCertificates,
  notifications,
  payments,
  siteSettings,
  staffTasks,
  students,
  studyMaterials,
  supportTickets,
  testimonials,
  users,
} from './schema.ts';
import { encryptBackupPayload } from '../lib/security.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const existingDistricts = await db.select({ value: count() }).from(districts);
  if ((existingDistricts[0]?.value ?? 0) > 0) {
    await seedAdvancedModules();
    return;
  }

  console.log('Seeding Success Point Educational Institute database with initial sample records...');

  // 1. Districts (Dhubri HQ + Assam Multi-District + Pan-India Expansion)
  const insertedDistricts = await db
    .insert(districts)
    .values([
      {
        code: 'AS-DHB',
        name: 'Dhubri',
        state: 'Assam',
        isHeadOffice: true,
        coordinatorName: 'Dr. Anirban Choudhury',
        coordinatorEmail: 'dhubri.hq@successpointedu.in',
        coordinatorPhone: '+91 3662 230410',
        address: 'GTB Road, Ward No. 12, Near Circuit House, Dhubri, Assam 783301',
        lat: 26.0207,
        lng: 89.9743,
        status: 'active',
      },
      {
        code: 'AS-KOK',
        name: 'Kokrajhar',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'Bidyut Brahma',
        coordinatorEmail: 'kokrajhar@successpointedu.in',
        coordinatorPhone: '+91 94351 22104',
        address: 'JD Road, Near Bodoland University Link, Kokrajhar, Assam 783370',
        lat: 26.4015,
        lng: 90.2667,
        status: 'active',
      },
      {
        code: 'AS-BNG',
        name: 'Bongaigaon',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'Pranabjyoti Das',
        coordinatorEmail: 'bongaigaon@successpointedu.in',
        coordinatorPhone: '+91 94350 44812',
        address: 'Chapaguri Road, Main Market Complex, Bongaigaon, Assam 783380',
        lat: 26.4765,
        lng: 90.5582,
        status: 'active',
      },
      {
        code: 'AS-GLP',
        name: 'Goalpara',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'Farhana Begum',
        coordinatorEmail: 'goalpara@successpointedu.in',
        coordinatorPhone: '+91 98641 77230',
        address: 'Bapuji Nagar, Near Goalpara College, Goalpara, Assam 783101',
        lat: 26.1641,
        lng: 90.6252,
        status: 'active',
      },
      {
        code: 'AS-BRP',
        name: 'Barpeta',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'Kishore Talukdar',
        coordinatorEmail: 'barpeta@successpointedu.in',
        coordinatorPhone: '+91 97062 33901',
        address: 'Station Road, Barpeta Road, Barpeta, Assam 781315',
        lat: 26.3229,
        lng: 91.0063,
        status: 'active',
      },
      {
        code: 'AS-KMR',
        name: 'Kamrup',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'Dipankar Kalita',
        coordinatorEmail: 'kamrup@successpointedu.in',
        coordinatorPhone: '+91 94355 11842',
        address: 'Amingaon Academic Square, Kamrup, Assam 781031',
        lat: 26.1833,
        lng: 91.6667,
        status: 'active',
      },
      {
        code: 'AS-GHY',
        name: 'Guwahati',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'Niharika Goswami',
        coordinatorEmail: 'guwahati@successpointedu.in',
        coordinatorPhone: '+91 98540 88219',
        address: 'Beltola Survey Road, Near Ganesh Mandir, Guwahati, Assam 781028',
        lat: 26.1445,
        lng: 91.7362,
        status: 'active',
      },
      {
        code: 'AS-NLB',
        name: 'Nalbari',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'Hiren Sarma',
        coordinatorEmail: 'nalbari@successpointedu.in',
        coordinatorPhone: '+91 94353 60422',
        address: 'NT Road, Gopal Bazar, Nalbari, Assam 781335',
        lat: 26.4446,
        lng: 91.4342,
        status: 'active',
      },
      {
        code: 'AS-SSM',
        name: 'South Salmara-Mankachar',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'Shahidul Islam',
        coordinatorEmail: 'mankachar@successpointedu.in',
        coordinatorPhone: '+91 99542 18310',
        address: 'Hatsingimari Academic Arcade, South Salmara-Mankachar, Assam 783135',
        lat: 25.8856,
        lng: 89.8981,
        status: 'active',
      },
      {
        code: 'AS-OTH',
        name: 'Other Assam Districts',
        state: 'Assam',
        isHeadOffice: false,
        coordinatorName: 'State Expansion Desk',
        coordinatorEmail: 'assam.network@successpointedu.in',
        coordinatorPhone: '+91 3662 230415',
        address: 'Jorhat, Dibrugarh, Silchar, Tezpur & Nagaon Facilitation Desk',
        lat: 26.7509,
        lng: 94.2037,
        status: 'active',
      },
      {
        code: 'IN-EXP',
        name: 'Pan-India Expansion',
        state: 'India',
        isHeadOffice: false,
        coordinatorName: 'National Franchise Desk',
        coordinatorEmail: 'india.franchise@successpointedu.in',
        coordinatorPhone: '+91 3662 230499',
        address: 'Northeast, West Bengal, Bihar & Pan-India Partner Network',
        lat: 22.5726,
        lng: 88.3639,
        status: 'upcoming',
      },
    ])
    .returning();

  const dhubriId = insertedDistricts[0].id;
  const bongaigaonId = insertedDistricts[2].id;
  const goalparaId = insertedDistricts[3].id;
  const guwahatiId = insertedDistricts[6].id;

  // 2. Courses (All 11 Categories)
  const insertedCourses = await db
    .insert(courses)
    .values([
      {
        slug: 'school-foundation-viii-x',
        title: 'Class VIII–X Academic Foundation & Board Coaching',
        category: 'School Education',
        description:
          'Structured classroom and hybrid academic coaching for SEBA & CBSE Class VIII to X students covering Mathematics, Science, English, and Social Studies with weekly unit tests.',
        eligibility: 'Class VIII, IX, or X school students',
        duration: '12 Months (Academic Session)',
        feesInr: 7200,
        mode: 'Offline',
        admissionRequirements: 'Previous class marksheet copy, 2 passport photos, guardian ID.',
        syllabus: [
          'Foundation Mathematics & Problem Solving',
          'General Science (Physics, Chemistry & Biology Lab Concepts)',
          'English Grammar, Comprehension & Writing Skills',
          'SEBA / CBSE Model Test Series & Pre-Board Evaluation',
        ],
        careerOpportunities: [
          'Strong HSLC Board Performance',
          'Science & Commerce Stream Readiness',
          'NTSE & State Olympiad Foundation',
        ],
        authorizedBy: 'Success Point Academic Coaching Division (Dhubri)',
        featured: true,
        isActive: true,
      },
      {
        slug: 'hs-science-arts-commerce-coaching',
        title: 'Higher Secondary (HS 1st & 2nd Year) Integrated Coaching',
        category: 'Higher Secondary Education',
        description:
          'Comprehensive subject coaching for Higher Secondary (10+2) Arts, Science, and Commerce learners following AHSEC & CBSE syllabi with board paper clinics.',
        eligibility: 'HSLC / Class X Passed from recognized board',
        duration: '24 Months (4 Semesters)',
        feesInr: 12000,
        mode: 'Hybrid',
        admissionRequirements: 'HSLC Admit Card & Marksheet copy, 2 photographs.',
        syllabus: [
          'Core Physics, Chemistry, Mathematics / Biology (Science Stream)',
          'Accountancy, Business Studies & Economics (Commerce Stream)',
          'Political Science, Education, History & English (Arts Stream)',
          'Mock Board Examinations & Practical Viva Preparation',
        ],
        careerOpportunities: [
          'University Degree Admissions (CUET / State Colleges)',
          'Engineering & Medical Entrance Foundation',
          'CA / CS Foundation Readiness',
        ],
        authorizedBy: 'Success Point Academic Coaching Division (Dhubri)',
        featured: true,
        isActive: true,
      },
      {
        slug: 'college-ug-semester-coaching',
        title: 'B.A. / B.Sc. / B.Com. FYUGP Semester Academic Coaching',
        category: 'College Education',
        description:
          'Focused semester-wise academic tutoring, project guidance, and internal assessment preparation aligned with Four Year Undergraduate Programme (FYUGP) curricula.',
        eligibility: 'HS (10+2) Passed & enrolled in a recognized college',
        duration: '6 Months per Semester',
        feesInr: 5500,
        mode: 'Hybrid',
        admissionRequirements: 'HS Marksheet, College Admission Receipt.',
        syllabus: [
          'Major & Minor Discipline Concept Lectures',
          'Ability Enhancement & Skill Enhancement Course Workshops',
          'Academic Assignment & Seminar Presentation Guidance',
          'Previous Year University Question Bank Clinics',
        ],
        careerOpportunities: [
          'Higher Semester CGPA Improvement',
          'Postgraduate Entrance Readiness',
          'Civil Services & State PSC Academic Base',
        ],
        authorizedBy: 'Success Point College Guidance Cell (Coaching Only)',
        featured: false,
        isActive: true,
      },
      {
        slug: 'university-pg-academic-mentorship',
        title: 'University-Level Academic & Dissertation Guidance Program',
        category: 'University-Level Programs',
        description:
          'Academic counselling, research methodology mentoring, and subject coaching for undergraduate and postgraduate learners enrolled in recognized universities.',
        eligibility: 'Graduate / Enrolled University Learner',
        duration: '6–12 Months',
        feesInr: 8500,
        mode: 'Online',
        admissionRequirements: 'Graduation Marksheet / University Enrolment Proof.',
        syllabus: [
          'Research Methodology & Literature Review Framework',
          'Quantitative & Qualitative Data Analysis Basics',
          'Subject-Wise PG Exam Revision Modules',
          'NET / SLET Conceptual Orientation',
        ],
        careerOpportunities: [
          'Academic Research & Teaching Track',
          'UGC-NET / SLET Preparation Readiness',
          'Policy & Social Sector Analyst Roles',
        ],
        authorizedBy: 'Success Point Higher Education Consultancy (Guidance & Coaching)',
        featured: false,
        isActive: true,
      },
      {
        slug: 'diploma-computer-applications-dca',
        title: 'Diploma in Computer Applications (DCA) & Tally Prime',
        category: 'Computer Courses',
        description:
          'Hands-on computer literacy and office productivity diploma covering Windows, MS Office Suite, Tally Prime with GST billing, Internet utilities, and Assamese/English typing.',
        eligibility: 'Class X Passed (or equivalent)',
        duration: '6 Months (240 Hours)',
        feesInr: 4800,
        mode: 'Offline',
        admissionRequirements: 'Class X Marksheet / Aadhaar copy, 2 passport photos.',
        syllabus: [
          'Computer Fundamentals, Operating Systems & File Management',
          'MS Word, Excel Formulas, Pivot Tables & PowerPoint',
          'Tally Prime Accounting, Voucher Entry & GST Returns',
          'Cyber Hygiene, Email Productivity & Practical Lab Project',
        ],
        careerOpportunities: [
          'Office Executive & Data Entry Operator',
          'Accounts Assistant (Tally & GST)',
          'CSC / E-Governance Centre Operator',
        ],
        authorizedBy: 'Success Point Computer Education Centre (Institute Skill Certificate)',
        featured: true,
        isActive: true,
      },
      {
        slug: 'pgdca-digital-office-professional',
        title: 'Post Graduate Diploma in Computer Applications (PGDCA) Skill Track',
        category: 'Professional Courses',
        description:
          'One-year intensive professional computing program covering database management, relational SQL, web design fundamentals, and enterprise accounting workflows.',
        eligibility: 'Graduate in any discipline (or final-year student)',
        duration: '12 Months (2 Semesters)',
        feesInr: 9600,
        mode: 'Hybrid',
        admissionRequirements: 'Graduation Certificate/Marksheet, Photo ID.',
        syllabus: [
          'IT Architecture, Linux Basics & Networking Fundamentals',
          'Database Management with SQL & Spreadsheet Automation',
          'Web Authoring (HTML, CSS, JavaScript Basics)',
          'Enterprise Accounting, GST & Live Capstone Project',
        ],
        careerOpportunities: [
          'Junior IT Support & MIS Executive',
          'School / College Computer Lab Instructor',
          'State Recruitment Computer Eligibility Qualification',
        ],
        authorizedBy: 'Success Point Computer & Professional Academy (Institute Diploma)',
        featured: true,
        isActive: true,
      },
      {
        slug: 'full-stack-web-python-skills',
        title: 'Full-Stack Web Development & Python Programming',
        category: 'Skill Development',
        description:
          'Project-based software engineering bootcamp teaching Python programming, modern TypeScript/React interfaces, REST APIs, and PostgreSQL databases.',
        eligibility: 'HS (10+2) or Polytechnic / Degree students',
        duration: '6 Months',
        feesInr: 11500,
        mode: 'Hybrid',
        admissionRequirements: 'HS Marksheet, basic computer familiarity.',
        syllabus: [
          'Python Fundamentals, Data Structures & Problem Solving',
          'Responsive UI Design with HTML5, Tailwind CSS & React',
          'Backend APIs with Node.js & PostgreSQL',
          'Git Version Control, Deployment & Portfolio Project',
        ],
        careerOpportunities: [
          'Junior Web Developer / Frontend Engineer',
          'Freelance Web Application Consultant',
          'Tech Startup & Digital Agency Roles',
        ],
        authorizedBy: 'Success Point Skill & Digital Innovation Lab',
        featured: true,
        isActive: true,
      },
      {
        slug: 'it-hardware-networking-vocational',
        title: 'IT Hardware, Networking & Smartphone Servicing',
        category: 'Vocational Training',
        description:
          'Practical workshop-driven vocational training in PC assembly, troubleshooting, LAN/Wi-Fi router configuration, CCTV installation, and mobile hardware diagnostics.',
        eligibility: 'Class VIII / Class X Passed',
        duration: '4 Months (Practical Lab)',
        feesInr: 5200,
        mode: 'Offline',
        admissionRequirements: 'Age 16+, ID proof & 2 photographs.',
        syllabus: [
          'PC Motherboard, SMPS, Storage & OS Installation',
          'LAN Cabling, Wi-Fi Configuration & CCTV Setup',
          'Smartphone Soldering, Display & Software Flashing',
          'Customer Service & Micro-Enterprise Setup Guidance',
        ],
        careerOpportunities: [
          'Self-Employed Hardware & CCTV Technician',
          'IT Support Technician in Schools & Offices',
          'Service Centre Associate',
        ],
        authorizedBy: 'Success Point Vocational Training Wing (Institute Certificate)',
        featured: false,
        isActive: true,
      },
      {
        slug: 'adre-assam-police-ssc-foundation',
        title: 'ADRE, Assam Police, SSC & Banking Competitive Batch',
        category: 'Competitive Examination Preparation',
        description:
          'Rigorous preparation for Assam Direct Recruitment (ADRE Grade III & IV), Assam Police, SSC CGL/CHSL, and Banking examinations with OMR & CBT mock tests.',
        eligibility: 'HS (10+2) or Graduate aspirants',
        duration: '6 Months Intensive',
        feesInr: 6500,
        mode: 'Hybrid',
        admissionRequirements: 'Educational Qualification Proof, Photo ID.',
        syllabus: [
          'Quantitative Aptitude & Data Interpretation',
          'Logical Reasoning & Analytical Ability',
          'Assam History, Culture, Geography & Current Affairs',
          'General English & Weekly Full-Length Mock Test Series',
        ],
        careerOpportunities: [
          'Assam State Govt Grade III & IV Examinations',
          'Assam Police SI / Constable Recruitment',
          'SSC, RRB & Nationalized Bank Clerk/PO',
        ],
        authorizedBy: 'Success Point Competitive Coaching Cell',
        featured: true,
        isActive: true,
      },
      {
        slug: 'pre-primary-pedagogy-teacher-training',
        title: 'Foundational Pedagogy & Pre-Primary Teaching Skills',
        category: 'Teacher Training',
        description:
          'Practical teacher readiness certificate covering NEP 2020 foundational literacy, child psychology, classroom lesson planning, and smart-board pedagogy.',
        eligibility: 'HS (10+2) / Graduate aspiring educators',
        duration: '6 Months',
        feesInr: 6800,
        mode: 'Offline',
        admissionRequirements: 'HS/Degree certificate copy, 2 photos.',
        syllabus: [
          'NEP 2020 Foundational Literacy & Numeracy (FLN)',
          'Child Psychology & Inclusive Classroom Practices',
          'Lesson Planning, Teaching Aids & Activity Design',
          'Micro-Teaching Practice & Assessment Rubrics',
        ],
        careerOpportunities: [
          'Private & Play-School Educator',
          'Academic Coordinator & Remedial Tutor',
          'TET Conceptual Foundation (Coaching Support)',
        ],
        authorizedBy: 'Success Point Educator Training Wing (Non-Statutory Skill Certificate)',
        featured: false,
        isActive: true,
      },
      {
        slug: 'distance-education-academic-guidance',
        title: 'Distance & Open Learning Academic Counselling Desk',
        category: 'Distance Education Guidance',
        description:
          'Transparent counselling, admission documentation assistance, study-schedule planning, and exam preparation support for working learners pursuing recognized open/distance programs.',
        eligibility: 'Working professionals, homemakers & dropouts',
        duration: 'Session-Based Academic Support',
        feesInr: 2500,
        mode: 'Hybrid',
        admissionRequirements: 'Prior academic records & government photo ID.',
        syllabus: [
          'Program & Subject Selection Counselling (Recognized Institutions Only)',
          'Online Admission Portal & Document Verification Guidance',
          'Assignment Structuring & Term-End Exam Revision',
          'Academic Progress Check-Ins',
        ],
        careerOpportunities: [
          'Seamless Higher Education Continuation',
          'Work-Study Career Balance',
          'Verified Regulatory Awareness (UGC-DEB Guidelines)',
        ],
        authorizedBy: 'Success Point Academic Consultancy (Guidance Only — Degrees Awarded by Recognized Universities)',
        featured: false,
        isActive: true,
      },
    ])
    .returning();

  // 3. Sample Franchises (Approved + 1 Pending)
  const insertedFranchises = await db
    .insert(franchises)
    .values([
      {
        centerCode: 'SPEI-DHB-001',
        applicantName: 'Dr. Anirban Choudhury',
        organizationName: 'Success Point Central Campus — Dhubri HQ',
        mobile: '9435011223',
        email: 'dhubri.hq@successpointedu.in',
        address: 'GTB Road, Ward No. 12, Near Circuit House, Dhubri, Assam 783301',
        districtId: dhubriId,
        districtName: 'Dhubri',
        state: 'Assam',
        proposedLocation: 'Dhubri Town Central',
        infrastructureDetails: '6 Smart Classrooms, 30-PC Computer Lab, Counselling Hall & Library',
        experienceYears: 14,
        commissionRate: 0,
        lat: 26.0207,
        lng: 89.9743,
        status: 'approved',
        approvedAt: new Date('2024-01-10'),
        isSample: true,
      },
      {
        centerCode: 'SPEI-BNG-002',
        applicantName: 'Pranabjyoti Das',
        organizationName: 'Brahmaputra Skill & Computer Centre (Franchise)',
        mobile: '9435044812',
        email: 'bongaigaon.partner@successpointedu.in',
        address: 'Chapaguri Road, 2nd Floor, Bongaigaon, Assam 783380',
        districtId: bongaigaonId,
        districtName: 'Bongaigaon',
        state: 'Assam',
        proposedLocation: 'Chapaguri Town',
        infrastructureDetails: '3 Classrooms, 20-Desktop Lab, Reception & Exam Hall',
        experienceYears: 7,
        commissionRate: 20,
        lat: 26.4765,
        lng: 90.5582,
        status: 'approved',
        approvedAt: new Date('2025-03-15'),
        isSample: true,
      },
      {
        centerCode: 'SPEI-GLP-003',
        applicantName: 'Farhana Begum',
        organizationName: 'Goalpara Academic & Competitive Hub (Franchise)',
        mobile: '9864177230',
        email: 'goalpara.partner@successpointedu.in',
        address: 'Bapuji Nagar, Goalpara, Assam 783101',
        districtId: goalparaId,
        districtName: 'Goalpara',
        state: 'Assam',
        proposedLocation: 'Bapuji Nagar',
        infrastructureDetails: '4 Classrooms, 15-PC Lab, Seminar Room',
        experienceYears: 5,
        commissionRate: 20,
        lat: 26.1641,
        lng: 90.6252,
        status: 'approved',
        approvedAt: new Date('2025-06-01'),
        isSample: true,
      },
      {
        centerCode: 'SPEI-GHY-004',
        applicantName: 'Niharika Goswami',
        organizationName: 'Pragjyotishpur Career & Skill Centre (Franchise)',
        mobile: '9854088219',
        email: 'guwahati.partner@successpointedu.in',
        address: 'Beltola Survey Road, Guwahati, Assam 781028',
        districtId: guwahatiId,
        districtName: 'Guwahati',
        state: 'Assam',
        proposedLocation: 'Beltola, Guwahati',
        infrastructureDetails: '5 Classrooms, 25-PC Lab, Counselling Studio',
        experienceYears: 9,
        commissionRate: 22,
        lat: 26.1445,
        lng: 91.7362,
        status: 'approved',
        approvedAt: new Date('2025-08-12'),
        isSample: true,
      },
      {
        centerCode: 'SPEI-BRP-005',
        applicantName: 'Mizanur Rahman',
        organizationName: 'Barpeta Youth Skill Academy (Proposed)',
        mobile: '9706511908',
        email: 'barpeta.applicant@example.com',
        address: 'Station Road, Barpeta Road, Assam 781315',
        districtId: insertedDistricts[4].id,
        districtName: 'Barpeta',
        state: 'Assam',
        proposedLocation: 'Barpeta Road Market',
        infrastructureDetails: '2,200 sq ft commercial space, 18 computers ready',
        experienceYears: 4,
        commissionRate: 20,
        lat: 26.3229,
        lng: 91.0063,
        status: 'pending',
        isSample: true,
      },
    ])
    .returning();

  // 4. Sample Non-Admin Preview Users (No hardcoded admin passwords!)
  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: 'sample_student_01',
        email: 'sample.student@successpointedu.in',
        fullName: 'Raktim Roy (Sample Student)',
        phone: '9864011220',
        role: 'student',
        districtId: dhubriId,
        status: 'active',
        isSample: true,
      },
      {
        uid: 'sample_staff_01',
        email: 'sample.staff@successpointedu.in',
        fullName: 'Subrata Roy (Sample Academic Staff)',
        phone: '9435099881',
        role: 'staff',
        districtId: dhubriId,
        status: 'active',
        isSample: true,
      },
      {
        uid: 'sample_franchise_01',
        email: 'bongaigaon.partner@successpointedu.in',
        fullName: 'Pranabjyoti Das (Sample Franchise Partner)',
        phone: '9435044812',
        role: 'franchise',
        districtId: bongaigaonId,
        franchiseId: insertedFranchises[1].id,
        status: 'active',
        isSample: true,
      },
      {
        uid: 'sample_coordinator_01',
        email: 'bongaigaon@successpointedu.in',
        fullName: 'Bidyut Brahma (Sample District Coordinator)',
        phone: '9435122104',
        role: 'district_coordinator',
        districtId: bongaigaonId,
        status: 'active',
        isSample: true,
      },
    ])
    .returning();

  const sampleStudentUser = insertedUsers[0];
  const sampleStaffUser = insertedUsers[1];

  // 5. Sample Applications
  const insertedApps = await db
    .insert(applications)
    .values([
      {
        applicationId: 'SPEI-2026-1001',
        userId: sampleStudentUser.id,
        courseId: insertedCourses[4].id, // DCA
        districtId: dhubriId,
        franchiseId: insertedFranchises[0].id,
        fullName: 'Raktim Roy',
        fatherName: 'Nagen Roy',
        motherName: 'Minoti Roy',
        dob: '2006-05-14',
        gender: 'Male',
        mobile: '9864011220',
        email: 'sample.student@successpointedu.in',
        address: 'Bidhapara Ward 6, Dhubri',
        state: 'Assam',
        districtName: 'Dhubri',
        pinCode: '783301',
        qualification: 'HSLC Passed (SEBA)',
        status: 'approved',
        remarks: 'Documents verified at Dhubri Head Office. Admission confirmed.',
        isSample: true,
      },
      {
        applicationId: 'SPEI-2026-1002',
        courseId: insertedCourses[8].id, // ADRE
        districtId: bongaigaonId,
        franchiseId: insertedFranchises[1].id,
        fullName: 'Ananya Kalita',
        fatherName: 'Bhabesh Kalita',
        motherName: 'Runu Kalita',
        dob: '2003-09-22',
        gender: 'Female',
        mobile: '9706012345',
        email: 'ananya.sample@example.com',
        address: 'North Bongaigaon, Ward 4',
        state: 'Assam',
        districtName: 'Bongaigaon',
        pinCode: '783380',
        qualification: 'B.A. Graduate',
        status: 'document_verified',
        remarks: 'Marksheet and ID verified by Bongaigaon Centre staff. Awaiting final approval.',
        isSample: true,
      },
      {
        applicationId: 'SPEI-2026-1003',
        courseId: insertedCourses[6].id, // Full-stack
        districtId: guwahatiId,
        franchiseId: insertedFranchises[3].id,
        fullName: 'Jitul Deka',
        fatherName: 'Kamal Deka',
        motherName: 'Purnima Deka',
        dob: '2004-11-08',
        gender: 'Male',
        mobile: '9854123456',
        email: 'jitul.sample@example.com',
        address: 'Hatigaon Main Road, Guwahati',
        state: 'Assam',
        districtName: 'Guwahati',
        pinCode: '781038',
        qualification: 'HS Science Passed',
        status: 'submitted',
        remarks: 'Application submitted online. Document verification scheduled.',
        isSample: true,
      },
    ])
    .returning();

  // 6. Sample Enrolled Student
  const insertedStudents = await db
    .insert(students)
    .values([
      {
        enrollmentNo: 'DHB-2026-DCA-041',
        userId: sampleStudentUser.id,
        applicationId: insertedApps[0].id,
        courseId: insertedCourses[4].id,
        districtId: dhubriId,
        franchiseId: insertedFranchises[0].id,
        batchName: '2026-27 Morning Lab Batch A',
        admissionDate: '2026-07-01',
        attendancePercent: 92,
        feeTotal: 4800,
        feePaid: 3200,
        status: 'active',
        idCardIssued: true,
        admitCardIssued: true,
      },
    ])
    .returning();

  const sampleStudent = insertedStudents[0];

  // 7. Sample Payments
  await db.insert(payments).values([
    {
      receiptNo: 'RCPT-2026-8801',
      studentId: sampleStudent.id,
      userId: sampleStudentUser.id,
      districtId: dhubriId,
      franchiseId: insertedFranchises[0].id,
      amountInr: 2000,
      paymentMode: 'Razorpay / UPI',
      transactionRef: 'UPI-4102938471',
      feeType: 'Admission Fee',
      status: 'paid',
      commissionInr: 0,
    },
    {
      receiptNo: 'RCPT-2026-8845',
      studentId: sampleStudent.id,
      userId: sampleStudentUser.id,
      districtId: dhubriId,
      franchiseId: insertedFranchises[0].id,
      amountInr: 1200,
      paymentMode: 'Centre Cash',
      transactionRef: 'DHB-CASH-114',
      feeType: 'Tuition Installment',
      status: 'paid',
      commissionInr: 0,
    },
  ]);

  // 8. Sample Notifications (8 Categories)
  await db.insert(notifications).values([
    {
      title: 'Admissions Open for 2026–27 Academic, Computer & Competitive Batches',
      category: 'Admission',
      summary: 'Online and centre-level applications open across Dhubri HQ and all Assam district hubs.',
      content:
        'Success Point Educational Institute invites applications for School Coaching (Class VIII–X), Higher Secondary (HS), DCA/PGDCA Computer Diplomas, and ADRE/SSC Competitive batches for the 2026–27 session. Apply online to generate your instant Application ID.',
      districtId: dhubriId,
      isPinned: true,
      publishedBy: 'Admissions Office, Dhubri HQ',
      publishedAt: '2026-11-20',
      isActive: true,
    },
    {
      title: 'DCA & PGDCA Winter Practical Examination Schedule Released',
      category: 'Examination',
      summary: 'Admit cards are now downloadable from the Student Dashboard for Semester I & II labs.',
      content:
        'Practical and theory examinations for Diploma in Computer Applications (DCA) and PGDCA batches will be conducted from December 14 to December 21, 2026 across authorized district centres. Students must clear pending tuition installments before downloading admit cards.',
      districtId: dhubriId,
      isPinned: true,
      publishedBy: 'Examination Controller',
      publishedAt: '2026-11-18',
      isActive: true,
    },
    {
      title: 'Assam Merit Scholarship & Fee Concession Test — December 2026',
      category: 'Scholarship',
      summary: 'Up to 50% tuition waiver for meritorious Class X, HS, and economically weaker learners.',
      content:
        'Students residing in Dhubri, South Salmara-Mankachar, Kokrajhar, Bongaigaon, and Goalpara can appear in the annual Success Point Merit Scholarship Aptitude Test on December 10, 2026.',
      isPinned: false,
      publishedBy: 'Scholarship Cell',
      publishedAt: '2026-11-15',
      isActive: true,
    },
    {
      title: 'ADRE Grade III & IV Mock Test Series — Result & Rank List Published',
      category: 'Result',
      summary: 'Check full-length OMR mock test scores and state-level rank percentiles in your portal.',
      content:
        'Results for Mock Test #08 conducted across Dhubri, Bongaigaon, and Guwahati centres have been published. Top 20 scorers receive special interview mentorship.',
      isPinned: false,
      publishedBy: 'Competitive Exam Cell',
      publishedAt: '2026-11-12',
      isActive: true,
    },
    {
      title: 'Assam State Career Guidance & Skill Placement Seminar in Dhubri',
      category: 'Event',
      summary: 'Free seminar on Digital Careers, Teaching Skills & Distance University Guidance.',
      content:
        'Join faculty mentors and industry guests at the Dhubri Auditorium on December 5, 2026 at 10:30 AM for an interactive career workshop open to students and parents.',
      districtId: dhubriId,
      isPinned: false,
      publishedBy: 'Event Committee',
      publishedAt: '2026-11-10',
      isActive: true,
    },
    {
      title: 'Lachit Divas & Regional Holiday Notice',
      category: 'Holiday',
      summary: 'All offline classrooms remain closed on observed state holiday; online portal active 24/7.',
      content:
        'Offline classes at Dhubri HQ and Assam district centres will observe the state holiday schedule. Online study materials and assignment portals remain accessible.',
      isPinned: false,
      publishedBy: 'Administration',
      publishedAt: '2026-11-08',
      isActive: true,
    },
    {
      title: 'Assam Job & Recruitment Alert: Computer Operator & Teaching Vacancies',
      category: 'Job',
      summary: 'Curated monthly bulletin of regional office, banking, and school assistant openings.',
      content:
        'DCA/PGDCA graduates and competitive batch alumni can review verified regional openings and CV preparation workshops via the Career Updates desk.',
      isPinned: false,
      publishedBy: 'Placement & Career Desk',
      publishedAt: '2026-11-05',
      isActive: true,
    },
  ]);

  // 9. Sample Gallery Items
  await db.insert(galleryItems).values([
    {
      title: 'Dhubri Head Office Campus & Academic Block',
      category: 'Campus',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/hero_campus_1795701927746.jpg',
      caption: 'Students arriving for morning academic sessions at our Dhubri campus.',
      eventDate: '2026-10-14',
    },
    {
      title: 'Modern Computer & IT Skill Laboratory',
      category: 'Student Activities',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/computer_lab_1795701928913.jpg',
      caption: 'DCA and Full-Stack Web students practicing database & coding exercises.',
      eventDate: '2026-10-22',
    },
    {
      title: 'Assam Career Counselling & NEP 2020 Seminar',
      category: 'Seminar',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/seminar_hall_1795701929360.jpg',
      caption: 'Faculty addressing students and parents on higher secondary and degree pathways.',
      eventDate: '2026-11-02',
    },
    {
      title: 'Annual Convocation & Skill Certificate Distribution',
      category: 'Certificate Distribution',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/graduation_ceremony_1795701929950.jpg',
      caption: 'Graduating skill and computer diploma scholars receiving verified certificates.',
      eventDate: '2026-09-28',
    },
  ]);

  // 10. Study Materials, Assignments, Exams, Attendance, Certificates
  await db.insert(studyMaterials).values([
    {
      courseId: insertedCourses[4].id,
      title: 'Module 1: Tally Prime GST Ledger & Voucher Practical Handbook',
      materialType: 'PDF Notes',
      description: 'Step-by-step GST invoice creation, ledger reconciliation, and GSTR-1 summary notes.',
      resourceUrl: '#material-tally-gst',
      createdBy: 'Subrata Roy (IT Faculty)',
    },
    {
      courseId: insertedCourses[4].id,
      title: 'Module 2: Advanced Excel Lookup & Pivot Reporting Class',
      materialType: 'Recorded Lecture',
      description: '45-minute recorded demonstration on XLOOKUP, SUMIFS, and business dashboards.',
      resourceUrl: '#lecture-excel-pivot',
      createdBy: 'Subrata Roy (IT Faculty)',
    },
    {
      courseId: insertedCourses[4].id,
      title: 'Live Doubt-Clearing Session — Saturdays 4:00 PM IST',
      materialType: 'Live Class Link',
      description: 'Weekly interactive lab troubleshooting session for Dhubri and district learners.',
      resourceUrl: '#live-class-saturday',
      createdBy: 'Academic Coordinator',
    },
  ]);

  await db.insert(assignments).values([
    {
      studentId: sampleStudent.id,
      courseId: insertedCourses[4].id,
      title: 'GST Invoice & Trial Balance Practical File',
      submissionNotes: 'Completed 15 sample purchase/sales vouchers and exported Trial Balance.',
      fileName: 'raktim_tally_practical_01.pdf',
      status: 'graded',
      grade: 'A+',
      feedback: 'Accurate GST tax ledger mapping and clean formatting.',
    },
  ]);

  await db.insert(examsAndResults).values([
    {
      studentId: sampleStudent.id,
      courseId: insertedCourses[4].id,
      examName: 'DCA Mid-Term Practical & Theory Evaluation',
      examDate: '2026-10-18',
      examCenter: 'Dhubri Head Office — Lab 1',
      rollNumber: 'SPEI-DCA-26041',
      maxMarks: 100,
      obtainedMarks: 89,
      grade: 'A+',
      resultStatus: 'passed',
      admitCardCode: 'ADMIT-2026-4101',
    },
    {
      studentId: sampleStudent.id,
      courseId: insertedCourses[4].id,
      examName: 'DCA Final Comprehensive Examination',
      examDate: '2026-12-16',
      examCenter: 'Dhubri Head Office — Hall B',
      rollNumber: 'SPEI-DCA-26041',
      maxMarks: 100,
      obtainedMarks: 0,
      grade: 'Pending',
      resultStatus: 'scheduled',
      admitCardCode: 'ADMIT-2026-4199',
    },
  ]);

  await db.insert(certificates).values([
    {
      certificateNo: 'SPEI-CERT-2026-0041',
      verificationHash: 'VRF-DHB-94A2-881C',
      studentId: sampleStudent.id,
      courseId: insertedCourses[4].id,
      districtId: dhubriId,
      franchiseId: insertedFranchises[0].id,
      studentName: 'Raktim Roy',
      courseTitle: 'Office Productivity & Tally GST Proficiency (Phase I)',
      grade: 'A+',
      issueDate: '2026-10-25',
      status: 'issued',
    },
  ]);

  await db.insert(attendanceLogs).values([
    {
      studentId: sampleStudent.id,
      date: '2026-11-24',
      status: 'present',
      markedBy: 'Subrata Roy',
      remarks: 'Attended Tally Lab session',
    },
    {
      studentId: sampleStudent.id,
      date: '2026-11-25',
      status: 'present',
      markedBy: 'Subrata Roy',
      remarks: 'Attended Excel Pivot practical',
    },
  ]);

  await db.insert(staffTasks).values([
    {
      assignedToUserId: sampleStaffUser.id,
      title: 'Verify pending HS & ADRE admission documents for Dhubri Batch',
      description: 'Cross-check uploaded marksheets and photo IDs for new November applicants.',
      priority: 'high',
      dueDate: '2026-11-30',
      status: 'in_progress',
    },
    {
      assignedToUserId: sampleStaffUser.id,
      title: 'Update December DCA Practical Lab seating chart',
      description: 'Assign lab stations for 45 examinees at Dhubri HQ Lab 1 & Lab 2.',
      priority: 'normal',
      dueDate: '2026-12-05',
      status: 'pending',
    },
  ]);

  await db.insert(supportTickets).values([
    {
      ticketNo: 'TKT-2026-301',
      userId: sampleStudentUser.id,
      role: 'student',
      subject: 'Request for printed ID Card collection timing',
      category: 'Documents & ID Card',
      message: 'When can I collect my laminated student ID card from the Dhubri front office?',
      status: 'resolved',
      adminReply: 'Your ID card is ready at Counter 2 (Mon–Sat, 10:00 AM to 4:00 PM). You can also download the digital copy anytime.',
      districtId: dhubriId,
    },
  ]);

  await db.insert(enquiries).values([
    {
      name: 'Bhabani Prasad Nath',
      mobile: '9435188201',
      email: 'bhabani.nath@example.com',
      districtName: 'Goalpara',
      subject: 'Franchise Partner Enquiry — Lakhipur Town',
      message: 'Interested in opening an authorized Success Point computer & coaching centre in Lakhipur, Goalpara.',
      source: 'franchise_enquiry',
      status: 'new',
    },
  ]);

  await db.insert(blogPosts).values([
    {
      slug: 'how-to-prepare-for-adre-grade-3-4-assam',
      title: 'Structured 90-Day Roadmap for ADRE Grade III & IV Examinations',
      category: 'Competitive Exams',
      excerpt:
        'How Assam aspirants can balance Assam History, Quantitative Aptitude, and weekly OMR time management without burnout.',
      content:
        'Preparing for Assam Direct Recruitment requires disciplined daily practice across four pillars: Quantitative Aptitude, Reasoning, General English, and Assam-specific General Knowledge. Start with concept mastery in the first 45 days, then transition to timed 120-minute OMR/CBT mock tests every weekend.',
      authorName: 'Academic Faculty Team, Dhubri',
      publishedAt: '2026-11-14',
    },
    {
      slug: 'nep-2020-fyugp-guide-for-assam-students',
      title: 'Understanding FYUGP Under NEP 2020 for Assam College Entrants',
      category: 'Higher Education',
      excerpt:
        'A clear guide to Major, Minor, IDC, and Skill Enhancement Courses for students entering college after HS.',
      content:
        'With the Four Year Undergraduate Programme (FYUGP) adopted across Assam universities, students choose Major and Minor disciplines alongside Skill Enhancement Courses (SEC). Selecting complementary computer and analytical skills early helps graduates stand out in both public recruitment and private careers.',
      authorName: 'Dr. Anirban Choudhury',
      publishedAt: '2026-11-05',
    },
    {
      slug: 'verified-distance-education-checklist',
      title: 'Checklist Before Enrolling in Open & Distance Education Programs',
      category: 'Education Consultancy',
      excerpt:
        'Why verifying UGC-DEB recognition and university authorization protects your academic future.',
      content:
        'Working learners should always verify that their chosen Open or Distance Learning (ODL) university holds active statutory recognition for that specific academic session. Success Point provides transparent guidance and documentation support while degrees are awarded exclusively by recognized universities.',
      authorName: 'Counselling Desk, Success Point',
      publishedAt: '2026-10-29',
    },
  ]);

  await db.insert(siteSettings).values([
    {
      key: 'institution_profile',
      value: {
        name: 'Success Point Educational Institute',
        tagline: 'Academic Excellence, Computer Skills & Career Guidance Across Assam',
        headOfficeAddress: 'GTB Road, Ward No. 12, Near Circuit House, Dhubri, Assam 783301',
        phone: '+91 3662 230410',
        whatsapp: '919435011223',
        email: 'admissions@successpointedu.in',
        workingHours: 'Monday – Saturday: 8:30 AM – 6:30 PM IST',
        announcementText:
          'Admissions Open 2026–27: School, HS, College Coaching, DCA/PGDCA, Skill Development & ADRE Competitive Batches across Dhubri & Assam.',
        complianceNotice:
          'Success Point Educational Institute provides academic coaching, computer & vocational skill training, and transparent educational consultancy. Statutory degrees are awarded solely by recognized universities/boards.',
      },
    },
  ]);

  await db.insert(auditLogs).values([
    {
      actorEmail: 'system',
      action: 'DATABASE_SEEDED',
      entityType: 'system',
      entityId: 'initial',
      details: 'Initial sample catalog, 11 districts, 11 course categories, and preview records created.',
    },
  ]);

  await seedAdvancedModules();
}

const DEFAULT_SVG_LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="20" fill="#0B1E3D"/><circle cx="60" cy="60" r="46" fill="none" stroke="#3B82F6" stroke-width="3"/><path d="M60 24L22 42l38 18 38-18-38-18zm-24 28v24c0 9 11 16 24 16s24-7 24-16V52L60 64 36 52z" fill="#FFFFFF"/><text x="60" y="106" text-anchor="middle" fill="#93C5FD" font-family="sans-serif" font-size="10" font-weight="bold">SUCCESS POINT</text></svg>`;
const DEFAULT_SEAL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="54" fill="none" stroke="#1D4ED8" stroke-width="4" stroke-dasharray="4 2"/><circle cx="60" cy="60" r="42" fill="none" stroke="#0B1E3D" stroke-width="2"/><text x="60" y="54" text-anchor="middle" fill="#0B1E3D" font-family="sans-serif" font-size="9" font-weight="bold">SUCCESS POINT</text><text x="60" y="67" text-anchor="middle" fill="#1D4ED8" font-family="sans-serif" font-size="8" font-weight="bold">DHUBRI · ASSAM</text><text x="60" y="80" text-anchor="middle" fill="#475569" font-family="sans-serif" font-size="7">VERIFIED SEAL</text></svg>`;
const DEFAULT_SIGNATURE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 70"><path d="M18 48 C 35 15, 50 58, 68 35 C 78 22, 85 52, 102 36 C 118 22, 130 48, 152 38 C 170 30, 185 44, 202 32" fill="none" stroke="#0B1E3D" stroke-width="2.6" stroke-linecap="round"/><line x1="16" y1="56" x2="204" y2="56" stroke="#94A3B8" stroke-width="1"/><text x="110" y="66" text-anchor="middle" fill="#334155" font-family="sans-serif" font-size="8" font-weight="bold">Dr. Anirban Choudhury · Director</text></svg>`;

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

async function seedAdvancedModules(): Promise<void> {
  // A. Document Templates
  const existingTemplates = await db.select({ value: count() }).from(documentTemplates);
  if ((existingTemplates[0]?.value ?? 0) === 0) {
    await db.insert(documentTemplates).values([
      {
        templateType: 'id_card',
        title: 'Official Student Identity Card',
        paperSize: 'CR80',
        orientation: 'landscape',
        accentColor: '#1D4ED8',
        borderColor: '#0B1E3D',
        fontFamily: 'helvetica',
        headerText: 'SUCCESS POINT EDUCATIONAL INSTITUTE · DHUBRI, ASSAM',
        footerText: 'Valid at Dhubri HQ & Authorized District Centres · Report loss immediately.',
        signatoryTitle: 'Registrar / Head Office',
      },
      {
        templateType: 'admit_card',
        title: 'Official Examination Admit Card',
        paperSize: 'A4',
        orientation: 'portrait',
        accentColor: '#1D4ED8',
        borderColor: '#0B1E3D',
        fontFamily: 'helvetica',
        headerText: 'SUCCESS POINT EDUCATIONAL INSTITUTE · EXAMINATION CONTROLLER CELL',
        footerText: 'Report 30 minutes prior to scheduled timing with original Photo ID.',
        signatoryTitle: 'Controller of Examinations',
      },
      {
        templateType: 'marksheet',
        title: 'Statement of Marks & Academic Evaluation',
        paperSize: 'A4',
        orientation: 'portrait',
        accentColor: '#1D4ED8',
        borderColor: '#0B1E3D',
        fontFamily: 'times',
        headerText: 'SUCCESS POINT EDUCATIONAL INSTITUTE · ASSESSMENT & EVALUATION BOARD',
        footerText: 'Institutional Evaluation Record. Verify authenticity via QR hash at successpointedu.in.',
        signatoryTitle: 'Controller of Examinations',
      },
      {
        templateType: 'migration',
        title: 'Institutional Migration / Transfer Certificate',
        paperSize: 'A4',
        orientation: 'portrait',
        accentColor: '#0B1E3D',
        borderColor: '#1E3A8A',
        fontFamily: 'times',
        headerText: 'SUCCESS POINT EDUCATIONAL INSTITUTE · DHUBRI, ASSAM 783301',
        footerText: 'Issued only for authorized institute programs; statutory university migrations require university referral.',
        signatoryTitle: 'Director & Examination Controller',
      },
      {
        templateType: 'certificate',
        title: 'Certificate of Program Completion & Training',
        paperSize: 'A4',
        orientation: 'landscape',
        accentColor: '#1D4ED8',
        borderColor: '#0B1E3D',
        fontFamily: 'times',
        headerText: 'SUCCESS POINT EDUCATIONAL INSTITUTE · ASSAM MULTI-DISTRICT NETWORK',
        footerText: 'Institutional Skill & Academic Certificate — not a statutory university degree.',
        signatoryTitle: 'Director, Success Point',
      },
      {
        templateType: 'registration',
        title: 'Student Registration & Admission Confirmation',
        paperSize: 'A4',
        orientation: 'portrait',
        accentColor: '#1D4ED8',
        borderColor: '#0B1E3D',
        fontFamily: 'helvetica',
        headerText: 'SUCCESS POINT EDUCATIONAL INSTITUTE · ADMISSIONS REGISTRAR',
        footerText: 'Retain this registration certificate for library, lab, and portal verification.',
        signatoryTitle: 'Admission Officer',
      },
      {
        templateType: 'official_letter',
        title: 'Official Institutional Memorandum / Referral Letter',
        paperSize: 'A4',
        orientation: 'portrait',
        accentColor: '#0B1E3D',
        borderColor: '#334155',
        fontFamily: 'times',
        headerText: 'OFFICE OF THE DIRECTOR · SUCCESS POINT EDUCATIONAL INSTITUTE, DHUBRI',
        footerText: 'GTB Road, Ward No. 12, Near Circuit House, Dhubri, Assam 783301',
        signatoryTitle: 'Director, Success Point',
      },
    ]);
  }

  // B. Branding Library
  const existingBranding = await db.select({ value: count() }).from(brandingAssets);
  if ((existingBranding[0]?.value ?? 0) === 0) {
    const logoUri = svgToDataUri(DEFAULT_SVG_LOGO);
    const sealUri = svgToDataUri(DEFAULT_SEAL_SVG);
    const sigUri = svgToDataUri(DEFAULT_SIGNATURE_SVG);
    await db.insert(brandingAssets).values([
      { slot: 'main_logo', label: 'Primary Website Header Logo', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'transparent_logo', label: 'Transparent Watermark Logo', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'svg_logo', label: 'Vector SVG Institution Crest', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'favicon', label: 'Browser Favicon Icon', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'official_seal', label: 'Official Institution Rubber Seal', mimeType: 'image/svg+xml', dataUri: sealUri, updatedBy: 'system' },
      { slot: 'authorized_signature', label: 'Authorized Signatory Digital Signature', mimeType: 'image/svg+xml', dataUri: sigUri, updatedBy: 'system' },
      { slot: 'website_banner', label: 'Home Hero Campus Banner', mimeType: 'image/jpeg', dataUri: '/src/assets/images/hero_campus_1795701927746.jpg', updatedBy: 'system' },
      { slot: 'login_logo', label: 'Portal Login Crest', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'student_logo', label: 'Student Dashboard Crest', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'certificate_logo', label: 'Certificate Header Logo', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'id_card_logo', label: 'Student ID Card Logo', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'admit_card_logo', label: 'Admit Card Header Logo', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
      { slot: 'marksheet_logo', label: 'Marksheet Header Logo', mimeType: 'image/svg+xml', dataUri: logoUri, updatedBy: 'system' },
    ]);
  }

  // C. Testimonials
  const existingTestimonials = await db.select({ value: count() }).from(testimonials);
  if ((existingTestimonials[0]?.value ?? 0) === 0) {
    await db.insert(testimonials).values([
      {
        studentName: 'Raktim Roy',
        courseTitle: 'Diploma in Computer Applications (DCA)',
        districtName: 'Dhubri',
        quote: 'Practical lab classes on Tally Prime GST and Excel gave me confidence to manage accounts for local businesses in Dhubri.',
        rating: 5,
      },
      {
        studentName: 'Farhana Begum',
        courseTitle: 'ADRE Grade III & IV Competitive Batch',
        districtName: 'Goalpara',
        quote: 'Weekly OMR mock tests and Assam history notes kept my preparation disciplined and structured.',
        rating: 5,
      },
      {
        studentName: 'Pranjal Barman',
        courseTitle: 'Higher Secondary (HS) Coaching',
        districtName: 'Barpeta',
        quote: 'Individual doubt clearing and regular mock tests improved my HS board scores significantly.',
        rating: 5,
      },
    ]);
  }

  // D. ID Sequences & Enrich Sample Student Record
  const existingSeqs = await db.select({ value: count() }).from(idSequences);
  if ((existingSeqs[0]?.value ?? 0) === 0) {
    await db.insert(idSequences).values([
      { prefix: 'SPI/DHB/2026', lastSeq: 1 },
      { prefix: 'USER/SA', lastSeq: 1 },
      { prefix: 'USER/STU/2026', lastSeq: 1 },
      { prefix: 'USER/STA', lastSeq: 1 },
      { prefix: 'USER/FR/2026', lastSeq: 1 },
      { prefix: 'USER/DC', lastSeq: 1 },
    ]);
  }

  const allStudents = await db.select().from(students).limit(20);
  if (allStudents.length > 0 && !allStudents[0].registrationNo) {
    await db
      .update(students)
      .set({
        enrollmentNo: 'SPI/DHB/2026/00001',
        registrationNo: 'REG-DHB-2026-0001',
        admissionNo: 'ADM-2026-0001',
        rollNumber: 'SPEI-DCA-26041',
        courseCode: 'SPI-DCA-05',
        academicSession: '2026-27',
        centreCode: 'DHB-HQ',
        fatherName: 'Bhabesh Roy',
        motherName: 'Minoti Roy',
        dob: '2006-05-14',
        gender: 'Male',
        address: 'Bidhapara Ward 6, Dhubri',
        districtName: 'Dhubri',
        state: 'Assam',
        pinCode: '783301',
        mobile: '9864011220',
        email: 'sample.student@successpointedu.in',
        qualification: 'HSLC Passed (SEBA)',
      })
      .where(eq(students.id, allStudents[0].id));
  }

  // D2. Backfill new multi-user RBAC & profile columns for any pre-existing rows
  const allStudentsFull = await db.select().from(students);
  const allAppsForSync = await db.select().from(applications);
  const appById = new Map(allAppsForSync.map((a) => [a.id, a]));
  const allExamsForSync = await db.select().from(examsAndResults);
  for (const stu of allStudentsFull) {
    if (!stu.rollNumber || !stu.dob || !stu.motherName || !stu.email) {
      const linkedApp = stu.applicationId ? appById.get(stu.applicationId) : undefined;
      const linkedExam = allExamsForSync.find((e) => e.studentId === stu.id);
      await db
        .update(students)
        .set({
          rollNumber: stu.rollNumber || linkedExam?.rollNumber || `ROLL-2026-${String(stu.id).padStart(5, '0')}`,
          motherName: stu.motherName || linkedApp?.motherName || 'Guardian',
          dob: stu.dob || linkedApp?.dob || '2006-05-14',
          gender: stu.gender || linkedApp?.gender || 'Male',
          address: stu.address || linkedApp?.address || 'Dhubri, Assam',
          districtName: stu.districtName || linkedApp?.districtName || 'Dhubri',
          state: stu.state || linkedApp?.state || 'Assam',
          pinCode: stu.pinCode || linkedApp?.pinCode || '783301',
          mobile: stu.mobile || linkedApp?.mobile || '9864011220',
          email: stu.email || linkedApp?.email || '',
          qualification: stu.qualification || linkedApp?.qualification || 'HSLC Passed',
        })
        .where(eq(students.id, stu.id));
    }
  }

  const allUsersForBackfill = await db.select().from(users);
  const rolePrefixMap: Record<string, string> = {
    super_admin: 'SPI/SA',
    admin: 'SPI/ADM',
    state_admin: 'SPI/ADM',
    franchise: 'SPI/FR/2026',
    student: 'SPI/STU/2026',
    exam_controller: 'SPI/EXM',
    office_manager: 'SPI/OFF',
    admission_officer: 'SPI/ADO',
    accountant: 'SPI/ACC',
    district_coordinator: 'SPI/DC',
    staff: 'SPI/STA',
  };
  const roleDeptMap: Record<string, { dept: string; desig: string }> = {
    super_admin: { dept: 'Head Office Governance', desig: 'Super Administrator' },
    admin: { dept: 'Central Administration', desig: 'Institute Administrator' },
    state_admin: { dept: 'Central Administration', desig: 'Institute Administrator' },
    franchise: { dept: 'Authorized Franchise Network', desig: 'Franchise Centre Director' },
    student: { dept: 'Student Academic Portal', desig: 'Enrolled Student' },
    exam_controller: { dept: 'Examination & Evaluation Cell', desig: 'Examination Controller' },
    office_manager: { dept: 'Head Office Operations', desig: 'Office Manager' },
    admission_officer: { dept: 'Admissions & Counselling Desk', desig: 'Admission Officer' },
    accountant: { dept: 'Finance & Accounts Department', desig: 'Chief Accountant' },
    district_coordinator: { dept: 'District Coordination Cell', desig: 'District Coordinator' },
    staff: { dept: 'Academic & Administrative Staff', desig: 'Staff Officer' },
  };
  const usedUsernames = new Set(allUsersForBackfill.map((u) => u.username).filter(Boolean));
  for (const u of allUsersForBackfill) {
    if (!u.userCode || !u.username || u.department === 'General' || !u.designation) {
      const prefix = rolePrefixMap[u.role] || 'SPI/USR';
      const padLen = u.role === 'student' ? 5 : 4;
      const computedCode = u.userCode || `${prefix}/${String(u.id).padStart(padLen, '0')}`;
      let baseUsername = u.username || u.email.split('@')[0].replace(/[^a-z0-9_]/gi, '').toLowerCase() || `user${u.id}`;
      if (!u.username) {
        let candidate = baseUsername;
        let suffix = 1;
        while (usedUsernames.has(candidate)) {
          candidate = `${baseUsername}${suffix++}`;
        }
        baseUsername = candidate;
        usedUsernames.add(baseUsername);
      }
      const meta = roleDeptMap[u.role] || { dept: 'Administration', desig: 'Member' };
      await db
        .update(users)
        .set({
          userCode: computedCode,
          username: baseUsername,
          department: !u.department || u.department === 'General' ? meta.dept : u.department,
          designation: u.designation || meta.desig,
        })
        .where(eq(users.id, u.id));
    }
  }

  const allFranchisesForBackfill = await db.select().from(franchises);
  const refreshedUsers = await db.select().from(users);
  for (const f of allFranchisesForBackfill) {
    if (!f.franchiseCodeId || !f.ownerUserId) {
      const distShort = (f.districtName || 'DHB').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'DHB';
      const codeId = f.franchiseCodeId || `SPI/${distShort}/FR/2026/${String(f.id).padStart(4, '0')}`;
      const owner = refreshedUsers.find((u) => u.franchiseId === f.id || u.email.toLowerCase() === f.email.toLowerCase());
      await db
        .update(franchises)
        .set({
          franchiseCodeId: codeId,
          ownerUserId: f.ownerUserId ?? owner?.id ?? null,
        })
        .where(eq(franchises.id, f.id));
    }
  }

  // E. Enrich Sample Exams with Subject-wise Marksheet + Sample Marksheet Number
  const allExams = await db.select().from(examsAndResults);
  for (const ex of allExams) {
    if (!ex.subjects || ex.subjects.length === 0) {
      const isPassed = ex.resultStatus === 'passed' || ex.resultStatus === 'published';
      await db
        .update(examsAndResults)
        .set({
          academicSession: '2026-27',
          examTiming: '10:00 AM – 01:00 PM IST',
          subjects: [
            { name: 'Computer Fundamentals & OS', maxMarks: 25, passingMarks: 10, obtainedMarks: isPassed ? 23 : 0 },
            { name: 'MS Office & Spreadsheet Analytics', maxMarks: 25, passingMarks: 10, obtainedMarks: isPassed ? 22 : 0 },
            { name: 'Tally Prime & GST Accounting', maxMarks: 25, passingMarks: 10, obtainedMarks: isPassed ? 22 : 0 },
            { name: 'Practical Lab & Viva', maxMarks: 25, passingMarks: 10, obtainedMarks: isPassed ? 22 : 0 },
          ],
          passingMarks: 40,
          percentage: isPassed ? 89.0 : 0,
          admitApproved: true,
          resultApproved: isPassed,
          marksheetNo: isPassed ? 'SPI-MKS-2026-0001' : '',
          marksheetVerificationHash: isPassed ? 'MKS-VRF-89A1-2026' : '',
          issuedDate: isPassed ? '2026-10-25' : '',
          isSample: true,
        })
        .where(eq(examsAndResults.id, ex.id));
    }
  }

  // F. Sample Migration Certificate Request (marked SAMPLE)
  const existingMig = await db.select({ value: count() }).from(migrationCertificates);
  if ((existingMig[0]?.value ?? 0) === 0 && allStudents.length > 0) {
    await db.insert(migrationCertificates).values([
      {
        migrationNo: 'SPI-MIG-2026-0001',
        verificationHash: 'MIG-VRF-DHB-2026',
        studentId: allStudents[0].id,
        studentName: 'Raktim Roy',
        fatherName: 'Bhabesh Roy',
        studentCode: 'SPI/DHB/2026/00001',
        registrationNo: 'REG-DHB-2026-0001',
        courseTitle: 'Diploma in Computer Applications (DCA)',
        academicSession: '2026-27',
        lastExamDetails: 'DCA Mid-Term Practical & Theory Evaluation (Passed · 89%)',
        legalMode: 'direct_issue',
        feeCleared: true,
        documentVerified: true,
        status: 'issued',
        issueDate: '2026-11-10',
        authorizedBy: 'Examination Controller, Success Point (Dhubri)',
        remarks: 'SAMPLE Institutional Skill Transfer / Migration record.',
        isSample: true,
      },
    ]);
  }

  // G. Expanded Site Settings (WhatsApp, Security Policy, CMS Content, Theme, SEO, Legal)
  const defaultSettings: Array<{ key: string; value: Record<string, unknown> }> = [
    {
      key: 'whatsapp_config',
      value: {
        enabled: true,
        phoneNumber: '919435011223',
        welcomeTitle: 'Welcome to Success Point Educational Institute!',
        welcomeMessage: 'Looking for admission, courses or educational guidance? Chat with our team on WhatsApp.',
        popupDelaySeconds: 8,
        workingHoursText: 'Mon–Sat · 8:30 AM – 6:30 PM IST (Dhubri HQ)',
        admissionMessage: 'Hello Success Point Admission Desk, I would like admission guidance for the 2026-27 session.',
        courseMessage: 'Hello Success Point, please share course syllabus, fee structure, and batch timings.',
        franchiseMessage: 'Hello Success Point Franchise Team, I am interested in opening an authorized district centre.',
        supportMessage: 'Hello Success Point Student Support, I need assistance with my portal or documents.',
      },
    },
    {
      key: 'security_policy',
      value: {
        inactivityTimeoutMinutes: 10,
        warningBeforeSeconds: 60,
        maxFailedLoginAttempts: 5,
        lockoutDurationMinutes: 15,
        enforceAdmin2FA: true,
        idFormatPattern: 'SPI/{DIST}/{YEAR}/{SEQ5}',
        academicSession: '2026-27',
      },
    },
    {
      key: 'cms_content',
      value: {
        heroEyebrow: 'Dhubri Head Office · Multi-District Network Across Assam',
        heroTitle: 'Quality Coaching, Computer Skills & Transparent Academic Guidance.',
        heroSubtitle:
          'From School & Higher Secondary tuition to DCA/PGDCA computer diplomas, ADRE competitive batches, and university guidance—serving learners across Dhubri and Assam since 2014.',
        aboutSummary:
          'Founded in Dhubri, Assam in 2014, Success Point Educational Institute empowers learners across Assam with structured classroom instruction, practical IT training, and honest academic counselling.',
        visionText:
          'To make high-integrity academic coaching, computer literacy, and career preparation accessible in every district of Assam and Northeast India.',
        missionText:
          'Deliver transparent guidance, skill-first curricula, continuous assessment, and verifiable digital credentials without misleading claims.',
        directorName: 'Dr. Anirban Choudhury',
        directorTitle: 'Founder & Academic Director, Dhubri Head Office',
        directorMessage:
          'Every student from Dhubri to Guwahati deserves structured mentorship, practical digital skills, and honest guidance toward recognized qualifications.',
        admissionNote:
          'Admissions are open for 2026-27 batches. Submit the online form to receive an instant Application ID and automatic Student ID upon approval.',
        footerTagline: 'Serving Dhubri, Kokrajhar, Bongaigaon, Goalpara, Barpeta, Kamrup, Guwahati & Nalbari.',
        facebookUrl: 'https://facebook.com',
        youtubeUrl: 'https://youtube.com',
        instagramUrl: 'https://instagram.com',
        menuOrder: ['home', 'about', 'courses', 'notifications', 'franchise'],
      },
    },
    {
      key: 'theme_config',
      value: {
        primaryNavy: '#0B1E3D',
        accentBlue: '#1D4ED8',
        headingFont: 'Plus Jakarta Sans',
        bodyFont: 'Inter',
      },
    },
    {
      key: 'seo_config',
      value: {
        metaTitle: 'Success Point Educational Institute | Dhubri, Assam',
        metaDescription:
          'Academic coaching, computer courses (DCA, PGDCA, Tally GST), skill development, ADRE competitive prep, and multi-district centres across Assam.',
        keywords: 'Success Point Dhubri, Assam Coaching Institute, DCA PGDCA Dhubri, ADRE Preparation Assam',
      },
    },
    {
      key: 'legal_pages',
      value: {
        privacyPolicy:
          'Success Point Educational Institute collects student personal and academic records strictly for admission processing, examination administration, fee accounting, and QR certificate verification. Records are protected by role-based access and encrypted backups.',
        termsOfService:
          'All skill and coaching certificates represent institutional training completion at Success Point Educational Institute. Statutory board and university degrees are awarded exclusively by recognized statutory bodies.',
      },
    },
  ];

  for (const item of defaultSettings) {
    const exists = await db.select().from(siteSettings).where(eq(siteSettings.key, item.key)).limit(1);
    if (exists.length === 0) {
      await db.insert(siteSettings).values(item);
    }
  }

  // H. Initial CMS Content Version Snapshot
  const existingVersions = await db.select({ value: count() }).from(cmsContentVersions);
  if ((existingVersions[0]?.value ?? 0) === 0) {
    await db.insert(cmsContentVersions).values({
      sectionKey: 'cms_content',
      versionNo: 1,
      data: defaultSettings[2].value,
      summary: 'Initial published CMS homepage, About, Vision/Mission & footer configuration',
      publishedBy: 'system',
    });
  }

  // I. Initial Encrypted Verification Backup
  const existingBackups = await db.select({ value: count() }).from(databaseBackups);
  if ((existingBackups[0]?.value ?? 0) === 0) {
    const sampleSnapshot = {
      exportedAt: new Date().toISOString(),
      institution: 'Success Point Educational Institute',
      note: 'Initial baseline encrypted snapshot',
    };
    const { encryptedPayload, checksumSha256 } = encryptBackupPayload(sampleSnapshot);
    await db.insert(databaseBackups).values({
      backupCode: 'BKP-2026-INIT-01',
      backupType: 'scheduled_daily',
      recordCounts: { districts: 11, courses: 11, students: allStudents.length || 1 },
      checksumSha256,
      encryptedPayload,
      createdBy: 'automated_backup_scheduler',
      status: 'verified',
      lastTestedAt: new Date(),
    });
  }
}


