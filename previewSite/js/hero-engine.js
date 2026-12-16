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
          vals: ['93.3%', '97.1%', '99.0%'],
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
          vals: ['3.13 s', '16.42 s', '6.41 s'],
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
