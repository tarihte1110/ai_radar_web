# AI Radar: Tasarım

## Amaç
Bir AI engineer'ın yeni modellere, makalelere ve teknolojilere yetişmesi. Siteyi açan kişi günün önemli gelişmelerini 5-10 dakikada Türkçe okur, isterse orijinaline gider.

## Hedefler
- Günde bir kez otomatik tarama.
- Önem sırasına dizilmiş 10-15 maddelik günlük bülten.
- Türkçe başlık ve kısa özet.
- Her maddede orijinal başlık, kaynak adı, yazar (varsa), yayın tarihi ve link.
- Şık, mobilde de rahat okunan arayüz.
- Tamamen ücretsiz çalışma.

## Hedef olmayanlar
- Tüm haberlerin ham akışı.
- Üyelik, yorum, bildirim, e-posta.
- Başkasının yazısının tam çevirisi.

## Başarısızlık sayılır
- Bülten uydurma bilgi veya yanlış link içeriyor.
- Aynı haber defalarca çıkıyor.
- Tarama bozuluyor ve site bunu göstermeden eski veriyi güncel gibi sunuyor.

## Yaklaşımlar
| Yaklaşım | Artı | Eksi |
|---|---|---|
| **GitHub Actions + statik site (seçildi)** | Veritabanı ve sunucu yok, ücretsiz | Zamanlama gecikebilir |
| Vercel Cron + veritabanı | Arşivde arama kolay | Ek servis gerekir |
| Kendi sunucu + yerel model | API sınırı yok | Bakım yükü, kalite donanıma bağlı |

## Mimari
1. **Toplama:** script, son bültenden bu yana yayınlanan maddeleri RSS/API ile çeker.
2. **Tekilleştirme:** aynı URL ve daha önce yayınlanmış maddeler elenir.
3. **Seçim ve özet:** Gemini ücretsiz katmanı, adaylar arasından 10-15 madde seçer, sıralar ve Türkçe özetler. Günde 1-3 istek.
4. **Yayın:** sonuç `data/YYYY-MM-DD.json` olarak repoya commit edilir. Vercel siteyi yeniden kurar.

Kurallar:
- Link, başlık, yazar ve tarih kaynak verisinden alınır. Model yalnızca madde kimliği, sıra, kategori, Türkçe başlık ve özet döndürür. Böylece model link uyduramaz.
- Model çıktısı doğrulanır. Geçersizse iş hata verir ve hiçbir şey yayınlanmaz.
- Bir kaynak çökerse diğerleriyle devam edilir ve loga yazılır.
- Kaynaklardan gelen metin güvenilmez veridir: ekrana kaçışlanarak basılır.
- API anahtarı GitHub Secrets'ta durur, repoya girmez.
- Model adı ayar olarak tutulur, kolayca değiştirilebilir.

## Arayüz
- Ana sayfa: en güncel bülten. Tarih, son güncelleme, numaralı kartlar.
- Kart: kategori (Model, Makale, Araç, Sektör), Türkçe başlık, 2-4 cümle özet, "neden önemli" satırı, orijinal başlık, atıf ve link.
- Arşiv: geçmiş günler.
- Açık ve koyu tema.
- Son bülten 36 saatten eskiyse uyarı görünür.

## Benim kararlarım (itiraz edebilirsin)
- Site herkese açık, repo da public.
- Framework: Astro (statik, az kod).
- Tarama saati: sabah 07:00 civarı (Türkiye saati).
- Başlangıç kaynakları: arXiv (cs.AI, cs.CL, cs.LG), Hugging Face günlük makaleleri ve trend modelleri, OpenAI, Anthropic, Google DeepMind, Meta AI, Mistral duyuruları, Hacker News (AI ile ilgili, yüksek puanlı), Simon Willison'ın blogu.
- Gösterim: yalnızca kendi özetimiz. Orijinal içerik siteye gömülmez, linkten okunur.

## Yapım sırasında doğrulanacaklar
- Her kaynağın çalışan bir RSS/API adresi var mı (bazı şirket bloglarında olmayabilir).
- Hesaptaki güncel Gemini ücretsiz sınırı.
- Bot commit'inin Vercel'de otomatik deploy tetiklemesi.

## Yapana bırakılan
Görsel tasarım ayrıntıları, dosya düzeni, test araçları.
