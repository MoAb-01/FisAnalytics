/* ==========================================================================
   FişAnalytics — HERO AI Engine Benchmark Table Controller
   Bilingual EN/TR and grouped early pilot benchmark scorecard.
   ========================================================================== */

(function () {
  'use strict';

  const I18N = {
    en: {
      nav_about: 'About',
      nav_overview: 'Overview',
      nav_architecture: 'Architecture',
      nav_hero: 'Benchmarks',
      nav_news: 'News',
      nav_team: 'Developers',
      nav_contact: 'Contact Us',

      dm_back: 'Back to FişAnalytics',
      dm_headline: 'Say Hello to <span>HERO</span>',
      dm_intro_p1:
        'In a new milestone, our development team successfully built an initial version of the HERO (Hybrid Extraction &amp; Receipt Organizer) engine. We competed head-to-head with major cloud AI models and outperformed our main local competitor with noticeable results.',
      dm_intro_p2: 'Check the benchmark results in the table below:',

      mc_info_title: 'Model Information',
      mc_desc_k: 'Description',
      mc_desc_v:
        'HERO is a multimodal receipt and digital invoice extraction engine designed primarily for Turkish retailers and individuals to track their expenses and payments.',
      mc_in_k: 'Inputs',
      mc_in_v:
        'Payment documents (receipts and e-Fatura/e-Arşiv invoices) in <code>.jpg</code>, <code>.png</code>, and multi-page <code>.pdf</code> formats (up to 512 subword tokens per page).',
      mc_out_k: 'Outputs',
      mc_out_v:
        'Structured JSON entities (<code>merchant_name</code>, <code>receipt_date</code>, <code>subtotal</code>, <code>vat_total</code>, <code>grand_total</code>, and <code>line_items</code> with KDV rates).',
      mc_arch_k: 'Architecture',
      mc_arch_v:
        'HERO is a 4-stage hybrid pipeline combining OpenCV preprocessing, Spatial OCR (RapidOCR PP-OCRv5 Latin), a quantized <code>236.18 MB</code> ONNX INT8 LayoutLMv3 encoder, and a deterministic Turkish fiscal constraint solver.',

      mc_data_title: 'Model Data',
      mc_ds_k: 'Training Dataset',
      mc_ds_v:
        'HERO was trained via domain-adaptive transfer learning and supervised sequence labeling over a diverse collection of Turkish retail receipts and e-Fatura/e-Arşiv layouts, combining publicly available MIT-licensed datasets, prepared annotated invoice data, and anonymized data from users who voluntarily joined the project in accordance with FişAnalytics’ Terms of Service, Privacy Policy, and user consent controls.',
      mc_proc_k: 'Training Data Processing',
      mc_proc_v: 'Production-matched RapidOCR word tokenization aligned to YOLO ground-truth bounding boxes.',

      mc_impl_title: 'Implementation &amp; Efficiency',
      mc_hw_k: 'Hardware',
      mc_hw_v: 'HERO was trained on a single NVIDIA T4 GPU and is deployed strictly on consumer CPUs with no GPU requirement.',
      mc_sw_k: 'Software',
      mc_sw_v: 'Training was performed using PyTorch and Hugging Face Transformers; production inference runs on ONNX Runtime (INT8).',

      mc_eval_title: 'Evaluation',
      mc_eval_app_k: 'Approach',
      mc_eval_app_v:
        'We evaluated HERO across a strictly held-out benchmark of 107 real Turkish retail receipts covering total amount accuracy, KDV tax calculations, transaction dates, merchant matching, hallucination rate, and local CPU latency.',
      mc_eval_res_k: 'Benchmark Results',

      mc_use_title: 'Intended Usage &amp; Limitations',
      mc_ben_k: 'Benefit &amp; Intended Usage',
      mc_ben_v:
        'HERO is our latest hybrid extraction model, excelling in structured data extraction across retail, shopping, industrial, healthcare, and institutional payment receipts. Combining spatial OCR with domain-specific training and deterministic fiscal checks, HERO automates expense documentation, KDV (1% / 8% / 10% / 18% / 20%) ledger auditing, human-in-the-loop verification, and offline/privacy-sensitive deployments for individuals and SMEs.',
      mc_lim_k: 'Known Limitations',
      mc_lim_v:
        'While exhibiting a 0.0% verified hallucination rate, HERO may show lower confidence on severely faded or blurry images, leaving low-confidence fields unverified or unhighlighted for human review.',
      mc_acc_k: 'Acceptable Usage',
      mc_acc_intro:
        'Built for lawful bookkeeping and expense analytics; must be paired with human review before official tax filing. This model must not be integrated into unauthorized third-party systems outside FişAnalytics. Any attempt to bypass controls or misuse the platform is strictly prohibited, including:',
      mc_acc_li1: 'Harvesting or scraping data without authorization, or violating applicable laws and regulations.',
      mc_acc_li2: 'Compromising the privacy of others through unauthorized third-party data submission.',
      mc_acc_li3: 'Storing sexually explicit, violent, hateful, or harmful content on the platform.',

      dm_callout: 'That is our AI engine',
      col_category: 'Category',
      col_benchmark: 'Benchmark',
      dm_footnote:
        '*Results based on our lab experiments. Overall comparisons may vary.<br>*HERO is still under development; results may be updated in the final release.<br>*API calling has been used for Gemini 4 Hydrogen.',

      footer_col_nav: 'Sections',
      footer_copy: '© 2026 FişAnalytics'
    },
    tr: {
      nav_about: 'Hakkında',
      nav_overview: 'Genel Bakış',
      nav_architecture: 'Mimari',
      nav_hero: 'Kıyaslamalar',
      nav_news: 'Haberler',
      nav_team: 'Geliştiriciler',
      nav_contact: 'İletişim',

      dm_back: 'FişAnalytics’e Dön',
      dm_headline: '<span>HERO</span> ile Tanışın',
      dm_intro_p1:
        'Yeni bir kilometre taşında, geliştirme ekibimiz HERO (Hybrid Extraction &amp; Receipt Organizer) motorunun ilk sürümünü başarıyla oluşturdu. Büyük bulut yapay zeka modelleriyle başa baş yarıştık ve başlıca yerel rakibimizi belirgin sonuçlarla geride bıraktık.',
      dm_intro_p2: 'Kıyaslama sonuçlarını aşağıdaki tabloda inceleyebilirsiniz:',

      mc_info_title: 'Model Bilgileri',
      mc_desc_k: 'Açıklama',
      mc_desc_v:
        'HERO, başta Türkiye’deki perakendeciler ve bireysel kullanıcıların harcama ve ödemelerini takip etmesi için tasarlanmış çok modlu bir fiş ve dijital fatura çıkarım motorudur.',
      mc_in_k: 'Girdiler',
      mc_in_v:
        '<code>.jpg</code>, <code>.png</code> ve çok sayfalı <code>.pdf</code> formatlarındaki ödeme belgeleri (sayfa başına en fazla 512 alt kelime belirteci).',
      mc_out_k: 'Çıktılar',
      mc_out_v:
        'Yapılandırılmış JSON varlıkları (<code>merchant_name</code>, <code>receipt_date</code>, <code>subtotal</code>, <code>vat_total</code>, <code>grand_total</code> ve KDV oranlı <code>line_items</code>).',
      mc_arch_k: 'Mimari',
      mc_arch_v:
        'HERO; OpenCV ön işleme, Uzamsal OCR (RapidOCR PP-OCRv5 Latin), nicemlenmiş <code>236.18 MB</code> ONNX INT8 LayoutLMv3 kodlayıcı ve deterministik Türkçe mali kısıt çözücüyü birleştiren 4 aşamalı hibrit bir hattır.',

      mc_data_title: 'Model Verileri',
      mc_ds_k: 'Eğitim Veri Seti',
      mc_ds_v:
        'HERO; kamuya açık MIT lisanslı veri setlerini, hazırlanmış etiketli fatura verilerini ve FişAnalytics Hizmet Şartları, Gizlilik Politikası ile kullanıcı onay kontrolleri kapsamında projeye gönüllü katılan kullanıcılardan elde edilen anonimleştirilmiş verileri bir araya getirerek alana uyarlanmış transfer öğrenmesi ve denetimli dizi etiketleme teknikleriyle eğitilmiştir.',
      mc_proc_k: 'Eğitim Verisi İşleme',
      mc_proc_v: 'YOLO gerçek referans kutularıyla hizalanmış, üretim ortamıyla birebir eşleşen RapidOCR kelime belirteçlemesi.',

      mc_impl_title: 'Uygulama ve Verimlilik',
      mc_hw_k: 'Donanım',
      mc_hw_v: 'HERO tek bir NVIDIA T4 GPU üzerinde eğitilmiştir ve yalnızca standart CPU’lar üzerinde GPU gerektirmeden çalışır.',
      mc_sw_k: 'Yazılım',
      mc_sw_v: 'Eğitim PyTorch ve Hugging Face Transformers ile gerçekleştirilmiş; üretim çıkarımı ONNX Runtime (INT8) üzerinde çalıştırılmıştır.',

      mc_eval_title: 'Değerlendirme',
      mc_eval_app_k: 'Yaklaşım',
      mc_eval_app_v:
        'HERO’yu; toplam tutar doğruluğu, KDV hesaplamaları, işlem tarihleri, satıcı eşleşmesi, halüsinasyon oranı ve yerel CPU gecikmesini kapsayan 107 gerçek Türkçe perakende fişinden oluşan ayrılmış test seti üzerinde değerlendirdik.',
      mc_eval_res_k: 'Kıyaslama Sonuçları',

      mc_use_title: 'Kullanım Amacı ve Sınırlamalar',
      mc_ben_k: 'Fayda ve Amaçlanan Kullanım',
      mc_ben_v:
        'HERO; alışveriş, sanayi, sağlık ve kurumsal ödeme fişlerinde yüksek doğrulukla veri çıkarımı yapan en güncel hibrit modelimizdir. Uzamsal OCR’ı alana özgü eğitim ve deterministik mali kontrollerle birleştirerek bireyler ve KOBİ’ler için gider belgelemeyi, KDV (%1 / %8 / %10 / %18 / %20) denetimini, insan onaylı doğrulamayı ve çevrimdışı/gizlilik odaklı kurulumları otomatikleştirir.',
      mc_lim_k: 'Bilinen Sınırlamalar',
      mc_lim_v:
        'Doğrulanmış %0,0 halüsinasyon oranına sahip olmasına rağmen, aşırı silik veya bulanık görsellerde güven skoru düşebilir ve düşük güvenli alanlar insan incelemesi için vurgulanmadan bırakılabilir.',
      mc_acc_k: 'Kabul Edilebilir Kullanım',
      mc_acc_intro:
        'Yasal muhasebe ve gider analitiği için geliştirilmiştir; resmi vergi beyanı öncesinde insan incelemesiyle birlikte kullanılmalıdır. Bu model FişAnalytics dışındaki yetkisiz üçüncü taraf sistemlere entegre edilemez. Kontrolleri aşmaya veya platformu kötüye kullanmaya yönelik her türlü girişim kesinlikle yasaktır:',
      mc_acc_li1: 'İzinsiz veri toplamak, kazımak veya yürürlükteki yasa ve düzenlemeleri ihlal etmek.',
      mc_acc_li2: 'Yetkisiz üçüncü taraf verileri yükleyerek başkalarının gizliliğini ihlal etmek.',
      mc_acc_li3: 'Platformda müstehcen, şiddet içeren, nefret söylemi barındıran veya zararlı içerik depolamak.',

      dm_callout: 'İşte yapay zeka motorumuz',
      col_category: 'Kategori',
      col_benchmark: 'Kıyaslama',
      dm_footnote:
        '*Sonuçlar laboratuvar deneylerimize dayanmaktadır. Genel karşılaştırmalar farklılık gösterebilir.<br>*HERO hâlâ geliştirme aşamasındadır; sonuçlar nihai sürümde güncellenebilir.<br>*Gemini 4 Hydrogen için API çağrısı kullanılmıştır.',

      footer_col_nav: 'Bölümler',
      footer_copy: '© 2026 FişAnalytics'
    }
  };

  /* Verified Held-Out Dataset (n = 107 Unseen Real Turkish Retail Receipts, seed = 42)
     Columns: [HERO v2 + Constraint Solver (236 MB CPU), DeepSeek-OCR 2 (6.8 GB T4 GPU, 1024/768 crop), Gemini 4 Hydrogen (Cloud)] */
  const SCORECARD_MATRIX = [
    {
      category: { en: 'Extraction Accuracy', tr: 'Çıkarım Doğruluğu' },
      rows: [
        {
          bench: { en: 'Total Exact', tr: 'Toplam İsabeti' },
          vals: ['98.1%', '80.4%', '100%'],
          heroHighlight: false
        },
        {
          bench: { en: 'Calculations & Metrics', tr: 'Hesaplamalar ve Metrikler' },
          vals: ['98.1%', '75.7%', '100%'],
          heroHighlight: false
        },
        {
          bench: { en: 'Date Exact', tr: 'Tarih İsabeti' },
          vals: ['95.2%', '97.1%', '99.0%'],
          heroHighlight: false
        },
        {
          bench: { en: 'Merchant Match', tr: 'Satıcı Eşleşmesi' },
          vals: ['96.2%', '91.5%', '99.1%'],
          heroHighlight: false
        }
      ]
    },
    {
      category: { en: 'Reliability & Speed', tr: 'Güvenilirlik ve Hız' },
      rows: [
        {
          bench: { en: 'Hallucination Rate', tr: 'Halüsinasyon Oranı' },
          vals: ['0.0%', '7.5%', '0.0%'],
          heroHighlight: true
        },
        {
          bench: { en: 'Median Latency', tr: 'Medyan Gecikme' },
          vals: ['3.23 s', '16.42 s', '6.41 s'],
          heroHighlight: true
        }
      ]
    },
    {
      category: { en: 'Edge & Privacy', tr: 'Uç ve Gizlilik' },
      rows: [
        {
          bench: { en: 'Model Footprint', tr: 'Model Boyutu' },
          vals: ['236 MB', '6.8 GB', { en: 'Cloud', tr: 'Bulut' }],
          heroHighlight: true
        },
        {
          bench: { en: 'Local', tr: 'Yerel' },
          vals: [
            { en: 'Yes', tr: 'Evet' },
            { en: 'Yes', tr: 'Evet' },
            { en: 'No', tr: 'Hayır' }
          ],
          heroHighlight: true
        }
      ]
    }
  ];

  let currentLang = 'en';

  function readStoredLang() {
    try {
      const saved = sessionStorage.getItem('fis_lang');
      if (saved === 'tr' || saved === 'en') return saved;
    } catch (_) {}
    return 'en';
  }

  function renderScorecard() {
    const tbody = document.getElementById('dmScorecardBody');
    if (!tbody) return;

    tbody.innerHTML = SCORECARD_MATRIX.map((group) =>
      group.rows
        .map((row, idx) => {
          const isGroupStart = idx === 0;
          const catCell = isGroupStart
            ? `<td class="dm-cell-cat" rowspan="${group.rows.length}">${group.category[currentLang]}</td>`
            : '';
          const cells = row.vals
            .map((v, colIdx) => {
              const txt = typeof v === 'string' ? v : v[currentLang];
              const isHeroCol = colIdx === 0;
              const cls = isHeroCol
                ? row.heroHighlight
                  ? 'dm-cell-hero is-win'
                  : 'dm-cell-hero'
                : '';
              return `<td class="${cls}">${txt}</td>`;
            })
            .join('');

          return `
            <tr class="${isGroupStart ? 'is-group-start' : ''}">
              ${catCell}
              <td class="dm-cell-bench">${row.bench[currentLang]}</td>
              ${cells}
            </tr>
          `;
        })
        .join('')
    ).join('');
  }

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

    renderScorecard();
    positionHeroCallout();
  }

  function positionHeroCallout() {
    const callout = document.getElementById('dmHeroCallout');
    const heroTh = document.querySelector('.dm-th-hero');
    const block = document.querySelector('.dm-table-block');
    if (!callout || !heroTh || !block) return;

    const blockRect = block.getBoundingClientRect();
    const thRect = heroTh.getBoundingClientRect();
    const targetX = thRect.left - blockRect.left + thRect.width * 0.5;
    callout.style.left = `${Math.max(12, targetX - 10)}px`;
  }

  function initNavAndReveal() {
    const nav = document.getElementById('siteNav');
    const toggle = document.getElementById('navToggle');
    if (toggle && nav) {
      toggle.addEventListener('click', () => {
        const open = nav.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', String(open));
      });
      nav.querySelectorAll('a').forEach((a) => {
        a.addEventListener('click', () => {
          nav.classList.remove('is-open');
          toggle.setAttribute('aria-expanded', 'false');
        });
      });
    }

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
        { threshold: 0.08 }
      );
      revealEls.forEach((el) => io.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.lang-toggle__btn').forEach((btn) => {
      btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
    });

    initNavAndReveal();
    setLanguage(readStoredLang());
    window.addEventListener('resize', positionHeroCallout, { passive: true });
    const scroller = document.querySelector('.dm-table-scroll');
    if (scroller) {
      scroller.addEventListener('scroll', positionHeroCallout, { passive: true });
    }
  });
})();
