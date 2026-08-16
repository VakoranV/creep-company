# CREEP Company Bot

Büyük topluluk sunucusu için moderasyon, koruma, ticket, özel oda, kayıt, seviye ve ses sistemleri.

## Kurulum (VDS)

```powershell
cd C:\bots\creep-company
npm install
npm run doctor
npm run pm2:start
pm2 save
```

## Yetkiler

| Kim | Yetki |
|-----|-------|
| Owner `409369756878241792` | Her şey (küfür limiti yok) |
| Exempt roller | Tam moderasyon (küfür hakkı 5) |
| Staff rolü `1365009246122410055` | Bot komutları (staff odasında) |
| Diğerleri | Bot komutları yok |

## Paneller

Yetkili komut odasında:

- `/panel tur:ticket`
- `/panel tur:kayit`
- `/panel tur:oda`
- `/kayit-rol-ekle` ile kayıt rollerini ekle

## Önemli kanallar

- Ses (7/24): `VOICE_CHANNEL_ID`
- Komutlar: `STAFF_COMMAND_CHANNEL_ID`
- Duyuru: `ANNOUNCE_CHANNEL_ID`
- Loglar: bot / admin / voice / system

## Güvenlik notu

`.env` içindeki token asla GitHub'a commit edilmemeli. Token chat'te paylaşıldıysa Discord Developer Portal'dan **regenerate** edin.
