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
    date: { en: 'September 12, 2026', tr: '12 Eylül 2026' },
    image: 'assets/news/the-start.jpg',
    title: {
      en: 'The start',
      tr: 'Başlangıç'
    },
    excerpt: {
      en: 'How a group of university students set out to reshape the financial industry worldwide: exploring the ideas, vision, and motivation behind FişAnalytics.',
      tr: 'Bir grup üniversite öğrencisinin finans dünyasını küresel ölçekte yeniden şekillendirmek için nasıl yola çıktığı: FişAnalytics’in arkasındaki fikirler, vizyon ve motivasyon.'
    },
    body: {
      en: [
        'Well, it is not a secret anymore—the world is messed up. People are struggling to save money, and our purchasing power keeps shrinking. Inflation and geopolitical instability play a big role, yes. But modern life itself is just as much to blame. We are always busy, and we constantly make small, impulsive spending decisions we are not even aware of. Before you know it, it becomes nearly impossible to track where your money actually went.',
        'For companies, the problem is even worse. Hundreds of dollars quietly leak out every month simply because businesses lack clear visibility into their day-to-day expenses. Later down the road, those blind spots force tough decisions that hurt the company’s structure and future.',
        'So, who is going to fix this? Definitely not Big Tech, which is currently stuck in the AI mud trying to figure out what to build next.',
        'So who, then? Truthfully, we do not know. We are as shocked as you that things have been driven this way, but we are determined to change the equation, or at least a little bit of it.',
        'We are the FişAnalytics team, who have personally lived through continuous financial crises too. What started as a university project is growing rapidly every single day. Every day, we discuss, plan, and architect a system designed to help you take control of your daily financial life.',
        'This is not just another spreadsheet tool. FişAnalytics is an AI-powered platform that scans your payment receipts, breaks down your spending habits, and delivers actionable insights using a specialized, fine-tuned AI model. The best part? The AI runs locally inside your organization or personal environment. Whatever you have is yours. Your financial data stays strictly private and encrypted using post-quantum algorithms—not even the FişAnalytics team can see it. You get full clarity on what is draining your budget without sacrificing your privacy.',
        'We are starting with small baby steps, and we are confident we will reach our goal.'
      ],
      tr: [
        'Artık bir sır değil—dünya gerçekten zor bir dönemden geçiyor. İnsanlar para biriktirmekte zorlanıyor ve alım gücümüz her geçen gün eriyor. Enflasyon ve jeopolitik belirsizlikler büyük rol oynuyor, evet. Ama modern yaşamın kendisi de en az o kadar pay sahibi. Sürekli koşturuyoruz ve farkında bile olmadan küçük, anlık harcama kararları veriyoruz. Bir bakıyorsunuz, paranızın gerçekte nereye gittiğini takip etmek neredeyse imkânsız hâle gelmiş.',
        'Şirketler için durum daha da ağır. İşletmeler günlük harcamalarını net göremediği için her ay binlerce lira sessizce eriyip gidiyor. İlerleyen süreçte bu kör noktalar, şirketin yapısına ve geleceğine zarar veren zor kararları beraberinde getiriyor.',
        'Peki bunu kim düzeltecek? Şu anda bir sonraki adımında ne inşa edeceğini bulmaya çalışırken yapay zekâ çamuruna saplanmış Büyük Teknoloji şirketleri kesinlikle değil.',
        'Öyleyse kim? Açıkçası biz de bilmiyoruz. İşlerin bu noktaya gelmiş olmasına sizin kadar şaşkınız, ancak denklemi—ya da en azından küçük bir kısmını—değiştirmeye kararlıyız.',
        'Biz, sürekli devam eden finansal krizleri bizzat yaşamış olan FişAnalytics ekibiyiz. Bir üniversite projesi olarak başlayan yolculuğumuz her geçen gün hızla büyüyor. Her gün tartışıyor, planlıyor ve günlük finansal hayatınızın kontrolünü geri almanıza yardımcı olacak bir sistem tasarlıyoruz.',
        'Bu sıradan bir tablo aracı değil. FişAnalytics; ödeme fişlerinizi tarayan, harcama alışkanlıklarınızı çözümleyen ve özel olarak ince ayar yapılmış bir yapay zekâ modeliyle uygulanabilir içgörüler sunan yapay zekâ destekli bir platformdur. En iyi yanı mı? Yapay zekâ, kurumunuzun veya kişisel ortamınızın içinde tamamen yerel olarak çalışır. Sahip olduğunuz her şey size aittir. Finansal verileriniz kuantum sonrası şifreleme algoritmalarıyla korunur ve kesinlikle gizli kalır—FişAnalytics ekibi bile verilerinizi göremez. Gizliliğinizden ödün vermeden bütçenizi neyin tükettiğini net biçimde görürsünüz.',
        'Küçük adımlarla başlıyoruz ve hedefimize ulaşacağımıza yürekten inanıyoruz.'
      ]
    },
    cta: {
      en: [
        {
          label: 'I want to support this project',
          href: 'mailto:mohamedgabdoucontact@gmail.com?subject=Supporting%20Fi%C5%9FAnalytics',
          primary: true
        },
        {
          label: 'I want to talk to you more about this',
          href: 'mailto:mohamedgabdoucontact@gmail.com?subject=Talking%20about%20Fi%C5%9FAnalytics',
          primary: false
        }
      ],
      tr: [
        {
          label: 'Bu projeyi desteklemek istiyorum',
          href: 'mailto:mohamedgabdoucontact@gmail.com?subject=Fi%C5%9FAnalytics%20Deste%C4%9Fi',
          primary: true
        },
        {
          label: 'Bu konuda sizinle daha fazla konuşmak istiyorum',
          href: 'mailto:mohamedgabdoucontact@gmail.com?subject=Fi%C5%9FAnalytics%20Hakk%C4%B1nda',
          primary: false
        }
      ]
    }
  }
];
