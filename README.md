# AI Radar

Yapay zekâdaki gelişmeleri her gün tarayan, en önemlilerini seçip **detaylı Türkçe** anlatan bir bülten sitesi. Sunucu ve veritabanı yok; tamamen ücretsiz katmanlarla çalışır.

**Site:** https://ai-radar-web-six.vercel.app

## Ne yapar

- Her sabah 07:00 civarında (İstanbul) kaynakları tarar.
- Günün 8-20 gelişmesini önem sırasına dizer: yeni modeller (LLM, OCR, ASR, TTS, görüntü, video, embedding), kütüphaneler, duyurular ve makaleler.
- Her biri için orijinal metinden derlenmiş özet yazar: ne yeni, teknik detaylar, sonuçlar, nasıl denenir, sınırlamalar, neden önemli.
- Her maddede orijinal başlık, kaynak ve link bulunur.

Sitede ayrıca kategori ve konu filtreleri, Ctrl+K arama, kaydetme ve okundu takibi, arşiv ve kart kart ilerleyen bir **brifing modu** vardır. Kayıtlar yalnızca tarayıcında tutulur.

## Kaynaklar

| Tür | Kaynaklar |
|---|---|
| Duyuru ve blog | OpenAI, Google DeepMind, Google AI, Mistral, Meta Engineering, Microsoft Research, NVIDIA, Hugging Face, Simon Willison |
| Modeller | Hugging Face trend listeleri (genel ve türe göre) |
| Kütüphaneler | GitHub'da yükselen yeni depolar; vLLM, Transformers, Diffusers, Ollama, SGLang, Unsloth sürümleri |
| Makaleler | arXiv (cs.AI, cs.CL, cs.LG), Hugging Face Papers |
| Topluluk | Hacker News |

## Nasıl çalışır

```
GitHub Actions (günde bir)
  1. Topla        RSS ve API'ler                       yapay zekâ yok
  2. Ele          tekrar ve eskileri at                yapay zekâ yok
  3. Seç          Gemini en önemli 8-20 maddeyi seçer  1 istek
  4. Tam metin    makale, model kartı, sürüm notu      yapay zekâ yok
  5. Özetle       Gemini, 5'erli gruplar               en fazla 4 istek
  6. Kaydet       data/YYYY-MM-DD.json commit edilir
Vercel             commit'i görür, statik siteyi yeniden kurar
```

Link, başlık, yazar ve tarih her zaman kaynaktan alınır; model bunları üretemez.

## Kendi kopyanı kur

1. Repoyu fork et.
2. [Google AI Studio](https://aistudio.google.com/apikey)'dan ücretsiz bir API anahtarı al.
3. Repoda *Settings → Secrets and variables → Actions* altına `GEMINI_API_KEY` secret'ını ekle.
4. Repoyu [Vercel](https://vercel.com/new)'e import et (framework: Astro).
5. *Actions → daily bulletin → Run workflow* ile ilk bülteni üret. Fork'larda Actions'ı önce etkinleştirmen gerekir.

Model değiştirmek için repo değişkeni `GEMINI_MODEL` tanımlanabilir (varsayılan `gemini-flash-latest`). Fork'taki `data/` klasörünü silerek boş arşivle başlayabilirsin.

## Yerelde çalıştırma

Node 24.2 veya üstü gerekir.

```bash
npm ci
npm test
npm run dev
```

Bülten üretmek için `GEMINI_API_KEY` ortam değişkenini tanımlayıp `npm run bulletin` çalıştır.

## Uyarı

Özetler yapay zekâ ile üretilir ve hata içerebilir. Sayıları ve iddiaları kullanmadan önce orijinal kaynaktan doğrula. İçeriklerin hakları asıl yayıncılarına aittir.
