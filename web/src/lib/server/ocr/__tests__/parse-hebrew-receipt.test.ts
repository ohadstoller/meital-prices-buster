import { describe, expect, it } from "vitest";
import {
  extractSanitizedReceiptHeaderText,
  parseHebrewReceiptTextToLines,
  parseHebrewReceiptTotal,
} from "../parse-hebrew-receipt";
import {
  normalizeHebrewReceiptIntakeRows,
  normalizeHebrewReceiptIntakeText,
} from "../receipt-intake-normalizer";

describe("parseHebrewReceiptTextToLines", () => {
  it("extracts only conservative item-code and price rows", () => {
    const lines = parseHebrewReceiptTextToLines(`
      שופרסל שלי
      חלב תנובה 3% 1 ליטר 7290004131074 7.35
      לתשלום: 18.36
      קוטג טרה 5% 250 גרם 7290002868996 7,50
      גבינה לבנה בלי קוד 5.80
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        id: "ocr_line_1",
        itemCode: "7290004131074",
        lineTotal: 7.35,
        rawName: "חלב תנובה 3% 1 ליטר",
      }),
      expect.objectContaining({
        id: "ocr_line_2",
        itemCode: "7290002868996",
        lineTotal: 7.5,
        rawName: "קוטג טרה 5% 250 גרם",
      }),
    ]);
  });

  it("ignores payment, receipt metadata, and name-only rows", () => {
    const lines = parseHebrewReceiptTextToLines(`
      חשבונית / קבלה 02343002588226
      כרטיס אשראי 18.36
      מע"מ 3.25
      במבה אסם 80 גרם
    `);

    expect(lines).toEqual([]);
  });

  it("extracts name-only price rows only when explicitly enabled", () => {
    const text = `
      חלב תנובה 3% 1 ליטר 7290004131074 7.35
      גבינה לבנה 250 גרם 5.80
    `;

    expect(parseHebrewReceiptTextToLines(text)).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        lineTotal: 7.35,
        rawName: "חלב תנובה 3% 1 ליטר",
      }),
    ]);

    expect(
      parseHebrewReceiptTextToLines(text, {
        includeNameOnlyPriceLines: true,
      }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        lineTotal: 7.35,
        rawName: "חלב תנובה 3% 1 ליטר",
      }),
      expect.objectContaining({
        itemCode: null,
        lineTotal: 5.8,
        rawName: "גבינה לבנה 250 גרם",
        rawNameSource: "inline",
      }),
    ]);
  });

  it("extracts opt-in name-only quantity rows and strips short private-code tails", () => {
    const lines = parseHebrewReceiptTextToLines(
      `
        12.40 X 3 37.20 עוגיות שוקולד ציפ
        10.70 פסק זמן מילוי וופ 3048
      `,
      { includeNameOnlyPriceLines: true },
    );

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: null,
        lineTotal: 37.2,
        quantity: 3,
        unitPrice: 12.4,
        rawName: "עוגיות שוקולד ציפ",
        rawNameSource: "inline",
      }),
      expect.objectContaining({
        itemCode: null,
        lineTotal: 10.7,
        quantity: null,
        unitPrice: null,
        rawName: "פסק זמן מילוי וופ",
        rawNameSource: "inline",
      }),
    ]);
  });

  it("keeps non-product name-only rows out of the opt-in OCR feed", () => {
    const lines = parseHebrewReceiptTextToLines(
      `
        מחיר סכום כמות
        כרטיס אשראי 18.36
        ישרכארט 81.20
        שלום 81.20
        מע"מ 3.25
        מועדון לקוחות 12.00
        דמי משלוח - אחר א 29.90
        לקוח/ה יקר/ה, בקניה זו חסכת שח 117.46
        עיגול חשבון -0.04
        מועדון -2.40
        ימ 2.00
        0.410 ק"ג × לק"ג 11.90
        P 588.04
        קג גבינת עמק 28% חריץ במשקל 0.30
      `,
      { includeNameOnlyPriceLines: true },
    );

    expect(lines).toEqual([]);
  });

  it("does not use standalone quantity/unit fragments as adjacent product names", () => {
    const lines = parseHebrewReceiptTextToLines(`
      שקיות ידני
      29.90 7290000072753
      5998
      0.50
      5 X יחידה
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7290000072753",
        lineTotal: 29.9,
        rawName: "שקיות ידני",
        rawNameSource: "adjacent",
      }),
    ]);
    expect(lines.map((line) => line.rawName)).not.toContain("5 X יחידה");
  });

  it("keeps deposit rows out of the product matching feed", () => {
    const lines = parseHebrewReceiptTextToLines(`
      פקדון תירוש סגל 1 ליטר 3834365 0.30
      פיקדון בקבוק 2118195 1.20
      מיץ ענבים תירוש סגל 1 ליטר 7290000000000 12.90
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7290000000000",
        lineTotal: 12.9,
        rawName: "מיץ ענבים תירוש סגל 1 ליטר",
      }),
    ]);
  });

  it("uses adjacent Hebrew product text when OCR splits the name away from the code row", () => {
    const lines = parseHebrewReceiptTextToLines(`
      כבש רמי לוי
      15.90 7290117264492
      15.90 7290117264492
      כבש רמי לוי
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7290117264492",
        lineTotal: 15.9,
        rawName: "כבש רמי לוי",
        rawNameSource: "adjacent",
      }),
      expect.objectContaining({
        itemCode: "7290117264492",
        lineTotal: 15.9,
        rawName: "כבש רמי לוי",
        rawNameSource: "adjacent",
      }),
    ]);
  });

  it("does not infer receipt/customer-club text as an adjacent product name", () => {
    const lines = parseHebrewReceiptTextToLines(`
      מועדון לקוחות מצטרפים היום
      15.90 7290117264492
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7290117264492",
        lineTotal: 15.9,
        rawName: "OCR line 1",
        rawNameSource: "fallback",
      }),
    ]);
  });

  it("removes promotion and coupon noise from private-code product labels", () => {
    const lines = parseHebrewReceiptTextToLines(`
      מבצע: 13.6012 פתיתים אפויים אסם 400-500 3695518 1.00
      מבצע ש 13.6012 פתיתים אפויים אסם 400-500 4695518 1.00
      קופ. אישי הנחה קמח חיטה לבן +ם 3579979 3.00
      מוע2ב22 שוקולד חלב אצבעות קינדר 0 3709565 12.90
      קופ. אישי 2ב טורטיה זרעי ציה/ 3603257 9.90
      קופ אישיהנחה קמח תופח 1234567 4.50
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "3695518",
        lineTotal: 1,
        rawName: "פתיתים אפויים אסם 400-500",
      }),
      expect.objectContaining({
        itemCode: "4695518",
        lineTotal: 1,
        rawName: "פתיתים אפויים אסם 400-500",
      }),
      expect.objectContaining({
        itemCode: "3579979",
        lineTotal: 3,
        rawName: "קמח חיטה לבן +ם",
      }),
      expect.objectContaining({
        itemCode: "3709565",
        lineTotal: 12.9,
        rawName: "שוקולד חלב אצבעות קינדר 0",
      }),
      expect.objectContaining({
        itemCode: "3603257",
        lineTotal: 9.9,
        rawName: "טורטיה זרעי ציה",
      }),
      expect.objectContaining({
        itemCode: "1234567",
        lineTotal: 4.5,
        rawName: "קמח תופח",
      }),
    ]);
  });

  it("filters unsafe private-code option rows while cleaning single trailing slash OCR noise", () => {
    const lines = parseHebrewReceiptTextToLines(`
      עגבניות מרוסק/מחית/חומוס/שוע 3624441 1.00
      טורטיה חיטה/פשתן וציה/כוסמת/ 3623169 1.00
      טורטיה זרעי ציה/ 3603257 11.90
      רוטב חמוץ/מתוק 7290004131074 8.90
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "3603257",
        lineTotal: 11.9,
        rawName: "טורטיה זרעי ציה",
      }),
      expect.objectContaining({
        itemCode: "7290004131074",
        lineTotal: 8.9,
        rawName: "רוטב חמוץ/מתוק",
      }),
    ]);
  });

  it("preserves leading quantity words when the row is not marked as promotion noise", () => {
    const lines = parseHebrewReceiptTextToLines(`
      12 ביצים טריות 7290012345678 18.90
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7290012345678",
        lineTotal: 18.9,
        rawName: "12 ביצים טריות",
        rawNameSource: "inline",
      }),
    ]);
  });

  it("prefers a row total over unit-price multiplication fragments", () => {
    const lines = parseHebrewReceiptTextToLines(`
      12.40 X 3 37.20 עוגיות שוקולד ציפ 8410376037883
      20.90 X 2 41.80 גולבו ללא גלוטן 8410376061772
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "8410376037883",
        lineTotal: 37.2,
        quantity: 3,
        unitPrice: 12.4,
        rawName: "עוגיות שוקולד ציפ",
      }),
      expect.objectContaining({
        itemCode: "8410376061772",
        lineTotal: 41.8,
        quantity: 2,
        unitPrice: 20.9,
        rawName: "גולבו ללא גלוטן",
      }),
    ]);
  });

  it("attaches a following standalone unit-price multiplier row to the previous product line", () => {
    const lines = parseHebrewReceiptTextToLines(`
      37.20 עוגיות שוקולד ציפ 8410376037883
      12.40 X 3
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "8410376037883",
        lineTotal: 37.2,
        quantity: 3,
        unitPrice: 12.4,
        rawName: "עוגיות שוקולד ציפ",
      }),
    ]);
  });

  it("drops duplicate code rows that only repeat an attached unit-price fragment", () => {
    const lines = parseHebrewReceiptTextToLines(`
      120.00 ביסקוויט עם מילוי 8410376064353
      20.00 X 6
      20.00 ביסקוויט עם מילוי 8410376064353
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "8410376064353",
        lineTotal: 120,
        quantity: 6,
        unitPrice: 20,
        rawName: "ביסקוויט עם מילוי",
      }),
    ]);
  });

  it("drops duplicate unit-price fragments even when another item appears between the total row and duplicate", () => {
    const lines = parseHebrewReceiptTextToLines(`
      120.00 ביסקוויט עם מילוי 8410376064353
      20.00 X 6
      10.70 פסק זמן מילוי וופ 7290119373048
      5.35 X 2
      20.00 ביסקוויט עם מילוי 8410376064353
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "8410376064353",
        lineTotal: 120,
        quantity: 6,
        unitPrice: 20,
        rawName: "ביסקוויט עם מילוי",
      }),
      expect.objectContaining({
        itemCode: "7290119373048",
        lineTotal: 10.7,
        quantity: 2,
        unitPrice: 5.35,
        rawName: "פסק זמן מילוי וופ",
      }),
    ]);
  });

  it("drops a preceding split unit-price fragment when the weighted row repeats the same local code", () => {
    const lines = parseHebrewReceiptTextToLines(`
      תפו"א נייני פר ק"ג
      19064855
      9.90
      תפו"א נייני פר 19064855
      9.90 x 1.015 ק"ג 10.35
      x 0.012 ק"ג
      9.90
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "19064855",
        rawName: 'תפו"א נייני פר',
        lineTotal: 10.35,
        quantity: null,
        unitPrice: null,
        priceComparisonBasis: "blocked_multiplier",
      }),
    ]);
  });

  it("pairs conservative columnar OCR product-code rows with a same-size price column", () => {
    const lines = parseHebrewReceiptTextToLines(`
      שם פריט
      קוד פריט
      חיתולי פרידום 263830
      דגנים דליפקאו 3801580
      חלב 3% בנר
      42244
      55.00
      10.00
      9.00
      סנליות פיניש 501141753976 39.90
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "263830",
        lineTotal: 55,
        rawName: "חיתולי פרידום",
        rawNameSource: "columnar",
      }),
      expect.objectContaining({
        itemCode: "3801580",
        lineTotal: 10,
        rawName: "דגנים דליפקאו",
        rawNameSource: "columnar",
      }),
      expect.objectContaining({
        itemCode: "42244",
        lineTotal: 9,
        rawName: "חלב 3% בנר",
        rawNameSource: "columnar",
      }),
      expect.objectContaining({
        itemCode: "501141753976",
        lineTotal: 39.9,
        rawName: "סנליות פיניש",
        rawNameSource: "inline",
      }),
    ]);
  });

  it("normalizes detached product and price column OCR blocks before matching", () => {
    const text = `
      שופרסל
      תעודת משלוח 19500617706 שופרסל Online
      קוד פריט
      תאור
      243566
      שמן קנולה מועשר 750 מ"ל
      מבצע: 3290458 10 שמן קנולה מועשר 750 מ"ל
      3643684
      אפונה 500 גרם
      יח
      7290018043295 חטיף חלבון וניל קראנץ60ג
      יח 7290110560300 פריכיות פלפל שחור30 גרם
      מבצע: 3290779 5ב20 פריכיות משולשות 30 גרם
      יח 7290110560317 פריכיות משולש מלח ים30גר
      7290110560324 פריכיות משולשות+אפונה30ג
      יח 7290112332585 פריכיות תפו"א,אורז30 גרם
      7290112332585 פריכיות תפו"א. אורז30 גרם
      יח 7290112353412 פריכתפו"א אפונה סלק30ג
      יח 393 7290113192 קוקטייל זיתים 560 גרם
      יח 7290113192577 כרוב כבוש בית השיטה 560
      יח 7290113193017 חרוזית קוקטייל זיתים275ג
      יח 7290113193031 זית שחור חרוזית קלמטה560
      יח גב לבנה רכה 5% שומן 250ג
      48185
      4125776
      4127329
      2868996
      4131074
      4131814
      גב,עמק פרוס 28%קופסא400ג
      קוטג' 5% 250 גרם בעלז
      קוטג' 5% רכיבים טבעי250ג
      חלב בקרטון 3% שומן 1 ל'
      צפתית מעודנת5%פיראוס200ג
      7290014759985 גבינת פרמזן / גבע 200 גר
      7296073224709 ביצים L שופרסל 12 יחידות
      7290015710084 ביצים L ארוזות 12 יחידות
      יח 7290011765620 נוזל כלים אקולוגי 700מ"ל
      מבצע: 3281765 קופ אישי 2.00הנחה נוזל כלים אקולר 1.00
      7290108351729 נוזל לניקוי אסלות 750מ"ל
      המשך בעמוד הבא
      25.80
      11.90
      2
      2
      3.80-
      3.80-
      1.00
      19.80
      9.90
      2
      2
      5.90
      5.90
      1
      1
      27.80
      13.90
      2
      2
      5.00
      5.00
      1
      1
      1.00-
      1.00-
      1.00
      5.00
      5.00
      1
      11.90
      11.90
      1
      1
      1.90-
      1.90-
      8.19
      8.19
      1
      13.90
      13.90
      1
      13.90
      13.90
      1
    `;
    const intake = normalizeHebrewReceiptIntakeText(text, {
      layout: {
        pages: [{}],
        blocks: [{}, {}],
        tokens: [{}, {}, {}],
      },
    });
    const lines = parseHebrewReceiptTextToLines(text, {
      ocrLayout: {
        pages: [{}],
        blocks: [{}, {}],
        tokens: [{}, {}, {}],
      },
    });

    expect(intake.candidates.length).toBeGreaterThanOrEqual(18);
    expect(intake.layoutCounters).toEqual({
      pages: 1,
      blocks: 2,
      tokens: 3,
    });
    expect(intake.strategyCounts).toEqual({
      columnar_code_name_block: intake.candidates.length,
    });
    expect(
      intake.candidates.every(
        (candidate) =>
          candidate.extractionStrategy === "columnar_code_name_block" &&
          candidate.warnings.includes("columnar_price_pairing_unverified"),
      ),
    ).toBe(true);
    expect(
      intake.rejectedRows.some((row) => row.reason === "promo_or_discount"),
    ).toBe(true);

    expect(lines.length).toBeGreaterThanOrEqual(18);
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "243566",
          rawName: "שמן קנולה מועשר 750 מ\"ל",
          rawNameSource: "columnar",
        }),
        expect.objectContaining({
          itemCode: "7290018043295",
          rawName: "חטיף חלבון וניל קראנץ60ג",
          rawNameSource: "columnar",
        }),
        expect.objectContaining({
          itemCode: "7290110560300",
          rawName: "פריכיות פלפל שחור30 גרם",
          rawNameSource: "columnar",
        }),
        expect.objectContaining({
          itemCode: "4131074",
          rawName: "חלב בקרטון 3% שומן 1 ל'",
          rawNameSource: "columnar",
        }),
      ]),
    );
    expect(lines.map((line) => line.rawName)).not.toContain(
      "קופ אישי הנחה נוזל כלים אקולר",
    );
    expect(
      lines.every(
        (line) =>
          (line as { priceComparisonBasis?: string }).priceComparisonBasis ===
          "blocked_columnar_price",
      ),
    ).toBe(true);
  });

  it("reconstructs product candidates from geometry rows when OCR text columns are separated", () => {
    const rows = [
      "מחיר כמות הנחה",
      "15.90 1",
      "21.60 1",
      "29.90 1",
      "שם פריט קוד",
      "7290000189192 סופר מטלית מטליות",
      "884912129512 דגני בוקר קוקו פבלס 311 גרם",
      "8410376037883 עוגיות שוקולד ציפס",
      "לתשלום",
      "327.00",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("15.90", 0.08, 0.2, 0.14, 0.22),
        layoutToken("1", 0.2, 0.2, 0.22, 0.22),
        layoutToken("7290000189192", 0.64, 0.2, 0.86, 0.22),
        layoutToken("סופר", 0.5, 0.2, 0.58, 0.22),
        layoutToken("מטלית", 0.4, 0.2, 0.48, 0.22),
        layoutToken("מטליות", 0.3, 0.2, 0.38, 0.22),
        layoutToken("21.60", 0.08, 0.25, 0.14, 0.27),
        layoutToken("1", 0.2, 0.25, 0.22, 0.27),
        layoutToken("884912129512", 0.64, 0.25, 0.86, 0.27),
        layoutToken("דגני", 0.54, 0.25, 0.62, 0.27),
        layoutToken("בוקר", 0.45, 0.25, 0.53, 0.27),
        layoutToken("קוקו", 0.36, 0.25, 0.44, 0.27),
        layoutToken("פבלס", 0.27, 0.25, 0.35, 0.27),
        layoutToken("311", 0.22, 0.25, 0.26, 0.27),
        layoutToken("גרם", 0.16, 0.25, 0.21, 0.27),
        layoutToken("29.90", 0.08, 0.3, 0.14, 0.32),
        layoutToken("1", 0.2, 0.3, 0.22, 0.32),
        layoutToken("8410376037883", 0.64, 0.3, 0.86, 0.32),
        layoutToken("עוגיות", 0.52, 0.3, 0.61, 0.32),
        layoutToken("שוקולד", 0.42, 0.3, 0.51, 0.32),
        layoutToken("ציפס", 0.34, 0.3, 0.41, 0.32),
      ],
    };

    const intake = normalizeHebrewReceiptIntakeRows(rows, { layout });
    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(intake.strategyCounts).toMatchObject({
      layout_columnar_code_name_row: 3,
    });
    expect(intake.candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          receiptCode: "7290000189192",
          rawName: "סופר מטלית מטליות",
          extractionStrategy: "layout_columnar_code_name_row",
          lineTotal: 15.9,
          warnings: [],
        }),
        expect.objectContaining({
          receiptCode: "884912129512",
          rawName: "דגני בוקר קוקו פבלס 311 גרם",
          extractionStrategy: "layout_columnar_code_name_row",
          lineTotal: 21.6,
          warnings: [],
        }),
      ]),
    );
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "884912129512",
          rawName: "דגני בוקר קוקו פבלס 311 גרם",
          rawNameSource: "columnar",
          lineTotal: 21.6,
        }),
        expect.objectContaining({
          itemCode: "8410376037883",
          rawName: "עוגיות שוקולד ציפס",
          rawNameSource: "columnar",
          lineTotal: 29.9,
        }),
      ]),
    );
    expect(
      lines.find((line) => line.itemCode === "884912129512"),
    ).not.toHaveProperty("priceComparisonBasis", "blocked_columnar_price");
  });

  it("reconstructs Weezmo packaged rows whose barcode is stacked below the priced product row", () => {
    const rows = [
      "receipts.weezmo.com",
      "124.50",
      "5",
      "29.90",
      "1",
      "57.90",
      "1",
      "12.90",
      "פילה פורל ורוד יחידה",
      "501208",
      "נייר טואלט דו שכבתי",
      "7290103705633",
      "לה קט גריל 2.85 ק\"ג",
      "7290000805917",
      "שוופס סודה רביעייה 1",
      "7290019056164",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("124.50", 0.08, 0.2, 0.16, 0.22),
        layoutToken("5", 0.35, 0.2, 0.37, 0.22),
        layoutToken("פילה", 0.84, 0.2, 0.91, 0.22),
        layoutToken("פורל", 0.76, 0.2, 0.83, 0.22),
        layoutToken("ורוד", 0.68, 0.2, 0.75, 0.22),
        layoutToken("יחידה", 0.58, 0.2, 0.67, 0.22),
        layoutToken("501208", 0.82, 0.225, 0.91, 0.235),
        layoutToken("29.90", 0.08, 0.27, 0.15, 0.29),
        layoutToken("1", 0.35, 0.27, 0.37, 0.29),
        layoutToken("נייר", 0.85, 0.27, 0.91, 0.29),
        layoutToken("טואלט", 0.76, 0.27, 0.84, 0.29),
        layoutToken("דו", 0.71, 0.27, 0.75, 0.29),
        layoutToken("שכבתי", 0.61, 0.27, 0.7, 0.29),
        layoutToken("7290103705633", 0.73, 0.295, 0.91, 0.305),
        layoutToken("57.90", 0.08, 0.34, 0.15, 0.36),
        layoutToken("1", 0.35, 0.34, 0.37, 0.36),
        layoutToken("לה", 0.87, 0.34, 0.91, 0.36),
        layoutToken("קט", 0.82, 0.34, 0.86, 0.36),
        layoutToken("גריל", 0.74, 0.34, 0.81, 0.36),
        layoutToken("2.85", 0.65, 0.34, 0.72, 0.36),
        layoutToken("ק\"ג", 0.58, 0.34, 0.64, 0.36),
        layoutToken("7290000805917", 0.73, 0.365, 0.91, 0.375),
        layoutToken("12.90", 0.08, 0.41, 0.15, 0.43),
        layoutToken("שוופס", 0.82, 0.41, 0.91, 0.43),
        layoutToken("סודה", 0.75, 0.41, 0.81, 0.43),
        layoutToken("רביעייה", 0.63, 0.41, 0.74, 0.43),
        layoutToken("1", 0.6, 0.41, 0.62, 0.43),
        layoutToken("7290019056164", 0.73, 0.435, 0.91, 0.445),
      ],
    };

    const intake = normalizeHebrewReceiptIntakeRows(rows, { layout });
    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(intake.strategyCounts).toMatchObject({
      layout_stacked_code_product_row: 4,
    });
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "501208",
          rawName: "פילה פורל ורוד יחידה",
          lineTotal: 0,
          priceComparisonBasis: "blocked_columnar_price",
        }),
        expect.objectContaining({
          itemCode: "7290103705633",
          rawName: "נייר טואלט דו שכבתי",
          lineTotal: 29.9,
        }),
        expect.objectContaining({
          itemCode: "7290000805917",
          rawName: "לה קט גריל 2.85 ק\"ג",
          lineTotal: 57.9,
        }),
        expect.objectContaining({
          itemCode: "7290019056164",
          rawName: "שוופס סודה רביעייה 1",
          lineTotal: 0,
          priceComparisonBasis: "blocked_columnar_price",
        }),
      ]),
    );
    expect(lines).toHaveLength(4);
  });

  it("blocks stacked aggregate totals unless the quantity column explicitly says one", () => {
    const rows = [
      "receipts.weezmo.com",
      "20.00",
      "2.00",
      "חלב תנובה",
      "7290004131074",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("20.00", 0.08, 0.2, 0.15, 0.22),
        layoutToken("2.00", 0.35, 0.2, 0.4, 0.22),
        layoutToken("חלב", 0.84, 0.2, 0.91, 0.22),
        layoutToken("תנובה", 0.74, 0.2, 0.83, 0.22),
        layoutToken("7290004131074", 0.73, 0.225, 0.91, 0.235),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        rawName: "חלב תנובה",
        lineTotal: 0,
        priceComparisonBasis: "blocked_columnar_price",
      }),
    ]);
  });

  it("does not infer a code-above stacked direction without trusted template evidence", () => {
    const rows = [
      "7290004131074",
      "חלב תנובה",
      "7290002868996",
      "קוטג טרה",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("7290004131074", 0.73, 0.19, 0.91, 0.21),
        layoutToken("10.00", 0.08, 0.22, 0.15, 0.24),
        layoutToken("1", 0.35, 0.22, 0.37, 0.24),
        layoutToken("חלב", 0.84, 0.22, 0.91, 0.24),
        layoutToken("תנובה", 0.74, 0.22, 0.83, 0.24),
        layoutToken("7290002868996", 0.73, 0.255, 0.91, 0.265),
        layoutToken("20.00", 0.08, 0.27, 0.15, 0.29),
        layoutToken("1", 0.35, 0.27, 0.37, 0.29),
        layoutToken("קוטג", 0.84, 0.27, 0.91, 0.29),
        layoutToken("טרה", 0.76, 0.27, 0.83, 0.29),
      ],
    };

    const intake = normalizeHebrewReceiptIntakeRows(rows, { layout });

    expect(intake.strategyCounts).not.toHaveProperty(
      "layout_stacked_code_product_row",
    );
    expect(intake.candidates).toEqual([]);
    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([]);
  });

  it("preserves safe product-before-code split parsing when untrusted layout metadata is present", () => {
    const rows = ["מוצר רגיל", "7290004131074", "10.00"];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("מוצר", 0.84, 0.2, 0.91, 0.22),
        layoutToken("רגיל", 0.77, 0.2, 0.83, 0.22),
        layoutToken("7290004131074", 0.73, 0.225, 0.91, 0.235),
        layoutToken("10.00", 0.08, 0.25, 0.15, 0.27),
      ],
    };
    const textOnlyLines = parseHebrewReceiptTextToLines(rows.join("\n"));

    expect(textOnlyLines).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        rawName: "מוצר רגיל",
        lineTotal: 10,
      }),
    ]);
    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual(textOnlyLines);
  });

  it("uses the trusted Weezmo direction when the next product is closer to the previous barcode", () => {
    const rows = [
      "receipts.weezmo.com",
      "מוצר ראשון",
      "7290004131074",
      "מוצר שני",
      "7290002868996",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("10.00", 0.08, 0.19, 0.15, 0.21),
        layoutToken("1", 0.35, 0.19, 0.37, 0.21),
        layoutToken("מוצר", 0.84, 0.19, 0.91, 0.21),
        layoutToken("ראשון", 0.75, 0.19, 0.83, 0.21),
        layoutToken("7290004131074", 0.73, 0.225, 0.91, 0.235),
        layoutToken("20.00", 0.08, 0.24, 0.15, 0.26),
        layoutToken("1", 0.35, 0.24, 0.37, 0.26),
        layoutToken("מוצר", 0.84, 0.24, 0.91, 0.26),
        layoutToken("שני", 0.78, 0.24, 0.83, 0.26),
        layoutToken("7290002868996", 0.73, 0.275, 0.91, 0.285),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        rawName: "מוצר ראשון",
        lineTotal: 10,
      }),
      expect.objectContaining({
        itemCode: "7290002868996",
        rawName: "מוצר שני",
        lineTotal: 20,
      }),
    ]);
  });

  it("does not shift Weezmo barcodes when a screenshot crop starts and ends mid-product", () => {
    const rows = [
      "receipts.weezmo.com",
      "9999999999999",
      "מוצר ראשון",
      "7290004131074",
      "מוצר שני",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("9999999999999", 0.73, 0.18, 0.91, 0.19),
        layoutToken("10.00", 0.08, 0.22, 0.15, 0.24),
        layoutToken("1", 0.35, 0.22, 0.37, 0.24),
        layoutToken("מוצר", 0.84, 0.22, 0.91, 0.24),
        layoutToken("ראשון", 0.75, 0.22, 0.83, 0.24),
        layoutToken("7290004131074", 0.73, 0.25, 0.91, 0.26),
        layoutToken("20.00", 0.08, 0.28, 0.15, 0.3),
        layoutToken("1", 0.35, 0.28, 0.37, 0.3),
        layoutToken("מוצר", 0.84, 0.28, 0.91, 0.3),
        layoutToken("שני", 0.78, 0.28, 0.83, 0.3),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        rawName: "מוצר ראשון",
        lineTotal: 10,
      }),
    ]);
  });

  it("does not let a footer code claim an inline product row that already owns a barcode", () => {
    const rows = [
      "מוצר רגיל 7290004131074 10.00",
      "9999999999999",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("10.00", 0.08, 0.2, 0.15, 0.22),
        layoutToken("1", 0.35, 0.2, 0.37, 0.22),
        layoutToken("מוצר", 0.84, 0.2, 0.91, 0.22),
        layoutToken("רגיל", 0.77, 0.2, 0.83, 0.22),
        layoutToken("7290004131074", 0.55, 0.2, 0.75, 0.22),
        layoutToken("9999999999999", 0.73, 0.225, 0.91, 0.235),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        rawName: "מוצר רגיל",
        lineTotal: 10,
      }),
    ]);
  });

  it("does not let a footer barcode claim a Weezmo product row containing a short source code", () => {
    const rows = [
      "receipts.weezmo.com",
      "10.00",
      "1",
      "אבטיח שלם 601",
      "7290004131074",
      "20.00",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("10.00", 0.08, 0.2, 0.15, 0.22),
        layoutToken("1", 0.35, 0.2, 0.37, 0.22),
        layoutToken("אבטיח", 0.82, 0.2, 0.91, 0.22),
        layoutToken("שלם", 0.75, 0.2, 0.81, 0.22),
        layoutToken("601", 0.69, 0.2, 0.74, 0.22),
        layoutToken("7290004131074", 0.73, 0.225, 0.91, 0.235),
        layoutToken("20.00", 0.08, 0.25, 0.15, 0.27),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([]);
  });

  it("blocks the same embedded-short-code fallback when the stacked template is unknown", () => {
    const rows = ["אבטיח שלם 601", "7290004131074", "20.00"];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("אבטיח", 0.82, 0.2, 0.91, 0.22),
        layoutToken("שלם", 0.75, 0.2, 0.81, 0.22),
        layoutToken("601", 0.69, 0.2, 0.74, 0.22),
        layoutToken("7290004131074", 0.73, 0.225, 0.91, 0.235),
        layoutToken("20.00", 0.08, 0.25, 0.15, 0.27),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([]);
  });

  it("treats protected stacked sections as multiplier barriers regardless of flattened OCR order", () => {
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("אבטיח", 0.82, 0.2, 0.91, 0.22),
        layoutToken("שלם", 0.75, 0.2, 0.81, 0.22),
        layoutToken("601", 0.69, 0.2, 0.74, 0.22),
        layoutToken("7290002868996", 0.73, 0.225, 0.91, 0.235),
        layoutToken("5.00", 0.36, 0.25, 0.43, 0.27),
        layoutToken("X", 0.32, 0.25, 0.34, 0.27),
        layoutToken("2", 0.28, 0.25, 0.3, 0.27),
      ],
    };
    const rowOrders = [
      [
        "receipts.weezmo.com",
        "חלב תנובה 7290004131074 10.00",
        "אבטיח שלם 601",
        "7290002868996",
        "5.00 * 2",
      ],
      [
        "receipts.weezmo.com",
        "חלב תנובה 7290004131074 10.00",
        "5.00 X 2",
        "אבטיח שלם 601",
        "7290002868996",
      ],
    ];

    for (const rows of rowOrders) {
      const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
        ocrLayout: layout,
      });

      expect(lines).toEqual([
        expect.objectContaining({
          itemCode: "7290004131074",
          rawName: "חלב תנובה",
          lineTotal: 10,
          quantity: null,
          unitPrice: null,
        }),
      ]);
      expect(lines[0]?.priceComparisonBasis).toBeUndefined();
    }
  });

  it("fails closed when repeated multiplier evidence has different visual and flattened orders", () => {
    const rows = [
      "receipts.weezmo.com",
      "חלב תנובה 7290004131074 10.00",
      "5.00 * 2",
      "אבטיח שלם 601",
      "7290002868996",
      "5.00 X 2",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("5.00", 0.36, 0.1, 0.43, 0.12),
        layoutToken("X", 0.32, 0.1, 0.34, 0.12),
        layoutToken("2", 0.28, 0.1, 0.3, 0.12),
        layoutToken("אבטיח", 0.82, 0.2, 0.91, 0.22),
        layoutToken("שלם", 0.75, 0.2, 0.81, 0.22),
        layoutToken("601", 0.69, 0.2, 0.74, 0.22),
        layoutToken("7290002868996", 0.73, 0.225, 0.91, 0.235),
        layoutToken("5.00", 0.36, 0.25, 0.43, 0.27),
        layoutToken("*", 0.32, 0.25, 0.34, 0.27),
        layoutToken("2", 0.28, 0.25, 0.3, 0.27),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        rawName: "חלב תנובה",
        lineTotal: 10,
        quantity: null,
        unitPrice: null,
      }),
    ]);
    expect(lines[0]?.priceComparisonBasis).toBeUndefined();
  });

  it("keeps package-size numbers next to units in trusted Weezmo product names", () => {
    const rows = [
      "receipts.weezmo.com",
      "11.90",
      "1",
      "צלפים 350 גרם",
      "7290003781652",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("11.90", 0.08, 0.2, 0.15, 0.22),
        layoutToken("1", 0.35, 0.2, 0.37, 0.22),
        layoutToken("צלפים", 0.82, 0.2, 0.91, 0.22),
        layoutToken("350", 0.75, 0.2, 0.81, 0.22),
        layoutToken("גרם", 0.68, 0.2, 0.74, 0.22),
        layoutToken("7290003781652", 0.73, 0.225, 0.91, 0.235),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290003781652",
        rawName: "צלפים 350 גרם",
        lineTotal: 11.9,
      }),
    ]);
  });

  it("keeps a Weezmo package-size number without an adjacent unit", () => {
    const rows = [
      "receipts.weezmo.com",
      "32.90",
      "1",
      "פלטיניום סטורונג 200",
      "7290110579302",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("32.90", 0.08, 0.2, 0.15, 0.22),
        layoutToken("1", 0.35, 0.2, 0.37, 0.22),
        layoutToken("פלטיניום", 0.8, 0.2, 0.91, 0.22),
        layoutToken("סטורונג", 0.69, 0.2, 0.79, 0.22),
        layoutToken("200", 0.63, 0.2, 0.68, 0.22),
        layoutToken("7290110579302", 0.73, 0.225, 0.91, 0.235),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290110579302",
        rawName: "פלטיניום סטורונג 200",
        lineTotal: 32.9,
      }),
    ]);
  });

  it("keeps promotion identity blocked when its quantity is missing", () => {
    const rows = [
      "receipts.weezmo.com",
      "7.90",
      "מבצע רוטב צ'ילי",
      "7290108500547",
      "-4.00",
      "רטבים 50% הנחה",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("7.90", 0.08, 0.2, 0.15, 0.22),
        layoutToken("מבצע", 0.82, 0.2, 0.91, 0.22),
        layoutToken("רוטב", 0.75, 0.2, 0.81, 0.22),
        layoutToken("צ'ילי", 0.66, 0.2, 0.74, 0.22),
        layoutToken("7290108500547", 0.73, 0.225, 0.91, 0.235),
        layoutToken("-4.00", 0.08, 0.25, 0.15, 0.27),
        layoutToken("רטבים", 0.82, 0.25, 0.91, 0.27),
        layoutToken("50%", 0.73, 0.25, 0.81, 0.27),
        layoutToken("הנחה", 0.64, 0.25, 0.72, 0.27),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290108500547",
        rawName: "מבצע רוטב צ'ילי",
        lineTotal: 0,
        priceComparisonBasis: "blocked_columnar_price",
      }),
    ]);
  });

  it("protects a Weezmo promotion whose displayed price is on a separate visual row", () => {
    const rows = [
      "receipts.weezmo.com",
      "מבצע רוטב צ'ילי",
      "7290108500547",
      "7.90",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("מבצע", 0.82, 0.2, 0.91, 0.22),
        layoutToken("רוטב", 0.75, 0.2, 0.81, 0.22),
        layoutToken("צ'ילי", 0.66, 0.2, 0.74, 0.22),
        layoutToken("7290108500547", 0.73, 0.225, 0.91, 0.235),
        layoutToken("7.90", 0.08, 0.25, 0.15, 0.27),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290108500547",
        rawName: "מבצע רוטב צ'ילי",
        lineTotal: 0,
        priceComparisonBasis: "blocked_columnar_price",
      }),
    ]);
  });

  it("rejects a Diners payment footer followed by a numeric receipt barcode", () => {
    const rows = [
      "receipts.weezmo.com",
      "172.47",
      "דיינרס",
      "7290004131074",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("172.47", 0.08, 0.8, 0.16, 0.82),
        layoutToken("דיינרס", 0.79, 0.8, 0.91, 0.82),
        layoutToken("7290004131074", 0.73, 0.825, 0.91, 0.835),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([]);
  });

  it("preserves repeated Weezmo rows instead of collapsing legitimate duplicate purchases", () => {
    const rows = [
      "receipts.weezmo.com",
      "5.90",
      "1",
      "5.90",
      "1",
      "דנונה פרו 21 גר 0% ש",
      "7290112336712",
      "דנונה פרו 21 גר 0% ש",
      "7290112336712",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("5.90", 0.08, 0.2, 0.15, 0.22),
        layoutToken("1", 0.35, 0.2, 0.37, 0.22),
        layoutToken("דנונה", 0.83, 0.2, 0.91, 0.22),
        layoutToken("פרו", 0.77, 0.2, 0.82, 0.22),
        layoutToken("21", 0.73, 0.2, 0.76, 0.22),
        layoutToken("גר", 0.69, 0.2, 0.72, 0.22),
        layoutToken("0%", 0.64, 0.2, 0.68, 0.22),
        layoutToken("ש", 0.61, 0.2, 0.63, 0.22),
        layoutToken("7290112336712", 0.73, 0.225, 0.91, 0.235),
        layoutToken("5.90", 0.08, 0.27, 0.15, 0.29),
        layoutToken("1", 0.35, 0.27, 0.37, 0.29),
        layoutToken("דנונה", 0.83, 0.27, 0.91, 0.29),
        layoutToken("פרו", 0.77, 0.27, 0.82, 0.29),
        layoutToken("21", 0.73, 0.27, 0.76, 0.29),
        layoutToken("גר", 0.69, 0.27, 0.72, 0.29),
        layoutToken("0%", 0.64, 0.27, 0.68, 0.29),
        layoutToken("ש", 0.61, 0.27, 0.63, 0.29),
        layoutToken("7290112336712", 0.73, 0.295, 0.91, 0.305),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines.filter((line) => line.itemCode === "7290112336712")).toEqual([
      expect.objectContaining({ lineTotal: 5.9 }),
      expect.objectContaining({ lineTotal: 5.9 }),
    ]);
  });

  it("keeps promotion-labeled Weezmo product identity but blocks its unallocated discount price", () => {
    const rows = [
      "receipts.weezmo.com",
      "7.90",
      "1",
      "* מבצע * רוטב צ'ילי מ",
      "7290108500547",
      "-4.00",
      "רטבים מנת השף 50% הנחה",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("7.90", 0.08, 0.2, 0.15, 0.22),
        layoutToken("1", 0.35, 0.2, 0.37, 0.22),
        layoutToken("*", 0.89, 0.2, 0.91, 0.22),
        layoutToken("מבצע", 0.82, 0.2, 0.88, 0.22),
        layoutToken("*", 0.79, 0.2, 0.81, 0.22),
        layoutToken("רוטב", 0.72, 0.2, 0.78, 0.22),
        layoutToken("צ'ילי", 0.64, 0.2, 0.71, 0.22),
        layoutToken("מ", 0.61, 0.2, 0.63, 0.22),
        layoutToken("7290108500547", 0.73, 0.225, 0.91, 0.235),
        layoutToken("-4.00", 0.08, 0.26, 0.15, 0.28),
        layoutToken("רטבים", 0.82, 0.26, 0.91, 0.28),
        layoutToken("מנת", 0.75, 0.26, 0.81, 0.28),
        layoutToken("השף", 0.69, 0.26, 0.74, 0.28),
        layoutToken("50%", 0.62, 0.26, 0.68, 0.28),
        layoutToken("הנחה", 0.54, 0.26, 0.61, 0.28),
      ],
    };

    expect(
      parseHebrewReceiptTextToLines(rows.join("\n"), { ocrLayout: layout }),
    ).toEqual([
      expect.objectContaining({
        itemCode: "7290108500547",
        rawName: "מבצע רוטב צ'ילי מ",
        lineTotal: 7.9,
        priceComparisonBasis: "blocked_columnar_price",
      }),
    ]);
  });

  it("uses Weezmo weighted-row geometry to keep unit price and weight in their semantic roles", () => {
    const rows = [
      "receipts.weezmo.com",
      "5.56",
      "16.95",
      "דלעת ארוזה במשקל",
      "7290015855303",
      "ליחידה 10.9",
      "ק\"ג 0.51 X 10.9",
      "תפוח עץ חרמון",
      "787",
      "ליחידה 10.9",
      "ק\"ג 1.55 X 10.9",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("דלעת", 0.84, 0.2, 0.91, 0.22),
        layoutToken("ארוזה", 0.75, 0.2, 0.83, 0.22),
        layoutToken("במשקל", 0.64, 0.2, 0.74, 0.22),
        layoutToken("7290015855303", 0.73, 0.225, 0.91, 0.235),
        layoutToken("5.56", 0.08, 0.25, 0.15, 0.27),
        layoutToken("10.9", 0.24, 0.25, 0.3, 0.27),
        layoutToken("X", 0.32, 0.25, 0.34, 0.27),
        layoutToken("0.51", 0.35, 0.25, 0.4, 0.27),
        layoutToken("ק\"ג", 0.41, 0.25, 0.46, 0.27),
        layoutToken("10.9", 0.61, 0.25, 0.67, 0.27),
        layoutToken("ליחידה", 0.69, 0.25, 0.79, 0.27),
        layoutToken("תפוח", 0.84, 0.32, 0.91, 0.34),
        layoutToken("עץ", 0.79, 0.32, 0.83, 0.34),
        layoutToken("חרמון", 0.69, 0.32, 0.78, 0.34),
        layoutToken("787", 0.86, 0.345, 0.91, 0.355),
        layoutToken("16.95", 0.08, 0.37, 0.15, 0.39),
        layoutToken("10.9", 0.24, 0.37, 0.3, 0.39),
        layoutToken("X", 0.32, 0.37, 0.34, 0.39),
        layoutToken("1.55", 0.35, 0.37, 0.4, 0.39),
        layoutToken("ק\"ג", 0.41, 0.37, 0.46, 0.39),
        layoutToken("10.9", 0.61, 0.37, 0.67, 0.39),
        layoutToken("ליחידה", 0.69, 0.37, 0.79, 0.39),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines.find((line) => line.itemCode === "7290015855303")).toMatchObject({
      rawName: "דלעת ארוזה במשקל",
      lineTotal: 5.56,
      quantity: 0.51,
      unitPrice: 10.9,
      priceComparisonBasis: "unit_price",
    });
    expect(lines.find((line) => line.itemCode === "787")).toMatchObject({
      rawName: "תפוח עץ חרמון",
      lineTotal: 16.95,
      quantity: null,
      unitPrice: null,
      priceComparisonBasis: "blocked_multiplier",
    });
  });

  it("uses reconciled layout unit-price multiplier evidence for same-row visual columns", () => {
    const rows = [
      "שם פריט קוד",
      "8410376037883 עוגיות שוקולד ציפס",
      "7290000189192 סופר מטלית מטליות",
      "37.20",
      "12.40 X 3",
      "15.90",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("37.20", 0.08, 0.2, 0.14, 0.22),
        layoutToken("12.40", 0.16, 0.2, 0.22, 0.22),
        layoutToken("X", 0.24, 0.2, 0.25, 0.22),
        layoutToken("3", 0.27, 0.2, 0.28, 0.22),
        layoutToken("8410376037883", 0.64, 0.2, 0.86, 0.22),
        layoutToken("עוגיות", 0.52, 0.2, 0.61, 0.22),
        layoutToken("שוקולד", 0.42, 0.2, 0.51, 0.22),
        layoutToken("ציפס", 0.34, 0.2, 0.41, 0.22),
        layoutToken("15.90", 0.08, 0.3, 0.14, 0.32),
        layoutToken("7290000189192", 0.64, 0.3, 0.86, 0.32),
        layoutToken("סופר", 0.5, 0.3, 0.58, 0.32),
        layoutToken("מטלית", 0.4, 0.3, 0.48, 0.32),
        layoutToken("מטליות", 0.3, 0.3, 0.38, 0.32),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "8410376037883",
          rawName: "עוגיות שוקולד ציפס",
          rawNameSource: "columnar",
          lineTotal: 37.2,
          quantity: 3,
          unitPrice: 12.4,
        }),
      ]),
    );
    expect(
      lines.find((line) => line.itemCode === "8410376037883"),
    ).toHaveProperty("priceComparisonBasis", "unit_price");
  });

  it("pairs nearby standalone layout price rows when product and price columns are separated", () => {
    const rows = [
      "שם פריט קוד",
      "7290113193017 חרוזית קוקטייל זיתים275ג",
      "7290113193031 זית שחור חרוזית קלמטה560",
      "13.90",
      "15.90",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("13.90", 0.08, 0.216, 0.14, 0.236),
        layoutToken("7290113193017", 0.64, 0.2, 0.86, 0.22),
        layoutToken("חרוזית", 0.52, 0.2, 0.61, 0.22),
        layoutToken("קוקטייל", 0.42, 0.2, 0.51, 0.22),
        layoutToken("זיתים275ג", 0.3, 0.2, 0.41, 0.22),
        layoutToken("15.90", 0.08, 0.296, 0.14, 0.316),
        layoutToken("7290113193031", 0.64, 0.28, 0.86, 0.3),
        layoutToken("זית", 0.56, 0.28, 0.62, 0.3),
        layoutToken("שחור", 0.48, 0.28, 0.55, 0.3),
        layoutToken("חרוזית", 0.38, 0.28, 0.47, 0.3),
        layoutToken("קלמטה560", 0.26, 0.28, 0.37, 0.3),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "7290113193017",
          lineTotal: 13.9,
          rawNameSource: "columnar",
        }),
        expect.objectContaining({
          itemCode: "7290113193031",
          lineTotal: 15.9,
          rawNameSource: "columnar",
        }),
      ]),
    );
    expect(
      lines.find((line) => line.itemCode === "7290113193017"),
    ).not.toHaveProperty("priceComparisonBasis", "blocked_columnar_price");
  });

  it("supports X and * in nearby standalone layout multiplier rows", () => {
    for (const operator of ["X", "*"]) {
      const rows = [
        "שם פריט קוד",
        "8410376037883 עוגיות שוקולד ציפס",
        "7290000189192 סופר מטלית מטליות",
        "37.20",
        `12.40 ${operator} 3`,
        "15.90",
      ];
      const layout = {
        pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
        blocks: [],
        tokens: [
          layoutToken("37.20", 0.08, 0.216, 0.14, 0.236),
          layoutToken("12.40", 0.16, 0.216, 0.22, 0.236),
          layoutToken(operator, 0.24, 0.216, 0.25, 0.236),
          layoutToken("3", 0.27, 0.216, 0.28, 0.236),
          layoutToken("8410376037883", 0.64, 0.2, 0.86, 0.22),
          layoutToken("עוגיות", 0.52, 0.2, 0.61, 0.22),
          layoutToken("שוקולד", 0.42, 0.2, 0.51, 0.22),
          layoutToken("ציפס", 0.34, 0.2, 0.41, 0.22),
          layoutToken("15.90", 0.08, 0.296, 0.14, 0.316),
          layoutToken("7290000189192", 0.64, 0.28, 0.86, 0.3),
          layoutToken("סופר", 0.5, 0.28, 0.58, 0.3),
          layoutToken("מטלית", 0.4, 0.28, 0.48, 0.3),
          layoutToken("מטליות", 0.3, 0.28, 0.38, 0.3),
        ],
      };

      const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
        ocrLayout: layout,
      });

      expect(
        lines.find((line) => line.itemCode === "8410376037883"),
      ).toMatchObject({
        lineTotal: 37.2,
        quantity: 3,
        unitPrice: 12.4,
        priceComparisonBasis: "unit_price",
      });
    }
  });

  it("blocks nearby layout price pairing when two price rows are equally plausible", () => {
    const rows = [
      "שם פריט קוד",
      "7290113193017 חרוזית קוקטייל זיתים275ג",
      "7290113193031 זית שחור חרוזית קלמטה560",
      "13.90",
      "12.90",
      "15.90",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("13.90", 0.08, 0.216, 0.14, 0.236),
        layoutToken("12.90", 0.08, 0.218, 0.14, 0.238),
        layoutToken("7290113193017", 0.64, 0.2, 0.86, 0.22),
        layoutToken("חרוזית", 0.52, 0.2, 0.61, 0.22),
        layoutToken("קוקטייל", 0.42, 0.2, 0.51, 0.22),
        layoutToken("זיתים275ג", 0.3, 0.2, 0.41, 0.22),
        layoutToken("15.90", 0.08, 0.296, 0.14, 0.316),
        layoutToken("7290113193031", 0.64, 0.28, 0.86, 0.3),
        layoutToken("זית", 0.56, 0.28, 0.62, 0.3),
        layoutToken("שחור", 0.48, 0.28, 0.55, 0.3),
        layoutToken("חרוזית", 0.38, 0.28, 0.47, 0.3),
        layoutToken("קלמטה560", 0.26, 0.28, 0.37, 0.3),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines.find((line) => line.itemCode === "7290113193017")).toMatchObject({
      lineTotal: 0,
      priceComparisonBasis: "blocked_columnar_price",
    });
    expect(lines.find((line) => line.itemCode === "7290113193031")).toMatchObject({
      lineTotal: 15.9,
    });
  });

  it("blocks nearby layout price pairing when multiple price rows are inside tolerance", () => {
    const rows = [
      "שם פריט קוד",
      "7290113193017 חרוזית קוקטייל זיתים275ג",
      "7290113193031 זית שחור חרוזית קלמטה560",
      "13.90",
      "12.90",
      "15.90",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("13.90", 0.08, 0.216, 0.14, 0.236),
        layoutToken("12.90", 0.08, 0.222, 0.14, 0.242),
        layoutToken("7290113193017", 0.64, 0.2, 0.86, 0.22),
        layoutToken("חרוזית", 0.52, 0.2, 0.61, 0.22),
        layoutToken("קוקטייל", 0.42, 0.2, 0.51, 0.22),
        layoutToken("זיתים275ג", 0.3, 0.2, 0.41, 0.22),
        layoutToken("15.90", 0.08, 0.296, 0.14, 0.316),
        layoutToken("7290113193031", 0.64, 0.28, 0.86, 0.3),
        layoutToken("זית", 0.56, 0.28, 0.62, 0.3),
        layoutToken("שחור", 0.48, 0.28, 0.55, 0.3),
        layoutToken("חרוזית", 0.38, 0.28, 0.47, 0.3),
        layoutToken("קלמטה560", 0.26, 0.28, 0.37, 0.3),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines.find((line) => line.itemCode === "7290113193017")).toMatchObject({
      lineTotal: 0,
      priceComparisonBasis: "blocked_columnar_price",
    });
    expect(lines.find((line) => line.itemCode === "7290113193031")).toMatchObject({
      lineTotal: 15.9,
    });
  });

  it("blocks nearby layout price pairing when one price row could belong to multiple products", () => {
    const rows = [
      "שם פריט קוד",
      "7290113193017 חרוזית קוקטייל זיתים275ג",
      "7290113193031 זית שחור חרוזית קלמטה560",
      "13.90",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("13.90", 0.08, 0.216, 0.14, 0.236),
        layoutToken("7290113193017", 0.64, 0.2, 0.86, 0.22),
        layoutToken("חרוזית", 0.52, 0.2, 0.61, 0.22),
        layoutToken("קוקטייל", 0.42, 0.2, 0.51, 0.22),
        layoutToken("זיתים275ג", 0.3, 0.2, 0.41, 0.22),
        layoutToken("7290113193031", 0.64, 0.232, 0.86, 0.252),
        layoutToken("זית", 0.56, 0.232, 0.62, 0.252),
        layoutToken("שחור", 0.48, 0.232, 0.55, 0.252),
        layoutToken("חרוזית", 0.38, 0.232, 0.47, 0.252),
        layoutToken("קלמטה560", 0.26, 0.232, 0.37, 0.252),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines.find((line) => line.itemCode === "7290113193017")).toMatchObject({
      lineTotal: 0,
      priceComparisonBasis: "blocked_columnar_price",
    });
    expect(lines.find((line) => line.itemCode === "7290113193031")).toMatchObject({
      lineTotal: 0,
      priceComparisonBasis: "blocked_columnar_price",
    });
  });

  it("blocks nearby layout price pairing when the product row has unresolved quantity", () => {
    const rows = [
      "שם פריט קוד",
      "7290113193017 חרוזית קוקטייל זיתים275ג 3",
      "7290113193031 זית שחור חרוזית קלמטה560",
      "37.20",
      "15.90",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("37.20", 0.08, 0.216, 0.14, 0.236),
        layoutToken("7290113193017", 0.64, 0.2, 0.86, 0.22),
        layoutToken("חרוזית", 0.52, 0.2, 0.61, 0.22),
        layoutToken("קוקטייל", 0.42, 0.2, 0.51, 0.22),
        layoutToken("זיתים275ג", 0.3, 0.2, 0.41, 0.22),
        layoutToken("3", 0.22, 0.2, 0.24, 0.22),
        layoutToken("15.90", 0.08, 0.296, 0.14, 0.316),
        layoutToken("7290113193031", 0.64, 0.28, 0.86, 0.3),
        layoutToken("זית", 0.56, 0.28, 0.62, 0.3),
        layoutToken("שחור", 0.48, 0.28, 0.55, 0.3),
        layoutToken("חרוזית", 0.38, 0.28, 0.47, 0.3),
        layoutToken("קלמטה560", 0.26, 0.28, 0.37, 0.3),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines.find((line) => line.itemCode === "7290113193017")).toMatchObject({
      lineTotal: 0,
      priceComparisonBasis: "blocked_columnar_price",
    });
    expect(lines.find((line) => line.itemCode === "7290113193031")).toMatchObject({
      lineTotal: 15.9,
    });
  });

  it("blocks same-row layout price evidence when quantity is unresolved", () => {
    const rows = [
      "שם פריט קוד",
      "8410376037883 עוגיות שוקולד ציפס",
      "7290000189192 סופר מטלית מטליות",
      "37.20",
      "3",
      "15.90",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("37.20", 0.08, 0.2, 0.14, 0.22),
        layoutToken("3", 0.2, 0.2, 0.22, 0.22),
        layoutToken("8410376037883", 0.64, 0.2, 0.86, 0.22),
        layoutToken("עוגיות", 0.52, 0.2, 0.61, 0.22),
        layoutToken("שוקולד", 0.42, 0.2, 0.51, 0.22),
        layoutToken("ציפס", 0.34, 0.2, 0.41, 0.22),
        layoutToken("15.90", 0.08, 0.3, 0.14, 0.32),
        layoutToken("7290000189192", 0.64, 0.3, 0.86, 0.32),
        layoutToken("סופר", 0.5, 0.3, 0.58, 0.32),
        layoutToken("מטלית", 0.4, 0.3, 0.48, 0.32),
        layoutToken("מטליות", 0.3, 0.3, 0.38, 0.32),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(
      lines.find((line) => line.itemCode === "8410376037883"),
    ).toMatchObject({
      lineTotal: 0,
      quantity: null,
      unitPrice: null,
      priceComparisonBasis: "blocked_columnar_price",
    });
  });

  it("does not downgrade healthy inline code-price rows when layout tokens are available", () => {
    const text = "8410376037883 עוגיות שוקולד ציפס 37.20";
    const lines = parseHebrewReceiptTextToLines(text, {
      ocrLayout: {
        pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
        blocks: [],
        tokens: [
          layoutToken("8410376037883", 0.64, 0.3, 0.86, 0.32),
          layoutToken("עוגיות", 0.52, 0.3, 0.61, 0.32),
          layoutToken("שוקולד", 0.42, 0.3, 0.51, 0.32),
          layoutToken("ציפס", 0.34, 0.3, 0.41, 0.32),
          layoutToken("37.20", 0.08, 0.3, 0.14, 0.32),
        ],
      },
    });

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "8410376037883",
        rawName: "עוגיות שוקולד ציפס",
        lineTotal: 37.2,
      }),
    ]);
    expect(lines[0]).not.toHaveProperty("priceComparisonBasis");
  });

  it("keeps cashier metadata layout rows out of product candidates", () => {
    const rows = [
      "שם פריט קוד",
      "7290107932080 חלב יטבתה",
      "9.30",
      "קופה:002 קופאי/ת:33378 לימור מ פתלית:8978",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("7290107932080", 0.64, 0.2, 0.86, 0.22),
        layoutToken("חלב", 0.52, 0.2, 0.61, 0.22),
        layoutToken("יטבתה", 0.42, 0.2, 0.51, 0.22),
        layoutToken("9.30", 0.08, 0.216, 0.14, 0.236),
        layoutToken("קופה", 0.72, 0.6, 0.8, 0.62),
        layoutToken("קופאי", 0.6, 0.6, 0.7, 0.62),
        layoutToken("33378", 0.48, 0.6, 0.58, 0.62),
        layoutToken("לימור", 0.36, 0.6, 0.46, 0.62),
      ],
    };

    const intake = normalizeHebrewReceiptIntakeRows(rows, { layout });
    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(
      intake.candidates.some((candidate) => candidate.receiptCode === "33378"),
    ).toBe(false);
    expect(lines.some((line) => line.itemCode === "33378")).toBe(false);
  });

  it("preserves sibling Shufersal short-code rows when layout candidates share a first token", () => {
    const rows = [
      "ביסלי בוניקין 167 3.59",
      "66165",
      "1234ש\"ח ביסלי 67-76 גרם 7 0.59-",
      "66172 ביסלי פיצה 70 גרם 3.59",
      "1234ש\"ח ניסלי 67-70 גרם",
      "-0.59",
      "66141 ביסלי גריל 70 גרם 3.59",
      "1234ש\"ח ניסלי 67-70 גרם",
      "66158",
      "-0.59",
      "ביסלי בצל 67 גרם 3.59",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("3.59", 0.08, 0.2, 0.14, 0.22),
        layoutToken("66165", 0.72, 0.2, 0.8, 0.22),
        layoutToken("ביסלי", 0.58, 0.2, 0.66, 0.22),
        layoutToken("בוניקין", 0.46, 0.2, 0.56, 0.22),
        layoutToken("167", 0.4, 0.2, 0.44, 0.22),
        layoutToken("3.59", 0.08, 0.3, 0.14, 0.32),
        layoutToken("66158", 0.72, 0.3, 0.8, 0.32),
        layoutToken("ביסלי", 0.58, 0.3, 0.66, 0.32),
        layoutToken("בצל", 0.5, 0.3, 0.56, 0.32),
        layoutToken("67", 0.45, 0.3, 0.49, 0.32),
        layoutToken("גרם", 0.38, 0.3, 0.44, 0.32),
      ],
    };

    const intake = normalizeHebrewReceiptIntakeRows(rows, { layout });
    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(intake.candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          receiptCode: "66165",
          rawName: "ביסלי בוניקין 167",
        }),
        expect.objectContaining({
          receiptCode: "66158",
          rawName: "ביסלי בצל 67 גרם",
        }),
      ]),
    );
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "66172",
          rawName: "ביסלי פיצה 70 גרם",
          lineTotal: 3.59,
        }),
        expect.objectContaining({
          itemCode: "66141",
          rawName: "ביסלי גריל 70 גרם",
          lineTotal: 3.59,
        }),
      ]),
    );
    expect(lines.filter((line) => line.itemCode === "66172")).toHaveLength(1);
    expect(lines.filter((line) => line.itemCode === "66141")).toHaveLength(1);
    expect(lines.some((line) => line.lineTotal < 0)).toBe(false);
  });

  it("blocks unit-price comparison when inline multiplier evidence does not reconcile", () => {
    const lines = parseHebrewReceiptTextToLines(`
      37.20 עוגיות שוקולד ציפ 8410376037883 12.40 X 4
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "8410376037883",
        lineTotal: 37.2,
        quantity: null,
        unitPrice: null,
        priceComparisonBasis: "blocked_multiplier",
        rawName: "עוגיות שוקולד ציפ",
      }),
    ]);
  });

  it("does not block a previous product when a standalone multiplier row does not reconcile", () => {
    const lines = parseHebrewReceiptTextToLines(`
      66141 ביסלי גריל 70 גרם 3.59
      9.99 x 2
      7296073132936 עינת מאפין טיש שופ 9.99
    `);

    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "66141",
          lineTotal: 3.59,
          quantity: null,
          unitPrice: null,
          rawName: "ביסלי גריל 70 גרם",
        }),
      ]),
    );
    expect(lines.find((line) => line.itemCode === "66141")).not.toHaveProperty(
      "priceComparisonBasis",
    );
  });

  it("keeps a standalone multiplier pending until a later product row reconciles", () => {
    const lines = parseHebrewReceiptTextToLines(`
      66141 ביסלי גריל 70 גרם 3.59
      9.99 x 2
      7296073132936 עינת מאפין טיש שופ 19.98
    `);

    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "66141",
          lineTotal: 3.59,
          quantity: null,
          unitPrice: null,
          rawName: "ביסלי גריל 70 גרם",
        }),
        expect.objectContaining({
          itemCode: "7296073132936",
          lineTotal: 19.98,
          quantity: 2,
          unitPrice: 9.99,
          priceComparisonBasis: "unit_price",
          rawName: "עינת מאפין טיש שופ",
        }),
      ]),
    );
    expect(lines.find((line) => line.itemCode === "66141")).not.toHaveProperty(
      "priceComparisonBasis",
    );
  });

  it("recovers Shufersal split product-code rows with following price evidence", () => {
    const lines = parseHebrewReceiptTextToLines(`
      מרשמלו שופרסל 180 גר 7296073091165
      17.37 ליחידה 5.79 X 3
      66158
      ביסלי בצל 67 גרם 3.59
      עוגת מאפין וניל שופר
      7296073132950
      19.98 ליחידה 9.99 X 2
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7296073091165",
        rawName: "מרשמלו שופרסל 180 גר",
        lineTotal: 17.37,
        quantity: 3,
        unitPrice: 5.79,
        priceComparisonBasis: "unit_price",
      }),
      expect.objectContaining({
        itemCode: "66158",
        rawName: "ביסלי בצל 67 גרם",
        lineTotal: 3.59,
        quantity: null,
        unitPrice: null,
      }),
      expect.objectContaining({
        itemCode: "7296073132950",
        rawName: "עוגת מאפין וניל שופר",
        lineTotal: 19.98,
        quantity: 2,
        unitPrice: 9.99,
        priceComparisonBasis: "unit_price",
      }),
    ]);
  });

  it("computes split-row totals from multiplier-only price evidence", () => {
    const lines = parseHebrewReceiptTextToLines(`
      מרשמלו שופרסל 180 גר 7296073091165
      5.79 X 3
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7296073091165",
        rawName: "מרשמלו שופרסל 180 גר",
        lineTotal: 17.37,
        quantity: 3,
        unitPrice: 5.79,
        priceComparisonBasis: "unit_price",
      }),
    ]);
  });

  it("upgrades blocked layout candidates when following OCR text has price evidence", () => {
    const rows = [
      "שם פריט קוד",
      "מרשמלו שופרסל 180 גר 7296073091165",
      "17.37 ליחידה 5.79 X 3",
      "66158",
      "ביסלי בצל 67 גרם 3.59",
      "עוגת מאפין וניל שופר",
      "7296073132950",
      "19.98 ליחידה 9.99 X 2",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("7296073091165", 0.64, 0.2, 0.86, 0.22),
        layoutToken("מרשמלו", 0.52, 0.2, 0.61, 0.22),
        layoutToken("שופרסל", 0.42, 0.2, 0.51, 0.22),
        layoutToken("180", 0.36, 0.2, 0.41, 0.22),
        layoutToken("גר", 0.3, 0.2, 0.35, 0.22),
        layoutToken("66158", 0.64, 0.3, 0.74, 0.32),
        layoutToken("ביסלי", 0.52, 0.3, 0.61, 0.32),
        layoutToken("בצל", 0.44, 0.3, 0.51, 0.32),
        layoutToken("67", 0.39, 0.3, 0.43, 0.32),
        layoutToken("גרם", 0.32, 0.3, 0.38, 0.32),
        layoutToken("7296073132950", 0.64, 0.4, 0.86, 0.42),
        layoutToken("עוגת", 0.55, 0.4, 0.62, 0.42),
        layoutToken("מאפין", 0.46, 0.4, 0.54, 0.42),
        layoutToken("וניל", 0.38, 0.4, 0.45, 0.42),
        layoutToken("שופר", 0.3, 0.4, 0.37, 0.42),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines.filter((line) => line.itemCode === "7296073091165")).toHaveLength(1);
    expect(lines.find((line) => line.itemCode === "7296073091165")).toMatchObject({
      rawName: "מרשמלו שופרסל 180 גר",
      lineTotal: 17.37,
      quantity: 3,
      unitPrice: 5.79,
      priceComparisonBasis: "unit_price",
    });
    expect(lines.filter((line) => line.itemCode === "66158")).toHaveLength(1);
    expect(lines.find((line) => line.itemCode === "66158")).toMatchObject({
      rawName: "ביסלי בצל 67 גרם",
      lineTotal: 3.59,
    });
    expect(lines.filter((line) => line.itemCode === "7296073132950")).toHaveLength(1);
    expect(lines.find((line) => line.itemCode === "7296073132950")).toMatchObject({
      rawName: "עוגת מאפין וניל שופר",
      lineTotal: 19.98,
      quantity: 2,
      unitPrice: 9.99,
      priceComparisonBasis: "unit_price",
    });
  });

  it("recovers blocked Shufersal layout prices from split nearby OCR rows", () => {
    const rows = [
      "7296073091165 מרשמלו שופרסל 180 גר",
      "ליחידה",
      "מועדון",
      "5.79 x 3",
      "66158",
      "-0.59",
      "ביסלי בצל 67 גרם 3.59",
      "-0.59",
      "7296073132950 עוגת מאפין וניל שופר",
      "ליחידה 19.98",
      "9.99 x 2",
    ];
    const layout = {
      pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
      blocks: [],
      tokens: [
        layoutToken("7296073091165", 0.64, 0.2, 0.86, 0.22),
        layoutToken("מרשמלו", 0.52, 0.2, 0.61, 0.22),
        layoutToken("שופרסל", 0.42, 0.2, 0.51, 0.22),
        layoutToken("180", 0.36, 0.2, 0.41, 0.22),
        layoutToken("גר", 0.3, 0.2, 0.35, 0.22),
        layoutToken("66158", 0.64, 0.3, 0.74, 0.32),
        layoutToken("ביסלי", 0.52, 0.3, 0.61, 0.32),
        layoutToken("בצל", 0.44, 0.3, 0.51, 0.32),
        layoutToken("67", 0.39, 0.3, 0.43, 0.32),
        layoutToken("גרם", 0.32, 0.3, 0.38, 0.32),
        layoutToken("7296073132950", 0.64, 0.4, 0.86, 0.42),
        layoutToken("עוגת", 0.55, 0.4, 0.62, 0.42),
        layoutToken("מאפין", 0.46, 0.4, 0.54, 0.42),
        layoutToken("וניל", 0.38, 0.4, 0.45, 0.42),
        layoutToken("שופר", 0.3, 0.4, 0.37, 0.42),
      ],
    };

    const lines = parseHebrewReceiptTextToLines(rows.join("\n"), {
      ocrLayout: layout,
    });

    expect(lines.find((line) => line.itemCode === "7296073091165")).toMatchObject({
      rawName: "מרשמלו שופרסל 180 גר",
      lineTotal: 17.37,
      quantity: 3,
      unitPrice: 5.79,
      priceComparisonBasis: "unit_price",
    });
    expect(lines.find((line) => line.itemCode === "66158")).toMatchObject({
      rawName: "ביסלי בצל 67 גרם",
      lineTotal: 3.59,
      quantity: null,
      unitPrice: null,
      priceComparisonBasis: undefined,
    });
    expect(lines.find((line) => line.itemCode === "7296073132950")).toMatchObject({
      rawName: "עוגת מאפין וניל שופר",
      lineTotal: 19.98,
      quantity: 2,
      unitPrice: 9.99,
      priceComparisonBasis: "unit_price",
    });
  });

  it("blocks a standalone multiplier when multiple previous rows reconcile", () => {
    const lines = parseHebrewReceiptTextToLines(`
      7290000066141 ביסלי גריל 70 גרם 19.98
      7290000066172 ביסלי פיצה 70 גרם 19.98
      9.99 x 2
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "7290000066141",
        lineTotal: 19.98,
        quantity: null,
        unitPrice: null,
        priceComparisonBasis: "blocked_multiplier",
      }),
      expect.objectContaining({
        itemCode: "7290000066172",
        lineTotal: 19.98,
        quantity: null,
        unitPrice: null,
        priceComparisonBasis: "blocked_multiplier",
      }),
    ]);
  });

  it("attaches a standalone multiplier to the recent line whose total reconciles", () => {
    const lines = parseHebrewReceiptTextToLines(`
      8410376037883 עוגיות שוקולד ציפ 37.20
      7290000189192 סופר מטלית מטליות 15.90
      884912129512 קוקו פבלס דגני בו 21.60
      12.40 X 3
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "8410376037883",
        lineTotal: 37.2,
        quantity: 3,
        unitPrice: 12.4,
        rawName: "עוגיות שוקולד ציפ",
      }),
      expect.objectContaining({
        itemCode: "7290000189192",
        lineTotal: 15.9,
        quantity: null,
        unitPrice: null,
        rawName: "סופר מטלית מטליות",
      }),
      expect.objectContaining({
        itemCode: "884912129512",
        lineTotal: 21.6,
        quantity: null,
        unitPrice: null,
        rawName: "קוקו פבלס דגני בו",
      }),
    ]);
  });

  it("attaches a pending standalone multiplier emitted before its product row", () => {
    const lines = parseHebrewReceiptTextToLines(`
      20.00 X 6
      8410376064353 ביסקוויט עם מילוי 120.00
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "8410376064353",
        lineTotal: 120,
        quantity: 6,
        unitPrice: 20,
        rawName: "ביסקוויט עם מילוי",
      }),
    ]);
  });

  it("ignores shipping fee rows even when they include source-like codes and prices", () => {
    const lines = parseHebrewReceiptTextToLines(`
      דמי משלוח - אחר א 7290000000091 29.90
      דגני בוקר קוקו פבלס 311 גרם 884912129512 21.60
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        itemCode: "884912129512",
        lineTotal: 21.6,
        rawName: "דגני בוקר קוקו פבלס 311 גרם",
      }),
    ]);
  });

  it("keeps Carrefour local codes and RTL price fragments from customer receipt OCR", () => {
    const lines = parseHebrewReceiptTextToLines(`
      Carrefour (
      city
      זרובבל רמהש
      סוקולוב 33 רמת השרון
      טלפון *8620
      520036187 9.1
      א אאאא מקור אאאאא
      2000205153853
      שם פריט קוד פריט לושלום
      כרטיים פרימיום 879046
      40,90 x 0.902 ק"ג 36.39
      40,90 × 0.026 ק"ג ____
      זיכוי אריזה 1.26-
      אא יטבחה חלב ב 7290107932080 30 ,9
      בננה מובחרת
      סלק אדום
      1556
      12.90 x 0.585 ק"ג 7.55
      1504
      6.90 x 0.595 ק"ג 4.11
      פסטה גן חיות א 3560071008666 30 .8
      טונה במים סטאר 7290005287251 30 ,28
      שומר
      1547
      11.90 x 0.775 ק"ג 9.22
      תפוח עץ פינק ק 1683
      19.90 x 0.540 ק"ג 10.75
      19.90 × 0.020 ק"ג
      זיכוי אריזה 0.40-
      קישוא זוקיני 4051
      11.90 x 0.945 ק"ג 11.25
      תפו"א נייני פר 19064855
      9.90 x 1.015 ק"ג 10.35
      x 0.012 ק"ג
      9.90
      זיכוי אריזה
      -0.12
      פטרוזיליה
      מלפפון
      5.30 7290016334579
      1502
      10.90
      x 0.445 ק"ג 4.35
      אבוקדו בשל מאר 7290118521679 14.30
      משמש
      1567
      23.90 x 0.560 ק"ג 13.38
      23.90 × 0.012 ק"ג
      זיכוי אריזה
      -0.29
      174.58
      174.58
      0.00
      סה"כ פריטים 14
      25/06/25 11:37
      קופה:002 קופאי/ת:33378לימור מ פתלית:8978
    `);

    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemCode: "879046",
          lineTotal: 36.39,
          quantity: null,
          unitPrice: null,
          priceComparisonBasis: "blocked_multiplier",
        }),
        expect.objectContaining({
          itemCode: "7290107932080",
          lineTotal: 9.3,
        }),
        expect.objectContaining({
          itemCode: "1556",
          lineTotal: 7.55,
          quantity: 0.585,
          unitPrice: 12.9,
          priceComparisonBasis: "unit_price",
        }),
        expect.objectContaining({
          itemCode: "1504",
          lineTotal: 4.11,
          quantity: 0.595,
          unitPrice: 6.9,
          priceComparisonBasis: "unit_price",
        }),
        expect.objectContaining({
          itemCode: "3560071008666",
          lineTotal: 8.3,
        }),
        expect.objectContaining({
          itemCode: "7290005287251",
          lineTotal: 28.3,
        }),
        expect.objectContaining({
          itemCode: "1547",
          lineTotal: 9.22,
          quantity: 0.775,
          unitPrice: 11.9,
          priceComparisonBasis: "unit_price",
        }),
        expect.objectContaining({
          itemCode: "1683",
          lineTotal: 10.75,
          quantity: 0.54,
          unitPrice: 19.9,
          priceComparisonBasis: "unit_price",
        }),
        expect.objectContaining({
          itemCode: "4051",
          lineTotal: 11.25,
          quantity: 0.945,
          unitPrice: 11.9,
          priceComparisonBasis: "unit_price",
        }),
        expect.objectContaining({
          itemCode: "19064855",
          lineTotal: 10.35,
          quantity: null,
          unitPrice: null,
          priceComparisonBasis: "blocked_multiplier",
        }),
        expect.objectContaining({
          itemCode: "7290016334579",
          lineTotal: 5.3,
        }),
        expect.objectContaining({
          itemCode: "1502",
          rawName: "מלפפון",
          lineTotal: 4.35,
          quantity: null,
          unitPrice: null,
          priceComparisonBasis: "blocked_multiplier",
        }),
        expect.objectContaining({
          itemCode: "7290118521679",
          lineTotal: 14.3,
        }),
        expect.objectContaining({
          itemCode: "1567",
          lineTotal: 13.38,
          quantity: 0.56,
          unitPrice: 23.9,
          priceComparisonBasis: "unit_price",
        }),
      ]),
    );
    expect(lines.some((line) => line.itemCode === "33378")).toBe(false);
    expect(lines.filter((line) => line.itemCode === "19064855")).toHaveLength(1);
    expect(lines.filter((line) => line.lineTotal > 0)).toHaveLength(14);
  });

  it("extracts conservative receipt totals only from payment-total rows", () => {
    expect(
      parseHebrewReceiptTotal(`
        12.40 X 3 37.20 עוגיות שוקולד ציפ 8410376037883
        20.90 X 2 41.80 גולבו ללא גלוטן 8410376061772
        327.00 : לתשלום
      `),
    ).toBe(327);

    expect(
      parseHebrewReceiptTotal(`
        47.70
        ל ת ש ל ו ם :
      `),
    ).toBe(47.7);

    expect(
      parseHebrewReceiptTotal(`
        לתשלום
        15.90 7290117264492
        15.90 7290117264492
        15.90 7290117264492
        47.70
        47.70
        0.00
      `),
    ).toBe(47.7);

    expect(
      parseHebrewReceiptTotal(`
        גילוח גיל 7702018981564 14.90
        לתשלום 14.99
        502.33
        מזומן
      `),
    ).toBe(502.33);

    expect(
      parseHebrewReceiptTotal(`
        לת שלום:
        מזומן (
        עיגול חשבון
        כ פריטים 31
        5.99
        14.99
        10.49
        16.90
        10.90
        6.90
        18.90
        17.90
        582.33
        600.00
        -0.03
        -17.70
      `),
    ).toBe(582.33);

    expect(
      parseHebrewReceiptTotal(`
        15.90 7290117264492
        15.90 7290117264492
        15.90 7290117264492
        ל ת ש ל ו ם :
      `),
    ).toBeNull();

    expect(
      parseHebrewReceiptTotal(`
        47.70
        סה"כ פריטים 3
      `),
    ).toBeNull();
  });
});

describe("extractSanitizedReceiptHeaderText", () => {
  it("returns only fixed selected-store hints for supported OCR headers", () => {
    expect(
      extractSanitizedReceiptHeaderText(`
        רמי לוי שיווק השקמה
        סניף רמת החייל
        דבורה הנביאה 127 תל אביב
        טלפון 03-1234567
        8410376037883 עוגיות שוקולד ציפ 37.20
      `),
    ).toBe("rami_levy selected_store_id 055");

    expect(
      extractSanitizedReceiptHeaderText(`
        שופרסל שלי
        רחוב הרואה 152 רמת גן
        חשבונית / קבלה 02343002588226
        חלב תנובה 7290004131074 7.35
      `),
    ).toBe("shufersal selected_store_id 179");
  });

  it("keeps unsupported or chain-only receipt headers out of store evidence", () => {
    expect(
      extractSanitizedReceiptHeaderText(`
        חצי חינם
        רחוב לא רלוונטי 15
        8410376037883 עוגיות שוקולד ציפ 37.20
      `),
    ).toBeNull();

    expect(
      extractSanitizedReceiptHeaderText(`
        רמי לוי שיווק השקמה
        סניף אחר 034
        7290012345678 מוצר בדיקה 9.90
      `),
    ).toBe("rami_levy chain_only");

    expect(
      extractSanitizedReceiptHeaderText(`
        קרפור
        סניף אשקלון
        35000458360 קולגייט אופטיק וויט 22.80
      `),
    ).toBe("carrefour chain_only");

    expect(
      extractSanitizedReceiptHeaderText(`
        קרפור ושופרסל
        7290012345678 מוצר בדיקה 9.90
      `),
    ).toBeNull();
  });

  it("returns chain-only context for Osher Ad receipt headers", () => {
    expect(
      extractSanitizedReceiptHeaderText(`
        אושר עד
        סניף בני ברק
        1502 מלפפון 8.00
      `),
    ).toBe("osher_ad chain_only");

    expect(
      extractSanitizedReceiptHeaderText(`
        Osher Ad
        Receipt
        1502 cucumber 8.00
      `),
    ).toBe("osher_ad chain_only");

    expect(
      extractSanitizedReceiptHeaderText(`
        אושר עד ושופרסל
        7290012345678 מוצר בדיקה 9.90
      `),
    ).toBeNull();
  });

  it("returns chain-only context for Tiv Taam receipt headers", () => {
    expect(
      extractSanitizedReceiptHeaderText(`
        טיב טעם
        סניף רמת החייל
        12345678 מוצר פרטי טיב 8.00
      `),
    ).toBe("tiv_taam chain_only");

    expect(
      extractSanitizedReceiptHeaderText(`
        TivTaam
        Receipt
        12345678 private item 8.00
      `),
    ).toBe("tiv_taam chain_only");

    expect(
      extractSanitizedReceiptHeaderText(`
        טיב טעם ושופרסל
        7290012345678 מוצר בדיקה 9.90
      `),
    ).toBeNull();
  });
});

function layoutToken(
  text: string,
  left: number,
  top: number,
  right: number,
  bottom: number,
) {
  return {
    text,
    pageIndex: 0,
    confidence: 0.92,
    boundingBox: {
      pageRelative: { left, top, right, bottom },
    },
  };
}
