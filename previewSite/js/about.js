/* ==========================================================================
   FişAnalytics — About Page Controller (For Left / Text Right Split)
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
      nav_team: 'Developers',
      nav_legal: 'Data & Privacy',
      nav_cta: 'Meet the Team',

      about_thesis: 'FişAnalytics is a four-layer document extraction and relational ledger system built to turn skewed thermal paper receipts into verified KDV (VAT) breakdowns and structured spending analytics.',

      for_prefix: 'For',
      tab_org: 'Organizations',
      tab_ind: 'Individuals',

      org_text: 'Save your spendings and analytical details that can benefit you.',
      ind_text: 'Look for your monthly spendings and gain analytical insights to improve your wastes.',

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
      nav_architecture: 'Mimari & Yığın',
      nav_team: 'Geliştiriciler',
      nav_legal: 'Veri & Gizlilik',
      nav_cta: 'Ekibi Tanı',

      about_thesis: 'FişAnalytics; eğik termal kâğıt fişleri doğrulanmış KDV dağılımlarına ve yapılandırılmış harcama analizlerine dönüştüren dört katmanlı bir belge çıkarım ve ilişkisel kayıt sistemidir.',

      for_prefix: 'Kimler İçin',
      tab_org: 'Kurumlar',
      tab_ind: 'Bireyler',

      org_text: 'Harcamalarınızı ve işinize yarayacak analitik ayrıntıları düzenli olarak saklayın.',
      ind_text: 'Aylık harcamalarınızı inceleyin ve gereksiz harcamalarınızı azaltmak için analitik içgörüler kazanın.',

      footer_note: 'FişAnalytics proje tanıtım önizlemesi — perakende ödeme fişlerini doğrulanmış KDV ve harcama analizlerine dönüştürür.',
      footer_col_nav: 'Bölümler',
      footer_col_team: 'Geliştiriciler (FR-1.8)',
      footer_test_404: '404 Hata Sayfasını Test Et',
      footer_copy: '© 2026 FişAnalytics'
    }
  };

  let currentLang = 'en';
  let currentMode = 'org';
  let isAnimating = false;

  function renderAudience(animate) {
    const split = document.getElementById('forSplit');
    const textEl = document.getElementById('audienceText');
    const btnOrg = document.getElementById('btnOrg');
    const btnInd = document.getElementById('btnInd');

    if (!split) return;

    const isOrg = currentMode === 'org';
    btnOrg.classList.toggle('is-active', isOrg);
    btnOrg.setAttribute('aria-selected', String(isOrg));
    btnInd.classList.toggle('is-active', !isOrg);
    btnInd.setAttribute('aria-selected', String(!isOrg));

    const applyCopy = () => {
      const dict = I18N[currentLang];
      textEl.textContent = isOrg ? dict.org_text : dict.ind_text;
    };

    if (!animate) {
      applyCopy();
      return;
    }

    isAnimating = true;
    split.classList.add('is-switching');
    setTimeout(() => {
      applyCopy();
      split.classList.remove('is-switching');
      setTimeout(() => {
        isAnimating = false;
      }, 200);
    }, 150);
  }

  function setMode(mode) {
    if (isAnimating || mode === currentMode) return;
    currentMode = mode;
    renderAudience(true);
  }

  function setLanguage(lang) {
    currentLang = lang === 'tr' ? 'tr' : 'en';
    document.documentElement.lang = currentLang;

    document.querySelectorAll('.lang-toggle__btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.lang === currentLang);
    });

    const dict = I18N[currentLang];
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (dict[key]) el.innerHTML = dict[key];
    });

    renderAudience(false);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btnOrg = document.getElementById('btnOrg');
    const btnInd = document.getElementById('btnInd');

    if (btnOrg) btnOrg.addEventListener('click', () => setMode('org'));
    if (btnInd) btnInd.addEventListener('click', () => setMode('ind'));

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

    renderAudience(false);
  });
})();
