/**
 * FişAnalytics — Developer Roster Configuration
 *
 * HOW TO ADD REAL PHOTOS & PROFILE LINKS:
 * 1. Place portrait photos inside `assets/team/`:
 *      - assets/team/mohamed.jpg
 *      - assets/team/ozgur.jpg
 *      - assets/team/metahan.jpg
 *    (Recommended: vertical or square high-resolution portraits with head centered in the upper half.)
 * 2. Update each developer's `github` and `linkedin` URLs below.
 * 3. You may also adjust roles, bios, or engineering focus values at any time.
 */

window.FIS_TEAM = [
  {
    id: 'mohamed',
    code: '01',
    shortName: 'Mohamed Abdou',
    fullName: 'Mohamed G.E.A.E Abdou',
    initials: 'MA',
    photo: 'assets/team/mohamed.webp?v=2',
    palette: {
      bgTop: '#102d4f',
      bgBottom: '#0a1d35',
      accent: '#1ea350',
      grid: 'rgba(126, 226, 163, 0.14)'
    },
    role: {
      en: 'Systems Engineer',
      tr: 'Sistem Mühendisi'
    },
    bio: {
      en: 'A senior in Software and Electrical-Electronics Engineering who wants to leave a positive touch in the world. He is interested in building end-to-end systems and adding AI automation effectively to make lives easier.',
      tr: 'Dünyada olumlu bir iz bırakmak isteyen Yazılım ve Elektrik-Elektronik Mühendisliği son sınıf öğrencisi. Yaşamları kolaylaştırmak için uçtan uca sistemler kurmaya ve yapay zeka otomasyonunu etkili şekilde entegre etmeye odaklanır.'
    },
    contribution: {
      en: 'Led the team, rolled out the AI engine, and handled system interfacing.',
      tr: 'Ekibe liderlik etti, yapay zeka motorunu ve sistem arayüz entegrasyonunu geliştirdi.'
    },
    stats: [
      { label: { en: 'Frontend & Interface', tr: 'Ön Yüz ve Arayüz' }, value: 94 },
      { label: { en: 'System Architecture', tr: 'Sistem Mimarisi' }, value: 92 },
      { label: { en: 'API Orchestration', tr: 'API Orkestrasyonu' }, value: 88 },
      { label: { en: 'Deployment & DevOps', tr: 'Dağıtım ve DevOps' }, value: 91 }
    ],
    github: 'https://github.com/MoAb-01',
    linkedin: 'https://www.linkedin.com/in/contact-mohamed-abdou/'
  },
  {
    id: 'ozgur',
    code: '02',
    shortName: 'Özgür Umut Pirinç',
    fullName: 'Özgür Umut Pirinç',
    initials: 'ÖP',
    photo: 'assets/team/ozgur.webp?v=1',
    palette: {
      bgTop: '#0e3628',
      bgBottom: '#081e1c',
      accent: '#27b860',
      grid: 'rgba(134, 239, 172, 0.14)'
    },
    role: {
      en: 'Vision Engineer',
      tr: 'Görü Mühendisi'
    },
    bio: {
      en: 'Senior Computer Engineer',
      tr: 'Bilgisayar Mühendisliği Son Sınıf Öğrencisi'
    },
    contribution: {
      en: 'Builds the computer vision and multimodal classification pipeline.',
      tr: 'Bilgisayarlı görü ve çok modlu sınıflandırma hattını geliştirir.'
    },
    stats: [
      { label: { en: 'Computer Vision (OpenCV)', tr: 'Bilgisayarlı Görü (OpenCV)' }, value: 95 },
      { label: { en: 'OCR & Spatial Parsing', tr: 'OCR ve Uzamsal Ayrıştırma' }, value: 93 },
      { label: { en: 'ONNX INT8 Inference', tr: 'ONNX INT8 Çıkarım' }, value: 92 },
      { label: { en: 'Confidence Calibration', tr: 'Güven Skoru Kalibrasyonu' }, value: 89 }
    ],
    github: 'https://github.com/ozgurumutpirinc',
    linkedin: 'https://www.linkedin.com/in/ozgur-umut-pirinc/'
  },
  {
    id: 'metahan',
    code: '03',
    shortName: 'Metahan Orhan',
    fullName: 'Metahan Orhan',
    initials: 'MO',
    photo: 'assets/team/metahan.webp?v=1',
    palette: {
      bgTop: '#163547',
      bgBottom: '#0a1c28',
      accent: '#189b49',
      grid: 'rgba(125, 211, 252, 0.13)'
    },
    role: {
      en: 'Backend & Verification Engineer',
      tr: 'Arka Uç ve Doğrulama Mühendisi'
    },
    bio: {
      en: 'Senior Computer Engineer',
      tr: 'Bilgisayar Mühendisliği Son Sınıf Öğrencisi'
    },
    contribution: {
      en: 'Designs the FastAPI gateway and deterministic arithmetic verification.',
      tr: 'FastAPI ağ geçidini ve deterministik aritmetik doğrulamayı tasarlar.'
    },
    stats: [
      { label: { en: 'PostgreSQL 16 & SQL Views', tr: 'PostgreSQL 16 & SQL' }, value: 95 },
      { label: { en: 'FastAPI & Validation', tr: 'FastAPI ve Doğrulama' }, value: 93 },
      { label: { en: 'KDV Arithmetic Logic', tr: 'KDV Matematik Denetimi' }, value: 94 },
      { label: { en: 'Storage & Isolation (MinIO)', tr: 'Depolama ve İzolasyon' }, value: 90 }
    ],
    github: 'https://github.com/metahanorhan',
    linkedin: 'https://www.linkedin.com/in/metahanorhan/'
  }
];
