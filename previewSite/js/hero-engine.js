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
        'HERO is a multimodal receipt &amp; digital extraction engine designed primarily for Turkish retailers and individuals to track their payments.',
      mc_in_k: 'Inputs',
      mc_in_v:
        'Payments (e.g., receipt and invoice images) in multiple formats (<code>.jpg</code>, <code>.png</code>, <code>.pdf</code>, up to 512 subword tokens).',
      mc_out_k: 'Outputs',
      mc_out_v:
        'Structured JSON entities (<code>merchant_name</code>, <code>receipt_date</code>, <code>subtotal</code>, <code>vat_total</code>, <code>grand_total</code>, <code>line_items</code> with KDV rates).',
      mc_arch_k: 'Architecture',
      mc_arch_v:
        'HERO is a 4-stage hybrid pipeline processed via OpenCV, Spatial OCR, and a quantized <code>236.18 MB</code> ONNX INT8 LayoutLMv3 encoder.',

      mc_data_title: 'Model Data',
      mc_ds_k: 'Training Dataset',
      mc_ds_v1:
        'The pre-training dataset was a large-scale, diverse collection of data encompassing a wide range of receipts, e-Fatura, and digital payments, including publicly available web documents, PDF files, and images. HERO was adapted using domain-adaptive transfer learning techniques.',
      mc_ds_v2:
        'The training dataset also includes publicly available downloadable datasets, prepared annotated datasets, and user data collected from users who voluntarily joined the project in accordance with FişAnalytics’ relevant Terms of Service, Privacy Policy, service-specific policies, and user controls.',
      mc_proc_k: 'Training Data Processing',
      mc_proc_v: 'Production-matched RapidOCR word tokenization aligned to YOLO ground-truth boxes.',

      mc_impl_title: 'Implementation &amp; Efficiency',
      mc_hw_k: 'Hardware',
      mc_hw_v: 'HERO was trained on a single NVIDIA T4 GPU and deployed strictly on consumer <strong>CPUs</strong> with no GPU requirement.',
      mc_sw_k: 'Software',
      mc_sw_v: 'Training was done using PyTorch &amp; Hugging Face.',

      mc_eval_title: 'Evaluation',

      mc_use_title: 'Intended Usage &amp; Limitations',
      mc_ben_k: 'Benefit &amp; Intended Usage',
      mc_ben_v1:
        'HERO is our latest hybrid model, excelling in data extraction of receipt papers with high accuracy across shopping, industrial, hospital, and defense-related payment receipts. HERO combines specialized OCR tools with domain training techniques to automate documenting and analyzing expenses.',
      mc_ben_v2:
        'Personal and SME expense tracking, KDV (1% / 8% / 10% / 18% / 20%) ledger auditing, human-in-the-loop receipt verification, and offline/privacy-sensitive deployments.',
      mc_lim_k: 'Known Limitations',
      mc_lim_v:
        'While it showed a 0.0% hallucination rate, HERO may exhibit confusion on unclear pictures, resulting in lower confidence scores that leave some areas unhighlighted.',
      mc_acc_k: 'Acceptable Usage',
      mc_acc_intro:
        'Built for lawful bookkeeping and expense analytics; must be paired with human review before official tax filing. Additionally, this model shall not be integrated into other systems unrelated to FişAnalytics. Any attempt to work around controls or use the platform for the following is a clear violation of our policy and is prohibited:',
      mc_acc_li1: 'Stealing or farming data without authorization, or otherwise violating applicable laws or regulations.',
      mc_acc_li2: 'Compromising the privacy of others when submitting data to our system.',
      mc_acc_li3: 'Working around controls to store sexually explicit, violent, hateful, or harmful content inside the platform.',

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
        'HERO, başta Türkiye’deki perakendeciler ve bireysel kullanıcıların ödemelerini takip etmesi için tasarlanmış çok modlu bir fiş ve dijital belge çıkarım motorudur.',
      mc_in_k: 'Girdiler',
      mc_in_v:
        'Birden fazla formatta (<code>.jpg</code>, <code>.png</code>, <code>.pdf</code>, en fazla 512 alt kelime belirteci) ödeme belgeleri (ör. fiş ve fatura görüntüleri).',
      mc_out_k: 'Çıktılar',
      mc_out_v:
        'Yapılandırılmış JSON varlıkları (<code>merchant_name</code>, <code>receipt_date</code>, <code>subtotal</code>, <code>vat_total</code>, <code>grand_total</code> ve KDV oranlı <code>line_items</code>).',
      mc_arch_k: 'Mimari',
      mc_arch_v:
        'HERO; OpenCV, Uzamsal OCR ve nicemlenmiş <code>236.18 MB</code> ONNX INT8 LayoutLMv3 kodlayıcı üzerinden işlenen 4 aşamalı hibrit bir hattır.',

      mc_data_title: 'Model Verileri',
      mc_ds_k: 'Eğitim Veri Seti',
      mc_ds_v1:
        'Ön eğitim veri seti; kamuya açık web belgeleri, PDF dosyaları ve görseller dahil olmak üzere geniş bir fiş, e-Fatura ve dijital ödeme yelpazesini kapsayan çeşitli bir veri koleksiyonundan oluşur. HERO, alana uyarlanmış transfer öğrenmesi teknikleriyle uyarlanmıştır.',
      mc_ds_v2:
        'Eğitim veri seti ayrıca kamuya açık indirilebilir veri setlerini, hazırlanmış etiketli veri setlerini ve FişAnalytics’in ilgili Hizmet Şartları, Gizlilik Politikası, hizmete özel politikaları ve kullanıcı kontrolleri doğrultusunda projeye gönüllü katılan kullanıcılardan toplanan verileri içerir.',
      mc_proc_k: 'Eğitim Verisi İşleme',
      mc_proc_v: 'YOLO referans kutularıyla hizalanmış, üretimle eşleşen RapidOCR kelime belirteçlemesi.',

      mc_impl_title: 'Uygulama ve Verimlilik',
      mc_hw_k: 'Donanım',
      mc_hw_v: 'HERO tek bir NVIDIA T4 GPU üzerinde eğitilmiştir ve yalnızca standart <strong>CPU</strong>’lar üzerinde GPU gerektirmeden çalışır.',
      mc_sw_k: 'Yazılım',
      mc_sw_v: 'Eğitim PyTorch ve Hugging Face kullanılarak gerçekleştirilmiştir.',

      mc_eval_title: 'Değerlendirme',

      mc_use_title: 'Kullanım Amacı ve Sınırlamalar',
      mc_ben_k: 'Fayda ve Amaçlanan Kullanım',
      mc_ben_v1:
        'HERO; alışveriş, sanayi, hastane ve savunma alanındaki ödeme fişlerinde yüksek doğrulukla veri çıkarımı yapan en güncel hibrit modelimizdir. Harcamaları belgeleme ve analiz etme sürecini otomatikleştirmek için özel OCR araçlarını alana özgü eğitim teknikleriyle birleştirir.',
      mc_ben_v2:
        'Bireysel ve KOBİ gider takibi, KDV (%1 / %8 / %10 / %18 / %20) defter denetimi, insan onaylı fiş doğrulama ve çevrimdışı/gizlilik odaklı kurulumlar.',
      mc_lim_k: 'Bilinen Sınırlamalar',
      mc_lim_v:
        '%0,0 halüsinasyon oranı göstermesine rağmen HERO, net olmayan görüntülerde karışıklık yaşayabilir; bu da düşük güven skoruna yol açarak bazı alanların vurgulanmadan kalmasına neden olabilir.',
      mc_acc_k: 'Kabul Edilebilir Kullanım',
      mc_acc_intro:
        'Yasal muhasebe ve gider analitiği için geliştirilmiştir; resmi vergi beyanı öncesinde insan incelemesiyle birlikte kullanılmalıdır. Ayrıca bu model FişAnalytics ile ilgisiz başka sistemlere entegre edilemez. Kontrolleri aşmaya veya platformu aşağıdaki amaçlarla kullanmaya yönelik her türlü girişim politikamızın açık ihlalidir ve yasaktır:',
      mc_acc_li1: 'İzinsiz veri çalmak veya toplamak ya da yürürlükteki yasa ve düzenlemeleri ihlal etmek.',
      mc_acc_li2: 'Sistemimize veri yüklerken başkalarının gizliliğini ihlal etmek.',
      mc_acc_li3: 'Kontrolleri aşarak platformda müstehcen, şiddet içeren, nefret söylemi barındıran veya zararlı içerik depolamak.',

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
