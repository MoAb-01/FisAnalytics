/* ==========================================================================
   FişAnalytics — News Listing & Single Article Page Controller
   ========================================================================== */

(function () {
  'use strict';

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

      news_title: 'News',
      news_lead: 'Updates, engineering milestones, and notes from the FişAnalytics team.',
      read_more: 'Read post',
      back_news: 'Back to News',
      prev_post: 'Previous',
      next_post: 'Next',

      footer_note: 'Project introduction showcase for FişAnalytics — transforming retail payment receipts into verified KDV and spending analytics.',
      footer_col_nav: 'Sections',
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

      news_title: 'Haberler',
      news_lead: 'FişAnalytics ekibinden güncellemeler, mühendislik notları ve kilometre taşları.',
      read_more: 'Yazıyı oku',
      back_news: 'Haberlere Dön',
      prev_post: 'Önceki',
      next_post: 'Sonraki',

      footer_note: 'FişAnalytics proje tanıtım önizlemesi — perakende ödeme fişlerini doğrulanmış KDV ve harcama analizlerine dönüştürür.',
      footer_col_nav: 'Bölümler',
      footer_col_team: 'Geliştiriciler (FR-1.8)',
      footer_test_404: '404 Hata Sayfasını Test Et',
      footer_copy: '© 2026 FişAnalytics'
    }
  };

  const posts = Array.isArray(window.FIS_NEWS) ? window.FIS_NEWS : [];
  let currentLang = 'en';

  function renderNewsGrid() {
    const grid = document.getElementById('newsGrid');
    if (!grid) return;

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
              <h2 class="news-card__title">${post.title[currentLang]}</h2>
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

  function renderArticle() {
    const container = document.getElementById('articleContainer');
    if (!container || !posts.length) return;

    const params = new URLSearchParams(window.location.search);
    const slug = params.get('slug');
    let idx = posts.findIndex((p) => p.slug === slug);
    if (idx === -1) idx = 0;

    const post = posts[idx];
    const prevPost = idx > 0 ? posts[idx - 1] : null;
    const nextPost = idx < posts.length - 1 ? posts[idx + 1] : null;
    const dict = I18N[currentLang];

    document.title = 'FişAnalytics';

    container.innerHTML = `
      <a href="index.html#news" class="article-back">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="19" y1="12" x2="5" y2="12"></line>
          <polyline points="12 19 5 12 12 5"></polyline>
        </svg>
        <span>${dict.back_news}</span>
      </a>

      <span class="article-date">${post.date[currentLang]}</span>
      <h1 class="article-title">${post.title[currentLang]}</h1>

      <figure class="article-hero-image">
        <img src="${post.image}" alt="${post.title[currentLang]}">
      </figure>

      <div class="article-body">
        ${post.body[currentLang].map((para) => `<p>${para}</p>`).join('')}
        ${
          post.cta && post.cta[currentLang]
            ? `<div class="article-cta">${post.cta[currentLang]
                .map(
                  (item) =>
                    `<a class="btn ${item.primary ? 'btn--primary' : 'btn--secondary'}" href="${item.href}">${item.label}</a>`
                )
                .join('')}</div>`
            : ''
        }
      </div>

      <nav class="article-nav" aria-label="Post navigation">
        ${
          prevPost
            ? `<a class="article-nav__link" href="article.html?slug=${encodeURIComponent(prevPost.slug)}">← ${dict.prev_post}: ${prevPost.title[currentLang]}</a>`
            : '<span></span>'
        }
        ${
          nextPost
            ? `<a class="article-nav__link" href="article.html?slug=${encodeURIComponent(nextPost.slug)}">${dict.next_post}: ${nextPost.title[currentLang]} →</a>`
            : '<span></span>'
        }
      </nav>
    `;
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
      if (dict[key]) el.innerHTML = dict[key];
    });

    try {
      const savedLang = sessionStorage.getItem('fis_lang');
      if (savedLang === 'tr') {
        setLanguage('tr');
        return;
      }
    } catch (_) {}

    renderNewsGrid();
    renderArticle();
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.lang-toggle__btn').forEach((btn) => {
      btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
    });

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

    try {
      const savedLang = sessionStorage.getItem('fis_lang');
      if (savedLang === 'tr') {
        setLanguage('tr');
        return;
      }
    } catch (_) {}

    renderNewsGrid();
    renderArticle();
  });
})();
