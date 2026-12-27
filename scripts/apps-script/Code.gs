/**
 * יומני שק"ד דרכא → האתר
 *
 * סקריפט קטן שרץ בחשבון ה-Google של בית הספר. הוא קורא את יומני בית הספר
 * והשכבות, ממיין כל אירוע (לאיזו שכבה, האם הוא של הצוות, מבחן/טיול/חופשה),
 * ומחזיר לאתר רשימה מוכנה בפורמט JSON.
 *
 * הקמה (פעם אחת):
 *   1. script.google.com ← פרויקט חדש ← להדביק את כל הקובץ הזה במקום מה שיש.
 *   2. לבחור למעלה את הפונקציה setup וללחוץ "הפעלה" (Run). לאשר את ההרשאות.
 *   3. פריסה (Deploy) ← פריסה חדשה ← סוג: אפליקציית אינטרנט (Web app)
 *        הפעלה בתור: אני   |   מי יכול לגשת: כל אחד (Anyone)
 *   4. להעתיק את כתובת ה-Web app (מסתיימת ב-/exec) ולשלוח אותה.
 *
 * עדכון הקוד (כמו עכשיו):
 *   1. להדביק את כל הקובץ במקום הקוד הישן ולשמור.
 *   2. להריץ שוב את setup ולאשר את ההרשאה החדשה (קריאת גיליונות).
 *   3. פריסה ← ניהול פריסות ← עריכה (עיפרון) ← גרסה: "גרסה חדשה" ← פריסה.
 *      הכתובת נשארת אותה כתובת.
 *
 * הסקריפט גם קורא את טבלת הזמנת המחשבים (‎/exec?what=computers), ומקבל הזמנות מהאתר:
 * כותב כל הזמנה בזוג העמודות הפנוי הראשון, ומפתח עגלת אורן בעמודות שלו.
 *
 * התראות: תלמידים ומורים בוחרים באתר שכבות ונושאים (בגרויות, מבחנים, טיולים, חברתי, חופשות, צוות).
 * האתר שולח לכאן "כתובת" של הטלפון (token) עם הבחירה, והסקריפט שומר אותה בגיליון "מנויי התראות"
 * (בלי שמות). כל אחד בוחר גם כמה זמן לפני (אפשר כמה פעמים) ובאיזו שעה. כל שעה hourlyReminders
 * בודק למי צריך לשלוח עכשיו ושולח דרך Firebase.
 * השליחה עוברת דרך פרויקט Firebase "shaked-darca-alerts" של חשבון בית הספר, בשם החשבון עצמו –
 * בלי קובץ מפתח סודי. בשביל זה הקובץ appsscript.json כולל את ההרשאה firebase.messaging.
 * התראות על שינויי מערכת: כל 10 דקות timetableAlerts בודק אם שחף יוצא מחדש. אם כן, הוא קורא את
 * רשימת השינויים של כל כיתה, ושולח רק את מה שחדש: לתלמידים לפי הכיתה והקבוצות שבחרו, ולמורים לפי השם.
 * הבחירה נשמרת בגיליון המנויים בעמודה "מערכת", רק למי שהפעיל את ההתראות האלה. שמות תלמידים לא נשמרים.
 * בדיקה: אחרי שהפעלתם התראות בטלפון שלכם, מריצים testPush – ההתראה נשלחת לטלפון שעדכן את הבחירה אחרון.
 */

const TZ = "Asia/Jerusalem";

const CALS = {
  "school": "c_classroom654c05dc@group.calendar.google.com",
  "זחבנים": "c_1ab311a0ce5af90942e92705395c8e691e0487d77aa7b04b100e6ac1784bd89c@group.calendar.google.com",
  "זחבנות": "c_4c29255ffa835f2de6b601ebadf5e0776dd3c02ef088362aefa1d9a7a312582b@group.calendar.google.com",
  "ט": "c_0667df03d8fe8b986641f31c7fd3efc2ecaaf2bf8dc4119cedf60fb9e9683dcf@group.calendar.google.com",
  "י": "c_5f99702a099537f8902a3319bfff6379931e4025d9955cf9c68f2b91bae93f1a@group.calendar.google.com",
  "יא": "c_ba7fff33dbc65a400ff9c8ef75eb4b1c6200c7cb39c71f97673b5212e6c0f62e@group.calendar.google.com",
  "יב": "c_25d34f2a16f3fb478a4857886c79d908720dc5b7dc24b89b0805457b441f5bb9@group.calendar.google.com",
  "holidays": "iw.judaism#holiday@group.v.calendar.google.com"
};

const HEB = {"Rosh Hashana Eve":"ערב ראש השנה","Rosh Hashana":"ראש השנה","Gedaliah Fast":"צום גדליה",
  "Yom Kippur Eve":"ערב יום כיפור","Yom Kippur":"יום כיפור","Sukkot Eve":"ערב סוכות","Sukkot":"סוכות",
  "Hoshanah Rabah":null,"Shemini Atzeret":"שמיני עצרת / שמחת תורה","Simchat Torah":null,"Sigd":"סיגד",
  "Hanukkah":"חנוכה","Asarah B'Tevet":"עשרה בטבת","Tu Bishvat":"ט״ו בשבט","Fast of Esther":"תענית אסתר",
  "Purim Eve":"ערב פורים","Purim":"פורים","Shushan Purim":"שושן פורים","Passover Eve":"ערב פסח",
  "Passover":"פסח","Yom HaShoah":"יום השואה","Yom HaZikaron":"יום הזיכרון","Yom HaAtzmaut":"יום העצמאות",
  "Lag BaOmer":"ל״ג בעומר","Jerusalem Day":"יום ירושלים","Memorial Day for Ethiopian Jews":null,
  "Shavuot Eve":"ערב שבועות","Shavuot":"שבועות","17th of Tammuz":"י״ז בתמוז","Tisha B'Av Eve":"ערב תשעה באב",
  "Tisha B'Av":"תשעה באב","Pesach Sheni":null,"Tu B'Av":"ט״ו באב","Yom Kippur Katan":null};

const G9 = ["ט", "י", "יא", "יב"];
const CACHE_KEY = "events-v1";
const CACHE_SECONDS = 15 * 60;

/* טבלת הזמנת המחשבים של אחראי המחשבים (הסקריפט קורא ממנה, וכותב רק הזמנות שנעשו באתר) */
const COMPUTERS_SHEET = "1G5HX87_mRlXUQucfQqe5XjRH5_ISvXze1W08eeYrdRw";
const COMPUTERS_DAYS = ["יום א'", "יום ב'", "יום ג'", "יום ד'", "יום ה'"];
const COMPUTERS_KEY = "computers-v1";
const COMPUTERS_SECONDS = 2 * 60;
// מספרי העמודות (A=0): זוגות רגילים B..AA, מפתח עגלת אורן AB:AC, CRT5 AD:AE (האתר לא כותב ל-CRT5)
const COMP_FIRST = 1, COMP_LAST = 25, CART_COL = 27, CRT5_COL = 29;
const SITE_NOTE = "הוזמן מהאתר";

/* כניסת מורים עם חשבון ההתיישבותי: מי שמופיע בלשונית "מורים" (בגיליון המנויים הפרטי) מזוהה לבד.
 * מי שלא מופיע מקליד פעם אחת את סיסמת הצוות ושם, ונוסף ללשונית. */
const STAFF_DOMAIN = "hityash.org.il";
const TEACHERS_TAB = "מורים";
const FB_WEB_KEY = "AIzaSyCzKsbMeLpPNuYITCvLtJXngLghzgJT13w";   // המפתח הציבורי של האתר (גלוי ממילא בקוד האתר)

/* התראות: הנושאים, וכמה ימים לפני כל אירוע שולחים כברירת מחדל (חייב להתאים ל-NTOPICS באתר) */
const TOPICS = {
  bagrut:   { days: [30],   icon: "📚", tail: "זה הזמן להתחיל לתכנן למידה." },
  exams:    { days: [7],    icon: "✏️", tail: "" },
  trips:    { days: [7, 1], icon: "🚌", tail: "" },
  social:   { days: [1],    icon: "🎉", tail: "" },
  holidays: { days: [1],    icon: "🌿", tail: "" },
  staff:    { days: [1],    icon: "👥", tail: "" }
};
const FCM_PROJECT = "shaked-darca-alerts";   // פרויקט ה-Firebase של בית הספר
const REMIND_HOUR = 17;            // שעת ברירת המחדל לשליחה
const HOUR_MIN = 6, HOUR_MAX = 22; // השעות שאפשר לבחור באתר
const WHEN_DAYS = [0, 1, 2, 3, 7, 14, 30];   // "כמה זמן לפני" שאפשר לבחור באתר (0 = ביום עצמו)
const PUSH_GRADES = ["זחבנים", "זחבנות", "ט", "י", "יא", "יב", "staff"];
const SITE_URL = "https://shaked-darca.github.io/";

/* ---------- web app ---------- */

// ‎/exec            → אירועי היומנים
// ‎/exec?what=computers → הזמנות המחשבים של השבוע
function doGet(e) {
  const what = e && e.parameter && e.parameter.what;
  let body;
  if (what === "computers") {
    body = CacheService.getScriptCache().get(COMPUTERS_KEY);
    if (!body) {
      try { body = buildComputers_(); }
      catch (err) { body = JSON.stringify({ ok: false, error: String(err && err.message || err) }); }
    }
  } else if (what === "timetable") {
    try { body = ttServe_(e.parameter); }
    catch (err) { body = JSON.stringify({ ok: false, error: String(err && err.message || err) }); }
  } else {
    body = readCache_();
    if (!body) {
      try { body = build_(); }
      catch (err) { body = JSON.stringify({ ok: false, error: String(err && err.message || err) }); }
    }
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/** להפעיל פעם אחת (ושוב אחרי כל עדכון של הקוד): מאשר הרשאות, נרשם ליומנים ומתזמן רענון כל 10 דקות. */
function setup() {
  Object.keys(CALS).forEach(k => getCal_(CALS[k]));
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === "refresh") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("refresh").timeBased().everyMinutes(10).create();
  const out = JSON.parse(build_());
  Logger.log("מוכן: " + out.events.length + " אירועים");
  try {
    const c = JSON.parse(buildComputers_());
    Logger.log("טבלת המחשבים: " + c.days.length + " ימים, " +
      c.days.reduce((n, d) => n + d.lessons.reduce((m, l) => m + l.bookings.length, 0), 0) + " הזמנות");
  } catch (err) {
    Logger.log("אין גישה לטבלת המחשבים. צריך לשתף אותה עם החשבון הזה, עם הרשאת עריכה. " + err);
  }
  // התראות: גיליון המנויים ובדיקה יומית
  ScriptApp.getProjectTriggers().forEach(t => { if (["bagrutReminders", "dailyReminders", "hourlyReminders", "timetableAlerts"].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("hourlyReminders").timeBased().everyHours(1).create();
  ScriptApp.newTrigger("timetableAlerts").timeBased().everyMinutes(10).create();
  const subs = pushSheet_();
  Logger.log("גיליון מנויי ההתראות: " + subs.getParent().getUrl() + " (" + (subs.getLastRow() - 1) + " מנויים)");
  Logger.log("בדיקת ההתראות רצה כל שעה, כל טלפון מקבל בשעה שבחר, דרך פרויקט Firebase " + FCM_PROJECT);
  try { Logger.log("שינויי מערכת: " + timetableAlerts(true)); }
  catch (err) { Logger.log("לא הצלחנו לקרוא את שחף: " + err); }
}

/** רץ אוטומטית כל 10 דקות, כדי שהאתר תמיד יקבל תשובה מהירה ועדכנית. */
function refresh() { build_(); }

/* ---------- building the list ---------- */

function build_() {
  const now = new Date();
  const y = Number(fmt_(now, "yyyy")), m = Number(fmt_(now, "M"));
  const year = m >= 8 ? y : y - 1;
  const start = new Date(year, 7, 25), end = new Date(year + 1, 8, 1);

  let raw = [];
  Object.keys(CALS).forEach(grade => {
    const cal = getCal_(CALS[grade]);
    if (!cal) throw new Error("אין גישה ליומן: " + grade);
    cal.getEvents(start, end).forEach(ev => {
      let t = String(ev.getTitle() || "").replace(/\s+/g, " ").trim();
      if (!t) return;
      let s, last;
      if (ev.isAllDayEvent()) {
        s = day_(ev.getAllDayStartDate());
        const e = new Date(ev.getAllDayEndDate().getTime() - 86400000);
        last = day_(e) > s ? day_(e) : s;
      } else {
        s = last = day_(ev.getStartTime());
      }
      let desc = String(ev.getDescription() || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").trim();
      if (grade === "holidays") { t = heb_(t); if (!t) return; }
      if (grade !== "school" && grade !== "holidays") t = t.replace(/^(יא|יב|י|ט)\s*-\s+/, "");
      raw.push({ grade, s, last, t, desc });
    });
  });

  // join consecutive holiday days with the same name into one range
  const hol = raw.filter(r => r.grade === "holidays").sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : a.s < b.s ? -1 : 1);
  raw = raw.filter(r => r.grade !== "holidays");
  hol.forEach(r => {
    const p = raw[raw.length - 1];
    if (p && p.grade === "holidays" && p.t === r.t && nextDay_(p.last) === r.s) p.last = r.last;
    else raw.push(Object.assign({}, r));
  });

  const merged = {};
  raw.forEach(r => {
    let gs = r.grade === "school" ? schoolGrades_(r.t) : (r.grade === "holidays" ? ["all"] : [r.grade]);
    if (/מופ"?ד/.test(r.t)) gs = ["staff"];
    const k = r.s + "|" + r.t;
    if (merged[k]) {
      const o = merged[k];
      if (!(o.grades.length === 1 && o.grades[0] === "staff")) gs.forEach(g => { if (o.grades.indexOf(g) < 0) o.grades.push(g); });
      if (o.cals.indexOf(r.grade) < 0) o.cals.push(r.grade);
      return;
    }
    const o = { id: "c" + md5_(k).slice(0, 10), date: r.s, title: r.t,
      type: r.grade === "holidays" ? "holiday" : type_(r.t), grades: gs, note: r.desc, src: "gcal", cals: [r.grade] };
    if (r.last !== r.s) o.end = r.last;
    merged[k] = o;
  });

  const events = Object.keys(merged).map(k => merged[k])
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
  if (events.length < 30) throw new Error("מעט מדי אירועים (" + events.length + ")");

  const body = JSON.stringify({ ok: true, syncedAt: fmt_(now, "yyyy-MM-dd HH:mm"), events });
  writeCache_(body);
  return body;
}

/* ---------- computer bookings ---------- */

// כל לשונית היא יום. A1 = התאריך, עמודה A = השיעורים, ואחריה זוגות "מורה | מס' מחשבים וציוד".
// הזמנה מודגשת = הזמנה קבועה. הזמנה קבועה באדום = הזמנה מוקפאת (המחשבים פנויים).
function buildComputers_() {
  const ss = SpreadsheetApp.openById(COMPUTERS_SHEET);
  const days = [];
  COMPUTERS_DAYS.forEach((name, wd) => {
    const sh = ss.getSheetByName(name);
    if (!sh) return;
    const rng = sh.getDataRange();
    const vals = rng.getDisplayValues(), bold = rng.getFontWeights(), color = rng.getFontColors();
    let start = vals.findIndex(r => String(r[0]).trim() === "שיעורים");
    if (start < 0) start = vals.findIndex(r => /^שיעור\s*\d/.test(String(r[0]).trim())) - 1;
    const lessons = [];
    for (let i = Math.max(start + 1, 1); i < vals.length; i++) {
      const label = String(vals[i][0] || "").replace(/\s+/g, " ").trim();
      if (!label) continue;
      const num = label.match(/שיעור\s*(\d+)/), time = label.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
      const bookings = [];
      for (let c = 1; c < vals[i].length; c += 2) {
        const who = String(vals[i][c] || "").trim(), what = String(vals[i][c + 1] || "").trim();
        if (!who && !what) continue;
        const fixed = bold[i][c] === "bold" || (c + 1 < bold[i].length && bold[i][c + 1] === "bold");
        const frozen = fixed && (isRed_(color[i][c]) || (c + 1 < color[i].length && isRed_(color[i][c + 1])));
        bookings.push({ who, what, fixed, frozen, col: c });
      }
      lessons.push({ row: i, name: num ? "שיעור " + num[1] : label, time: time ? time[1] + "–" + time[2] : "", bookings });
    }
    days.push({ wd, name, date: isoDate_(vals[0] && vals[0][0]), lessons });
  });
  if (!days.length) throw new Error("לא נמצאו לשוניות הימים בטבלת המחשבים");
  const body = JSON.stringify({ ok: true, syncedAt: fmt_(new Date(), "yyyy-MM-dd HH:mm"), days });
  if (body.length < 95000) CacheService.getScriptCache().put(COMPUTERS_KEY, body, COMPUTERS_SECONDS);
  return body;
}

// צבע גופן אדום (#ff0000, #cc0000, #e06666 וכו')
function isRed_(hex) {
  const m = String(hex || "").match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return false;
  const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
  return r >= 150 && r - g >= 70 && r - b >= 70;
}

// "4/11/2026" או "04/11/2026" → "2026-11-04"
function isoDate_(s) {
  const m = String(s || "").match(/(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/);
  if (!m) return "";
  const y = m[3].length === 2 ? "20" + m[3] : m[3];
  return y + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
}

/* ---------- booking from the site ---------- */

// האתר שולח: {action:"book", wd, rows:[...], who, what, cart, fixed}
//          או {action:"cancel", wd, row, col, who, what}
//          או {action:"edit", wd, row, col, who, what, to:{wd, row, who, what, fixed}}
//          או {action:"freeze", wd, row, col, who, what, frozen, by}
//          או {action:"me"} – פרטי המורה המחובר/ת וההזמנות שלו/ה
//          או {action:"register", name, pw} – חיבור ראשון של מורה שלא ברשימה
// מורה מחובר/ת שולח/ת גם idToken (אישור הכניסה מ-Google), ואז אין צורך בסיסמה והשם נלקח מהרשימה.
// הזמנה קבועה (fixed) נכתבת במודגש, כמו שאחראי המחשבים מסמן הזמנות קבועות.
function doPost(e) {
  let out;
  const lock = LockService.getScriptLock();
  try {
    const req = JSON.parse(e.postData.contents);
    lock.waitLock(15000);
    if (req.action === "push-set") {
      return ContentService.createTextOutput(JSON.stringify(pushSub_(req))).setMimeType(ContentService.MimeType.JSON);
    }
    // הזמנה, עריכה וביטול – רק עם סיסמת הצוות. הסיסמה שמורה במאפייני הסקריפט (STAFF_PW) ולא בקוד, כי הקוד גלוי ב-GitHub.
    const staffPw = PropertiesService.getScriptProperties().getProperty("STAFF_PW");
    const pwOk = !!staffPw && String(req.pw || "") === staffPw;
    const me = req.idToken ? teacher_(req.idToken) : null;
    if (me && me.error) return json_({ ok: false, badLogin: true, error: me.error });
    if (me && req.action === "register" && !me.name) {
      if (!pwOk) return json_({ ok: false, badPw: true, error: "סיסמת צוות שגויה" });
      me.name = addTeacher_(me.email, req.name);
    }
    if (me && !me.name) return json_({ ok: false, needName: true, error: "צריך להשלים את החיבור הראשון" });
    if (me && (req.action === "me" || req.action === "register")) {
      return json_({ ok: true, me: { name: me.name }, mine: mine_(me.email) });
    }
    req.by = me ? me.email : "";   // תמיד מהשרת, לא ממה שנשלח
    if (me) { if (req.action === "book") req.who = me.name; else if (req.to) req.to.who = me.name; }
    if (!me && !pwOk) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, badPw: true, error: "סיסמת צוות שגויה" })).setMimeType(ContentService.MimeType.JSON);
    }
    out = req.action === "cancel" ? cancel_(req) : req.action === "edit" ? edit_(req) : req.action === "freeze" ? {ok:false,error:"הקפאה אפשרית רק בטבלה, על ידי אחראי המחשבים"} : book_(req);
    CacheService.getScriptCache().remove(COMPUTERS_KEY);
    out.data = JSON.parse(buildComputers_());
    if (me) { out.me = { name: me.name }; out.mine = mine_(me.email); }
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- teacher sign-in ---------- */

// בודק מול Google את אישור הכניסה, ומחזיר {email, name}. name ריק = המורה עוד לא ברשימה.
function teacher_(idToken) {
  const tok = String(idToken || ""), cache = CacheService.getScriptCache();
  const key = "login:" + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, tok));
  let email = cache.get(key);
  if (!email) {
    const r = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FB_WEB_KEY, {
      method: "post", contentType: "application/json", payload: JSON.stringify({ idToken: tok }), muteHttpExceptions: true
    });
    const code = r.getResponseCode();
    if (code !== 200) return { error: code === 400 ? "הכניסה פגה. צריך להיכנס שוב עם Google" : "לא הצלחנו לבדוק את הכניסה. אפשר לנסות שוב" };
    const u = (JSON.parse(r.getContentText()).users || [])[0] || {};
    const google = (u.providerUserInfo || []).some(p => p.providerId === "google.com");
    email = String(u.email || "").toLowerCase();
    if (!google || !u.emailVerified || u.disabled || email.split("@")[1] !== STAFF_DOMAIN) {
      return { error: "אפשר להיכנס רק עם חשבון ההתיישבותי" };
    }
    cache.put(key, email, 300);
  }
  const row = teachersSheet_().getDataRange().getDisplayValues().slice(1).find(v => String(v[0]).trim().toLowerCase() === email);
  return { email, name: row ? clean_(row[1], 40) : "" };
}

// הלשונית "מורים": כתובת | שם | נוסף. נוצרת לבד בפעם הראשונה, בסוף גיליון המנויים.
function teachersSheet_() {
  const ss = pushSheet_().getParent();
  let sh = ss.getSheetByName(TEACHERS_TAB);
  if (!sh) {
    sh = ss.insertSheet(TEACHERS_TAB, ss.getSheets().length);
    sh.getRange(1, 1, 1, 3).setValues([["כתובת", "שם", "נוסף"]]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function addTeacher_(email, name) {
  const n = clean_(name, 40);
  if (!n) throw new Error("חסר שם");
  const sh = teachersSheet_(), at = fmt_(new Date(), "yyyy-MM-dd HH:mm");
  const i = sh.getDataRange().getDisplayValues().findIndex(v => String(v[0]).trim().toLowerCase() === email);
  if (i > 0) sh.getRange(i + 1, 2, 1, 2).setValues([[safe_(n), at]]);
  else sh.appendRow([email, safe_(n), at]);
  return n;
}

// ההזמנות של המורה שעדיין רשומות בטבלה כמו שהוזמנו
function mine_(email) {
  const all = PropertiesService.getScriptProperties().getProperties(), out = [], days = {};
  Object.keys(all).forEach(k => {
    if (k.indexOf("cp:") !== 0) return;
    let m; try { m = JSON.parse(all[k]); } catch (e) { return; }
    if (m.by !== email) return;
    const p = k.split(":"), wd = COMPUTERS_DAYS.indexOf(p[1]), row = Number(p[2]), col = Number(p[3]);
    if (wd < 0) return;
    const v = days[wd] || (days[wd] = daySheet_(wd).getDataRange().getDisplayValues()), line = v[row] || [];
    if (String(line[col] || "").trim() !== m.who || String(line[col + 1] || "").trim() !== m.what) return;
    out.push({ date: isoDate_(v[0] && v[0][0]), wd, row, col, who: m.who, what: m.what });
  });
  return out;
}

function daySheet_(wd) {
  const name = COMPUTERS_DAYS[wd];
  const sh = name && SpreadsheetApp.openById(COMPUTERS_SHEET).getSheetByName(name);
  if (!sh) throw new Error("היום לא נמצא בטבלה");
  return sh;
}

function book_(req) {
  const who = clean_(req.who, 40), what = clean_(req.what, 60), cart = !!req.cart, fixed = !!req.fixed;
  if (!who) throw new Error("חסר שם");
  if (!what && !cart) throw new Error("חסר מה להזמין");
  const rows = (req.rows || []).map(Number).filter(r => r > 0);
  if (!rows.length) throw new Error("לא נבחר שיעור");
  const sh = daySheet_(Number(req.wd));
  const vals = sh.getDataRange().getDisplayValues();
  const date = isoDate_(vals[0] && vals[0][0]);
  // הזמנה קבועה חוזרת כל שבוע, ולכן אפשר לרשום אותה גם ביום שכבר עבר השבוע (היא תחול מהשבוע הבא)
  if (!fixed && date && date < fmt_(new Date(), "yyyy-MM-dd")) throw new Error("היום הזה כבר עבר");
  const stamp = SITE_NOTE + " · " + fmt_(new Date(), "d/M HH:mm");
  const results = [];
  // שיעורים עוקבים באותה הזמנה נרשמים באותה עמודה – אחד מתחת לשני, כדי שהטבלה תהיה קריאה.
  // מחפשים עמודה שפנויה בכל השיעורים שנבחרו; אם אין כזו – ההזמנה נדחית ולא מפוזרת בין עמודות.
  const isFree = (line, c) => line && !String(line[c] || "").trim() && !String(line[c + 1] || "").trim();
  let shared = -1;
  if (what) {
    for (let c = COMP_FIRST; c <= COMP_LAST; c += 2) {
      if (rows.every(r => isFree(vals[r], c))) { shared = c; break; }
    }
    if (shared < 0) return { ok: false, date, results: rows.map(r => ({ row: r, ok: false, msg: "אין עמודה אחת שפנויה בכל השיעורים שנבחרו – אפשר להזמין כל שיעור בנפרד או לפנות לאחראי המחשבים" })) };
  }
  rows.forEach(r => {
    const line = vals[r];
    if (!line || !/שיעור/.test(line[0])) { results.push({ row: r, ok: false, msg: "השיעור לא נמצא" }); return; }
    const name = String(line[0]).replace(/\s+/g, " ").trim().match(/שיעור\s*\d+/);
    const res = { row: r, lesson: name ? name[0] : "", ok: true, refs: [] };
    if (cart) {
      if (String(line[CART_COL] || "").trim() || String(line[CART_COL + 1] || "").trim()) {
        res.ok = false; res.msg = "העגלה באורן כבר תפוסה";
      }
    }
    const free = shared;
    if (res.ok) {
      if (what) { put_(sh, r, free, who, what, stamp, fixed, req.by); res.refs.push({ col: free, who, what }); }
      if (cart) { put_(sh, r, CART_COL, who, "אורן", stamp, fixed, req.by); res.refs.push({ col: CART_COL, who, what: "אורן" }); }
    }
    results.push(res);
  });
  SpreadsheetApp.flush();
  return { ok: results.some(x => x.ok), date, results };
}

// בודק שההזמנה עדיין בטבלה כמו שנעשתה מהאתר (כדי לא לגעת בהזמנות של אחרים)
function ownCell_(req) {
  const sh = daySheet_(Number(req.wd));
  const r = Number(req.row), c = Number(req.col);
  if (!(r > 0) || c < COMP_FIRST || c > CART_COL) throw new Error("הזמנה לא תקינה");
  const rng = sh.getRange(r + 1, c + 1, 1, 2);
  const v = rng.getDisplayValues()[0];
  const ok = String(v[0]).trim() === String(req.who || "").trim() && String(v[1]).trim() === String(req.what || "").trim() && isSite_(sh, r, c, v);
  const own = owner_(sh, r, c);
  if (ok && own && own !== req.by) throw new Error("את ההזמנה הזאת יכול לשנות רק מי שהזמין אותה, או אחראי המחשבים בטבלה");
  return { sh, r, c, rng, ok };
}

function cancel_(req) {
  const o = ownCell_(req);
  if (!o.ok) return { ok: false, error: "ההזמנה השתנתה בטבלה, אפשר לבטל רק דרך הטבלה" };
  o.rng.clearContent(); unmark_(o.sh, o.r, o.c); o.rng.setFontWeight("normal").setFontColor("#000000");
  SpreadsheetApp.flush();
  return { ok: true };
}

// עריכה: באותו שיעור – כותב במקום. ביום/שיעור אחר – מזמין במקום החדש ורק אם הצליח מוחק את הישנה.
function edit_(req) {
  const o = ownCell_(req), to = req.to || {};
  if (!o.ok) return { ok: false, error: "ההזמנה השתנתה בטבלה, אפשר לערוך רק דרך הטבלה" };
  const cart = o.c === CART_COL;
  const who = clean_(to.who, 40), what = cart ? "אורן" : clean_(to.what, 60), fixed = !!to.fixed;
  if (!who) throw new Error("חסר שם");
  if (!what) throw new Error("חסר מה להזמין");
  const toWd = Number(to.wd), toRow = Number(to.row);
  const stamp = SITE_NOTE + " · " + fmt_(new Date(), "d/M HH:mm");
  if (toWd === Number(req.wd) && toRow === o.r) {
    put_(o.sh, o.r, o.c, who, what, stamp, fixed, req.by);
    SpreadsheetApp.flush();
    const vals = o.sh.getRange(1, 1).getDisplayValue();
    return { ok: true, date: isoDate_(vals), refs: [{ wd: toWd, row: o.r, col: o.c, who, what }] };
  }
  const b = book_({ wd: toWd, rows: [toRow], who, what: cart ? "" : what, cart, fixed, by: req.by });
  const res = b.results[0];
  if (!res || !res.ok) return { ok: false, error: (res && res.msg) || "לא הצלחנו להזמין במקום החדש, ההזמנה הקודמת נשארה" };
  o.rng.clearContent(); unmark_(o.sh, o.r, o.c); o.rng.setFontWeight("normal").setFontColor("#000000");
  SpreadsheetApp.flush();
  return { ok: true, date: b.date, refs: res.refs.map(f => ({ wd: toWd, row: toRow, col: f.col, who: f.who, what: f.what })) };
}

// הקפאה: צובע הזמנה קבועה באדום (מוקפאת – המחשבים פנויים) או מחזיר אותה לשחור.
// כל אחד יכול, עם שם לאישור, ושמו נרשם בהערה על התא כדי שיהיה ברור מי הקפיא.
function freeze_(req) {
  const by = clean_(req.by, 40);
  if (!by) throw new Error("חסר שם");
  const sh = daySheet_(Number(req.wd));
  const r = Number(req.row), c = Number(req.col);
  if (!(r > 0) || !(c >= COMP_FIRST) || c % 2 !== 1) throw new Error("הזמנה לא תקינה");
  const rng = sh.getRange(r + 1, c + 1, 1, 2);
  const v = rng.getDisplayValues()[0], w = rng.getFontWeights()[0];
  if (String(v[0]).trim() !== String(req.who || "").trim() || String(v[1]).trim() !== String(req.what || "").trim())
    return { ok: false, error: "ההזמנה השתנתה בטבלה. כדאי לרענן ולנסות שוב" };
  if (w[0] !== "bold" && w[1] !== "bold") return { ok: false, error: "אפשר להקפיא רק הזמנה קבועה" };
  const on = !!req.frozen;
  rng.setFontColor(on ? "#ff0000" : "#000000");
  const cell = sh.getRange(r + 1, c + 1), note = String(cell.getNote() || "");
  const line = (on ? "הוקפא" : "ההקפאה בוטלה") + " מהאתר על ידי " + by + " · " + fmt_(new Date(), "d/M HH:mm");
  cell.setNote(note ? note + "\n" + line : line);
  SpreadsheetApp.flush();
  return { ok: true };
}

function put_(sh, r, c, who, what, note, fixed, by) {
  const rng = sh.getRange(r + 1, c + 1, 1, 2);
  // צבע שחור: תא שהתפנה אחרי הזמנה מוקפאת נשאר אדום, ובלי זה הזמנה חדשה הייתה נראית מוקפאת
  rng.setValues([[safe_(who), safe_(what)]]).setFontWeight(fixed ? "bold" : "normal").setFontColor("#000000");
  mark_(sh, r, c, who, what, by, fixed);
}

/* ---------- סימון נסתר של הזמנות מהאתר ----------
 * כדי שביטול/עריכה מהאתר ייגעו רק בהזמנות שנעשו מהאתר, הסקריפט זוכר אותן במאפייני הסקריפט
 * (מקום נסתר שרק הסקריפט רואה) – בלי לכתוב הערה בטבלה. */
function markKey_(sh, r, c) { return "cp:" + sh.getName() + ":" + r + ":" + c; }
function mark_(sh, r, c, who, what, by, fixed) {
  const p = PropertiesService.getScriptProperties();
  p.setProperty(markKey_(sh, r, c), JSON.stringify({ who, what, at: Date.now(), by: by || undefined, fixed: fixed ? 1 : undefined }));
  // ניקוי סימונים בני יותר משלושה שבועות (הטבלה מתחלפת כל שבוע). הזמנה קבועה של מורה מחובר/ת נשארת
  const all = p.getProperties(), old = Date.now() - 21 * 864e5;
  Object.keys(all).forEach(k => { if (k.indexOf("cp:") === 0) { try { const m = JSON.parse(all[k]); if (m.at < old && !(m.by && m.fixed)) p.deleteProperty(k); } catch (e) { p.deleteProperty(k); } } });
}
function unmark_(sh, r, c) {
  PropertiesService.getScriptProperties().deleteProperty(markKey_(sh, r, c));
  const cell = sh.getRange(r + 1, c + 1);
  if (String(cell.getNote() || "").indexOf(SITE_NOTE) === 0) cell.clearNote(); // הערה ישנה, מלפני השינוי
}
function owner_(sh, r, c) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(markKey_(sh, r, c))).by || ""; } catch (e) { return ""; }
}
function isSite_(sh, r, c, v) {
  const s = PropertiesService.getScriptProperties().getProperty(markKey_(sh, r, c));
  if (s) { try { const m = JSON.parse(s); return m.who === String(v[0]).trim() && m.what === String(v[1]).trim(); } catch (e) {} }
  return String(sh.getRange(r + 1, c + 1).getNote() || "").indexOf(SITE_NOTE) === 0; // הזמנות ישנות עם הערה
}

/** פעם אחת: מוחק מהטבלה את כל ההערות "הוזמן מהאתר" שנכתבו עד עכשיו, ורושם את ההזמנות האלה בסימון הנסתר. */
function removeSiteNotes() {
  let n = 0;
  Object.keys(COMPUTERS_DAYS).forEach(wd => {
    const sh = SpreadsheetApp.openById(COMPUTERS_SHEET).getSheetByName(COMPUTERS_DAYS[wd]);
    if (!sh) return;
    const rng = sh.getDataRange(), notes = rng.getNotes(), vals = rng.getDisplayValues();
    notes.forEach((row, r) => row.forEach((note, c) => {
      if (String(note).indexOf(SITE_NOTE) !== 0) return;
      mark_(sh, r, c, String(vals[r][c]).trim(), String(vals[r][c + 1] || "").trim());
      sh.getRange(r + 1, c + 1).clearNote(); n++;
    }));
  });
  Logger.log("נמחקו " + n + " הערות");
}
function clean_(s, max) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, max); }
// מונע מטקסט שמתחיל ב-= או + להפוך לנוסחה בגיליון
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }

/* ---------- sorting rules ---------- */

function schoolGrades_(t) {
  if (t.indexOf("מחנכים") === 0 || t.indexOf("יום עיון למורים") >= 0) return ["staff"];
  t = t.replace(/[׳״'"`’‘”“]/g, "").replace(/\s*[-–—‑]\s*/g, "-");
  if (/ז[.\-\s]*ח\s*בנים/.test(t)) return ["זחבנים"];
  if (/ז[.\-\s]*ח\s*בנות/.test(t)) return ["זחבנות"];
  if (/(?:^|\s)ז[.\-\s]*ח(?:\s|$)/.test(t)) return ["זחבנים", "זחבנות"];
  if (t.indexOf("חטיבה") >= 0) return ["זחבנים", "זחבנות"];
  if (t.indexOf("תיכון") >= 0) return G9.slice();
  let m = t.match(/(?:^|[\s,(])(יב|יא|י|ט)-(יב|יא|י|ט)(?=$|[\s,).])/);
  if (m) {
    const a = G9.indexOf(m[1]), b = G9.indexOf(m[2]);
    if (a <= b) return G9.slice(a, b + 1);
  }
  m = t.match(/(?:^|\s)(יב|יא|י|ט)(?:\s|$)/);
  return m ? [m[1]] : ["all"];
}

function type_(t) {
  if (/חופש/.test(t)) return "holiday";
  if (/מבחן|מבחני|מבדק|בגרות|מתכונת|מינימתכונת|בוחן|מפמ"ר|יום הערכה|cobe|הגשה/i.test(t)) return "exam";
  if (/סיור|טיול|מסע|קמפוס|סמינר|שבוע נגב|נטיעות/.test(t)) return "trip";
  return "event";
}

function heb_(t) {
  const out = [];
  t.split("/").map(p => p.trim()).forEach(part => {
    if (part.indexOf("Rosh Chodesh") === 0 || part.indexOf("ראש חודש") === 0) return;
    const base = part.replace(/\s*\(.*?\)/g, "").trim();
    if (Object.prototype.hasOwnProperty.call(HEB, base)) { if (HEB[base]) out.push(HEB[base]); }
    else if (/[֐-׿]/.test(base)) out.push(base);
  });
  return out.filter((v, i) => out.indexOf(v) === i).join(" / ");
}

/* ---------- reminders (push notifications) ---------- */

// הגיליון שבו נשמרים המנויים, שורה לכל טלפון: token | שכבות | נושאים | נרשם | עודכן | מתי (ימים לפני, לכל נושא) | שעה | מערכת
// נוצר לבד בפעם הראשונה.
function pushSheet_() {
  const p = PropertiesService.getScriptProperties();
  let ss = null;
  const id = p.getProperty("PUSH_SUBS");
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (x) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('מנויי התראות – אתר שק"ד דרכא');
    p.setProperty("PUSH_SUBS", ss.getId());
  }
  const sh = ss.getSheets()[0];
  if (sh.getRange(1, 8).getValue() !== "מערכת") {
    sh.getRange(1, 1, 1, 8).setValues([["token", "שכבות", "נושאים", "נרשם", "עודכן", "מתי", "שעה", "מערכת"]]);
    sh.setFrozenRows(1);
  }
  return sh;
}

// האתר שולח {action:"push-set", token, grades:[...], topics:[...], when:{נושא:[ימים לפני]}, hour, tt}.
// tt = בחירת המערכת, למי שרוצה התראות על שינויים (ראו ttSub_). בלי נושאים ובלי tt = ביטול ההרשמה.
function pushSub_(req) {
  const token = String(req.token || "").trim();
  if (!/^[A-Za-z0-9_:.\-]{20,500}$/.test(token)) return { ok: false, error: "כתובת התראות לא תקינה" };
  const grades = (req.grades || []).map(String).filter((g, i, a) => PUSH_GRADES.indexOf(g) >= 0 && a.indexOf(g) === i);
  const topics = (req.topics || []).map(String).filter((t, i, a) => TOPICS[t] && a.indexOf(t) === i);
  const when = {};
  topics.forEach(t => {
    const got = ((req.when || {})[t] || []).map(Number).filter((d, i, a) => WHEN_DAYS.indexOf(d) >= 0 && a.indexOf(d) === i);
    when[t] = got.length ? got.sort((a, b) => b - a) : TOPICS[t].days;
  });
  let hour = Number(req.hour);
  if (!(hour >= HOUR_MIN && hour <= HOUR_MAX && hour === Math.floor(hour))) hour = REMIND_HOUR;
  const sh = pushSheet_(), rows = sh.getDataRange().getValues(), now = new Date();
  let row = 0;
  for (let i = rows.length - 1; i >= 1; i--) if (rows[i][0] === token) { row = i + 1; break; }
  const tt = ttSub_(req.tt), events = grades.length && topics.length;
  if (!events && !tt) { if (row) sh.deleteRow(row); return { ok: true, tt: true }; }
  const vals = [events ? grades.join(",") : "", events ? topics.join(",") : "", row && rows[row - 1][3] || now, now, JSON.stringify(when), hour, tt ? JSON.stringify(tt) : ""];
  if (row) sh.getRange(row, 2, 1, 7).setValues([vals]);
  else sh.appendRow([token].concat(vals));
  return { ok: true, tt: true };
}

// לאיזה נושא שייך אירוע (אותו מיון כמו באתר)
function topicOf_(ev) {
  if (ev.grades.length === 1 && ev.grades[0] === "staff") return "staff";
  if (ev.type === "holiday") return "holidays";
  if (/בגר/.test(ev.title) && !/מתכונ/.test(ev.title)) return "bagrut";
  if (ev.type === "exam") return "exams";
  if (ev.type === "trip") return "trips";
  return "social";
}

function whenText_(left) {
  return left === 0 ? "היום" : left === 1 ? "מחר" : left === 2 ? "מחרתיים" : left === 7 ? "בעוד שבוע" :
    left === 14 ? "בעוד שבועיים" : left === 30 ? "בעוד חודש" : "בעוד " + left + " ימים";
}

/** רץ אוטומטית כל שעה. שולח לכל טלפון שבחר את השעה הזו התראות על האירועים בנושאים, בשכבות ובזמנים שבחר. */
function hourlyReminders() {
  const props = PropertiesService.getScriptProperties();
  const now = new Date(), todayS = day_(now), hour = Number(Utilities.formatDate(now, TZ, "H"));
  if (hour < HOUR_MIN || hour > HOUR_MAX) return;
  const runKey = "ran:" + todayS + ":" + hour;
  if (props.getProperty(runKey)) return;              // השעה הזו כבר טופלה היום
  props.setProperty(runKey, todayS);
  const sh = pushSheet_();
  const subs = sh.getDataRange().getValues().slice(1).filter(r => r[0]).map(r => {
    let when = {};
    try { when = JSON.parse(r[5] || "{}"); } catch (x) {}
    return { token: r[0], grades: String(r[1]).split(","), topics: String(r[2]).split(","), when: when, hour: Number(r[6]) || REMIND_HOUR };
  }).filter(s => s.hour === hour);
  if (!subs.length) return;
  const events = JSON.parse(readCache_() || build_()).events;
  const gone = {};
  let sent = 0;
  subs.forEach(s => {
    events.forEach(ev => {
      const topic = topicOf_(ev);
      if (s.topics.indexOf(topic) < 0) return;
      if (topic === "staff" ? s.grades.indexOf("staff") < 0
        : !(ev.grades.indexOf("all") >= 0 || ev.grades.some(g => s.grades.indexOf(g) >= 0))) return;
      const left = daysBetween_(todayS, ev.date);
      if ((s.when[topic] || TOPICS[topic].days).indexOf(left) < 0) return;
      const T = TOPICS[topic];
      const body = whenText_(left) + " – " + hebDay_(ev.date) + (T.tail && left >= 7 ? ". " + T.tail : "");
      if (gone[s.token]) return;
      const res = sendPush_(s.token, T.icon + " " + ev.title, body, SITE_URL, ev.id + "-" + left);
      if (res === "ok") sent++;
      else if (res === "gone") gone[s.token] = true;
    });
  });
  // טלפונים שהסירו את האפליקציה או חסמו התראות – מוחקים מהגיליון
  const rows = sh.getDataRange().getValues();
  for (let i = rows.length - 1; i >= 1; i--) if (gone[rows[i][0]]) sh.deleteRow(i + 1);
  // ניקוי סימונים ישנים
  const old = day_(new Date(Date.now() - 3 * 86400000));
  Object.keys(props.getProperties()).forEach(k => {
    if ((k.indexOf("ran:") === 0 || k.indexOf("sent:") === 0) && props.getProperty(k) < old) props.deleteProperty(k);
  });
  Logger.log(hour + ":00 – נשלחו " + sent + " התראות ל-" + subs.length + " טלפונים");
}

/** בדיקה: שולח התראה לטלפון האחרון שנרשם להתראות. */
function testPush() {
  const rows = pushSheet_().getDataRange().getValues();
  if (rows.length < 2) { Logger.log("אין עדיין אף טלפון רשום. קודם מפעילים התראות באתר."); return; }
  // הטלפון שעדכן את הבחירה אחרון (עמודת "עודכן"), ולא השורה האחרונה: הרשמה חוזרת נשארת בשורה הישנה שלה
  const last = rows.slice(1).reduce((a, r) => new Date(r[4]) > new Date(a[4]) ? r : a);
  Logger.log("נשלח לטלפון שעודכן ב-" + Utilities.formatDate(new Date(last[4]), TZ, "dd.MM HH:mm") + " (" + last[1] + " · " + last[2] + " · שעה " + last[6] + (last[7] ? " · עם מערכת" : "") + "): " +
    (last[7] ? sendPush_(last[0], "שינויים במערכת (ניסיון)", "כך תיראה התראה על שינוי במערכת. לחיצה פותחת את המערכת שלך.", SITE_URL + "#tt", "test")
      : sendPush_(last[0], "בדיקה ✓", 'ההתראות של אתר שק"ד דרכא עובדות.', SITE_URL, "test")));
}

// שליחה דרך Firebase Cloud Messaging, בשם חשבון בית הספר (הבעלים של פרויקט ה-Firebase).
// מחזיר "ok", "gone" (הטלפון כבר לא רשום) או "error".
function sendPush_(token, title, body, url, tag) {
  const q = pushReq_(token, title, body, url, tag);
  return pushResult_(UrlFetchApp.fetch(q.url, q));
}
function pushReq_(token, title, body, url, tag) {
  return {
    url: "https://fcm.googleapis.com/v1/projects/" + FCM_PROJECT + "/messages:send",
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken(), "x-goog-user-project": FCM_PROJECT },
    payload: JSON.stringify({ message: { token: token,
      data: { title: title, body: body, url: url || SITE_URL, tag: String(tag || "") },
      webpush: { headers: { Urgency: "high", TTL: "172800" } } } }),
    muteHttpExceptions: true
  };
}
function pushResult_(r) {
  const code = r.getResponseCode(), text = r.getContentText();
  if (code === 200) return "ok";
  if (code === 404 || /UNREGISTERED/.test(text)) return "gone";
  Logger.log("Firebase " + code + ": " + text);
  return "error";
}

/* ---------- התראות על שינויי מערכת ---------- */

const SHAHAF = "https://shakeds.shahaf.site/";
// סוף כל שיעור, כדי לא לשלוח על שיעור שכבר נגמר (10 = "מוקדם")
const LESSON_END = { 10: "08:25", 0: "09:10", 1: "10:00", 2: "10:45", 3: "11:40", 4: "12:20", 5: "13:20", 6: "14:15", 7: "14:55", 8: "15:40", 9: "16:25" };

// הבחירה שהאתר שולח: {m:"שם מורה"}, {m:"שם מורה", c:כיתה, w:1} (מחנכים שהם גם מורים מקצועיים), {k:[בחירה, בחירה]} (הורים לכמה ילדים), או {c:כיתה, w:1} (כל הכיתה) או {c:כיתה, t:{"שם מורה":["13","14"]}} (יום+שיעור)
function ttSub_(q) {
  if (!q || typeof q !== "object") return null;
  if (Array.isArray(q.k)) {                     // הורים לכמה ילדים: בחירה לכל כיתה, בלי שמות
    const k = q.k.slice(0, 8).filter(x => x && !x.k && !x.m).map(ttSub_).filter(Boolean);
    return !k.length ? null : k.length === 1 ? k[0] : { k: k };
  }
  const c = Number(q.c), okC = c > 0 && c < 1000 && c === Math.floor(c);
  if (q.m) { const m = clean_(q.m, 60); return !m ? null : okC ? { m: m, c: c, w: 1 } : { m: m }; }
  if (!okC) return null;
  if (q.w) return { c: c, w: 1 };
  const t = {};
  Object.keys(q.t || {}).slice(0, 60).forEach(k => {
    const slots = (Array.isArray(q.t[k]) ? q.t[k] : []).map(String).filter(x => /^[0-5]\d{1,2}$/.test(x)).slice(0, 60);
    if (slots.length) t[clean_(k, 60)] = slots;
  });
  return { c: c, t: t };
}

/** רץ אוטומטית כל 10 דקות. קורא עמוד אחד, וממשיך רק אם שחף יוצא מחדש מאז הבדיקה הקודמת. */
function timetableAlerts(noSend) {
  const quiet = noSend === true;               // ההפעלה האוטומטית מעבירה אובייקט, לא true
  const now = new Date(), hour = Number(Utilities.formatDate(now, TZ, "H"));
  if (!quiet && (hour < HOUR_MIN || hour >= HOUR_MAX)) return "לילה";
  const lock = LockService.getUserLock();      // לא הנעילה של ההזמנות, כדי לא לעכב אותן
  if (!lock.tryLock(1000)) return "כבר רץ";
  try {
    const props = PropertiesService.getScriptProperties(), todayS = day_(now);
    const first = UrlFetchApp.fetch(SHAHAF + "?cls=1&tab=changes").getContentText();
    const stamp = (unesc_(first).match(/מעודכן ל:\s*([\d.]+),\s*שעה:\s*([\d:]+)/) || []).slice(1).join(" ");
    if (!stamp) throw new Error("עמוד השינויים של שחף השתנה");
    const key = stamp + "|" + todayS;
    if (!quiet && props.getProperty("TT_STAMP") === key) return ttFullTry_(key) || "אין ייצוא חדש";
    const classes = ttClasses_(first);
    if (classes.length < 10) throw new Error("רשימת הכיתות לא נמצאה בשחף");

    const old = ttState_(), cur = {}, fresh = [];
    let failed = 0;
    for (let i = 0; i < classes.length; i += 10) {
      const part = classes.slice(i, i + 10);
      UrlFetchApp.fetchAll(part.map(c => ({ url: SHAHAF + "?cls=" + c.id + "&tab=changes", muteHttpExceptions: true }))).forEach((r, j) => {
        const c = part[j], text = r.getResponseCode() === 200 ? r.getContentText() : "";
        if (unesc_(text).indexOf("מעודכן ל:") < 0) { failed++; if (old[c.id]) cur[c.id] = old[c.id]; return; }
        cur[c.id] = ttLines_(text);
        if (!old[c.id]) return;                // פעם ראשונה: רק זוכרים, לא שולחים
        cur[c.id].forEach(l => { if (old[c.id].indexOf(l) < 0) { const x = ttParse_(l); if (x) { x.id = c.id; x.cls = c.name; fresh.push(x); } } });
      });
    }
    // שומרים לפני השליחה: אם משהו נתקע באמצע, עדיף התראה חסרה מאשר אותה התראה שוב ושוב
    ttSave_(cur);
    if (!failed) props.setProperty("TT_STAMP", key);
    const time = Utilities.formatDate(now, TZ, "HH:mm");
    const list = fresh.filter(x => x.d > todayS || (x.d === todayS && (LESSON_END[x.h] || "23:59") > time));
    const sent = quiet || !list.length ? 0 : ttSend_(list, todayS);
    const out = classes.length + " כיתות, " + list.length + " שינויים חדשים, " + sent + " התראות" + (failed ? ", " + failed + " כיתות לא נקראו" : "");
    Logger.log(out);
    Logger.log("המערכת לאתר: " + (ttFullTry_(key) || "כבר מעודכנת"));       // אחרי ההתראות
    return out;
  } finally { lock.releaseLock(); }
}

function unesc_(s) {
  return String(s).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function ttClasses_(page) {
  const out = [], re = /<option[^>]*value="(\d+)"[^>]*>([^<]*)/g;
  let m;
  while ((m = re.exec(page))) { const n = unesc_(m[2]).trim().match(/^([א-ת]+-\d+)/); if (n) out.push({ id: Number(m[1]), name: n[1] }); }
  return out;
}
function ttLines_(page) {
  const out = [], re = /<li class="ChangesInfo">([\s\S]*?)<\/li>/g;
  let m;
  while ((m = re.exec(page))) out.push(unesc_(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim());
  return out;
}

// "29.12.2026, שיעור 3, בן ברוך חמי, מילוי מקום יצחק דורין, חדר: כיתה יא7"
// "24.12.2026, שיעור 3, החלפת חדר לקבוצה רוזנפלד מיכל, מקצוע - כיתות - לחדר כיתה יב5"
// "24.12.2026, שיעור 3, חורי נעמה, עבודת כיתה"
function ttParse_(line) {
  const m = line.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4}), שיעור (\d+), (.*)$/);
  if (!m) return null;
  const x = { d: m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2), h: Number(m[4]) }, rest = m[5];
  const room = rest.match(/^החלפת חדר לקבוצה ([^,]+), .* - לחדר (.*)$/);
  if (room) { x.k = "room"; x.t = room[1].trim(); x.r = room[2].trim(); return x; }
  const i = rest.indexOf(",");
  x.t = (i < 0 ? rest : rest.slice(0, i)).trim();
  const tail = i < 0 ? "" : rest.slice(i + 1).trim(), fill = tail.match(/^מילוי מקום ([^,]+)(?:, חדר: (.*))?$/);
  if (fill) { x.k = "fill"; x.sub = fill[1].trim(); x.r = (fill[2] || "").trim(); }
  else { x.k = "other"; x.x = tail.replace("שעור", "שיעור") || "שינוי"; }
  return x;
}

// אילו שינויים שייכים למנוי, והטקסט של כל אחד. שיעורים רצופים עם אותו טקסט מתאחדים
function ttFor_(s, list) {
  if (s.k) {
    const all = [], seq = h => h === 10 ? -1 : h;
    s.k.forEach(q => {
      const cls = (list.find(x => x.id === q.c) || {}).cls;
      ttFor_(q, list).forEach(r => all.push(Object.assign(r, { text: cls + ": " + r.text })));
    });
    return all.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : seq(a.from) - seq(b.from));
  }
  const got = {};
  list.forEach(x => {
    let text;
    if (s.m && (x.sub === s.m || x.t === s.m)) {
      if (x.sub === s.m) text = "מילוי מקום שלך במקום " + x.t + (x.r ? ", " + x.r : "");
      else text = x.k === "fill" ? "בשיעור שלך מילוי מקום: " + x.sub : x.k === "room" ? "השיעור שלך עובר ל" + x.r : "בשיעור שלך: " + x.x;
    } else {
      if (!s.c || x.id !== s.c) return;
      if (!s.w) { const slot = new Date(x.d + "T12:00:00Z").getUTCDay() + "" + x.h; if ((((s.t || {})[x.t]) || []).indexOf(slot) < 0) return; }
      text = x.k === "fill" ? x.t + ", מילוי מקום: " + x.sub + (x.r ? ", " + x.r : "") : x.k === "room" ? x.t + ", שינוי חדר: " + x.r : x.t + ", " + x.x;
      if (s.m) text = x.cls + ": " + text;      // כיתת החינוך, לצד השיעורים של המורה
    }
    const k = x.d + "|" + text + "|" + x.h;
    if (!got[k]) got[k] = { d: x.d, h: x.h, text: text };
  });
  const out = [], seq = h => h === 10 ? -1 : h;
  Object.keys(got).map(k => got[k]).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.text < b.text ? -1 : a.text > b.text ? 1 : seq(a.h) - seq(b.h)).forEach(x => {
    const p = out[out.length - 1];
    if (p && p.d === x.d && p.text === x.text && seq(x.h) === seq(p.to) + 1) p.to = x.h;
    else out.push({ d: x.d, from: x.h, to: x.h, text: x.text });
  });
  return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : seq(a.from) - seq(b.from));
}
function ttMsg_(rows, todayS) {
  const day = d => { const n = daysBetween_(todayS, d); return n === 0 ? "היום" : n === 1 ? "מחר" : hebDay_(d); };
  const one = rows.every(r => r.d === rows[0].d), hr = h => h === 10 ? "מוקדם" : h;
  const lines = rows.slice(0, 4).map(r => (one ? "" : day(r.d) + ", ") + (r.from === r.to ? "שיעור " + hr(r.from) : "שיעורים " + hr(r.from) + "–" + hr(r.to)) + ": " + r.text);
  if (rows.length > 4) lines.push(rows.length === 5 ? "ועוד שינוי אחד באתר" : "ועוד " + (rows.length - 4) + " שינויים באתר");
  return { title: (rows.length === 1 ? "שינוי במערכת" : "שינויים במערכת") + (one ? ": " + day(rows[0].d) : ""), body: lines.join("\n") };
}
function ttSend_(list, todayS) {
  const sh = pushSheet_(), reqs = [], gone = {};
  sh.getDataRange().getValues().slice(1).forEach(r => {
    let s = null;
    try { s = JSON.parse(r[7] || "null"); } catch (x) {}
    if (!r[0] || !s) return;
    const rows = ttFor_(s, list);
    if (!rows.length) return;
    const m = ttMsg_(rows, todayS);
    reqs.push({ token: r[0], q: pushReq_(r[0], m.title, m.body, SITE_URL + "#tt", "tt-" + md5_(m.title + m.body).slice(0, 8)) });
  });
  let sent = 0;
  for (let i = 0; i < reqs.length; i += 50) {
    const part = reqs.slice(i, i + 50);
    UrlFetchApp.fetchAll(part.map(x => x.q)).forEach((r, j) => { const res = pushResult_(r); if (res === "ok") sent++; else if (res === "gone") gone[part[j].token] = true; });
  }
  if (Object.keys(gone).length) {
    const rows = sh.getDataRange().getValues();
    for (let i = rows.length - 1; i >= 1; i--) if (gone[rows[i][0]]) sh.deleteRow(i + 1);
  }
  return sent;
}
// רשימת השינויים האחרונה של כל כיתה, בלשונית נפרדת בגיליון המנויים
function ttSheet_() {
  const ss = pushSheet_().getParent();
  return ss.getSheetByName("שינויי מערכת") || ss.insertSheet("שינויי מערכת", ss.getSheets().length);
}
function ttState_() {
  const out = {};
  ttSheet_().getDataRange().getValues().forEach(r => { if (r[0] && r[1]) { try { out[r[0]] = JSON.parse(r[1]); } catch (x) {} } });
  return out;
}
function ttSave_(cur) {
  const sh = ttSheet_(), rows = Object.keys(cur).map(k => [Number(k), JSON.stringify(cur[k])]);
  sh.clearContents();
  if (rows.length) sh.getRange(1, 1, rows.length, 2).setValues(rows);
}

/** בדיקה שהחיבור ל-Firebase עובד, גם בלי אף טלפון רשום. תשובה טובה: "INVALID_ARGUMENT" (הכתובת המזויפת נדחתה). */
function testFirebase() {
  Logger.log(sendPush_("not-a-real-phone-token-just-a-connection-test", "בדיקה", "", SITE_URL, "test"));
}

function daysBetween_(a, b) {
  const p = s => { const x = s.split("-").map(Number); return Date.UTC(x[0], x[1] - 1, x[2]); };
  return Math.round((p(b) - p(a)) / 86400000);
}
function hebDay_(s) {
  const x = s.split("-").map(Number), d = new Date(Date.UTC(x[0], x[1] - 1, x[2]));
  return "יום " + "אבגדהוש"[d.getUTCDay()] + "׳, " + x[2] + "." + x[1];
}

/* ---------- helpers ---------- */

function getCal_(id) {
  let cal = CalendarApp.getCalendarById(id);
  if (!cal) { try { cal = CalendarApp.subscribeToCalendar(id, { hidden: true, selected: false }); } catch (e) { cal = null; } }
  return cal;
}
function fmt_(d, p) { return Utilities.formatDate(d, TZ, p); }
function day_(d) { return fmt_(d, "yyyy-MM-dd"); }
function nextDay_(s) {
  const p = s.split("-").map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + 1));
  return Utilities.formatDate(d, "UTC", "yyyy-MM-dd");
}
function md5_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
}

// the script cache holds at most 100KB per entry, so long lists are split into parts
function writeCache_(body) {
  const c = CacheService.getScriptCache(), size = 40000, parts = {};
  const n = Math.ceil(body.length / size);
  for (let i = 0; i < n; i++) parts[CACHE_KEY + ":" + i] = body.slice(i * size, (i + 1) * size);
  parts[CACHE_KEY] = String(n);
  c.putAll(parts, CACHE_SECONDS);
}
function readCache_() {
  const c = CacheService.getScriptCache(), n = Number(c.get(CACHE_KEY) || 0);
  if (!n) return null;
  const keys = []; for (let i = 0; i < n; i++) keys.push(CACHE_KEY + ":" + i);
  const got = c.getAll(keys);
  if (keys.some(k => got[k] == null)) return null;
  return keys.map(k => got[k]).join("");
}

/* ---------- המערכת לאתר ----------
   GitHub מריץ את scripts/sync_shahaf.py רק כמה פעמים ביום, ולכן הסקריפט בונה את אותם נתונים בעצמו מיד אחרי ייצוא חדש משחף,
   והאתר לוקח אותם מ-?what=timetable כשהם חדשים מהקובץ שלו. התוצאה זהה ל-data/timetable.json: שינוי כאן צריך גם שם.
   הנתונים (הפתוחים בשחף) נשמרים דחוסים בלשונית "מערכת לאתר", בחלקים, כי תא מוגבל ל-50,000 תווים. */
const TW_TAB = "מערכת לאתר", TW_CACHE = "tw:";

/** אם שחף לא עונה, האתר ממשיך עם מה שיש ומנסים שוב בעוד 10 דקות */
function ttFullTry_(key) {
  try { return ttFull_(key); }
  catch (err) { Logger.log("המערכת לאתר לא נבנתה: " + err); return "לא נבנתה, ננסה שוב"; }
}

function ttFull_(key) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("TW_KEY") === key) return "";
  const d = twBuild_(key.split("|")[0], key.split("|")[1]);
  const z = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(d), "application/json")).getBytes());
  const parts = []; for (let i = 0; i < z.length; i += 45000) parts.push([z.slice(i, i + 45000)]);
  const ss = pushSheet_().getParent(), sh = ss.getSheetByName(TW_TAB) || ss.insertSheet(TW_TAB, ss.getSheets().length);
  sh.clearContents();
  sh.getRange(1, 1, parts.length + 1, 1).setValues([[key]].concat(parts));
  SpreadsheetApp.flush();
  props.setProperty("TW_KEY", key);
  return d.classes.length + " כיתות נשמרו (" + Math.round(z.length / 1024) + "KB)";
}

/** have, day = מה שכבר יש לאתר. אם אין חדש מחזירים תשובה קצרה */
function ttServe_(q) {
  const key = PropertiesService.getScriptProperties().getProperty("TW_KEY");
  if (!key) return JSON.stringify({ ok: false });
  const [stamp, day] = key.split("|");
  if (q.have === stamp && String(q.day || "") >= day) return JSON.stringify({ ok: true, same: true });
  const c = CacheService.getScriptCache(), k = TW_CACHE + key;
  let z = c.get(k);
  if (!z) {
    const rows = pushSheet_().getParent().getSheetByName(TW_TAB).getDataRange().getValues().map(r => String(r[0]));
    if (rows[0] !== key) return JSON.stringify({ ok: false });      // נשמר ממש עכשיו
    z = rows.slice(1).join("");
    if (z.length < 95000) c.put(k, z, 21600);
  }
  return Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(z), "application/x-gzip")).getDataAsString("UTF-8");
}

function twBuild_(stamp, todayS) {
  const page = list => {                       // כמה עמודים יחד, עם ניסיון חוזר אחד
    let out = [];
    for (let i = 0; i < list.length; i += 10) {
      const reqs = list.slice(i, i + 10).map(u => ({ url: SHAHAF + "?" + u, muteHttpExceptions: true }));
      let got = UrlFetchApp.fetchAll(reqs);
      if (got.some(r => r.getResponseCode() !== 200)) { Utilities.sleep(3000); got = UrlFetchApp.fetchAll(reqs); }
      got.forEach((r, j) => { if (r.getResponseCode() !== 200) throw new Error("שחף לא ענה: " + list[i + j]); });
      out = out.concat(got.map(r => r.getContentText()));
    }
    return out;
  };
  const classes = twClasses_(page(["cls=1&tab=timetable"])[0]);
  if (classes.length < 10) throw new Error("רשימת הכיתות לא נמצאה בשחף");
  const out = { source: SHAHAF, shahafUpdated: stamp, classes: classes, hours: {}, regular: {}, weeks: {}, exams: {} }, hours = {};
  const tabs = ["tab=timetable", "tab=changestable", "tab=changestable&week=1", "tab=exams"], urls = [];
  classes.forEach(c => tabs.forEach(t => urls.push("cls=" + c.id + "&" + t)));
  const pages = page(urls);
  classes.forEach((c, i) => {
    const p = pages.slice(i * 4, i * 4 + 4), reg = twTable_(p[0]), ws = [twTable_(p[1]), twTable_(p[2])];
    if (!reg) throw new Error("אין מערכת ל-" + c.name);
    [reg].concat(ws).forEach(t => { if (t) Object.assign(hours, t.hours); });
    out.regular[c.id] = reg.cells;
    out.weeks[c.id] = ws.filter(Boolean).map(w => ({ days: twDates_(w.days, todayS), cells: w.cells }));
    out.exams[c.id] = twExams_(p[3]);
  });
  Object.keys(hours).map(Number).sort((a, b) => a - b).forEach(h => { out.hours[h] = hours[h]; });
  out.syncedAt = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return out;
}

const twAll_ = (re, s) => { const out = []; let m; re.lastIndex = 0; while ((m = re.exec(s))) out.push(m); return out; };
const twSp_ = s => s.replace(/\s+/g, " ").trim();
function twClean_(s) {
  return unesc_(String(s).replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "")).replace(/\u00a0/g, " ").split("\n").map(twSp_).join("\n").trim();
}
function twClasses_(page) {
  const sel = page.match(/<select[^>]*>([\s\S]*?)<\/select>/), out = [];
  twAll_(/<option[^>]*value="(\d+)"[^>]*>([^<]*)/g, sel ? sel[1] : page).forEach(o => {
    const m = twSp_(unesc_(o[2])).match(/^([א-ת]+)-(\d+)\s*(.*)/);
    if (m) out.push({ id: Number(o[1]), grade: m[1], num: Number(m[2]), name: m[1] + "-" + Number(m[2]), teacher: m[3].trim() });
  });
  return out;
}
function twLesson_(div) {                      // <b>מקצוע</b>&nbsp;&nbsp;(חדר)<br/>מורה
  const m = div.match(/^\s*<b>([\s\S]*?)<\/b>([\s\S]*?)<br\s*\/?>([\s\S]*)/);
  if (!m) return { s: twClean_(div) };
  let room = twClean_(m[2]);
  if (/^\([\s\S]*\)$/.test(room)) room = room.slice(1, -1).trim();
  const o = { s: twClean_(m[1]) }, t = twClean_(m[3]);
  if (room) o.r = room;
  if (t) o.t = t;
  return o;
}
function twChange_(kind, div) {
  const txt = twClean_(div), cut = (s, x) => { const i = s.indexOf(x); return i < 0 ? [s, ""] : [s.slice(0, i), s.slice(i + x.length)]; };
  if (kind === "Fill") { const p = cut(txt, "<-"); return { k: "fill", t: p[0].trim(), x: p[1].trim() }; }
  const h = cut(txt, "\n"), head = h[0], tail = h[1].trim();
  if (kind === "Free") {
    const i = head.lastIndexOf(", ");
    return { k: "free", s: (i < 0 ? "" : head.slice(0, i)).trim() || head, t: (i < 0 ? head : head.slice(i + 2)).trim(), x: tail };
  }
  const o = { k: kind === "Exam" ? "exam" : "event", x: head }, g = tail.match(/^לקבוצה של (.*)/);
  if (g) o.t = g[1].trim(); else if (tail) o.x += " · " + tail;
  return o;
}
function twTable_(page) {
  const t = page.match(/<table class="TTTable"[\s\S]*?<\/table>/);
  if (!t) return null;
  const rows = twAll_(/<tr>([\s\S]*?)<\/tr>/g, t[0]).map(m => m[1]), hours = {}, cells = [];
  const days = twAll_(/<td class="CTitle" data-day="(\d)">([\s\S]*?)<\/td>/g, rows[0]).map(m => {
    const dm = m[2].match(/(\d{1,2})\.(\d{1,2})/), hol = m[2].match(/class="Holiday">([\s\S]*?)<\/span>/);
    return { day: Number(m[1]), dm: dm ? [Number(dm[1]), Number(dm[2])] : null, h: hol ? twClean_(hol[1]) : "" };
  });
  rows.slice(1).forEach(r => {
    const h = r.match(/class="CName"><b>(\d+)<br\/>([\s\S]*?)<\/b>/);
    if (!h) return;
    const n = Number(h[1]), tm = h[2].match(/\d{1,2}:\d{2}/g) || [];
    if (tm.length >= 2) hours[n] = tm.slice(0, 2);
    twAll_(/<td class="TTCell" data-day="(\d)">([\s\S]*?)<\/td>/g, r).forEach(c => {
      const items = twAll_(/<div class="(TTLesson|TTChange Table(\w+)Change)">([\s\S]*?)<\/div>/g, c[2]).map(x => x[1] === "TTLesson" ? twLesson_(x[3]) : twChange_(x[2], x[3]));
      if (items.length) cells.push([Number(c[1]), n, items]);
    });
  });
  return { days: days, hours: hours, cells: cells };
}
function twDates_(days, todayS) {              // בשחף יש רק יום וחודש. השנה לפי היום
  const y0 = Number(todayS.slice(0, 4)), m0 = Number(todayS.slice(5, 7)), p = n => ("0" + n).slice(-2);
  return days.map(d => ({ day: d.day, h: d.h, d: d.dm ? (y0 + (d.dm[1] < m0 - 6 ? 1 : d.dm[1] > m0 + 6 ? -1 : 0)) + "-" + p(d.dm[1]) + "-" + p(d.dm[0]) : null }));
}
function twExams_(page) {
  const out = [], cn = x => (x.trim().match(/^[א-ת]+-\d+/) || [])[0];
  twAll_(/<li class="ChangesInfo">([\s\S]*?)<\/li>/g, page).forEach(li => {
    const m = li[1].match(/^\s*(\d{1,2})\.(\d{1,2})\.(\d{4}),\s*<b>([\s\S]*?)<\/b>([\s\S]*)/);
    if (!m) return;
    const rest = twClean_(m[5]), o = { d: m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2), x: twClean_(m[4]) };
    const hh = rest.match(/משיעור (\d+) עד שיעור (\d+)/), h1 = rest.match(/שיעור (\d+)/);
    if (hh) o.h = [Number(hh[1]), Number(hh[2])]; else if (h1) o.h = [Number(h1[1]), Number(h1[1])];
    const g = rest.match(/בקבוצה של (.*?)(?:, חדר:|$)/), rm = rest.match(/חדר: (.*)$/), cl = rest.match(/לכיתות: (.*?)(?: בקבוצה של|, חדר:|$)/);
    if (g) o.t = g[1].trim();
    if (rm) o.r = rm[1].trim();
    if (cl) o.c = cl[1].split(",").map(cn).filter(Boolean);
    out.push(o);
  });
  return out;
}
