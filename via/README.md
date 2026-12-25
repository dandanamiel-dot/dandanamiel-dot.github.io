# Via, תפוצות וואטסאפ

אפליקציה לניהול לקוחות, קבוצות ותפוצות וואטסאפ דרך Twilio. בנויה ב-Next.js עם Postgres, ומיועדת ל-Vercel.

כל עוד פרטי Twilio חסרים, האפליקציה פועלת במצב הדגמה: הכול עובד, שום הודעה לא יוצאת.

## התקנה ב-Vercel

1. פרויקט חדש מהמאגר הזה, עם Root Directory `via`.
2. בהגדרות הפרויקט להפעיל **Enable access to System Environment Variables**. בלי זה תהליך השליחה ברקע לא ירוץ.
3. Storage, ואז Create Database, ואז Neon, ולחבר לפרויקט. נוצר `DATABASE_URL`. הטבלאות נוצרות לבד בכל build.
4. להוסיף `SETUP_KEY` עם ערך אקראי ארוך, ולהריץ Redeploy.
5. לפתוח `/setup`, להזין את הקוד וליצור את המנהל הראשון. אחרי זה העמוד ננעל.

התוכנית החינמית של Vercel מיועדת לשימוש לא מסחרי. לעסק צריך Pro.

## חיבור המספר

1. לקנות מספר ישראלי ב-Twilio Console: Phone Numbers, ואז Buy a number, ואז Israel. Twilio תבקש קודם פרטים ומסמכים של העסק.
   - אם המספר תומך ב-SMS, קוד האימות של מטא מופיע ישר ב-Console.
   - אם הוא קולי בלבד: בהגדרות המספר, תחת Voice Configuration, בוחרים ב-"A call comes in" את Webhook ומזינים `https://twimlets.com/voicemail?Email=` עם כתובת המייל שלכם. בהרשמה בוחרים Phone call, והקוד מגיע למייל תוך עד 10 דקות.
2. ב-Twilio Console: Messaging, Senders, WhatsApp senders, ואז Create new sender. את השלב הזה חייב לעשות מי שמנהל את חשבון הפייסבוק העסקי של Via. לא לבחור "Use a display name only", כי Twilio לא תומכת במספרים האלה.
3. להוסיף ב-Vercel את `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_NUMBER`, ולהריץ Redeploy.
4. באפליקציה: הגדרות, ואז "חיבור המספר לאפליקציה". זה מגדיר את כתובות ה-webhook ב-Twilio.

כל משתני הסביבה מתוארים ב-`.env.example`.

## פיתוח

```bash
npm install
```

```bash
DATABASE_URL=postgres://user:pass@localhost/via npm run migrate
```

```bash
DATABASE_URL=postgres://user:pass@localhost/via SETUP_KEY=dev APP_URL=http://localhost:3000 npm run dev
```

בדיקות: `npm test`, `npm run typecheck`.

## איפה מה

- `app/theme.css`: כל צבעי המותג והפונטים.
- `lib/send.ts`, `workflows/campaign.ts`: מנוע השליחה. נמען נתפס לפני הקריאה ל-Twilio, ולכן אין שליחה כפולה. אם החיבור נותק באמצע, הנמען מסומן "לא ידוע" ולא נשלח אליו שוב.
- `lib/inbound.ts`: הסרה, הצטרפות והודעות נכנסות.
- `lib/twilio.ts`: כל הקריאות ל-Twilio.
- `scripts/schema.sql`: מבנה הנתונים.
