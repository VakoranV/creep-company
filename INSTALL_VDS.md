# CREEP Manager Bot - VDS Kurulum

Bu rehber Ubuntu/Debian VDS icin hazirlandi. Windows'ta da calisir ama 7/24 icin VDS tarafinda PM2 kullanman daha temiz olur.

## 1. VDS'e baglan

```bash
ssh root@SUNUCU_IP
```

## 2. Node.js 20+ kur

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git
node -v
npm -v
```

## 3. Projeyi indir

```bash
git clone https://github.com/VakoranV/creep-manager.git
cd creep-manager
npm install
```

## 4. .env dosyasini olustur

```bash
cp .env.example .env
nano .env
```

`.env` icine kendi tokenini yaz:

```env
DISCORD_TOKEN=BOT_TOKENINI_BURAYA_YAZ
VOICE_CHANNEL_ID=1482335863567290390
ADMIN_LOG_CHANNEL_ID=1504547546725617935
MODERATOR_IDS=382572937187819523,1213669166922334228
GUILD_ID=
```

`GUILD_ID` bos kalabilir. Tek sunucuda hizli slash komut kaydi istersen sunucu ID yazabilirsin.

## 5. Kontrol et

```bash
npm run doctor
npm run check
```

## 6. PM2 ile 7/24 baslat

```bash
npm run pm2:start
npm run pm2:save
pm2 startup
```

`pm2 startup` sana bir komut verecek. O komutu kopyalayip calistir. Bundan sonra VDS restart yese bile bot geri acilir.

## 7. Loglara bak

```bash
npm run pm2:logs
```

## Guncelleme

```bash
cd creep-manager
git pull
npm install
npm run check
npm run pm2:restart
```

## Discord izinleri

Botun rolu yonetilecek rollerin ustunde olmali. Sunucuda ve ses kanalinda su izinleri ver:

- Administrator veya en azindan gerekli moderasyon izinleri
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

Ses kanali icin `Missing Access` gorursen botun rolune o kanalda `View Channel` ve `Connect` izni ver.

## Onemli guvenlik notu

`.env` dosyasini GitHub'a atma. Bu projede `.gitignore` bunu engelliyor. Token daha once bir yere yazildiysa Discord Developer Portal'dan tokeni resetlemek en guvenli yoldur.
