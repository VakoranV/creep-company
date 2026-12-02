# Creep E-Spor

English: Discord bot for the Creep E-Spor community. Moderation, support tickets, registration, private voice rooms, levels, a swear filter, and tournament signups. Node.js 20 and Discord.js 14.

Sunucu botu. Moderasyon, destek talebi, kayıt, özel oda, seviye, küfür filtresi ve turnuva kaydı burada.

![Karşılama görseli](assets/banner-welcome.jpg)

## Çalıştırma

Node.js 20 veya daha yeni bir sürüm gerekir.

```bash
npm install
cp .env.example .env
npm run doctor
npm start
```

Sunucuda pm2 kullanıyorsan:

```bash
pm2 start ecosystem.config.cjs
pm2 save
```

Canlı süreç zaten `creep-company` adıyla duruyorsa yeni süreç açma. Güncelleme adımları `INSTALL_VDS.md` içinde.

Token, sunucu ve kanal numaraları yalnızca `.env` içine yazılır. Bu dosya repoya girmez. `.env.example` boş bırakıldı; kendi ID'lerini oradan kopyalayıp doldur.

## Komutlar

Herkes: `/yardim`, `/seviye`, `/siralama`, `/kufur-bilgi`

Yetkili komutlar komut kanalında: ban, kick, timeout, uyarı, temizle, kilit, slowmode, nick, rol, kanal, duyuru, panel, kayıt rolleri, ticket, ses, turnuva kuralları.

`/kurulum` tam yetkide.

## Lisans

MIT. Metin `LICENSE` dosyasında.
