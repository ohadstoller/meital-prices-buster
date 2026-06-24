# תקציר קצר ליועץ: Backend / OCR / Matching

תאריך: 2026-06-22

## השורה התחתונה

Meital צריכה לקבל קבלות מהרבה סופרים ופורמטים, להפוך את ה-OCR לשורות מוצר בטוחות, להשוות אותן מול מחירים רשמיים מחנויות ההשוואה המאושרות, ולהציג חיסכון רק כשגם זהות המוצר וגם המחיר מגובים במקור אמין.

## התהליך

- מייבאים קבצי קטלוג ומחירים רשמיים ל-staging.
- מנרמלים את השורות הרשמיות ל-`source_products` ו-`store_prices`.
- יוצרים `canonical_products` ו-`product_aliases` פעילים רק אחרי הוכחת התאמה בטוחה.
- מריצים OCR על קבלה שהמשתמש העלה.
- הופכים את תוצאת ה-OCR לשורות מוצר מנורמלות.
- מריצים matching עם guardrails קשיחים.
- מחזירים מצבים נפרדים: נמצא זול יותר, נמצא אבל לא זול יותר, אין התאמה בטוחה.

## דאטה קנוני

- `source_products`: מוצר כפי שרשת מסוימת מפרסמת אותו רשמית.
- `store_prices`: מחיר רשמי של מוצר בחנות.
- `canonical_products`: זהות מוצר משותפת בין רשתות, רק אחרי הוכחה בטוחה.
- `product_aliases`: מיפויים מאושרים שמותר להשתמש בהם בזמן ריצה.
- `product_match_candidates`: מועמדים לבדיקה/evaluator, לא אמת בזמן ריצה.

Aliases לא פעילים יכולים לעזור לחיפוש או import evidence, אבל הם לא זהות מוצר שמותר להציג למשתמש.

## Parser / Receipt Intake

ה-pivot הופך את ה-parser לשכבת `receipt intake normalization` לפני matching. ה-matcher לא אמור להציל שורות שה-parser הפיל.

צורת שורה רצויה:

```ts
{ receiptRowId, rawName, receiptCode?, quantity?, unitPrice?, lineTotal?, discount?, extractionStrategy, confidence, warnings }
```

אחריות ה-parser:

- לשמור טקסט OCR וגם מידע של layout: tokens, blocks, coordinates, confidence, כיוון קריאה.
- לדחות כותרות, תשלומים, סיכומים, שירותים ומבצעים בתור מוצרים.
- לזהות שורות inline, שורות מפוצלות, עמודות, שורות בלי קוד, שורות משקל/כמות.
- לשייך הנחה/מבצע רק כשזה בטוח, ולא להפוך הנחה למוצר.
- לשמור בנפרד `unitPrice`, `quantity`, ו-`lineTotal`.
- להיכשל סגור כשמחיר, כמות, קיבוץ מוצר או הקשר חנות לא בטוחים.

דוגמת פלט:

```text
rawName="laundry detergent 2L"
receiptCode="7290000000000"
quantity=1
unitPrice=24.90
lineTotal=24.90
extractionStrategy="columnar"
warnings=["nearby-promo-not-applied"]
```

שער ה-parser לא דורש למצוא מוצרים זולים יותר. הוא דורש שהרבה שורות מוצר נראות בקבלה יגיעו כשורות מנורמלות, עם counters נפרדים ל-OCR tokens, שורות מוצר, שורות שנדחו, סוגי extraction, שורות שנמצאו, שורות זולות יותר, ו-unmatched אמיתי.

## Matching Guardrails

Matching מתחיל רק אחרי שיש שורה מנורמלת. אסור להשתמש ב-fuzzy/name matching כדי להסתיר כישלון של parser.

סדר התאמה:

1. התאמת barcode גלובלי מדויק, כולל UPC/EAN בטוחים.
2. התאמת קוד פנימי/קוד רשת רק עם הקשר חנות/רשת אמין.
3. התאמת alias פעיל רק אם הוא מאושר ומתאים לשורה.
4. runtime candidate רק מאחורי flags ו-evaluator evidence.
5. אחרת מחזירים no safe match.

חסימות קשיחות:

- אין fuzzy live רחב;
- אין runtime candidate כשקוד גלובלי אמין היה צריך להתאים בדיוק;
- אין private-code match בלי source/store context;
- אין התייחסות לשורת קומבו/אופציות כמוצר אחד;
- אין alias או candidate עמומים;
- אין כתיבה ל-DB, קידום alias או יצירת canonical מתוך runtime candidate;
- אין כרטיס "זול יותר" בלי מחיר רשמי, טרי ומגובה מקור.

runtime candidates יכולים להשתמש בטקסט עברי מנורמל, overlap של tokens, גודל אריזה, אחוזים, brand/manufacturer, התאמת barcode, thresholds ובדיקות ambiguity. הם כלי מועמדים מגובה evaluator, לא אמת מוצר.

כלל כרטיס חיסכון: זהות המוצר חייבת להיות בטוחה, המחיר הרשמי חייב להיות בר השוואה וזול יותר, ומתמטיקת כמות חייבת להסתדר.

```text
receipt: unit 12.40, quantity 3, line total 37.20
official: unit 9.90
savings: (12.40 - 9.90) * 3 = 7.50
```

אם מוצר נמצא אבל לא זול יותר, מדווחים "located but not cheaper" ולא מחביאים אותו בתוך unmatched.

## ה-Pivot

לפני: ה-MVP נטה לכיוון של קבלות נשלטות מהחנויות המאושרות, ואז שיפור matching/source coverage.

אחרי: החנויות המאושרות הן רק חנויות מקור להשוואת מחירים. קבלות יכולות להגיע מהרבה סופרים ופורמטים. לכן הבלוקר הראשון הוא receipt-intake כללי, לא fuzzy matching חכם יותר.

למה: קבלת Shufersal Online נקייה הראתה OCR קריא עם הרבה שמות/קודים של מוצרים, אבל ה-parser הישן קיבל רק שורת מוצר אחת, כי שמות/קודים היו בעמודה נפרדת ממחיר/כמות/הנחות. רוב השורות נפלו לפני matching.

מה עדיין נכון: import של קטלוגים רשמיים, הפרדה בין source/canonical/alias, exact-code-first matching, runtime candidates שנכשלים סגור, דיווח located-but-not-cheaper, מתמטיקת unit price וכמות, ואמת מחירים קשיחה.

מה השתנה: parser/intake הוא שער השחרור הראשון; geometry/layout של OCR חשובים; Shufersal Online הוא regression canary ולא פתרון ספציפי לרשת; קבלות נשלטות לא מספיקות ל-MVP readiness; tuning של fuzzy/scorer מחכה עד שיש intake recall סביר.

השער הבא: לשחזר הרבה שורות מוצר נראות מה-canary ומלפחות layout נוסף אחד, תוך הפרדה בין מוצרים, מבצעים, תשלומים, located, cheaper ו-unmatched.
