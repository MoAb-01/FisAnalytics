/* ==========================================================================
   FişAnalytics — Interactive Project Showcase Controller
   Zero external frameworks. Pure, deterministic vanilla JavaScript.
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. Bilingual Copy Dictionary (EN default / TR synced to official PDF)
     ------------------------------------------------------------------------ */
  const I18N = {
    en: {
      nav_about: 'About',
      nav_news: 'News',
      nav_overview: 'Overview',
      nav_pipeline: 'Pipeline',
      nav_architecture: 'Architecture',
      nav_hero: 'Benchmarks',
      nav_team: 'Developers',
      nav_legal: 'Data & Privacy',
      nav_cta: 'Meet the Team',
      nav_contact: 'Contact Us',

      hero_eyebrow: '01 / FINANCIAL DOCUMENT INTELLIGENCE — PROJECT PREVIEW',
      hero_title_1: 'From papers to data.',
      hero_title_2: 'Instantly.',
      hero_lead: 'Gather all your data about payments from receipts and gain valuable insights from them.',
      hero_scroll: 'Scroll',
      about_thesis: 'FişAnalytics is a four-layer document analysis system that transforms payment documents into structured, actionable financial insights.',
      for_prefix: 'For',
      tab_org: 'Organizations',
      tab_ind: 'Individuals',
      org_text: 'Save your spendings and analytical details that can benefit you.',
      ind_text: 'Look for your monthly spendings and gain analytical insights to improve your wastes.',
      ai_q_title: "Alright then… Why can't I simply use AI tools to enter the data for me?",
      ai_q_kicker: 'Umm… well because:',
      ai_q_answer: 'Standard multimodal LLMs generate text token by token, causing attention to collapse onto earlier low-information text tokens instead of the image, which triggers possible hallucinations (Huang et al., 2023).',
      ai_q_answer_2: 'Researchers demonstrated that language models can sometimes reproduce memorized training examples, including personal information and other verbatim content.<br>(Carlini et al., 2021)',
      ai_q_outro: 'Have you ever wondered if your financial data is safe with AI?',
      news_title: 'News',
      news_lead: 'Updates, engineering milestones, and notes from the FişAnalytics team.',
      read_more: 'Read post',
      hero_sub: 'FişAnalytics is a four-layer document extraction and relational ledger system built to turn skewed thermal paper receipts into verified KDV (VAT) breakdowns and structured spending analytics.',
      hero_btn_pipeline: 'Explore Processing Steps',
      hero_btn_arch: 'System Architecture',
      spec_1_val: '4 Layers',
      spec_1_lbl: 'Isolated Architecture',
      spec_2_val: 'ONNX INT8',
      spec_2_lbl: 'LayoutLMv3 Engine',
      spec_3_val: 'PostgreSQL 16',
      spec_3_lbl: 'Relational Views',
      spec_4_val: '≥ 0.85',
      spec_4_lbl: 'Confidence Gate',

      telemetry_output: 'Structured Extraction',
      telemetry_chart_title: 'Monthly Category Share (v_category_spending)',

      ov_index: '02 / PROJECT SCOPE',
      ov_title: 'From a paper into records',
      ov_lead: 'Every retail transaction produces a paper or PDF receipt containing item-level prices, merchant identity, timestamps, and tiered KDV tax rates. Most of that economic signal is discarded. FişAnalytics captures, validates, and structures it end-to-end.',
      pillar_1_title: 'Your Data is Safe',
      pillar_1_desc: 'We never store your data. Whatever you have is yours. Incoming data files are all hashed prior to inference to prevent duplicate records, while raw originals persist in S3-compatible MinIO storage under unique UUID document keys.',
      p1_b0_k: 'Why trust us?',
      p1_b0_v: 'Your data and any insights gained are encrypted with AES-256-GCM and unique 64-digit keys.',
      p1_b1_k: 'SHA-256 Deduplication:',
      p1_b1_v: 'Computes a unique file fingerprint before inference to block duplicate uploads.',
      p1_b2_k: 'MinIO Object Storage:',
      p1_b2_v: 'Retains immutable raw receipt originals on an isolated internal volume.',
      pillar_2_title: 'Spatial Multimodal Extraction',
      pillar_2_desc: 'OpenCV captures PDF and images of financial data to extract tokens on a normalized 2D coordinate grid while Quantized ONNX INT8 classifies every field.',
      p2_b1_k: 'OpenCV & PaddleOCR:',
      p2_b1_v: 'Corrects perspective skew and maps extracted text tokens onto a [0, 1000] 2D grid.',
      p2_b2_k: 'ONNX INT8 LayoutLMv3:',
      p2_b2_v: 'Classifies merchants, dates, line items, KDV, and totals independently of UI schemas.',
      pillar_3_title: 'Gain Insights',
      pillar_3_desc: 'The application takes your monthly data and routes it to PostgreSQL analytics, where over time it learns your spending behavior and provides valuable insights.',
      p3_b1_k: 'PostgreSQL 16 Views:',
      p3_b1_v: 'Pre-aggregates category spending and tiered KDV totals automatically every month.',
      p3_b2_k: 'Behavioral Clarity:',
      p3_b2_v: 'Tracks spending trends over time with structured .csv and .json export support.',

      pipe_index: '03 / EXECUTION PIPELINE',
      pipe_title: 'Five deterministic stages from <em>raw capture</em> to SQL insight.',
      pipe_lead: 'Select any stage below to inspect the exact transformations, spatial coordinates, verification rules, and storage contracts governing FişAnalytics.',

      arch_index: '04 / TECH STACK & SCHEMA',
      arch_title: '4 Layers',
      arch_title_rest: 'Layers',
      arch_lead: 'Backend services run on a private Docker Compose bridge network. Only the FastAPI gateway exposes an external HTTPS endpoint with strict CORS permissions for the Netlify frontend.',
      layer_1_tag: 'Layer 01 · Presentation',
      layer_1_title: 'Web Interface',
      layer_1_desc: 'Serves as a user-friendly interface to upload your documents, inspect them, review them, and see insights.',
      layer_2_tag: 'Layer 02 · Application API',
      layer_2_title: 'FastAPI Gateway',
      layer_2_desc: 'Validates file payloads, enforces duplication check algorithms, runs basic calculation reconciliation, and routes receipts below the confidence level threshold to human review.',
      layer_3_tag: 'Layer 03 · Vision & ML',
      layer_3_title: 'AI Extraction Engine',
      layer_3_desc: 'Runs OpenCV contour deskewing, PaddleOCR token & box detection on space, and quantized ONNX INT8 LayoutLMv3 entity classification.',
      layer_4_tag: 'Layer 04 · Storage & Analytics',
      layer_4_title: 'PostgreSQL 16 & MinIO S3',
      layer_4_desc: 'Stores immutable original images in MinIO alongside structured receipt and line-item records, supporting filtered analytics and CSV/JSON exports.',
      node_web: 'Web',
      node_gateway: 'Gateway',
      node_ai: 'AI',
      node_db: 'Database',
      compete_eyebrow: 'HERO AI ENGINE · EARLY PILOT',
      compete_title: 'Competing with big players',
      compete_lead: 'Our local AI engine <strong>HERO</strong> goes head-to-head with rival big AI models on real Turkish receipts — delivering proven lab speed and precision on a standard CPU while keeping your data strictly private.',
      compete_s1_title: 'Faster than DeepSeek-OCR 2',
      compete_s2_title: 'Total & calculation accuracy',
      compete_s3_title: 'Smaller than local AI models',
      compete_cta: 'See benchmarks',
      topo_title: 'Docker Compose Service Isolation & CORS Boundary (DR-1.1 — DR-1.5)',
      schema_heading: 'PostgreSQL 16 Schema Specification',

      dev_index: '05 / ABOUT THE DEVELOPERS',
      dev_title: 'Meet the Team',
      dev_lead: 'Click any adjacent triangle, use the radial switch wheel, or press keys 1, 2, or 3 to transition focus across the FişAnalytics engineering team.',
      dev_hud_hint: 'SWITCH:',
      dev_click_switch: 'Click to Switch',
      dev_active_tag: 'Active Focus',
      dev_stats_head: 'Engineering Contribution Profile',

      legal_index: '06 / TRANSPARENCY & COMPLIANCE',
      legal_title: 'Cookies, data handling, privacy & <em>terms</em>.',
      legal_lead: 'Clear disclosure of what data this static project preview collects (none) and how the full self-hosted FişAnalytics architecture processes receipt records.',
      legal_tab_privacy: 'Data & Privacy',
      legal_tab_cookies: 'Cookies',
      legal_tab_terms: 'Terms of Service',
      legal_banner_left: 'PREVIEW STATUS: STATIC FRONTEND — NO PERSONAL RECEIPT DATA IS STORED ON THIS PREVIEW HOST.',
      legal_banner_right: 'SPEC REF: FR-1.7 / DR-1.2',

      footer_note: 'Project introduction showcase for FişAnalytics — transforming retail payment receipts into verified KDV and spending analytics.',
      footer_col_nav: 'Sections',
      footer_paper: 'Research Paper (PDF)',
      footer_col_team: 'Developers (FR-1.8)',
      footer_test_404: 'Verify 404 Error Page',
      footer_copy: '© 2026 FişAnalytics'
    },
    tr: {
      nav_about: 'Hakkında',
      nav_news: 'Haberler',
      nav_overview: 'Genel Bakış',
      nav_pipeline: 'İşlem Adımları',
      nav_architecture: 'Mimari',
      nav_hero: 'Kıyaslamalar',
      nav_team: 'Geliştiriciler',
      nav_legal: 'Veri & Gizlilik',
      nav_cta: 'Ekibi Tanı',
      nav_contact: 'İletişim',

      hero_eyebrow: '01 / FİNANSAL BELGE ZEKA SİSTEMİ — PROJE ÖNİZLEMESİ',
      hero_title_1: 'Kağıtlardan veriye.',
      hero_title_2: 'Anında.',
      hero_lead: 'Fişlerinizdeki tüm ödeme verilerini bir araya getirin ve bunlardan değerli ekonomik içgörüler elde edin.',
      hero_scroll: 'Aşağı Kaydır',
      about_thesis: 'FişAnalytics, ödeme belgelerini yapılandırılmış ve eyleme dönüştürülebilir finansal içgörülere çeviren dört katmanlı bir belge analiz sistemidir.',
      for_prefix: 'Kimler İçin',
      tab_org: 'Kurumlar',
      tab_ind: 'Bireyler',
      org_text: 'Harcamalarınızı ve işinize yarayacak analitik ayrıntıları düzenli olarak saklayın.',
      ind_text: 'Aylık harcamalarınızı inceleyin ve gereksiz harcamalarınızı azaltmak için analitik içgörüler kazanın.',
      ai_q_title: 'Peki o zaman… Verileri benim yerime yapay zeka araçlarına girdirsem olmaz mı?',
      ai_q_kicker: 'Hımm… şey, çünkü:',
      ai_q_answer: 'Standart çok modlu büyük dil modelleri metni belirteç belirteç üretir; bu da dikkatin görsel yerine önceki düşük bilgili metin belirteçlerine kaymasına ve olası halüsinasyonlara yol açar (Huang vd., 2023).',
      ai_q_answer_2: 'Araştırmacılar, dil modellerinin zaman zaman kişisel bilgiler ve birebir içerikler dahil olmak üzere ezberlenmiş eğitim örneklerini yeniden üretebildiğini göstermiştir.<br>(Carlini vd., 2021)',
      ai_q_outro: 'Finansal verilerinizin yapay zeka ile güvende olup olmadığını hiç merak ettiniz mi?',
      news_title: 'Haberler',
      news_lead: 'FişAnalytics ekibinden güncellemeler, mühendislik notları ve kilometre taşları.',
      read_more: 'Yazıyı oku',
      hero_sub: 'FişAnalytics; eğik termal kâğıt fişleri doğrulanmış KDV dağılımlarına ve yapılandırılmış harcama analizlerine dönüştüren dört katmanlı bir belge çıkarım ve ilişkisel kayıt sistemidir.',
      hero_btn_pipeline: 'İşlem Adımlarını İncele',
      hero_btn_arch: 'Sistem Mimarisi',
      spec_1_val: '4 Katman',
      spec_1_lbl: 'İzole Mimari',
      spec_2_val: 'ONNX INT8',
      spec_2_lbl: 'LayoutLMv3 Motoru',
      spec_3_val: 'PostgreSQL 16',
      spec_3_lbl: 'Analitik Görünümler',
      spec_4_val: '≥ 0.85',
      spec_4_lbl: 'Güven Eşiği',

      telemetry_output: 'Yapılandırılmış Çıkarım',
      telemetry_chart_title: 'Aylık Kategori Dağılımı (v_category_spending)',

      ov_index: '02 / PROJE KAPSAMI',
      ov_title: 'Kâğıttan kayıtlara',
      ov_lead: 'Her perakende işlemi; kalem bazlı fiyatlar, satıcı bilgisi, işlem tarihi ve kademeli KDV oranları içeren bir fiş üretir. FişAnalytics bu veriyi uçtan uca yakalar, doğrular ve analiz edilebilir hale getirir.',
      pillar_1_title: 'Verileriniz Güvende',
      pillar_1_desc: 'Verilerinizi asla saklamayız; sahip olduğunuz her şey yalnızca size aittir. Gelen tüm veri dosyaları mükerrer kayıtları önlemek için çıkarım öncesinde özetlenir; ham orijinaller ise benzersiz UUID belge anahtarları altında S3 uyumlu MinIO deposunda tutulur.',
      p1_b0_k: 'Neden bize güvenmelisiniz?',
      p1_b0_v: 'Verileriniz ve elde edilen tüm içgörüler, AES-256-GCM ve benzersiz 64 haneli anahtarlarla şifrelenir.',
      p1_b1_k: 'SHA-256 Mükerrer Koruması:',
      p1_b1_v: 'Çıkarım öncesinde benzersiz dosya özeti hesaplayarak mükerrer yüklemeleri engeller.',
      p1_b2_k: 'MinIO Nesne Depolama:',
      p1_b2_v: 'Ham fiş görsellerini izole dahili birim üzerinde değişmez şekilde saklar.',
      pillar_2_title: 'Uzamsal Çok Modlu Çıkarım',
      pillar_2_desc: 'OpenCV, finansal verilerin PDF ve görsellerini yakalayarak normalize edilmiş 2B koordinat ölçeğinde belirteçleri çıkarır; Kuantize ONNX INT8 her alanı sınıflandırır.',
      p2_b1_k: 'OpenCV ve PaddleOCR:',
      p2_b1_v: 'Perspektif eğimini düzeltir ve metin belirteçlerini [0, 1000] 2B ölçeğe eşler.',
      p2_b2_k: 'ONNX INT8 LayoutLMv3:',
      p2_b2_v: 'Satıcı, tarih, kalemler, KDV ve toplamları arayüz şemalarından bağımsız sınıflandırır.',
      pillar_3_title: 'İçgörüler Kazanın',
      pillar_3_desc: 'Uygulama aylık verilerinizi PostgreSQL analitik katmanına yönlendirerek zamanla harcama alışkanlıklarınızı analiz eder ve değerli içgörüler sunar.',
      p3_b1_k: 'PostgreSQL 16 Görünümleri:',
      p3_b1_v: 'Her ay kategori bazlı harcamaları ve kademeli KDV toplamlarını otomatik birleştirir.',
      p3_b2_k: 'Harcama Alışkanlığı Analizi:',
      p3_b2_v: 'Zaman içindeki harcama eğilimlerini .csv ve .json dışa aktarım desteğiyle sunar.',

      pipe_index: '03 / İŞLEM HATTI',
      pipe_title: 'Ham görüntüden SQL içgörüsüne <em>beş deterministik</em> adım.',
      pipe_lead: 'FişAnalytics içinde her bir fişin geçirdiği dönüşümleri, uzamsal koordinatları, doğrulama kurallarını ve depolama şemalarını incelemek için bir aşama seçin.',

      arch_index: '04 / TEKNOLOJİ YIĞINI VE ŞEMA',
      arch_title: '4 Katman',
      arch_title_rest: 'Katman',
      arch_lead: 'Arka uç servisleri özel bir Docker Compose köprü ağı üzerinde çalışır. Yalnızca FastAPI ağ geçidi, Netlify ön yüzüne sıkı CORS kurallarıyla dış HTTPS erişimi sunar.',
      layer_1_tag: 'Katman 01 · Sunum',
      layer_1_title: 'Web Arayüzü',
      layer_1_desc: 'Belgelerinizi yükleyebileceğiniz, inceleyebileceğiniz, gözden geçirebileceğiniz ve içgörüleri görebileceğiniz kullanıcı dostu bir arayüz sunar.',
      layer_2_tag: 'Katman 02 · Uygulama API',
      layer_2_title: 'FastAPI Ağ Geçidi',
      layer_2_desc: 'Dosya yüklerini doğrular, mükerrer kontrol algoritmalarını uygular, temel hesaplama tutarlılığını denetler ve güven eşiğinin altındaki belgeleri insan incelemesine yönlendirir.',
      layer_3_tag: 'Katman 03 · Görü & Model',
      layer_3_title: 'Yapay Zeka Çıkarım Motoru',
      layer_3_desc: 'OpenCV kenar ve eğim düzeltme, uzamsal alanda PaddleOCR belirteç ve kutu tespiti ile kuantize ONNX INT8 LayoutLMv3 varlık sınıflandırmasını yürütür.',
      layer_4_tag: 'Katman 04 · Depolama & Analitik',
      layer_4_title: 'PostgreSQL 16 ve MinIO S3',
      layer_4_desc: 'Ham görselleri MinIO üzerinde, yapılandırılmış fiş ve kalem kayıtlarını PostgreSQL 16 üzerinde saklar; filtrelenmiş analiz ve CSV/JSON dışa aktarım sağlar.',
      node_web: 'Web',
      node_gateway: 'Ağ Geçidi',
      node_ai: 'Yapay Zeka',
      node_db: 'Veritabanı',
      compete_eyebrow: 'HERO YAPAY ZEKA MOTORU · ERKEN PİLOT',
      compete_title: 'Büyük oyuncularla rekabet ediyoruz',
      compete_lead: 'Yerel yapay zeka motorumuz <strong>HERO</strong>, gerçek Türkçe fişlerde büyük rakip yapay zeka modelleriyle başa baş yarışır — verilerinizi tamamen gizli tutarken standart bir CPU üzerinde kanıtlanmış hız ve hassasiyet sunar.',
      compete_s1_title: 'DeepSeek-OCR 2’den daha hızlı',
      compete_s2_title: 'Toplam ve hesaplama doğruluğu',
      compete_s3_title: 'Yerel yapay zeka modellerinden daha küçük',
      compete_cta: 'Kıyaslamaları gör',
      topo_title: 'Docker Compose Servis İzolasyonu ve CORS Sınırı (DR-1.1 — DR-1.5)',
      schema_heading: 'PostgreSQL 16 Veritabanı Şeması',

      dev_index: '05 / GELİŞTİRİCİLER HAKKINDA',
      dev_title: 'Ekiple Tanışın',
      dev_lead: 'FişAnalytics geliştirici ekibi arasında geçiş yapmak için yandaki üçgenlere tıklayın, dairesel geçiş tekerini kullanın veya 1, 2, 3 tuşlarına basın.',
      dev_hud_hint: 'GEÇİŞ:',
      dev_click_switch: 'Geçiş İçin Tıkla',
      dev_active_tag: 'Aktif Odak',
      dev_stats_head: 'Mühendislik Katkı Profili',

      legal_index: '06 / ŞEFFAFLIK VE UYUMLULUK',
      legal_title: 'Çerezler, veri işleme, gizlilik ve <em>kullanım koşulları</em>.',
      legal_lead: 'Bu statik proje tanıtım sitesinin hangi verileri sakladığı (hiçbir kişisel veri saklanmaz) ve tam FişAnalytics mimarisinin fiş kayıtlarını nasıl işlediğine dair açık bilgilendirme.',
      legal_tab_privacy: 'Veri ve Gizlilik',
      legal_tab_cookies: 'Çerez Politikası',
      legal_tab_terms: 'Kullanım Koşulları',
      legal_banner_left: 'ÖNİZLEME DURUMU: STATİK ÖN YÜZ — BU TANITIM SİTESİNDE KİŞİSEL FİŞ VERİSİ SAKLANMAZ.',
      legal_banner_right: 'GEREKSİNİM REF: FR-1.7 / DR-1.2',

      footer_note: 'FişAnalytics proje tanıtım önizlemesi — perakende ödeme fişlerini doğrulanmış KDV ve harcama analizlerine dönüştürür.',
      footer_col_nav: 'Bölümler',
      footer_paper: 'Teknik Makale (PDF)',
      footer_col_team: 'Geliştiriciler (FR-1.8)',
      footer_test_404: '404 Hata Sayfasını Test Et',
      footer_copy: '© 2026 FişAnalytics'
    }
  };

  let currentLang = 'en';

  /* ------------------------------------------------------------------------
     2. Hero Live Receipt Telemetry Samples (3 realistic Turkish receipts)
     ------------------------------------------------------------------------ */
  const RECEIPT_SAMPLES = [
    {
      id: 'grocery',
      tab: { en: 'Grocery', tr: 'Market' },
      categoryIdx: 0,
      merchant: 'ANADOLU MARKET A.Ş.',
      date: '12.12.2026 14:28',
      fisNo: 'FİŞ NO: 0418',
      items: [
        { name: 'TAM BUĞDAY EKMEK %1', price: '42.50' },
        { name: 'SÜZME YOĞURT 1KG %1', price: '118.00' },
        { name: 'ZEYTİNYAĞI 1L %10', price: '310.00' }
      ],
      subtotal: '440.54',
      vat: '29.96',
      total: '470.50',
      mathEq: '440.54 + 29.96 = 470.50 TRY',
      status: 'VERIFIED',
      boxes: {
        merchant: { coord: '[118, 62, 882, 128]', conf: '0.98' },
        date:     { coord: '[94, 148, 520, 196]', conf: '0.96' },
        items:    { coord: '[88, 232, 912, 540]', conf: '0.94' },
        vat:      { coord: '[88, 610, 912, 668]', conf: '0.95' },
        total:    { coord: '[88, 680, 912, 748]', conf: '0.99' }
      },
      chart: [86, 54, 42, 31]
    },
    {
      id: 'fuel',
      tab: { en: 'Fuel', tr: 'Akaryakıt' },
      categoryIdx: 1,
      merchant: 'MARMARA PETROL A.Ş.',
      date: '11.12.2026 09:14',
      fisNo: 'FİŞ NO: 8821',
      items: [
        { name: 'KURŞUNSUZ 95 28.4L', price: '1249.60' },
        { name: 'CAM SUYU 2L %20', price: '95.40' }
      ],
      subtotal: '1120.83',
      vat: '224.17',
      total: '1345.00',
      mathEq: '1120.83 + 224.17 = 1345.00 TRY',
      status: 'VERIFIED',
      boxes: {
        merchant: { coord: '[105, 62, 895, 128]', conf: '0.99' },
        date:     { coord: '[94, 148, 520, 196]', conf: '0.97' },
        items:    { coord: '[88, 232, 912, 465]', conf: '0.96' },
        vat:      { coord: '[88, 560, 912, 620]', conf: '0.97' },
        total:    { coord: '[88, 635, 912, 710]', conf: '0.99' }
      },
      chart: [64, 92, 38, 28]
    },
    {
      id: 'dining',
      tab: { en: 'Dining', tr: 'Yemek' },
      categoryIdx: 2,
      merchant: 'KADIKÖY LOKANTASI',
      date: '10.12.2026 19:52',
      fisNo: 'FİŞ NO: 1207',
      items: [
        { name: 'MERCİMEK ÇORBASI %10', price: '110.00' },
        { name: 'IZGARA KÖFTE %10', price: '320.00' },
        { name: 'AYRAN + ÇAY %10', price: '65.00' }
      ],
      subtotal: '450.00',
      vat: '45.00',
      total: '495.00',
      mathEq: '450.00 + 45.00 = 495.00 TRY',
      status: 'NEEDS_REVIEW',
      boxes: {
        merchant: { coord: '[132, 62, 868, 128]', conf: '0.95' },
        date:     { coord: '[94, 148, 520, 196]', conf: '0.93' },
        items:    { coord: '[88, 232, 912, 540]', conf: '0.81' },
        vat:      { coord: '[88, 610, 912, 668]', conf: '0.91' },
        total:    { coord: '[88, 680, 912, 748]', conf: '0.97' }
      },
      chart: [58, 49, 88, 34]
    }
  ];

  /* ------------------------------------------------------------------------
     3. Five-Step Pipeline Specification Data
     ------------------------------------------------------------------------ */
  const PIPELINE_STEPS = [
    {
      idx: '01',
      fr: 'FR-1.1 · FR-2.2 · FR-4.1',
      layer: { en: 'LAYER 1 → LAYER 2 & 4', tr: 'KATMAN 1 → KATMAN 2 & 4' },
      title: { en: 'Upload & SHA-256 Deduplication', tr: 'Yükleme ve SHA-256 Mükerrer Kontrolü' },
      summary: {
        en: 'Validates .jpg, .png, or .pdf payloads over HTTPS, computes a SHA-256 fingerprint before inference, and archives raw originals in MinIO.',
        tr: 'HTTPS üzerinden .jpg, .png veya .pdf dosyalarını doğrular, çıkarımdan önce SHA-256 özeti hesaplar ve ham görseli MinIO üzerinde saklar.'
      },
      visualType: 'code',
      code: `<span class="tok-com">// POST /api/v1/receipts (FastAPI Gateway)</span>
{
  <span class="tok-key">"doc_id"</span>:     <span class="tok-str">"7f3c9a12-8b4e-4d1c-9e02-5a71c3b8019a"</span>,
  <span class="tok-key">"file_hash"</span>:  <span class="tok-str">"e3b0c44298fc1c149afbf4c8996fb924...495991b7852b855"</span>,
  <span class="tok-key">"duplicate"</span>:  <span class="tok-num">false</span>,
  <span class="tok-key">"image_uri"</span>:  <span class="tok-str">"s3://fis-raw/2026/12/7f3c9a12.jpg"</span>,
  <span class="tok-key">"status"</span>:     <span class="tok-str">"PROCESSING"</span>
}`,
      specs: {
        en: [
          { k: 'Accepted Formats', v: '.jpg, .png, .pdf (HTTPS)' },
          { k: 'Duplicate Guard', v: 'UNIQUE CHAR(64) SHA-256' },
          { k: 'Raw Audit Store', v: 'MinIO S3 (minio_data)' },
          { k: 'API Gateway', v: 'FastAPI Strict CORS' }
        ],
        tr: [
          { k: 'Kabul Edilen Format', v: '.jpg, .png, .pdf (HTTPS)' },
          { k: 'Mükerrer Koruması', v: 'UNIQUE CHAR(64) SHA-256' },
          { k: 'Ham Görsel Arşivi', v: 'MinIO S3 (minio_data)' },
          { k: 'API Ağ Geçidi', v: 'FastAPI Sıkı CORS' }
        ]
      }
    },
    {
      idx: '02',
      fr: 'FR-3.1',
      layer: { en: 'LAYER 3 · AI ENGINE (PREPROCESSING)', tr: 'KATMAN 3 · GÖRÜNTÜ ÖN İŞLEME' },
      title: { en: 'OpenCV Perspective Deskew', tr: 'OpenCV Perspektif Düzeltme' },
      summary: {
        en: 'Detects receipt document contours, applies 4-point homography deskewing, and normalizes contrast for thermal print clarity.',
        tr: 'Belge kenarlarını tespit eder, 4 noktalı perspektif/eğim düzeltme uygular ve termal baskı netliği için kontrastı normalize eder.'
      },
      visualType: 'deskew',
      specs: {
        en: [
          { k: 'Contour Detection', v: 'Adaptive Edge + Polygon Fit' },
          { k: 'Geometric Warp', v: 'Perspective Deskew Matrix' },
          { k: 'Tone Correction', v: 'CLAHE Contrast Normalization' },
          { k: 'Isolation', v: 'Internal ai-engine Container' }
        ],
        tr: [
          { k: 'Kenar Tespiti', v: 'Uyarlanabilir Kenar + Çokgen' },
          { k: 'Geometrik Düzeltme', v: 'Perspektif Eğim Giderme' },
          { k: 'Kontrast Ayarı', v: 'CLAHE Kontrast Normalizasyonu' },
          { k: 'İzolasyon', v: 'Dahili ai-engine Konteyneri' }
        ]
      }
    },
    {
      idx: '03',
      fr: 'FR-3.2 · FR-1.2',
      layer: { en: 'LAYER 3 · SPATIAL OCR', tr: 'KATMAN 3 · UZAMSAL OCR' },
      title: { en: 'PaddleOCR & [0, 1000] Boxes', tr: 'PaddleOCR ve [0, 1000] 2B Kutular' },
      summary: {
        en: 'Extracts raw text tokens from the deskewed image and maps every 2D bounding box onto the unified [0, 1000] spatial coordinate grid.',
        tr: 'Düzeltilmiş görselden metin belirteçlerini çıkarır ve her 2B sınırlayıcı kutuyu [0, 1000] uzamsal koordinat ölçeğine normalize eder.'
      },
      visualType: 'code',
      code: `<span class="tok-com">// Normalized 2D Spatial Tokens → [x_min, y_min, x_max, y_max] ∈ [0, 1000]</span>
[
  { <span class="tok-key">"token"</span>: <span class="tok-str">"ANADOLU MARKET A.S."</span>, <span class="tok-key">"bbox"</span>: [<span class="tok-num">118</span>, <span class="tok-num">62</span>,  <span class="tok-num">882</span>, <span class="tok-num">128</span>] },
  { <span class="tok-key">"token"</span>: <span class="tok-str">"12.12.2026 14:28"</span>,    <span class="tok-key">"bbox"</span>: [<span class="tok-num">94</span>,  <span class="tok-num">148</span>, <span class="tok-num">520</span>, <span class="tok-num">196</span>] },
  { <span class="tok-key">"token"</span>: <span class="tok-str">"TOPKDV"</span>,              <span class="tok-key">"bbox"</span>: [<span class="tok-num">88</span>,  <span class="tok-num">610</span>, <span class="tok-num">340</span>, <span class="tok-num">668</span>] },
  { <span class="tok-key">"token"</span>: <span class="tok-str">"*29,96"</span>,              <span class="tok-key">"bbox"</span>: [<span class="tok-num">690</span>, <span class="tok-num">610</span>, <span class="tok-num">912</span>, <span class="tok-num">668</span>] },
  { <span class="tok-key">"token"</span>: <span class="tok-str">"*470,50"</span>,             <span class="tok-key">"bbox"</span>: [<span class="tok-num">664</span>, <span class="tok-num">680</span>, <span class="tok-num">912</span>, <span class="tok-num">748</span>] }
]`,
      specs: {
        en: [
          { k: 'OCR Engine', v: 'PaddleOCR (Turkish Character Set)' },
          { k: 'Spatial Scale', v: 'Normalized [0, 1000] Integer Grid' },
          { k: 'UI Alignment', v: 'Stored as JSONB for 2D Overlays' },
          { k: 'Resolution Safe', v: 'Scale-Invariant Coordinates' }
        ],
        tr: [
          { k: 'OCR Motoru', v: 'PaddleOCR (Türkçe Karakter Desteği)' },
          { k: 'Uzamsal Ölçek', v: 'Normalize [0, 1000] Koordinat Ağı' },
          { k: 'Arayüz Eşleşmesi', v: '2B Kutu Katmanı İçin JSONB' },
          { k: 'Çözünürlük Bağımsız', v: 'Ölçekten Bağımsız Koordinatlar' }
        ]
      }
    },
    {
      idx: '04',
      fr: 'FR-3.3',
      layer: { en: 'LAYER 3 · MULTIMODAL CLASSIFICATION', tr: 'KATMAN 3 · ÇOK MODLU SINIFLANDIRMA' },
      title: { en: 'ONNX INT8 LayoutLMv3 Engine', tr: 'ONNX INT8 LayoutLMv3 Sınıflandırma' },
      summary: {
        en: 'Fuses text tokens, 2D spatial geometry, and visual patches to label Merchant, Date, Line Items, KDV, and Grand Total with per-field confidence.',
        tr: 'Metin belirteçleri, 2B kutular ve görsel parçaları birleştirerek Satıcı, Tarih, Kalemler, KDV ve Toplam alanlarını güven skoruyla sınıflandırır.'
      },
      visualType: 'code',
      code: `<span class="tok-com">// ONNX Runtime (INT8 Quantized LayoutLMv3) — Schema-Decoupled Output</span>
{
  <span class="tok-key">"merchant_name"</span>: { <span class="tok-key">"value"</span>: <span class="tok-str">"ANADOLU MARKET A.Ş."</span>, <span class="tok-key">"confidence"</span>: <span class="tok-num">0.98</span> },
  <span class="tok-key">"receipt_date"</span>:  { <span class="tok-key">"value"</span>: <span class="tok-str">"2026-12-12T14:28:00"</span>,  <span class="tok-key">"confidence"</span>: <span class="tok-num">0.96</span> },
  <span class="tok-key">"vat_total"</span>:     { <span class="tok-key">"value"</span>: <span class="tok-num">29.96</span>,                  <span class="tok-key">"confidence"</span>: <span class="tok-num">0.95</span> },
  <span class="tok-key">"grand_total"</span>:   { <span class="tok-key">"value"</span>: <span class="tok-num">470.50</span>,                 <span class="tok-key">"confidence"</span>: <span class="tok-num">0.99</span> },
  <span class="tok-key">"min_confidence"</span>: <span class="tok-num">0.94</span>
}`,
      specs: {
        en: [
          { k: 'Model Format', v: 'Quantized ONNX INT8' },
          { k: 'Modalities', v: 'Text + 2D Boxes + Image Patches' },
          { k: 'Coupling', v: 'Decoupled from DB & UI Schemas' },
          { k: 'Entities', v: 'Merchant, Date, Items, KDV, Total' }
        ],
        tr: [
          { k: 'Model Biçimi', v: 'Kuantize ONNX INT8' },
          { k: 'Girdi Modları', v: 'Metin + 2B Kutu + Görsel Parça' },
          { k: 'Bağımsızlık', v: 'DB ve UI Şemalarından Bağımsız' },
          { k: 'Varlıklar', v: 'Satıcı, Tarih, Kalem, KDV, Toplam' }
        ]
      }
    },
    {
      idx: '05',
      fr: 'FR-2.3 · FR-2.4 · FR-4.2 · FR-4.3',
      layer: { en: 'LAYER 2 & 4 · VERIFICATION & ANALYTICS', tr: 'KATMAN 2 & 4 · DOĞRULAMA VE ANALİTİK' },
      title: { en: 'KDV Math Check & SQL Views', tr: 'KDV Matematik Denetimi ve SQL Görünümleri' },
      summary: {
        en: 'Verifies Subtotal + KDV == Grand Total, flags fields under 0.85 as NEEDS_REVIEW, commits to PostgreSQL 16, and refreshes spending & KDV views.',
        tr: 'Ara Toplam + KDV == Genel Toplam eşitliğini doğrular, 0.85 altını NEEDS_REVIEW işaretler, PostgreSQL 16 ve analitik SQL görünümlerini günceller.'
      },
      visualType: 'code',
      code: `<span class="tok-com">-- Pre-aggregated PostgreSQL 16 Analytical Views</span>
<span class="tok-key">SELECT</span> category, month, <span class="tok-key">COUNT</span>(id), <span class="tok-key">SUM</span>(grand_total)
<span class="tok-key">FROM</span>   <span class="tok-str">v_category_spending</span>
<span class="tok-key">WHERE</span>  status = <span class="tok-str">'VERIFIED'</span> <span class="tok-key">AND</span> math_check_passed = <span class="tok-num">TRUE</span>;

<span class="tok-com">-- KDV Rate Breakdown (1.00%, 10.00%, 20.00%) → Exportable .csv / .json</span>
<span class="tok-key">SELECT</span> month, vat_rate, <span class="tok-key">SUM</span>(vat_total), <span class="tok-key">SUM</span>(grand_total)
<span class="tok-key">FROM</span>   <span class="tok-str">v_vat_summary</span>;`,
      specs: {
        en: [
          { k: 'Arithmetic Rule', v: 'SUM(items) + KDV == grand_total' },
          { k: 'Review Threshold', v: 'CONFIDENCE_THRESHOLD = 0.85' },
          { k: 'SQL Views', v: 'v_category_spending · v_vat_summary' },
          { k: 'Data Export', v: 'Filtered .csv and .json Downloads' }
        ],
        tr: [
          { k: 'Aritmetik Kural', v: 'SUM(kalemler) + KDV == grand_total' },
          { k: 'İnceleme Eşiği', v: 'CONFIDENCE_THRESHOLD = 0.85' },
          { k: 'SQL Görünümleri', v: 'v_category_spending · v_vat_summary' },
          { k: 'Dışa Aktarım', v: 'Filtrelenmiş .csv ve .json İndirme' }
        ]
      }
    }
  ];

  /* ------------------------------------------------------------------------
     4. PostgreSQL 16 Database Schema (Exact Spec from PDF Section 3)
     ------------------------------------------------------------------------ */
  const DB_SCHEMA = {
    receipts: [
      ['id', 'UUID PRIMARY KEY', 'Unique document identifier (doc_id).', 'Benzersiz belge kimliği (doc_id).'],
      ['file_hash', 'CHAR(64) UNIQUE NOT NULL', 'SHA-256 hash for duplicate detection (FR-2.2).', 'Mükerrer tespiti için SHA-256 özeti (FR-2.2).'],
      ['image_uri', 'TEXT NOT NULL', 'MinIO S3 object key for raw receipt image (FR-4.1).', 'Ham fiş görseli için MinIO S3 nesne anahtarı (FR-4.1).'],
      ['merchant_name', 'VARCHAR(255)', 'Extracted merchant or store name.', 'Çıkarılan satıcı veya mağaza adı.'],
      ['category', 'VARCHAR(100)', 'Spending category (e.g., Grocery, Fuel, Dining).', 'Harcama kategorisi (ör. Market, Akaryakıt, Yemek).'],
      ['receipt_date', 'TIMESTAMP', 'Extracted transaction date and time.', 'Çıkarılan işlem tarih ve saati.'],
      ['subtotal', 'NUMERIC(10, 2)', 'Sum of pre-tax line items.', 'Vergi öncesi kalemlerin toplamı.'],
      ['vat_total', 'NUMERIC(10, 2)', 'Extracted total VAT (KDV) amount.', 'Çıkarılan toplam KDV tutarı.'],
      ['grand_total', 'NUMERIC(10, 2)', 'Extracted final receipt total.', 'Çıkarılan nihai fiş toplamı.'],
      ['min_confidence', 'REAL', 'Lowest entity confidence score from LayoutLMv3.', 'LayoutLMv3’ten dönen en düşük alan güven skoru.'],
      ['math_check_passed', 'BOOLEAN', 'Result of VAT & arithmetic consistency check (FR-2.3).', 'KDV ve matematiksel tutarlılık kontrolü sonucu (FR-2.3).'],
      ['status', 'VARCHAR(20)', 'PROCESSING, NEEDS_REVIEW, VERIFIED, or FAILED.', 'PROCESSING, NEEDS_REVIEW, VERIFIED veya FAILED.'],
      ['field_bboxes', 'JSONB', 'Normalized 2D bounding boxes for header fields (FR-1.2).', 'Başlık alanları için normalize 2B kutular (FR-1.2).'],
      ['created_at', 'TIMESTAMPTZ', 'Record creation timestamp.', 'Kayıt oluşturulma zaman damgası.'],
      ['updated_at', 'TIMESTAMPTZ', 'Last modification timestamp.', 'Son güncellenme zaman damgası.']
    ],
    receipt_items: [
      ['id', 'UUID PRIMARY KEY', 'Unique line-item identifier.', 'Benzersiz kalem kimliği.'],
      ['receipt_id', 'UUID FK (CASCADE)', 'References receipts(id).', 'receipts(id) alanına referans verir.'],
      ['description', 'TEXT', 'Extracted item description.', 'Çıkarılan ürün/kalem açıklaması.'],
      ['quantity', 'NUMERIC(10, 3)', 'Item quantity or weight.', 'Ürün adedi veya ağırlığı.'],
      ['unit_price', 'NUMERIC(10, 2)', 'Price per unit.', 'Birim fiyat.'],
      ['line_total', 'NUMERIC(10, 2)', 'Total amount for the line item.', 'Kalem toplam tutarı.'],
      ['vat_rate', 'NUMERIC(5, 2)', 'Applicable KDV rate (e.g., 1.00, 10.00, 20.00).', 'Uygulanan KDV oranı (ör. 1.00, 10.00, 20.00).'],
      ['bbox', 'JSONB', 'Normalized 2D bounding box for the line item.', 'Kalem için normalize edilmiş 2B sınırlayıcı kutu.'],
      ['confidence', 'REAL', 'Prediction confidence score for the line item.', 'Kalem için tahmin güven skoru.']
    ]
  };

  /* ------------------------------------------------------------------------
     5. Legal Disclosure Content (FR-1.7: Cookies, Data, Privacy, Terms)
     ------------------------------------------------------------------------ */
  const LEGAL_CONTENT = {
    privacy: {
      en: [
        {
          h: 'Preview Site Data Collection',
          p: 'This public preview website exists strictly to introduce FişAnalytics, its technical architecture, and its engineering team. It does not accept file uploads, collect personal forms, run third-party ad pixels, or transmit personal financial data to any server.'
        },
        {
          h: 'Receipt Storage in Full Deployment',
          p: 'In an active FişAnalytics deployment, uploaded receipt files (.jpg, .png, .pdf) are stored in an internal S3-compatible MinIO volume (minio_data) indexed by UUID, while extracted fields and normalized bounding boxes are persisted in PostgreSQL 16 (pg_data).'
        },
        {
          h: 'SHA-256 Fingerprinting & Isolation',
          p: 'Each uploaded receipt is hashed with SHA-256 exclusively to detect duplicate uploads prior to model inference. The ai-engine, postgres, and minio containers remain internal-only on a private Docker bridge network.'
        },
        {
          h: 'User Control & Exportability',
          p: 'Users of the full platform retain full auditability over original receipt captures, can inspect and correct any field flagged as NEEDS_REVIEW (< 0.85 confidence), and may export structured summaries as .csv or .json.'
        }
      ],
      tr: [
        {
          h: 'Önizleme Sitesi Veri Toplama Politikası',
          p: 'Bu tanıtım web sitesi yalnızca FişAnalytics projesini, teknik mimarisini ve geliştirici ekibini tanıtmak amacıyla hazırlanmıştır. Dosya yüklemesi kabul etmez, form verisi toplamaz, reklam izleyicisi çalıştırmaz ve herhangi bir sunucuya kişisel finansal veri iletmez.'
        },
        {
          h: 'Tam Sistemde Fiş Verisi Depolama',
          p: 'Aktif bir FişAnalytics kurulumunda yüklenen fiş dosyaları (.jpg, .png, .pdf) benzersiz belge kimlikleriyle dahili MinIO (minio_data) deposunda, çıkarılan yapılandırılmış alanlar ve 2B kutular ise PostgreSQL 16 (pg_data) veritabanında saklanır.'
        },
        {
          h: 'SHA-256 Özeti ve Ağ İzolasyonu',
          p: 'Yüklenen her fiş, çıkarım öncesi mükerrer tespiti amacıyla SHA-256 ile özetlenir. ai-engine, postgres ve minio konteynerleri yalnızca dahili özel Docker köprü ağında çalışır; dışa açık değildir.'
        },
        {
          h: 'Kullanıcı Kontrolü ve Dışa Aktarım',
          p: 'Tam sistem kullanıcıları ham fiş görselleri üzerinde denetlenebilirliğe sahiptir, 0.85 güven eşiği altındaki alanları manuel olarak düzeltebilir ve özet verilerini .csv veya .json olarak dışa aktarabilir.'
        }
      ]
    },
    cookies: {
      en: [
        {
          h: 'Zero Tracking Cookies',
          p: 'This preview site does not set marketing cookies, analytics cookies, cross-site tracking identifiers, or behavioral profiling scripts.'
        },
        {
          h: 'Local Interface Preferences',
          p: 'Language selection (EN / TR) and interactive walkthrough states operate strictly in browser memory for the current session without writing tracking identifiers.'
        },
        {
          h: 'External Fonts & Static Hosting',
          p: 'Static assets are compatible with Netlify CDN delivery under strict security headers (X-Frame-Options: DENY, Referrer-Policy: strict-origin-when-cross-origin, and disabled camera/microphone permissions).'
        },
        {
          h: 'Full Platform CORS Policy',
          p: 'When connected to the backend stack, only the FastAPI gateway accepts HTTPS traffic from explicitly whitelisted frontend origins via strict CORS rules (DR-1.2).'
        }
      ],
      tr: [
        {
          h: 'Sıfır İzleme Çerezi',
          p: 'Bu önizleme sitesi pazarlama çerezi, davranışsal analiz çerezi, siteler arası takip kimliği veya reklam betiği kullanmaz.'
        },
        {
          h: 'Yerel Arayüz Tercihleri',
          p: 'Dil seçimi (EN / TR) ve etkileşimli önizleme durumları herhangi bir izleme kimliği oluşturmadan yalnızca geçerli oturumun tarayıcı belleğinde çalışır.'
        },
        {
          h: 'Statik Barındırma ve Güvenlik Başlıkları',
          p: 'Statik dosyalar Netlify üzerinde sıkı güvenlik başlıklarıyla (X-Frame-Options: DENY, Referrer-Policy ve kapalı kamera/mikrofon izinleri) sunulmaya uyumludur.'
        },
        {
          h: 'Tam Sistem CORS Politikası',
          p: 'Arka uç yığınına bağlandığında yalnızca FastAPI ağ geçidi, yetkili ön yüz alan adlarından gelen HTTPS isteklerini sıkı CORS kurallarıyla kabul eder (DR-1.2).'
        }
      ]
    },
    terms: {
      en: [
        {
          h: 'Informational Preview Scope',
          p: 'All receipt figures, line items, and category distributions displayed on this introduction website are illustrative sample fixtures crafted to demonstrate the FişAnalytics pipeline.'
        },
        {
          h: 'Verification Responsibility',
          p: 'FişAnalytics assists accounting and spending analysis via automated KDV arithmetic validation and confidence routing, but final tax filings remain the responsibility of the user or certified financial advisor.'
        },
        {
          h: 'Intellectual Property & Attribution',
          p: 'FişAnalytics, its architectural documentation, and custom presentation design are authored by Mohamed G.E.A.E Abdou, Özgür Umut Pirinç, and Metahan Orhan (2026).'
        },
        {
          h: 'Open Technical Specification',
          p: 'Referenced open-source technologies—including FastAPI, OpenCV, PaddleOCR, ONNX Runtime, LayoutLMv3, PostgreSQL 16, MinIO, and Docker—remain governed by their respective upstream licenses.'
        }
      ],
      tr: [
        {
          h: 'Tanıtım Önizlemesi Kapsamı',
          p: 'Bu tanıtım sitesinde gösterilen tüm fiş tutarları, ürün kalemleri ve kategori dağılımları FişAnalytics işlem hattını göstermek için hazırlanmış örnek verilerdir.'
        },
        {
          h: 'Doğrulama Sorumluluğu',
          p: 'FişAnalytics otomatik KDV aritmetik kontrolü ve güven skoru yönlendirmesiyle harcama analizini destekler; ancak resmi vergi beyanları kullanıcının veya mali müşavirin sorumluluğundadır.'
        },
        {
          h: 'Fikri Mülkiyet ve Geliştirici Ekibi',
          p: 'FişAnalytics, mimari dokümantasyonu ve özel arayüz tasarımı Mohamed G.E.A.E Abdou, Özgür Umut Pirinç ve Metahan Orhan (2026) tarafından geliştirilmiştir.'
        },
        {
          h: 'Açık Kaynak Bileşenler',
          p: 'Sistemde atıfta bulunulan FastAPI, OpenCV, PaddleOCR, ONNX Runtime, LayoutLMv3, PostgreSQL 16, MinIO ve Docker teknolojileri kendi açık kaynak lisanslarına tabidir.'
        }
      ]
    }
  };

  /* ------------------------------------------------------------------------
     6. Utility: Bespoke Editorial SVG Portrait Art (Fallback until real .jpg)
     ------------------------------------------------------------------------ */
  function buildEditorialPortraitSVG(dev) {
    const p = dev.palette;
    return `
      <svg viewBox="0 0 420 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="bg-${dev.id}" x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stop-color="${p.bgTop}"/>
            <stop offset="100%" stop-color="${p.bgBottom}"/>
          </linearGradient>
          <radialGradient id="glow-${dev.id}" cx="50%" cy="32%" r="54%">
            <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="${p.bgBottom}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="420" height="520" fill="url(#bg-${dev.id})"/>
        <rect width="420" height="520" fill="url(#glow-${dev.id})"/>

        <!-- Architectural geometric framing rings -->
        <polygon points="210,36 376,336 44,336" fill="none" stroke="${p.accent}" stroke-opacity="0.24" stroke-width="1.4"/>
        <circle cx="210" cy="192" r="88" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1" stroke-dasharray="4 6"/>

        <!-- Crisp studio silhouette portrait -->
        <g fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.28" stroke-width="1.5">
          <circle cx="210" cy="176" r="50"/>
          <path d="M112 372 C116 290 154 252 210 252 C266 252 304 290 308 372 Z"/>
        </g>

        <!-- Clean architectural monogram inside portrait cavity -->
        <text x="210" y="187" text-anchor="middle" fill="#ffffff" fill-opacity="0.92" font-family="'JetBrains Mono', monospace" font-size="34" font-weight="700" letter-spacing="3">${dev.initials}</text>
      </svg>
    `;
  }

  /* ------------------------------------------------------------------------
     7. Hero Animated Receipt Telemetry Controller
     ------------------------------------------------------------------------ */
  let currentReceiptIdx = 0;
  let telemetryCycleTimer = null;
  let telemetryPaused = false;
  let stepTimers = [];

  function clearTelemetryTimers() {
    stepTimers.forEach((t) => clearTimeout(t));
    stepTimers = [];
  }

  function renderReceiptSample(idx, animate) {
    currentReceiptIdx = idx;
    const sample = RECEIPT_SAMPLES[idx];
    const paper = document.getElementById('receiptPaper');
    const scanBeam = document.getElementById('scanBeam');
    const phaseLabel = document.getElementById('telemetryPhase');
    const coordTag = document.getElementById('scannerCoordTag');
    const statusBadge = document.getElementById('telemetryStatus');
    const entityList = document.getElementById('entityList');
    const mathEq = document.getElementById('mathEq');
    const mathOk = document.getElementById('mathOk');

    if (!paper) return;

    // Update receipt switcher tabs
    document.querySelectorAll('.telemetry-tab').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === idx);
      btn.textContent = RECEIPT_SAMPLES[i].tab[currentLang];
    });

    // Populate thermal receipt fields
    document.getElementById('recStore').textContent = sample.merchant;
    document.getElementById('recDate').textContent = sample.date;
    document.getElementById('recNo').textContent = sample.fisNo;
    document.getElementById('recItems').innerHTML = sample.items
      .map(
        (it) =>
          `<div class="receipt-line"><span class="receipt-line__name">${it.name}</span><span>${it.price}</span></div>`
      )
      .join('');
    document.getElementById('recSub').textContent = sample.subtotal;
    document.getElementById('recVat').textContent = sample.vat;
    document.getElementById('recTotal').textContent = `${sample.total} TRY`;

    // Populate structured output rows
    const entityDefs = [
      { key: 'merchant', label: 'MERCHANT', val: sample.merchant, conf: sample.boxes.merchant.conf },
      { key: 'date',     label: 'DATE',     val: sample.date,     conf: sample.boxes.date.conf },
      { key: 'items',    label: 'ITEMS',    val: `${sample.items.length} lines`, conf: sample.boxes.items.conf },
      { key: 'vat',      label: 'KDV (VAT)',val: `${sample.vat} TRY`, conf: sample.boxes.vat.conf },
      { key: 'total',    label: 'TOTAL',    val: `${sample.total} TRY`, conf: sample.boxes.total.conf }
    ];

    entityList.innerHTML = entityDefs
      .map((ent) => {
        const isLow = parseFloat(ent.conf) < 0.85;
        return `
          <div class="entity-row" data-field="${ent.key}">
            <span class="entity-row__key">${ent.label}</span>
            <span class="entity-row__val">${ent.val}</span>
            <span class="entity-row__conf ${isLow ? 'is-low' : ''}">${ent.conf}</span>
          </div>
        `;
      })
      .join('');

    // Hover cross-highlighting between receipt boxes and entity rows
    bindReceiptCrossHover(sample);

    // Status badge & math check
    statusBadge.textContent = sample.status;
    statusBadge.classList.toggle('status-badge--review', sample.status === 'NEEDS_REVIEW');
    mathEq.textContent = sample.mathEq;
    mathOk.textContent = sample.status === 'NEEDS_REVIEW' ? 'FLAG < 0.85' : 'MATH OK ✓';
    mathOk.style.color = sample.status === 'NEEDS_REVIEW' ? 'var(--amber-review)' : 'var(--green-700)';

    // Update 4-bar emerald chart
    const bars = document.querySelectorAll('.mini-bar-col');
    bars.forEach((col, i) => {
      const fill = col.querySelector('.mini-bar-fill');
      col.classList.toggle('is-focus', i === sample.categoryIdx);
      if (fill) fill.style.height = `${sample.chart[i]}%`;
    });

    // Reset bounding box animation state
    clearTelemetryTimers();
    const boxEls = paper.querySelectorAll('.bbox-field');
    boxEls.forEach((b) => b.classList.remove('is-detected', 'is-highlighted'));

    if (!animate) {
      paper.classList.remove('is-skewed');
      boxEls.forEach((b) => b.classList.add('is-detected'));
      phaseLabel.textContent = 'VERIFIED // READY';
      coordTag.textContent = `BOX: ${sample.boxes.total.coord}`;
      return;
    }

    // Run live optical sequence: Skewed Capture → OpenCV Deskew → Scan Beam → Sequential BBoxes
    paper.classList.add('is-skewed');
    scanBeam.classList.remove('is-scanning');
    void scanBeam.offsetWidth; // Reflow to restart keyframe cleanly
    phaseLabel.textContent = '01 OPENCV DESKEW';
    coordTag.textContent = 'CONTOUR WARP [0, 1000]';

    stepTimers.push(
      setTimeout(() => {
        paper.classList.remove('is-skewed');
        phaseLabel.textContent = '02 PADDLEOCR SCAN';
        scanBeam.classList.add('is-scanning');
      }, 360)
    );

    const fieldOrder = ['merchant', 'date', 'items', 'vat', 'total'];
    fieldOrder.forEach((fieldKey, index) => {
      stepTimers.push(
        setTimeout(() => {
          const box = paper.querySelector(`.bbox-field[data-field="${fieldKey}"]`);
          if (box) box.classList.add('is-detected');
          coordTag.textContent = `${fieldKey.toUpperCase()}: ${sample.boxes[fieldKey].coord}`;
          if (index === 2) phaseLabel.textContent = '03 LAYOUTLMV3 INT8';
          if (index === 4) {
            phaseLabel.textContent =
              sample.status === 'NEEDS_REVIEW' ? '04 ROUTED → NEEDS_REVIEW' : '04 KDV CHECK PASSED';
          }
        }, 680 + index * 240)
      );
    });
  }

  function bindReceiptCrossHover(sample) {
    const paper = document.getElementById('receiptPaper');
    const entityList = document.getElementById('entityList');
    const coordTag = document.getElementById('scannerCoordTag');
    if (!paper || !entityList) return;

    const activate = (field) => {
      paper.querySelectorAll('.bbox-field').forEach((el) => {
        el.classList.toggle('is-highlighted', el.dataset.field === field);
      });
      entityList.querySelectorAll('.entity-row').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.field === field);
      });
      if (field && sample.boxes[field]) {
        coordTag.textContent = `${field.toUpperCase()} ${sample.boxes[field].coord}`;
      }
    };

    const clear = () => activate(null);

    paper.querySelectorAll('.bbox-field').forEach((el) => {
      el.onmouseenter = () => activate(el.dataset.field);
      el.onmouseleave = clear;
    });

    entityList.querySelectorAll('.entity-row').forEach((el) => {
      el.onmouseenter = () => activate(el.dataset.field);
      el.onmouseleave = clear;
    });
  }

  function startTelemetryLoop() {
    if (telemetryCycleTimer) clearInterval(telemetryCycleTimer);
    telemetryCycleTimer = setInterval(() => {
      if (telemetryPaused) return;
      const next = (currentReceiptIdx + 1) % RECEIPT_SAMPLES.length;
      renderReceiptSample(next, true);
    }, 6400);
  }

  /* ------------------------------------------------------------------------
     8. Five-Step Pipeline Interactive Controller
     ------------------------------------------------------------------------ */
  let activePipelineIdx = 0;

  function renderPipelineSteps() {
    const listEl = document.getElementById('pipelineStepList');
    if (!listEl) return;

    listEl.innerHTML = PIPELINE_STEPS.map(
      (step, i) => `
        <button type="button" class="step-item ${i === activePipelineIdx ? 'is-active' : ''}" data-step="${i}" aria-pressed="${i === activePipelineIdx}">
          <span class="step-item__idx">${step.idx}</span>
          <span>
            <span class="step-item__title">${step.title[currentLang]}</span>
            <span class="step-item__summary">${step.summary[currentLang]}</span>
            <span class="step-item__fr">${step.fr}</span>
          </span>
        </button>
      `
    ).join('');

    listEl.querySelectorAll('.step-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePipelineIdx = Number(btn.dataset.step);
        renderPipelineSteps();
        renderPipelineStage();
      });
    });

    renderPipelineStage();
  }

  function renderPipelineStage() {
    const step = PIPELINE_STEPS[activePipelineIdx];
    const layerEl = document.getElementById('stageLayer');
    const frEl = document.getElementById('stageFr');
    const visualEl = document.getElementById('stageVisual');
    const specsEl = document.getElementById('stageSpecs');
    if (!visualEl) return;

    layerEl.textContent = step.layer[currentLang];
    frEl.textContent = step.fr;

    if (step.visualType === 'deskew') {
      const rawLbl = currentLang === 'tr' ? 'HAM EĞİK YAKALAMA' : 'RAW SKEWED CAPTURE';
      const cleanLbl = currentLang === 'tr' ? 'OPENCV DÜZELTİLMİŞ' : 'OPENCV DESKEWED';
      visualEl.innerHTML = `
        <div class="deskew-demo">
          <div class="deskew-frame">
            <span class="deskew-frame__lbl">${rawLbl}</span>
            <div class="deskew-doc deskew-doc--raw">
              <span></span><span></span><span></span><span></span><span></span>
            </div>
          </div>
          <div style="font-family:var(--font-mono);font-size:0.78rem;color:var(--green-700);font-weight:700;text-align:center;">
            WARP<br>→
          </div>
          <div class="deskew-frame">
            <span class="deskew-frame__lbl">${cleanLbl}</span>
            <div class="deskew-doc deskew-doc--clean">
              <span></span><span></span><span></span><span></span><span></span>
            </div>
          </div>
        </div>
      `;
    } else {
      visualEl.innerHTML = `<pre class="stage-code">${step.code}</pre>`;
    }

    specsEl.innerHTML = step.specs[currentLang]
      .map(
        (sp) => `
          <div class="stage-spec-item">
            <span class="stage-spec-item__k">${sp.k}</span>
            <span class="stage-spec-item__v">${sp.v}</span>
          </div>
        `
      )
      .join('');
  }

  /* ------------------------------------------------------------------------
     9. PostgreSQL 16 Schema Viewer
     ------------------------------------------------------------------------ */
  let activeSchemaTab = 'receipts';

  function renderSchemaTable() {
    const bodyEl = document.getElementById('schemaContent');
    if (!bodyEl) return;

    document.querySelectorAll('.schema-tab').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.schema === activeSchemaTab);
    });

    if (activeSchemaTab === 'views') {
      const catDesc =
        currentLang === 'tr'
          ? 'Panel grafiklerini beslemek için category ve ay bazında gruplanmış COUNT(id) ve SUM(grand_total) değerlerini toplar.'
          : 'Aggregates COUNT(id) and SUM(grand_total) grouped by category and month to power dashboard charts.';
      const vatDesc =
        currentLang === 'tr'
          ? 'KDV dağılımı raporlaması için tarih/ay ve vat_rate bazında gruplanmış SUM(vat_total) ve SUM(grand_total) değerlerini toplar.'
          : 'Aggregates SUM(vat_total) and SUM(grand_total) grouped by date/month and vat_rate for KDV breakdown reporting.';

      bodyEl.innerHTML = `
        <div class="schema-views-grid">
          <div class="sql-view-card">
            <h4 class="sql-view-card__name">v_category_spending</h4>
            <p class="sql-view-card__desc">${catDesc}</p>
            <pre class="stage-code"><span class="tok-key">GROUP BY</span> category, <span class="tok-key">DATE_TRUNC</span>(<span class="tok-str">'month'</span>, receipt_date)
<span class="tok-com">→ COUNT(id), SUM(grand_total)</span></pre>
          </div>
          <div class="sql-view-card">
            <h4 class="sql-view-card__name">v_vat_summary</h4>
            <p class="sql-view-card__desc">${vatDesc}</p>
            <pre class="stage-code"><span class="tok-key">GROUP BY</span> <span class="tok-key">DATE_TRUNC</span>(<span class="tok-str">'month'</span>, receipt_date), vat_rate
<span class="tok-com">→ SUM(vat_total), SUM(grand_total)</span></pre>
          </div>
        </div>
      `;
      return;
    }

    const rows = DB_SCHEMA[activeSchemaTab];
    const hCol = currentLang === 'tr' ? 'Sütun' : 'Column';
    const hType = currentLang === 'tr' ? 'Tür / Kısıt' : 'Type / Constraint';
    const hDesc = currentLang === 'tr' ? 'Açıklama' : 'Description';

    bodyEl.innerHTML = `
      <div class="schema-table-wrap">
        <table class="schema-table">
          <thead>
            <tr>
              <th>${hCol}</th>
              <th>${hType}</th>
              <th>${hDesc}</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `
                  <tr>
                    <td class="schema-col-name">${r[0]}</td>
                    <td class="schema-col-type">${r[1]}</td>
                    <td>${currentLang === 'tr' ? r[3] : r[2]}</td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     9b. Interactive Icon Architecture Diagram (Web -> [Docker: Gateway -> AI -> DB])
     ------------------------------------------------------------------------ */
  const ARCH_NODES = [
    {
      tagKey: 'layer_1_tag',
      titleKey: 'layer_1_title',
      descKey: 'layer_1_desc',
      tags: ['HTML5 / CSS3', 'JavaScript', '2D Canvas/SVG', 'Netlify CDN']
    },
    {
      tagKey: 'layer_2_tag',
      titleKey: 'layer_2_title',
      descKey: 'layer_2_desc',
      tags: ['FastAPI', 'Python', 'SHA-256', 'Strict CORS']
    },
    {
      tagKey: 'layer_3_tag',
      titleKey: 'layer_3_title',
      descKey: 'layer_3_desc',
      tags: ['OpenCV', 'PaddleOCR', 'LayoutLMv3', 'ONNX INT8']
    },
    {
      tagKey: 'layer_4_tag',
      titleKey: 'layer_4_title',
      descKey: 'layer_4_desc',
      tags: ['PostgreSQL 16', 'MinIO (S3)', 'JSONB', 'Docker Compose']
    }
  ];

  let activeArchNode = 0;

  function renderStrataLayer(animate) {
    const diagram = document.getElementById('archDiagram');
    const readout = document.getElementById('archReadout');
    const tagEl = document.getElementById('archTag');
    const titleEl = document.getElementById('archTitle');
    const descEl = document.getElementById('archDesc');
    const tagsEl = document.getElementById('archTags');
    if (!diagram || !readout) return;

    diagram.querySelectorAll('.arch-node').forEach((btn) => {
      const active = Number(btn.dataset.node) === activeArchNode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const item = ARCH_NODES[activeArchNode];
    const dict = I18N[currentLang];

    const applyCopy = () => {
      if (tagEl) tagEl.textContent = dict[item.tagKey] || '';
      if (titleEl) titleEl.textContent = dict[item.titleKey] || '';
      if (descEl) descEl.textContent = dict[item.descKey] || '';
      if (tagsEl) tagsEl.innerHTML = item.tags.map((t) => `<span class="tech-tag">${t}</span>`).join('');
    };

    if (!animate) {
      applyCopy();
      return;
    }

    readout.classList.add('is-swapping');
    setTimeout(() => {
      applyCopy();
      readout.classList.remove('is-swapping');
    }, 140);
  }

  function initStrataLayers() {
    const diagram = document.getElementById('archDiagram');
    if (!diagram) return;

    diagram.querySelectorAll('.arch-node').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.node);
        if (idx !== activeArchNode) {
          activeArchNode = idx;
          renderStrataLayer(true);
        }
      });
    });

    renderStrataLayer(false);
  }

  /* ------------------------------------------------------------------------
     10. GTA V–Inspired Interlocking Triangle Developer Switcher
     ------------------------------------------------------------------------ */
  const team = Array.isArray(window.FIS_TEAM) ? window.FIS_TEAM : [];

  // Slot mapping holds developer IDs assigned to each geometric triangle facet
  const triadSlots = {
    active: team[0] ? team[0].id : 'mohamed',
    left: team[2] ? team[2].id : 'metahan',
    right: team[1] ? team[1].id : 'ozgur'
  };

  let isSwitchingDev = false;

  function getDevById(id) {
    return team.find((d) => d.id === id) || team[0];
  }

  function getSlotForDev(id) {
    if (triadSlots.active === id) return 'active';
    if (triadSlots.left === id) return 'left';
    return 'right';
  }

  function initDeveloperTriad() {
    const stage = document.getElementById('triadStage');
    if (!stage || !team.length) return;

    // Build the 3 interlocking geometric triangle facets (non-clickable; navigated via bottom arrows)
    stage.innerHTML =
      team
        .map((dev) => {
          const slot = getSlotForDev(dev.id);
          return `
            <div
              class="dev-tri"
              data-dev="${dev.id}"
              data-slot="${slot}"
            >
              <div
                class="dev-tri__media is-placeholder"
                style="--tri-top:${dev.palette.bgTop}; --tri-bot:${dev.palette.bgBottom}; --tri-glow:${dev.palette.accent};"
              >
                <img
                  class="dev-tri__photo"
                  src="${dev.photo}"
                  alt="${dev.fullName}"
                />
                <div class="dev-tri__art">${buildEditorialPortraitSVG(dev)}</div>
              </div>
              <div class="dev-tri__scrim"></div>
            </div>
          `;
        })
        .join('') +
      `<div class="triad-reticle" aria-hidden="true"><div class="triad-reticle__apex"></div></div>`;

    // Show bespoke architectural portrait SVG immediately; cross-fade to real photo once present & loaded
    stage.querySelectorAll('.dev-tri__photo').forEach((img) => {
      const mediaBox = img.closest('.dev-tri__media');
      const handleLoaded = () => {
        if (img.naturalWidth > 0) mediaBox.classList.remove('is-placeholder');
      };
      img.addEventListener('load', handleLoaded);
      if (img.complete && img.naturalWidth > 0) handleLoaded();
    });

    // Bottom interactive arrow controls
    const prevBtn = document.getElementById('devPrevBtn');
    const nextBtn = document.getElementById('devNextBtn');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => stepDeveloper(-1));
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => stepDeveloper(1));
    }

    // Keyboard Left / Right arrow navigation when viewing the Developers section
    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const devSection = document.getElementById('developers');
      if (!devSection) return;
      const rect = devSection.getBoundingClientRect();
      const inView = rect.top < window.innerHeight * 0.8 && rect.bottom > 120;
      if (!inView) return;

      if (e.key === 'ArrowRight') stepDeveloper(1);
      if (e.key === 'ArrowLeft') stepDeveloper(-1);
    });

    syncTriadUI(false);
  }

  function stepDeveloper(direction) {
    if (isSwitchingDev) return;

    const wrap = document.getElementById('triadStageWrap');
    const dossier = document.getElementById('devDossier');

    isSwitchingDev = true;

    // 1. Trigger camera pull-out + soft optical flash
    if (wrap) wrap.classList.add('is-switching');
    if (dossier) dossier.classList.add('is-swapping');

    // 2. Rotate all 3 triangles cleanly in the chosen arrow direction
    setTimeout(() => {
      const prevActive = triadSlots.active;
      const prevLeft = triadSlots.left;
      const prevRight = triadSlots.right;

      if (direction > 0) {
        triadSlots.active = prevRight;
        triadSlots.left = prevActive;
        triadSlots.right = prevLeft;
      } else {
        triadSlots.active = prevLeft;
        triadSlots.right = prevActive;
        triadSlots.left = prevRight;
      }

      document.querySelectorAll('.dev-tri__media').forEach((m) => (m.style.transform = ''));
      syncTriadUI(true);
    }, 115);

    // 3. Snap cleanly into the new active developer
    setTimeout(() => {
      if (dossier) dossier.classList.remove('is-swapping');
    }, 260);

    setTimeout(() => {
      if (wrap) wrap.classList.remove('is-switching');
      isSwitchingDev = false;
    }, 460);
  }

  function syncTriadUI(animateStats) {
    const activeDev = getDevById(triadSlots.active);
    const hudText = document.getElementById('triadHudText');
    const stage = document.getElementById('triadStage');
    const wheelCenter = document.getElementById('wheelCenterNum');

    if (hudText) {
      hudText.textContent = `ACTIVE UNIT // ${activeDev.code} — ${activeDev.shortName.toUpperCase()}`;
    }

    if (wheelCenter) {
      wheelCenter.textContent = activeDev.code;
    }

    // Update each triangle facet's slot attribute
    if (stage) {
      stage.querySelectorAll('.dev-tri').forEach((tri) => {
        const devId = tri.dataset.dev;
        const slot = getSlotForDev(devId);
        tri.dataset.slot = slot;
        tri.classList.remove('is-wheel-hover');
      });
    }

    // Update bottom progress pips
    document.querySelectorAll('.triad-pip').forEach((pip) => {
      pip.classList.toggle('is-active', pip.dataset.dev === triadSlots.active);
    });

    // Update Engineering Dossier Panel
    const codeEl = document.getElementById('dossierCode');
    if (codeEl) codeEl.textContent = `${activeDev.code} / 03`;
    document.getElementById('dossierName').textContent = activeDev.fullName;
    document.getElementById('dossierRole').textContent = activeDev.role[currentLang];
    document.getElementById('dossierBio').textContent = activeDev.bio[currentLang];

    const contribEl = document.getElementById('dossierContrib');
    if (contribEl) {
      const contribText = activeDev.contribution ? activeDev.contribution[currentLang] : '';
      contribEl.textContent = contribText;
      contribEl.hidden = !contribText;
    }

    const ghBtn = document.getElementById('dossierGithub');
    const liBtn = document.getElementById('dossierLinkedin');
    if (ghBtn) ghBtn.href = activeDev.github;
    if (liBtn) liBtn.href = activeDev.linkedin;
  }

  /* ------------------------------------------------------------------------
     11. Legal Tabbed Disclosure (FR-1.7)
     ------------------------------------------------------------------------ */
  let activeLegalTab = 'privacy';

  function renderLegalContent() {
    const container = document.getElementById('legalContent');
    if (!container) return;

    document.querySelectorAll('.legal-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.legal === activeLegalTab);
    });

    const clauses = LEGAL_CONTENT[activeLegalTab][currentLang];
    container.innerHTML = clauses
      .map(
        (c) => `
          <div class="legal-clause">
            <h3>${c.h}</h3>
            <p>${c.p}</p>
          </div>
        `
      )
      .join('');
  }

  /* ------------------------------------------------------------------------
     11b. About Section (Expanding Dual-Panel Photo Showcase + Research Proof)
     ------------------------------------------------------------------------ */
  const AUDIENCE_PROOF = {
    org: {
      question: {
        en: "Why don't employees simply enter the data on their own?",
        tr: 'Çalışanlar verileri neden kendileri girmiyor?'
      },
      kicker: {
        en: 'Well… because:',
        tr: 'Şey… çünkü:'
      },
      stats: [
        {
          value: { en: '20 min', tr: '20 dk' },
          label: { en: 'Time per report', tr: 'Rapor başına süre' },
          desc: {
            en: 'Average time spent completing one manual expense report ($58 processing cost).',
            tr: 'Tek bir manuel harcama raporunu tamamlamak ortalama 20 dakika (58 $ işlem maliyeti) sürer.'
          },
          source: { en: 'GBTA Foundation (2015)', tr: 'GBTA Foundation (2015)' }
        },
        {
          value: { en: '19%', tr: '%19' },
          label: { en: 'Error & rework', tr: 'Hata ve düzeltme' },
          desc: {
            en: 'Of expense reports contain errors, taking 18 extra minutes and $52 to fix.',
            tr: 'Harcama raporlarının %19’u hata içerir; düzeltilmesi 18 ek dakika ve 52 $ maliyet yaratır.'
          },
          source: { en: 'GBTA Foundation (2015)', tr: 'GBTA Foundation (2015)' }
        }
      ],
      takeaway: {
        en: 'How many paid hours does your team lose each month to manual receipts?',
        tr: 'Ekibiniz her ay manuel fişlere kaç ücretli saat ayırıyor?'
      },
      sources: {
        en: 'Source: GBTA Foundation (2015), "How Much Do Expense Reports Really Cost a Company?"',
        tr: 'Kaynak: GBTA Foundation (2015), "How Much Do Expense Reports Really Cost a Company?"'
      }
    },
    ind: {
      question: {
        en: "Why don't people simply track their spending on their own?",
        tr: 'Bireyler harcamalarını neden kendileri takip etmiyor?'
      },
      kicker: {
        en: 'Well… because:',
        tr: 'Şey… çünkü:'
      },
      stats: [
        {
          value: { en: '82%', tr: '%82' },
          label: { en: 'Checking frequency', tr: 'Kontrol sıklığı' },
          desc: {
            en: 'Check bank balances weekly or more—and 38% check every single day.',
            tr: 'Banka bakiyesini haftada en az bir kez kontrol ediyor; %38’i ise her gün bakıyor.'
          },
          source: { en: 'SoFi (2025)', tr: 'SoFi (2025)' }
        },
        {
          value: { en: '23%', tr: '%23' },
          label: { en: 'Tool adoption', tr: 'Araç kullanımı' },
          desc: {
            en: 'Only 23% actually use the budgeting tools provided by their bank.',
            tr: 'Yalnızca %23’ü bankasının sunduğu bütçeleme araçlarını gerçekten kullanıyor.'
          },
          source: { en: 'SoFi (2025)', tr: 'SoFi (2025)' }
        },
        {
          value: { en: '60%', tr: '%60' },
          label: { en: 'Tracking trend', tr: 'Takip eğilimi' },
          desc: {
            en: 'Of consumers started tracking expenses more carefully amid cost-of-living pressures.',
            tr: 'Tüketicilerin %60’ı yaşam maliyeti baskısıyla harcamalarını daha dikkatli izlemeye başladı.'
          },
          source: { en: 'KPMG (Summer 2025)', tr: 'KPMG (Yaz 2025)' }
        }
      ],
      takeaway: {
        en: 'How much time do you waste per year checking your financial status, and why wait until financial pressure hits?',
        tr: 'Finansal durumunuzu kontrol etmekle yılda ne kadar zaman kaybediyorsunuz ve neden maddi baskı gelene kadar bekleyesiniz?'
      },
      sources: {
        en: 'Sources: SoFi (2025), "How People Bank Today" survey; KPMG (Summer 2025), Consumer Pulse Survey (n = 1,516).',
        tr: 'Kaynaklar: SoFi (2025), "How People Bank Today" araştırması; KPMG (Yaz 2025), Consumer Pulse Survey (n = 1.516).'
      }
    }
  };

  let currentAudienceMode = 'org';

  function renderAudienceSplit(animate) {
    const panels = document.querySelectorAll('.audience-panel');
    if (!panels.length) return;

    panels.forEach((panel) => {
      const active = panel.dataset.mode === currentAudienceMode;
      panel.classList.toggle('is-active', active);
      panel.setAttribute('aria-expanded', String(active));
    });

    const proofWrap = document.getElementById('aboutProof');
    const qEl = document.getElementById('proofQuestion');
    const kEl = document.getElementById('proofKicker');
    const gridEl = document.getElementById('proofGrid');
    const takeEl = document.getElementById('proofTakeaway');
    const srcEl = document.getElementById('proofSources');
    const data = AUDIENCE_PROOF[currentAudienceMode];

    if (!proofWrap || !qEl || !kEl || !gridEl || !srcEl || !data) return;

    const updateDOM = () => {
      qEl.textContent = data.question[currentLang];
      kEl.textContent = data.kicker[currentLang];
      gridEl.classList.toggle('about-proof__grid--two', data.stats.length === 2);
      gridEl.innerHTML = data.stats
        .map(
          (item) => `
            <div class="proof-stat">
              <div class="proof-stat__num">${item.value[currentLang]}</div>
              <p class="proof-stat__desc">${item.desc[currentLang]}</p>
            </div>
          `
        )
        .join('');
      if (takeEl && data.takeaway) {
        takeEl.textContent = data.takeaway[currentLang];
      }
      srcEl.textContent = data.sources[currentLang];
    };

    if (animate) {
      proofWrap.classList.add('is-swapping');
      setTimeout(() => {
        updateDOM();
        proofWrap.classList.remove('is-swapping');
      }, 150);
    } else {
      updateDOM();
    }
  }

  function renderNewsCards() {
    const grid = document.getElementById('newsGrid');
    const posts = Array.isArray(window.FIS_NEWS) ? window.FIS_NEWS : [];
    if (!grid || !posts.length) return;

    const moreLbl = I18N[currentLang].read_more;
    grid.innerHTML = posts
      .map(
        (post) => `
          <a href="article.html?slug=${encodeURIComponent(post.slug)}" class="news-card">
            <div class="news-card__media">
              <img src="${post.image}" alt="${post.title[currentLang]}" loading="lazy">
            </div>
            <div class="news-card__body">
              <span class="news-card__date">${post.date[currentLang]}</span>
              <h3 class="news-card__title">${post.title[currentLang]}</h3>
              <p class="news-card__excerpt">${post.excerpt[currentLang]}</p>
              <span class="news-card__more">
                ${moreLbl}
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </span>
            </div>
          </a>
        `
      )
      .join('');
  }

  /* ------------------------------------------------------------------------
     12. Language Switcher (EN / TR)
     ------------------------------------------------------------------------ */
  function setLanguage(lang) {
    currentLang = lang === 'tr' ? 'tr' : 'en';
    document.documentElement.lang = currentLang;

    try {
      sessionStorage.setItem('fis_lang', currentLang);
    } catch (_) {}

    document.querySelectorAll('.lang-toggle__btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.lang === currentLang);
    });

    const dict = I18N[currentLang];
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (dict[key]) {
        el.innerHTML = dict[key];
      }
    });

    // Refresh dynamic modules
    renderAudienceSplit(false);
    renderNewsCards();
    renderStrataLayer(false);
    renderReceiptSample(currentReceiptIdx, false);
    renderPipelineSteps();
    renderSchemaTable();
    syncTriadUI(false);
    renderLegalContent();
  }

  /* ------------------------------------------------------------------------
     13. Navigation, Active Scroll Spy & Scroll Reveal
     ------------------------------------------------------------------------ */
  function initNavigationAndReveal() {
    const nav = document.getElementById('siteNav');
    const toggle = document.getElementById('navToggle');

    if (toggle && nav) {
      toggle.addEventListener('click', () => {
        const open = nav.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', String(open));
      });

      nav.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', () => {
          nav.classList.remove('is-open');
          toggle.setAttribute('aria-expanded', 'false');
        });
      });
    }

    // Subtle scroll reveal
    const revealEls = document.querySelectorAll('[data-reveal]');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12 }
      );
      revealEls.forEach((el) => io.observe(el));

      // Active nav link indicator
      const sections = document.querySelectorAll('section[id]');
      const spy = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = entry.target.id;
              document.querySelectorAll('.site-nav__link').forEach((a) => {
                a.classList.toggle('is-active', a.getAttribute('href') === `#${id}`);
              });
            }
          });
        },
        { rootMargin: '-38% 0px -52% 0px' }
      );
      sections.forEach((sec) => spy.observe(sec));
    } else {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    }
  }

  /* ------------------------------------------------------------------------
     14. Full-Page Preloader (Reveals page smoothly once everything is ready)
     ------------------------------------------------------------------------ */
  function initPagePreloader() {
    const loader = document.getElementById('pageLoader');
    const video = document.getElementById('heroVideo');
    if (!loader) return;

    let revealed = false;

    const revealPage = () => {
      if (revealed) return;
      revealed = true;
      if (video) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      }
      requestAnimationFrame(() => {
        setTimeout(() => {
          loader.classList.add('is-done');
          document.body.classList.remove('is-loading');
          if (window.location.hash && window.location.hash.length > 1) {
            const hashTarget = document.querySelector(window.location.hash);
            if (hashTarget) {
              hashTarget.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }
        }, 120);
      });
    };

    const windowLoaded = new Promise((resolve) => {
      if (document.readyState === 'complete') {
        resolve();
      } else {
        window.addEventListener('load', resolve, { once: true });
      }
    });

    const fontsReady =
      document.fonts && document.fonts.ready
        ? document.fonts.ready.catch(() => {})
        : Promise.resolve();

    const videoReady = new Promise((resolve) => {
      if (!video || video.readyState >= 3) {
        resolve();
        return;
      }
      video.addEventListener('canplaythrough', resolve, { once: true });
      video.addEventListener('canplay', resolve, { once: true });
      video.addEventListener('loadeddata', resolve, { once: true });
      video.addEventListener('error', resolve, { once: true });
    });

    // Safety ceiling so slow or offline connections never stall indefinitely
    const maxWait = setTimeout(revealPage, 4000);

    Promise.all([windowLoaded, fontsReady, videoReady]).then(() => {
      clearTimeout(maxWait);
      revealPage();
    });
  }

  /* ------------------------------------------------------------------------
     15. Bootstrap Everything on DOMContentLoaded
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', () => {
    initPagePreloader();

    // Language switcher buttons
    document.querySelectorAll('.lang-toggle__btn').forEach((btn) => {
      btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
    });

    // Telemetry receipt tabs & hover pause (if present)
    const telemetryCard = document.getElementById('telemetryCard');
    if (telemetryCard) {
      telemetryCard.addEventListener('mouseenter', () => (telemetryPaused = true));
      telemetryCard.addEventListener('mouseleave', () => (telemetryPaused = false));
      document.querySelectorAll('.telemetry-tab').forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          renderReceiptSample(idx, true);
          startTelemetryLoop();
        });
      });
      renderReceiptSample(0, true);
      startTelemetryLoop();
    }

    // Schema tabs
    document.querySelectorAll('.schema-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSchemaTab = btn.dataset.schema;
        renderSchemaTable();
      });
    });

    // Legal tabs
    document.querySelectorAll('.legal-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeLegalTab = btn.dataset.legal;
        renderLegalContent();
      });
    });

    // About section (Expanding Dual-Panel Photo Showcase)
    document.querySelectorAll('.audience-panel').forEach((panel) => {
      panel.addEventListener('click', () => {
        const mode = panel.dataset.mode;
        if (mode && mode !== currentAudienceMode) {
          currentAudienceMode = mode;
          renderAudienceSplit(true);
        }
      });
    });

    // "Why trust us?" interactive reveal button
    const trustWrap = document.getElementById('trustDisclosure');
    const trustBtn = document.getElementById('trustToggleBtn');
    const trustAnswer = document.getElementById('trustAnswer');
    if (trustWrap && trustBtn && trustAnswer) {
      trustBtn.addEventListener('click', () => {
        const open = trustWrap.classList.toggle('is-open');
        trustBtn.setAttribute('aria-expanded', String(open));
        trustAnswer.setAttribute('aria-hidden', String(!open));
      });
    }

    // Initialize modules
    try {
      const savedLang = sessionStorage.getItem('fis_lang');
      if (savedLang === 'tr') {
        setLanguage('tr');
      }
    } catch (_) {}

    renderAudienceSplit(false);
    renderNewsCards();
    initCompeteSlider();
    initStrataLayers();
    initDeveloperTriad();
    renderPipelineSteps();
    renderSchemaTable();
    renderLegalContent();
    initNavigationAndReveal();
  });

  /* ------------------------------------------------------------------------
     16. Competing With Big Players — Touch/Mouse Swipeable 3-Slide Strip
     ------------------------------------------------------------------------ */
  function initCompeteSlider() {
    const slider = document.getElementById('competeSlider');
    const prevBtn = document.getElementById('competePrevBtn');
    const nextBtn = document.getElementById('competeNextBtn');
    const dots = Array.from(document.querySelectorAll('#competeDots .compete-dot'));
    if (!slider) return;

    const total = dots.length || 3;
    let current = 0;
    let autoTimer = null;
    let isPaused = false;
    const prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function syncUI(idx) {
      current = Math.max(0, Math.min(total - 1, idx));
      dots.forEach((d, i) => {
        const active = i === current;
        d.classList.toggle('is-active', active);
        d.setAttribute('aria-selected', String(active));
      });
    }

    function goTo(idx) {
      const wrapped = ((idx % total) + total) % total;
      slider.scrollTo({ left: wrapped * slider.clientWidth, behavior: 'smooth' });
      syncUI(wrapped);
    }

    function stopAuto() {
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
      }
    }

    function startAuto() {
      stopAuto();
      if (prefersReducedMotion || isPaused || document.hidden) return;
      autoTimer = setInterval(() => {
        goTo(current + 1);
      }, 1900);
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        goTo(current - 1);
        startAuto();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        goTo(current + 1);
        startAuto();
      });
    }
    dots.forEach((dot, i) =>
      dot.addEventListener('click', () => {
        goTo(i);
        startAuto();
      })
    );

    const shell = slider.closest('.compete-shell') || slider;
    shell.addEventListener('mouseenter', () => {
      isPaused = true;
      stopAuto();
    });
    shell.addEventListener('mouseleave', () => {
      isPaused = false;
      startAuto();
    });
    slider.addEventListener(
      'touchstart',
      () => {
        isPaused = true;
        stopAuto();
      },
      { passive: true }
    );
    slider.addEventListener(
      'touchend',
      () => {
        isPaused = false;
        startAuto();
      },
      { passive: true }
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopAuto();
      else startAuto();
    });

    startAuto();

    // Sync active dot & counter on native touch/trackpad swipe
    let scrollTimer = null;
    slider.addEventListener(
      'scroll',
      () => {
        if (scrollTimer) clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
          const w = slider.clientWidth || 1;
          syncUI(Math.round(slider.scrollLeft / w));
        }, 60);
      },
      { passive: true }
    );

    // Mouse drag-to-swipe support for desktop
    let dragging = false;
    let startX = 0;
    let startScroll = 0;
    slider.addEventListener('mousedown', (e) => {
      dragging = true;
      startX = e.pageX;
      startScroll = slider.scrollLeft;
      slider.style.scrollBehavior = 'auto';
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      slider.scrollLeft = startScroll - (e.pageX - startX);
    });
    window.addEventListener('mouseup', (e) => {
      if (!dragging) return;
      dragging = false;
      slider.style.scrollBehavior = 'smooth';
      const delta = e.pageX - startX;
      if (Math.abs(delta) > 45) {
        goTo(delta < 0 ? current + 1 : current - 1);
      } else {
        goTo(current);
      }
    });

    // Keyboard left/right when focused
    slider.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(current + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(current - 1);
      }
    });
  }
})();
