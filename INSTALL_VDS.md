# VDS kurulum

Windows sunucu. Bot klasörü `C:\bots\creep-company`, PM2 süreç adı `creep-company`.

Node.js 20 veya üstü, git ve PM2 kurulu olsun.

## İlk kurulum

```powershell
cd C:\bots
git clone https://github.com/VakoranV/creep-company.git
cd creep-company
npm install
copy .env.example .env
notepad .env
npm run doctor
pm2 start ecosystem.config.cjs
pm2 save
```

`.env` içine bot tokenini yaz. Bu dosya repoya girmez.

## Güncelleme

```powershell
cd C:\bots\creep-company
git pull
npm install
npm run check
pm2 restart creep-company
pm2 save
pm2 logs creep-company --lines 40
```

Çalışan süreci `pm2 restart creep-company` ile yenile. `pm2 start` ikinci bir kopya açar.

`.env` dosyasına ve `data` klasörüne dokunma. Kayıtlar orada durur.

Logda `[ready]` ve `[commands] set to guild` görünce bot açılmıştır.
