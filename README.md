# Creep E-Spor

Sunucu botu. Moderasyon, destek talebi, kayıt, özel oda, seviye, küfür filtresi ve turnuva kaydı.

## Çalıştırma

```powershell
cd C:\bots\creep-company
npm install
copy .env.example .env
npm run doctor
pm2 start ecosystem.config.cjs
pm2 save
```

Canlı süreç zaten `creep-company` adıyla duruyorsa yeni süreç açma. Güncelleme adımları `INSTALL_VDS.md` içinde.

## Komutlar

Herkes: `/yardim`, `/seviye`, `/siralama`, `/kufur-bilgi`

Yetkili, sadece komut kanalında: ban, kick, timeout, uyarı, temizle, kilit, slowmode, nick, rol, kanal, duyuru, panel, kayıt rolleri, ticket, ses, turnuva kuralları.

`/kurulum` tam yetkide.

## Not

Token yalnızca `.env` içinde durur. Bu dosya repoya girmez.
