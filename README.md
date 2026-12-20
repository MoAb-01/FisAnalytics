<div align="center">

<img src="previewSite/assets/logo.svg" alt="FişAnalytics" width="240" />

**Uçtan uca analitik ödeme ve belge çıkarım platformu**

**Türkçe** · [English](README.en.md)

</div>

---

FişAnalytics, Türkiye perakende fişleri ve e-Fatura belgeleri için geliştirilmiş dört katmanlı, yerel öncelikli bir belge yapay zekâsı ve finansal kayıt platformudur. Her fiş görüntüsü veya çok sayfalı PDF, özel **HERO** (*Hybrid Extraction & Receipt Organizer*) : nicemlenmiş küçük bir ONNX INT8 LayoutLMv3 + RapidOCR (PP-OCRv5 Latin) hattı kullanılarak standart CPU'lar üzerinde yerel olarak işlenir; ardından PostgreSQL 16 ve MinIO S3 depolamasına kaydedilmeden önce FastAPI tabanlı deterministik finansal doğrulayıcıdan geçirilir.

## İçindekiler

- [Sistem Mimarisi](#dört-katmanlı-sistem-mimarisi)
- [HERO Yapay Zekâ Motoru ve Kıyaslamalar](#hero-yapay-zekâ-motoru-ve-kıyaslamalar)
- [API Uç Noktaları](#api-uç-noktaları-katman-2-fastapi-ağ-geçidi)
- [Veritabanı Şeması](#veritabanı-şeması-ve-analitik-görünümler-katman-4)
- [Güvenlik](#güvenlik-ve-doğrulama-kontrolleri)
- [Hızlı Başlangıç](#hızlı-başlangıç-hibrit-yerel-kurulum)
- [Depo Yapısı](#depo-yapısı)
- [Ekip](#ekip)

---

## Dört Katmanlı Sistem Mimarisi

FişAnalytics, kullanıcı arayüzünü, güvenlik ve finansal doğrulamayı, yapay zekâ çıkarımını ve kalıcı depolamayı birbirinden ayrıştırılmış dört katmanda yönetir:

<p align="center">
  <img src=".github/diagrams/system_architecture_tr.svg" alt="FişAnalytics Sistem Mimarisi" width="560" />
</p>

| Katman | Dizin / Servis | Sorumluluk |
| :--- | :--- | :--- |
| **Katman 1 : Web Arayüzü** | [`frontend/`](frontend/) | Belge inceleme SPA arayüzü, çift belirteçli (Dual-Token) oturum yaşam döngüsü, etkileşimli kutu katmanı, CSV/JSON dışa aktarım ve yedek [`login-backup.html`](frontend/login-backup.html). |
| **Katman 2 : Ağ Geçidi ve Doğrulayıcı** | [`api/`](api/) | FastAPI ağ geçidi, Çift Belirteçli Kimlik Doğrulama (`auth.py`), kayan pencereli hız sınırlayıcı, sihirli bayt `.jpg`/`.png`/`.pdf` doğrulayıcısı, SHA-256 mükerrer kontrolü ve deterministik matematik/güven doğrulayıcısı. |
| **Katman 3 : Yapay Zekâ Motoru** | [`ai-engine/`](ai-engine/) | OpenCV ön işleme, RapidOCR PP-OCRv5 Latin (`ocr.py`), 236.18 MB ONNX INT8 LayoutLMv3 token sınıflandırıcı, Türkçe alanlar arası mali çözücü ve tablo çıkarımı (`classifier.py`). |
| **Katman 4 : Depolama** | [`db/`](db/), [`docker-compose.yml`](docker-compose.yml) | PostgreSQL 16 (`users`, `refresh_tokens`, `organizations`, `receipts`, `receipt_items`, `v_category_spending`, `v_vat_summary`) + MinIO S3 uyumlu nesne depolama (`originals/` ve `previews/`). |

---

## HERO Yapay Zekâ Motoru ve Kıyaslamalar

HERO, `nielsr/layoutlmv3-finetuned-cord` modeli üzerinden alana uyarlanmış transfer öğrenmesiyle MIT lisanslı veri setlerindeki 854 eğitim + 107 doğrulama gerçek Türkçe perakende fişi üzerinde eğitilmiş; eğitim/üretim tutarsızlığını ortadan kaldırmak için birebir RapidOCR (PP-OCRv5 Latin) kelime hizalaması kullanılmış ve ardından dinamik olarak 236.18 MB ONNX INT8 formatına nicemlenmiştir.

Aşağıdaki tüm modeller, birebir aynı 107 adet dokunulmamış gerçek Türkçe perakende fişi üzerinde (`seed = 42`, sıfır test sızıntısı, `±0.05 TL` finansal tolerans) kıyaslanmıştır. Aşağıda eğitim öncesi ilk temel modelimiz **HERO 0.5** de taban çizgisi olarak yer almaktadır:

| Metrik | **HERO + Çözücü** | HERO 0.5 | DeepSeek-OCR 2 | DeepSeek-OCR v1 | Gemini 4 Hydrogen |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Toplam Tutar İsabeti (`±0.05 TL`)** | **98.13%** | 73.83% | 80.37% | 76.64% | 100.0% |
| **KDV / Vergi İsabeti (`±0.05 TL`)** | **98.13%** | 88.79% | 75.70% | 71.96% | 100.0% |
| **Tarih İsabeti (ISO)** | **95.19%** | 91.35% | 97.12% | 88.46% | 99.04% |
| **Satıcı Eşleşmesi** | **96.23%** | 81.13% | 91.51% | 93.40% | 99.06% |
| **Doğrulanmış Halüsinasyon Oranı** | **0.00%** | 4.67% | 7.48% | 6.54% | 0.00% |
| **Medyan Gecikme (`p50`)** | **3.23 s** | 3.19 s | 16.42 s | 11.56 s | 6.41 s |
| **En Yüksek Gecikme (`max`)** | **6.85 s** | 8.53 s | 472.58 s | 425.23 s | 36.82 s |
| **Model Boyutu ve Donanım** | **236.18 MB · Yerel CPU** | 236.17 MB · Yerel CPU | 6.8 GB VRAM · T4 GPU | 6.8 GB VRAM · T4 GPU | Bulut API |

---

## API Uç Noktaları (Katman 2 FastAPI Ağ Geçidi)

Tüm API uç noktaları [`api/app/main.py`](api/app/main.py) üzerinden sunulur (port `8000`):

| Grup | Metot ve Yol | Açıklama |
| :--- | :--- | :--- |
| **Sistem** | `GET /health` | Eşzamanlı veritabanı, MinIO ve iç Yapay Zekâ Motoru sağlık kontrolü. |
| **Kimlik Doğrulama** | `POST /api/v1/auth/register` | Yeni kullanıcı hesabı oluşturur. |
| | `POST /api/v1/auth/login` | 15 dakikalık HS256 JWT erişim belirteci ve HttpOnly döngülü yenileme çerezi üretir. |
| | `POST /api/v1/auth/refresh` | Tekrar kullanım tespiti ve 15 dakikalık hareketsizlik penceresiyle sessiz belirteç yenileme. |
| | `POST /api/v1/auth/logout` | Aktif yenileme belirteci ailesini iptal eder ve çerezi temizler (CSRF korumalı). |
| | `POST /api/v1/auth/logout-all` | `token_version` değerini artırır ve kullanıcının tüm cihaz oturumlarını sonlandırır. |
| | `POST /api/v1/auth/revoke/{user_id}` | Hedef kullanıcının tüm oturumlarını iptal eden yönetici uç noktası. |
| | `GET /api/v1/auth/me` | Oturum açmış kullanıcı profilini döndürür. |
| **Kurum** | `GET /api/v1/organization` · `PUT /api/v1/organization` | Kurumsal profil bilgilerini (`organization_name`, `industry`, `tax_id`, `team_size`) okur veya günceller. |
| **Belgeler** | `POST /api/v1/receipts/upload` | Sihirli baytları (`.jpg`/`.png`/`.pdf`, maks. 15 MB) doğrular, SHA-256 mükerrer kontrolü (`HTTP 409`) yapar, dosyayı MinIO'ya kaydeder, HERO ve KDV doğrulayıcısını çalıştırır. |
| | `GET /api/v1/receipts` | Kullanıcının belgelerini `status`, `category`, `date_from`, `date_to`, `search`, `limit`, `offset` filtreleriyle listeler. |
| | `GET /api/v1/receipts/{receipt_id}` | Kalemler, `[0, 1000]` `field_bboxes`, güven skorları ve doğrulama notlarıyla tam belge detayı. |
| | `GET /api/v1/receipts/{receipt_id}/image` | Normalize edilmiş 1280px JPEG önizleme görüntüsünü döndürür (yoksa orijinale düşer). |
| | `GET /api/v1/receipts/{receipt_id}/original` | Orijinal `.jpg`/`.png`/`.pdf` dosyasını MinIO üzerinden parçalı akışla indirir. |
| | `PATCH /api/v1/receipts/{receipt_id}` | İnsan denetimli düzenleme / onay (`mark_verified=true`) yapar ve KDV matematik kontrolünü yeniden çalıştırır. |
| | `DELETE /api/v1/receipts/{receipt_id}` | Belge kaydını siler ve MinIO'daki orijinal + önizleme nesnelerini temizler. |
| **Analitik** | `GET /api/v1/analytics/overview` | Toplam harcama, ara toplam, KDV, onaylı ve inceleme bekleyen belge sayıları. |
| | `GET /api/v1/analytics/categories` | `v_category_spending` görünümünden kategori bazlı harcama özetleri. |
| | `GET /api/v1/analytics/vat` | `v_vat_summary` görünümünden oran bazlı (`%1`, `%8`, `%10`, `%18`, `%20`) KDV dağılımı. |
| | `GET /api/v1/analytics/export` | Filtrelenmiş belge ve KDV defterini UTF-8 BOM `;` ayraçlı **CSV** veya **JSON** olarak dışa aktarır. |

---

## Veritabanı Şeması ve Analitik Görünümler (Katman 4)

<p align="center">
  <img src=".github/diagrams/db_er_diagram.svg" alt="FişAnalytics Veritabanı ER Diyagramı" width="840" />
</p>

- **`users` ve `refresh_tokens`**: Kullanıcı kimlik bilgileri, roller (`user` | `admin`), `token_version` ve yenileme belirteci ailesi takibi (`family_id`, `last_activity_at`, `rotated_at`, `revoked_at`, `revoked_reason`).
- **`organizations`**: Kullanıcıya bağlı kurumsal profil verileri (`organization_name`, `industry`, `team_size`, `tax_id`).
- **`receipts`**: Kullanıcı bazlı tekil SHA-256 `(user_id, file_hash)`, MinIO `image_uri`, çıkarılan tutarlar (`subtotal`, `vat_total`, `grand_total`), `min_confidence`, `math_check_passed`, `status` (`PROCESSING` | `NEEDS_REVIEW` | `VERIFIED` | `FAILED`), `field_bboxes` JSONB, `effective_date` ve kapsayıcı + GIN trigram satıcı arama indeksleri.
- **`receipt_items`**: Sıralı harcama kalemleri (`line_order`, `description`, `quantity`, `unit_price`, `line_total`, `vat_rate`, `bbox`, `confidence`).
- **Analitik Görünümler**:
  - `v_category_spending` : Aylık kategori bazlı toplamlar (`VERIFIED` + `NEEDS_REVIEW`).
  - `v_vat_summary` : Kalem bazlı ve başlık bazlı KDV toplamlarını oran ve güne göre tek geçişte hesaplayan pencere sorgusu.

---

## Güvenlik ve Doğrulama Kontrolleri

- **Çift Belirteçli Kimlik Doğrulama (Dual-Token Auth)**: Kısa ömürlü (`15 dk`) HS256 JWT erişim belirteçleri yalnızca JavaScript belleğinde tutulur (`auth-client.js`); HttpOnly `SameSite=Lax` yenileme çerezleri (`7 gün` mutlak, `15 dk` hareketsizlik sınırı) sessiz `401` yenileme, belirteç rotasyonu, tekrar kullanım tespiti (tüm aileyi iptal etme) ve yönetici iptali (`POST /api/v1/auth/revoke/{user_id}`) ile korunur.
- **Yükleme Sıkılaştırması ve Mükerrer Engelleme**: Katı 15 MB üst sınırı, sihirli bayt kontrolü (`\xff\xd8\xff`, `\x89PNG`, `%PDF-`), 25 MP sıkıştırma bombası koruması (`MAX_DECODE_PIXELS = 25_000_000`) ve kullanıcı bazlı SHA-256 `UniqueViolation` koruması.
- **İç Yapay Zekâ İzolasyonu**: Katman 3 yalnızca iç ağdan erişilir ve CPU sınırlı çıkarım (`AI_MAX_IN_FLIGHT = 5`) öncesinde `X-Internal-Secret` başlığını sabit zamanlı `hmac.compare_digest` ile doğrular.
- **Güvenlik Başlıkları ve Konteyner Sıkılaştırması**: `no-new-privileges:true`, `cap_drop: ALL`, `pids_limit`, açık `CORS_ALLOWED_ORIGINS` beyaz listesi, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` ve root olmayan kullanıcıyla çalışma.

---

## Hızlı Başlangıç (Hibrit Yerel Kurulum)

### Gereksinimler
- **Docker Desktop** (çalışır durumda)
- [`ai-engine/requirements.txt`](ai-engine/requirements.txt) bağımlılıkları kurulmuş **Python 3.11+** (`ai-engine/.venv`)
- `ai-engine/local_models/` içinde aktif HERO model paketi (`layoutlmv3_int8.onnx`, `model_meta.json`, `processor/`, `rapidocr/`)

### 1. Ortam Değişkenlerini Yapılandırın
```powershell
copy .env.example .env
# .env dosyasını açıp aşağıdaki alanlar için güçlü gizli anahtarlar belirleyin:
# POSTGRES_PASSWORD, MINIO_ROOT_PASSWORD, JWT_SECRET_KEY (64 karakter hex), AI_INTERNAL_SECRET
```
Docker API'nin yerel Yapay Zekâ Motoruna bağlanması için `.env` içinde şu satırın yer aldığından emin olun:
```env
AI_ENGINE_URL=http://host.docker.internal:8001
```

### 2. Tüm Sistemi Başlatın (Tek Tık)
`E:\FisAnalytics` dizininden [`start-fisanalytics.cmd`](start-fisanalytics.cmd) dosyasını çalıştırın:
1. Docker Desktop'ın çalıştığını doğrular
2. Yerel Windows Yapay Zekâ Motorunu (`ai-engine/start-ai-engine.cmd`) `http://127.0.0.1:8001` üzerinde başlatır
3. Docker `postgres`, `minio` ve `api` servislerini `http://localhost:8000` üzerinde ayağa kaldırır
4. Katman 1 Web Arayüzünü `http://localhost:8080` adresinde başlatır ve tarayıcıda açar

Yapay Zekâ Motorunu da Docker Linux içinde çalıştırmak isterseniz `.env` içinde `AI_ENGINE_URL=http://ai-engine:8001` yapıp `docker compose up -d --build` komutunu çalıştırabilirsiniz.

---

## Depo Yapısı

```text
FisAnalytics/
├── README.md                       # Türkçe ana dokümantasyon
├── README.en.md                    # İngilizce dokümantasyon
├── docker-compose.yml              # PostgreSQL 16, MinIO, FastAPI Ağ Geçidi, opsiyonel Docker AI Engine
├── start-fisanalytics.cmd          # Hibrit başlatıcı (Yerel AI :8001 + Docker Core :8000 + UI :8080)
├── .env.example                    # Ortam değişkeni şablonu
├── ai-engine/                      # Katman 3 : Yapay Zekâ Motoru (OpenCV + RapidOCR + ONNX INT8 LayoutLMv3)
│   ├── app/
│   │   ├── main.py                 # İç FastAPI servisi (/health, /internal/extract)
│   │   ├── preprocess.py           # Çok sayfalı PDF çözümleme, perspektif düzeltme ve CLAHE
│   │   ├── ocr.py                  # RapidOCR PP-OCRv5 Latin + [0, 1000] ızgara + başlık yedek taraması
│   │   └── classifier.py           # ONNX INT8 LayoutLMv3 + Türkçe Mali Çözücü + e-Fatura tablo ayrıştırıcı
│   ├── scripts/prepare_model.py    # ONNX FP32 dışa aktarım + dinamik QInt8 nicemleme
│   └── start-ai-engine.cmd
├── api/                            # Katman 2 : FastAPI Ağ Geçidi, Dual-Token Auth ve KDV Doğrulayıcı
│   └── app/
│       ├── main.py                 # CORS, Güvenlik Başlıkları, havuzlu httpx istemcisi, yönlendiriciler
│       ├── config.py               # Pydantic ayarları ve çerez/JWT doğrulayıcıları
│       ├── auth.py                 # HS256 JWT + döngülü SHA-256 yenileme belirteçleri
│       ├── verifier.py             # Sihirli bayt, SHA-256 dedup, KDV aritmetiği ve güven yönlendirmesi
│       └── routers/                # auth.py, organization.py, receipts.py, analytics.py
├── db/init/01_schema.sql           # PostgreSQL 16 şeması, indeksler ve analitik SQL görünümleri
├── Docs/                           # Teknik dokümantasyon, kıyaslama grafikleri ve akademik makale
│   └── FisAnalytics_Paper.pdf      # FişAnalytics teknik makalesi (PDF)
├── frontend/                       # Katman 1 : Operasyonel Türkçe Analitik ve Belge İnceleme SPA'sı
│   ├── index.html                  # Ana çalışma alanı (+ Dual-Token giriş ekranı)
│   ├── login-backup.html           # Eski giriş / inceleme ekranı yedeği
│   ├── js/analytics-app.js         # Grafikler, inceleme penceresi, kutu katmanı ve CRUD bağlantısı
│   └── js/auth-client.js           # Bellek içi erişim belirteci + sessiz 401 yenileme istemcisi
├── previewSite/                    # Tanıtım ve kıyaslama vitrin sitesi
└── scripts/                        # Tekrarlanabilir veri seti hazırlama, Colab defterleri ve kıyaslamalar
```

---

## Ekip

- **Mohamed G.E.A.E Abdou** : Sistem Mühendisi · [GitHub](https://github.com/MoAb-01) · [LinkedIn](https://www.linkedin.com/in/contact-mohamed-abdou/)
- **Özgür Umut Pirinç** : Görü Mühendisi · [GitHub](https://github.com/ozgurumutpirinc) · [LinkedIn](https://www.linkedin.com/in/ozgur-umut-pirinc/)
- **Metahan Orhan** : Arka Uç ve Doğrulama Mühendisi · [GitHub](https://github.com/metahanorhan) · [LinkedIn](https://www.linkedin.com/in/metahanorhan/)
