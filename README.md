# Automation Control Center

מערכת Web לניהול, ניטור ובקרה של תהליכי אוטומציה ורובוטים (100% Client-Side SPA), המתארחת ב-GitHub Pages ושומרת את כלל הנתונים מקומית בדפדפן באמצעות **IndexedDB**.

## תכונות עיקריות

- **01 - Dashboard**: כרטיסי KPI (`Total Robots`, `Successful Runs`, `Failed Runs`, `Success Rate`, `Average Duration`, `Active Incidents`), 4 גרפים אינטראקטיביים (`Chart.js`) ואזור התראות אחרונות.
- **02 - Robot Management**: הוספה, עריכה, מחיקה וסינון רובוטים לפי שם, מחלקה, פלטפורמה (`UiPath`, `Oxygen`, `Other`) וסטטוס.
- **03 - Execution History**: תיעוד הרצות, סינון מתקדם (תאריכים, רובוט, תוצאה, חיפוש חופשי) וייצוא לקובץ **CSV**.
- **04 - Incident Management**: ניהול תקלות לפי חומרה (`Critical`, `High`, `Medium`, `Low`) וסטטוס (`Open`, `In Progress`, `Resolved`), פתיחת תקלה אוטומטית מכישלונות, וחישוב **MTTR**.
- **05 - Performance & SLA**: מדדי ביצועים מרכזיים (`Success Rate`, `Failure Rate`, `MTTR`, `Avg Runtime`, `SLA Compliance`, `Availability`) וטבלת השוואה לפי רובוט.
- **06 - Settings & Backup**: ייצוא וייבוא גיבוי מלא ב-**JSON**, בחירת ערכת עיצוב (**Dark / Light Mode**), והגדרת ימי שמירה (`Retention Days`).
- **PWA & Offline**: תמיכה בעבודה אופליין באמצעות `manifest.json` ו-Service Worker (`sw.js`).

## סטאק טכנולוגי

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+)
- **UI & Charts**: Bootstrap 5 (RTL), Bootstrap Icons, Chart.js
- **Storage**: IndexedDB
- **Hosting**: GitHub Pages (ללא Backend)

## מבנה הפרויקט

```text
Session2.1/
├── index.html          # שלד ה-SPA וכל 6 המסכים
├── manifest.json       # הגדרות PWA
├── sw.js               # Service Worker לתמיכה באופליין
├── css/
│   └── styles.css      # עיצוב RTL, Dark/Light Mode ותפריט צדדי
└── js/
    ├── db.js           # שכבת IndexedDB וייצוא/ייבוא JSON
    └── app.js          # לוגיקת המערכת, גרפים, CRUD וייצוא CSV
```

## הרצה מקומית

```powershell
python -m http.server 8080 --directory C:\AUTOMATION\Session2.1
```

ולאחר מכן לפתוח בדפדפן: `http://localhost:8080`

## העלאה ל-GitHub Pages

1. העלה את תוכן התיקייה `Session2.1` ל-Repository ב-GitHub.
2. היכנס ל-**Settings → Pages**.
3. בחר את ה-Branch הראשי (`main`) ואת תיקיית השורש (`/root`) ושמור.
4. האתר יהיה זמין בכתובת GitHub Pages שלך ללא צורך בשרת Backend.
