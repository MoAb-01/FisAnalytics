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
    date: { en: 'October 5, 2026', tr: '5 Ekim 2026' },
    image: 'assets/news/website-under-development.png',
    title: {
      en: 'Website is under development',
      tr: 'Web sitesi geliştirme aşamasında'
    },
    excerpt: {
      en: 'Read our latest update on the FişAnalytics website and our take on vibecoding.',
      tr: 'FişAnalytics web sitesindeki son gelişmeleri ve vibe-coding hakkındaki düşüncelerimizi okuyun.'
    },
    body: {
      en: [
        'A website providing a unique user experience is being built for our project. In a world full of AI slop, we wanted to really give something real and reliable. Planned tech stack: HTML, CSS, and JavaScript.',
        'Can you vibe-code a website using AI tools? Well, if it is your personal website or a simple landing page, you can vibe-code it—yes. But when it comes to the FişAnalytics project, we cannot vibe it up: we cannot tolerate vulnerabilities or errors that may arise later due to a careless shortcut we took just to save ourselves effort.',
        'Just as importantly, AI never really gives the same user experience as human craftsmanship. Our execution will stay 80% human and 20% AI-assisted. And that is also our message to other tech companies: for God’s sake, stop destroying the industry. In fact, pre-written code has existed for decades—before AI we had Wix (if you still remember it), then Stack Overflow came when serious coding stepped in, and we had tons of open-source projects on GitHub. Yet nobody took a website and copied it, even though it was easy back then with some basic knowledge. Do you know why? Because raw code alone does not mean anything. Yes, it is arguably 80% of a software project, but the remaining 20% is what actually makes your project usable—meaning people rely on it daily, not open it once and close it. AI is useful and we should adapt to it, not hand over our brains and hope for the best. AI is a supportive tool—it is not meant to be used as the main tool, and never to replace human creativity.'
      ],
      tr: [
        'Projemiz için benzersiz bir kullanıcı deneyimi sunan bir web sitesi inşa ediyoruz. Yapay zekâ üretimi sıradan işlerle dolu bir dünyada insanlara gerçekten sağlam ve güvenilir bir şey sunmak istedik. Planlanan teknoloji yığını: HTML, CSS ve JavaScript.',
        'Yapay zekâ araçlarıyla “vibe-code” ederek bir web sitesi yapılabilir mi? Kişisel bir site veya basit bir tanıtım sayfasıysa evet, yapabilirsiniz. Ancak söz konusu FişAnalytics projesi olduğunda işi şansa bırakamayız: sırf kendimizi yormamak için aldığımız dikkatsiz bir kestirmenin ileride yol açacağı güvenlik açıklarını veya hataları asla tolere edemeyiz.',
        'En az bunun kadar önemli bir nokta da şu: yapay zekâ hiçbir zaman insan elinden çıkan deneyimin yerini tutamaz. Üretim anlayışımız %80 insan emeği, %20 yapay zekâ desteği olarak kalacak. Diğer teknoloji şirketlerine de mesajımız budur: lütfen artık sektörü mahvetmeyi bırakın. Aslında hazır kod on yıllardır var—yapay zekâdan önce Wix vardı (hâlâ hatırlayan varsa), ardından ciddi yazılım geliştirme için Stack Overflow ve GitHub’da sayısız açık kaynak proje ortaya çıktı. Ama biliyor musunuz, o zamanlar temel bir bilgiyle kopyalamak çok kolay olduğu hâlde kimse bir web sitesini alıp birebir kopyalamadı. Neden mi? Çünkü tek başına kod hiçbir şey ifade etmez. Evet, bir yazılım projesinin belki %80’ini kod oluşturur; ancak geri kalan %20, o projeyi gerçekten kullanılabilir kılan şeydir—yani bir kez açılıp kapatılan değil, kullanıcıların her gün güvenle kullandığı bir ürüne dönüştüren kısımdır. Yapay zekâ faydalıdır ve ona uyum sağlamalıyız; ancak beynimizi ona teslim edip iyi olmasını ummamalıyız. Yapay zekâ yalnızca destekleyici bir araçtır; hiçbir zaman ana araç olarak kullanılmak veya insan yaratıcılığının yerini almak için tasarlanmamıştır.'
      ]
    },
    cta: {
      en: [
        {
          label: 'Wow, I am inspired by your words. I want to become a supporter for this project',
          href: 'mailto:mohamedgabdoucontact@gmail.com?subject=Supporting%20Fi%C5%9FAnalytics',
          primary: true
        }
      ],
      tr: [
        {
          label: 'Sözlerinizden çok etkilendim. Bu projenin destekçisi olmak istiyorum',
          href: 'mailto:mohamedgabdoucontact@gmail.com?subject=Fi%C5%9FAnalytics%20Deste%C4%9Fi',
          primary: true
        }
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
