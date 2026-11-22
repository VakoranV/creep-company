# VDS

Bot `C:\bots\creep-company` altında, PM2 adı `creep-company`.

## Onaydan sonra güncelleme

Canlı süreci bu dosyayı okurken yeniden başlatma. Onay gelince:

```powershell
cd C:\bots\creep-company
git pull
npm install
npm run check
pm2 restart creep-company
pm2 save
pm2 logs creep-company --lines 40
```

`pm2 start` ile ikinci süreç açma. Logda `[ready]` ve `[commands] set to guild` satırını gör.

`.env` duruyor, üzerine yazma. `data\database.json` ve `data\transcripts` duruyor, silme.
