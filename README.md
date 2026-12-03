# BRIGHT SAT

SAT inglizcha so'zlarini o'rganish uchun web-ilova. Interfeys va ta'riflar o'zbekcha, so'zlarning o'zi inglizcha. 2400 ta so'z, login bilan kirish (ro'yxatdan o'tish yo'q, hisobni admin beradi), umumiy reyting va admin paneli bor.

## Tuzilishi
- `index.html`, `style.css`, `script.js` — sahifa, dizayn va butun mantiq.
- `words/part-00.js … part-15.js` — 2400 ta so'z (har bir faylda 156 tadan, birinchisida 60 ta).
- `api/` — Vercel serverless funksiyalari (`login`, `logout`, `me`, `progress`, `leaderboard`, `admin`).
- `api/_wordlist.json` — server tekshiradigan so'zlar ro'yxati (`words/` dan olingan).
- `vercel.json` — Vercel sozlamasi.

## Bo'limlar
- **Bosh sahifa** — 400 ta oraliq (har birida 6 ta so'z), 20 tadan sahifalangan, so'z raqamiga o'tish maydoni bor.
- **Mashq** — Eslash (standart), Juftlash, Kontekstda.
- **So'zlar** — 2400 ta so'zning ro'yxati va qidiruv.
- **Natijalar** — o'rganilgan so'zlar, har 60 ta so'z bo'yicha holat.
- **Reyting** — eng ko'p so'z o'rganganlar yuqorida; har 10 soniyada o'zi yangilanadi.
- **Foydalanuvchilar** (faqat admin) — foydalanuvchilar ro'yxati, yangi foydalanuvchi qo'shish (loginni admin yozadi, parolni tizim "sat" + 5 raqam qilib yaratadi va bir marta ko'rsatadi), parolni almashtirish va o'chirish (natijalari va reytingdagi o'rni ham o'chadi).

## Qoidalar
- So'z 3 marta to'g'ri topilsa, "o'rganilgan" bo'ladi.
- Reyting o'rganilgan so'zlar soni bo'yicha tuziladi (teng bo'lsa, jarayondagi so'zlar ko'pi yuqorida).
- Admin: login `bright`. Parol kodda emas, Vercel'dagi `ADMIN_PASSWORD` o'zgaruvchisida saqlanadi.
- Natijani server hisoblaydi: brauzer faqat "to'g'ri javob" yuboradi, server darajani +1 ga oshiradi (eng ko'pi 3).

## Sozlash (Vercel + Supabase)
1. Supabase'da loyiha oching va `SQL Editor`da quyidagi jadvallarni yarating: `users`, `progress` va `leaderboard` ko'rinishi (tayyor SQL: `supabase.sql` fayli).
2. Vercel loyihasida `Settings → Environment Variables` ga qo'shing:
   - `SUPABASE_URL` — `https://<project-id>.supabase.co`
   - `SUPABASE_KEY` (yoki `SUPABASE_SERVICE_KEY`) — Supabase'ning **secret / service_role** kaliti
   - `SESSION_SECRET` — 40 tadan ko'p tasodifiy belgi
   - `ADMIN_PASSWORD` — admin paroli
3. GitHub'ga yuborilganda Vercel o'zi qayta joylaydi.

Kalitlarni hech qachon kodga yozmang va GitHub'ga yubormang.

## So'z qo'shish
`words/part-XX.js` fayliga yangi qator qo'shing:

```js
["word", "turi", "o'zbekcha ta'rif", "English sentence with ___", "Gapning o'zbekcha tarjimasi"]
```
Keyin `api/_wordlist.json` ni yangilang (unga so'zning o'zi qo'shiladi), aks holda server yangi so'z natijasini qabul qilmaydi. Har 6 ta so'z bitta oraliqni tashkil qiladi.
