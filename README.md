# CREEP Manager Bot

Discord icin slash komutlu moderasyon botu. Bot belirlenen ses kanalinda surekli kalir, admin log tutar, sadece izin verilen Discord kullanici ID'leri tarafindan kullanilir ve temel anti-nuke / anti-spam korumasi yapar.

## Hizli Baslatma

```powershell
npm install
npm run doctor
npm start
```

## VDS Baslatma

```bash
git clone https://github.com/VakoranV/creep-manager.git
cd creep-manager
npm install
cp .env.example .env
nano .env
npm run doctor
npm run check
npm run pm2:start
npm run pm2:save
pm2 startup
```

Detayli VDS rehberi: `INSTALL_VDS.md`

## .env

Gercek token sadece `.env` icinde durmali. `.env` GitHub'a atilmaz.

```env
DISCORD_TOKEN=BOT_TOKENINI_BURAYA_YAZ
VOICE_CHANNEL_ID=1482335863567290390
ADMIN_LOG_CHANNEL_ID=1504547546725617935
MODERATOR_IDS=382572937187819523,1213669166922334228
GUILD_ID=
```

## Yetkili Kullanicilar

Sadece `.env` icindeki `MODERATOR_IDS` listesinde olan kullanicilar botun moderasyon komutlarini calistirabilir:

- `382572937187819523`
- `1213669166922334228`

## Komutlar

- `/yardim`
- `/help`
- `/kurulum`
- `/ban`
- `/unban`
- `/kick`
- `/timeout`
- `/timeout-kaldir`
- `/uyar`
- `/uyarilar`
- `/uyari-sil`
- `/temizle`
- `/kilitle`
- `/kilit-ac`
- `/slowmode`
- `/nick`
- `/rol-ver`
- `/rol-al`
- `/ses-at`
- `/ses-tasi`
- `/duyuru`
- `/bot-durum`
- `/ses-yenile`

## Ozellikler

- Ses kanalinda surekli kalma ve koparsa tekrar baglanma
- Slash komutlu tam moderasyon paneli
- Admin log kanalina islem kaydi
- Uyari sistemi ve kalici JSON kayit
- 1 dakikada 10 mesaj atan kullaniciya otomatik timeout
- 1 dakikada 5 ban veya 5 kick yapan hesaba otomatik koruma
- Kanal / rol silme gibi riskli islemlerde otomatik koruma
- VDS icin PM2 destegi

## Discord Izinleri

Botun rolunu Discord'da uyelerden ve yonetmek istedigin rollerden daha yukari koymalisin.

Gerekli izinler:

- Ban Members
- Kick Members
- Moderate Members
- Manage Messages
- Manage Roles
- Manage Channels
- View Audit Log
- View Channel
- Connect
- Speak

Ses kanalinda `Missing Access` hatasi alirsan botun rolune o kanalda `View Channel`, `Connect` ve gerekiyorsa `Speak` izni ver. Botu sunucuya `bot` ve `applications.commands` scope'lariyla eklediginden emin ol.
