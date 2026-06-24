# Meital MVP - תקציר ליועץ חיצוני

תאריך: 2026-06-21

## מה אנחנו בונים

Meital היא אפליקציה שמקבלת קבלת סופר בעברית, מזהה את שורות המוצרים והמחירים ששולמו, ומנסה למצוא עבור כל מוצר מחיר זול יותר במאגר מחירים מאושר. ב-MVP אנחנו לא מנסים לתמוך בכל קבלה וכל מוצר. המטרה היא דמו מוגבל אבל אמין: אם אין התאמה בטוחה או מחיר בר-השוואה, המערכת לא מציגה חיסכון.

החלטת מוצר מרכזית: הקבלה יכולה להגיע מסופר כלשהו, אבל מחירי ההשוואה ב-MVP נשארים מוגבלים למקורות המאושרים, כרגע שופרסל ורמי לוי. כלומר, אפשר להרחיב "ידע זהות מוצרים" ממקורות רשמיים רחבים, אבל לא להציג השוואת מחיר מחנויות שלא אושרו.

## איך אנחנו בונים את זה

הארכיטקטורה היא pipeline שמעדיף לפספס התאמות מאשר להציג חיסכון שגוי:

```text
receipt image
-> structured intake / OCR / VLM
-> validation to normalized receipt rows
-> canonical identity index
-> approved comparison-store prices
-> savings output only when safe
```

הפיבוט האחרון הוא מעבר מתיקוני parser ספציפיים לכל layout אל structured intake בעזרת VLM, כרגע diagnostic בלבד ומאחורי feature flag. ה-VLM לא נחשב מקור אמת; הוא רק משפר extraction. כל שורה עוברת validation לפני matching.

בצד ה-matching אנחנו בונים `canonical identity index`: שכבה שמחברת טקסט/קוד מהקבלה למוצר קנוני. לכל candidate יש סטטוס: `active_runtime`, `needs_review`, או `blocked_ambiguous`. רק התאמות בטוחות, עם מקור רשמי ומחיר בר-השוואה, יכולות להפוך לתוצאה ללקוח. Broad fuzzy matching נשאר כבוי כי false positive גרוע יותר מ-miss.

## מה כבר בנינו

- frontend/backend חיים ב-Railway, DB עם קטלוג ומחירים מאושרים, API scan, שמירת session, share flow, ו-diagnostics.
- Google Vision OCR קיים, כולל שמירת layout/bounding boxes.
- נבנו normalizer ו-diagnostics לשורות קבלה.
- בניסוי VLM על קבלת Shufersal Online התקבלו 27 שורות מוצר תקפות; זה שיפור משמעותי לעומת parser רגיל.
- נבנה diagnostic `canonical identity index`.
- על 27 שורות ה-VLM נמצאו candidates ל-27/27, אבל רק 2 היו `active_runtime`, עוד 3 `needs_review`, ו-22 נחסמו.
- evaluator עבר עם 0 false positives ו-0 active rows עם blockers.
- מתוכנן ניסוי `identity-only source expansion`: להוסיף יותר נתוני זהות רשמיים, במיוחד Shufersal Online / broader PriceFull, בלי להרחיב מחירי השוואה ובלי DB writes.
- הוגדר כלל עצירה ל-MVP: אחרי ניסוי source expansion צריך להוציא החלטת readiness, לא להמשיך בלולאה אינסופית.

## באילו בעיות נתקלנו

1. **Intake/OCR:** קבלות עברית, במיוחד Shufersal Online עם layout עמודות, קשות ל-parser רגיל. VLM עוזר בזיהוי שורות, אבל עדיין לא משולב בפרודקשן.
2. **Price evidence:** גם כשמזהים מוצר, צריך לדעת בבטחה מה המחיר ששולם ליחידה. עמודות מחיר/כמות/מבצע עלולות להיות מופרדות, ולכן חלק מהשורות נחסמות.
3. **Identity/alias:** הבעיה היא לא רק גודל DB. יש candidates, אבל הרבה מהם אמביוולנטיים: וריאנטים, אחוזי שומן, משקל/כמות, מותג, או שם דומה מדי.
4. **Source coverage:** כנראה חסר corpus רחב מספיק של זהויות מוצרים רשמיות, במיוחד Shufersal Online/private label. הניסוי הבא בודק אם הרחבת identity-only source משפרת התאמות בלי לסכן מחירי השוואה.
5. **Scope של MVP:** "לסיים MVP" היה יעד רחב מדי. עכשיו הוגדר checkpoint: או `ready_for_constrained_mvp_demo`, או blocker מסווג כמו intake, identity, source coverage, price evidence, או live/deploy proof.

## איפה יועץ יכול לעזור

לבקר את ארכיטקטורת ה-identity index, להציע שיטת alias/canonical matching בטוחה בעברית, לבדוק איך נכון לבנות identity-only corpus ממקורות רשמיים, ולעזור להגדיר thresholds שמגדילים recall בלי false savings.
