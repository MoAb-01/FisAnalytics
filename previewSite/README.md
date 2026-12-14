# FişAnalytics — Preview Showcase Site

Static, Netlify-ready showcase website introducing **FişAnalytics** (intended solely to present the concept, four-layer architecture, news updates, and engineering team—separate from the main FişAnalytics application codebase).

## Directory Structure

```text
E:\FisAnalytics\previewSite\
├── index.html             # Main showcase website (EN / TR toggle)
├── article.html           # Individual news / blog post view
├── 404.html               # Custom HTTP 404 error page
├── netlify.toml           # Netlify publish config, security headers & 404 redirect
├── _redirects             # Netlify fallback routing
├── start-server.cmd       # One-click local Windows preview server
├── css/
│   └── style.css          # Light emerald & maritime navy design system
├── js/
│   ├── app.js             # Main page interactivity & EN/TR localization
│   ├── team-data.js       # Developer portraits, roles, bios & GitHub/LinkedIn links
│   ├── news-data.js       # News posts (EN / TR)
│   └── news.js            # Single-article page renderer
└── assets/
    ├── logo.svg           # Brand mark (light surfaces)
    ├── logo-light.svg     # Transparent brand mark (dark navy footer)
    ├── favicon.svg        # Browser tab icon
    ├── hero-video.webm    # Optimized hero background video (+ .mp4 & poster)
    ├── icons/             # Web, Docker, Gateway, AI, Database architecture icons
    ├── overview/          # Transparent feature visuals
    ├── news/              # News post illustrations
    └── team/              # Transparent developer cutout portraits
```

## Local Preview & Netlify Deployment

- **Local Server:** Double-click `start-server.cmd` inside `E:\FisAnalytics\previewSite\` (or run `start-server.cmd 3000` for a custom port) to serve on `http://localhost:8080`.
- **Deploy on Netlify:** Drag and drop the `previewSite` folder into Netlify Drop, or set the Netlify **Base directory** to `previewSite` with publish directory `.` (pre-configured in `netlify.toml`).
