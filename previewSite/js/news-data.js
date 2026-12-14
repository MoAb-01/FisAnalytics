/**
 * FişAnalytics — News & Project Updates Data
 *
 * Add or edit posts here. Each post automatically appears on `news.html`
 * and gets its own full page at `article.html?slug=<slug>`.
 * To use a real photo, place it in `assets/news/` and update `image`.
 */

window.FIS_NEWS = [
  {
    slug: 'four-layer-architecture-finalized',
    date: { en: 'December 12, 2026', tr: '12 Aralık 2026' },
    image: 'assets/news/architecture-blueprint.svg',
    title: {
      en: 'FişAnalytics Four-Layer Architecture & Requirements Finalized',
      tr: 'FişAnalytics Dört Katmanlı Mimarisi ve Gereksinimleri Tamamlandı'
    },
    excerpt: {
      en: 'Our engineering team has finalized the system specification separating presentation, API validation, multimodal extraction, and relational storage.',
      tr: 'Sunum, API doğrulama, çok modlu çıkarım ve ilişkisel depolamayı ayıran sistem spesifikasyonu ekibimiz tarafından tamamlandı.'
    },
    body: {
      en: [
        'We have officially completed the functional and deployment specification for FişAnalytics. Rather than coupling document parsing with database or interface schemas, the platform is structured into four isolated layers: Presentation, Application API, AI Engine, and Storage & Analytics.',
        'For reproducible local evaluation and deployment, layers two through four run across four isolated containers over a private Docker Compose bridge network: FastAPI (api), the OpenCV + PaddleOCR + ONNX INT8 extraction service (ai-engine), PostgreSQL 16 (postgres), and S3-compatible MinIO object storage (minio).',
        'Only the FastAPI container exposes an external HTTPS endpoint governed by strict CORS rules for the Netlify-hosted frontend. Persistent named Docker volumes ensure raw receipt scans and structured ledger entries remain intact across container restarts.'
      ],
      tr: [
        'FişAnalytics için fonksiyonel ve dağıtım spesifikasyonunu resmen tamamladık. Belge ayrıştırma sürecini veritabanı veya arayüz şemalarına bağlamak yerine platformu dört izole katmana ayırdık: Sunum, Uygulama API, Yapay Zeka Motoru ve Depolama & Analitik.',
        'Tekrarlanabilir yerel değerlendirme ve dağıtım için ikinci, üçüncü ve dördüncü katmanlar özel bir Docker Compose köprü ağı üzerinde dört izole konteyner halinde çalışır: FastAPI (api), OpenCV + PaddleOCR + ONNX INT8 çıkarım servisi (ai-engine), PostgreSQL 16 (postgres) ve S3 uyumlu MinIO nesne depolama (minio).',
        'Yalnızca FastAPI konteyneri, Netlify üzerinde barındırılan ön yüz için sıkı CORS kurallarıyla yapılandırılmış dış HTTPS uç noktası sunar. Adlandırılmış kalıcı Docker birimleri ham fiş görsellerinin ve yapılandırılmış kayıtların konteyner yeniden başlatmalarında korunmasını sağlar.'
      ]
    }
  },
  {
    slug: 'opencv-paddleocr-layoutlmv3-pipeline',
    date: { en: 'December 5, 2026', tr: '5 Aralık 2026' },
    image: 'assets/news/ocr-pipeline.svg',
    title: {
      en: 'Deskewing Thermal Receipts with OpenCV, PaddleOCR & ONNX INT8',
      tr: 'OpenCV, PaddleOCR ve ONNX INT8 ile Termal Fişlerin İşlenmesi'
    },
    excerpt: {
      en: 'How FişAnalytics turns crumpled, angled retail receipts into normalized [0, 1000] 2D bounding boxes and structured entities.',
      tr: 'FişAnalytics’in eğik ve kırışık perakende fişlerini nasıl normalize [0, 1000] 2B kutulara ve yapılandırılmış varlıklara dönüştürdüğü.'
    },
    body: {
      en: [
        'Real-world retail receipts are rarely flat or evenly lit. Thermal paper curls, tilts, and fades quickly—making naive text OCR unreliable for financial tracking. Every capture entering FişAnalytics first passes through an OpenCV preprocessing stage that locates document contours, applies perspective deskewing, and normalizes contrast.',
        'Once straightened, PaddleOCR extracts text tokens together with their 2D spatial coordinates mapped onto a scale-invariant [0, 1000] grid. Those normalized coordinates are preserved in PostgreSQL JSONB columns so users can inspect color-coded bounding boxes directly on top of the original receipt image.',
        'Finally, a quantized ONNX INT8 LayoutLMv3 model fuses text tokens, 2D bounding boxes, and visual patches to classify Merchant, Date, Line Items, KDV (VAT), and Grand Total with field-level confidence scores.'
      ],
      tr: [
        'Gerçek dünyadaki perakende fişleri nadiren düz ve dengeli ışıklıdır. Termal kâğıt hızla kıvrılır, eğilir ve solar; bu da klasik metin OCR yöntemlerini finansal takip için yetersiz kılar. FişAnalytics’e giren her görüntü önce OpenCV ön işlemesinden geçerek belge kenarlarını bulur, perspektif düzeltme uygular ve kontrastı normalize eder.',
        'Düzeltilen görüntü üzerinde PaddleOCR, metin belirteçlerini ölçekten bağımsız [0, 1000] uzamsal koordinat ölçeğine normalize edilmiş 2B kutularla birlikte çıkarır. Bu koordinatlar PostgreSQL JSONB sütunlarında saklanarak orijinal fiş üzerinde renk kodlu inceleme yapılmasını sağlar.',
        'Son aşamada kuantize edilmiş ONNX INT8 LayoutLMv3 modeli; metin belirteçlerini, 2B kutuları ve görsel parçaları birleştirerek Satıcı, Tarih, Kalemler, KDV ve Genel Toplam alanlarını güven skorlarıyla sınıflandırır.'
      ]
    }
  },
  {
    slug: 'kdv-arithmetic-verification-and-sql-views',
    date: { en: 'November 26, 2026', tr: '26 Kasım 2026' },
    image: 'assets/news/kdv-ledger.svg',
    title: {
      en: 'KDV Arithmetic Verification & Zero-Duplicate Receipt Persistence',
      tr: 'KDV Aritmetik Doğrulaması ve Mükerrer Fiş Engelleme'
    },
    excerpt: {
      en: 'Ensuring every stored receipt reconciles line-item subtotals and KDV rates cleanly before feeding category and tax views.',
      tr: 'Her fişin kategori ve vergi görünümlerine aktarılmadan önce kalem toplamları ve KDV oranlarıyla tutarlılığının denetlenmesi.'
    },
    body: {
      en: [
        'Financial analytics are only useful when the underlying numbers can be trusted. Before invoking inference on any uploaded file, the FastAPI gateway computes a SHA-256 hash and checks it against the unique file_hash constraint in PostgreSQL 16—blocking accidental duplicate uploads immediately.',
        'After field extraction, our deterministic verification layer checks whether pre-tax line-item subtotals plus tiered KDV amounts (1%, 10%, 20%) equal the extracted grand total. Any discrepancy or field prediction scoring below the 0.85 confidence threshold is flagged as NEEDS_REVIEW for rapid manual confirmation.',
        'Verified records feed two pre-aggregated SQL views—v_category_spending and v_vat_summary—enabling fast dashboard filtering and structured .csv or .json export for both organizations and individuals.'
      ],
      tr: [
        'Finansal analizler ancak arkasındaki rakamlara güvenilebildiğinde değer üretir. FastAPI ağ geçidi yüklenen her dosya için çıkarım başlatmadan önce SHA-256 özeti hesaplar ve PostgreSQL 16 üzerindeki benzersiz file_hash kısıtıyla karşılaştırarak mükerrer yüklemeleri anında engeller.',
        'Alan çıkarımının ardından deterministik doğrulama katmanı, vergi öncesi kalem ara toplamları ile KDV tutarlarının (%1, %10, %20) genel toplama eşit olup olmadığını denetler. Herhangi bir tutarsızlık veya 0.85 güven eşiğinin altındaki alanlar hızlı manuel inceleme için NEEDS_REVIEW olarak işaretlenir.',
        'Doğrulanmış kayıtlar v_category_spending ve v_vat_summary adlı iki analitik SQL görünümünü besleyerek hem kurumlar hem bireyler için hızlı filtreleme ve .csv/.json dışa aktarım olanağı sunar.'
      ]
    }
  }
];
