import type {
  InsightPointerApprovedCopy,
  InsightPointerSpec,
  InsightPointerTokenGroup,
} from "./insight-pointer-proof";

import type { GeneratedInsightReasonCategory } from "./insight-family-key";
import type {
  SemanticPointerClause,
  SemanticPointerTermMatcher,
  SemanticPointerV2Spec,
} from "./semantic-pointer-classifier";

type ExpandedSpecInput = {
  pointerId: string;
  displayTerm: string;
  reasonCategory: GeneratedInsightReasonCategory;
  requiredTokenGroups: InsightPointerTokenGroup[];
  ambiguousTokenGroups?: InsightPointerTokenGroup[];
  semanticV2?: SemanticPointerV2Spec;
  notes: string;
};

function group(token: string, variants: string[] = []): InsightPointerTokenGroup {
  return { token, variants };
}

function spec(input: ExpandedSpecInput): InsightPointerSpec {
  return {
    ambiguousTokenGroups: input.ambiguousTokenGroups ?? [],
    displayTerm: input.displayTerm,
    notes: input.notes,
    pointerId: input.pointerId,
    reasonCategory: input.reasonCategory,
    requiredTokenGroups: input.requiredTokenGroups,
    requiredTokens: input.requiredTokenGroups.map((tokenGroup) => tokenGroup.token),
    ...(input.semanticV2 ? { semanticV2: input.semanticV2 } : {}),
  };
}

function semanticClause(
  clauseId: string,
  ...matchers: SemanticPointerTermMatcher[]
): SemanticPointerClause {
  return {
    clauseId,
    anyOf: matchers.map((matcher) => ({ allOf: [matcher] })),
  };
}

function explicitVariants(...variants: string[]): SemanticPointerTermMatcher {
  return { operator: "explicit_variants", variants };
}

function negativeHebrewPrefixes(
  baseToken: string,
  ...prefixes: string[]
): SemanticPointerTermMatcher {
  return { baseToken, operator: "hebrew_prefixed_token", prefixes };
}

export const INSIGHT_POINTER_EXPANDED_SPECS: InsightPointerSpec[] = [
  spec({
    ambiguousTokenGroups: [
      group("מגבונים", ["מגבון", "מגבונים"]),
      group("פנים"),
      group("בטעם"),
      group("מיונז"),
    ],
    displayTerm: "מים",
    notes: "Bottled/mineral water only; generic water words in wipes, cosmetics, and flavors stay out.",
    pointerId: "bottled_water",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("מים", ["מים", "מי"]),
      group("מים מינרליים", [
        "מינרליים",
        "מינרלים",
        "מינרלי",
        "בקבוק",
        "בקבוקי",
        "שישיה",
        "שישייה",
        "שישיית",
        "נביעות",
        "נביעות+",
        "עין",
        "עדן",
        "ליטר",
        "ליטרים",
      ]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("סירופ"),
      group("תרכיז"),
      group("אנרגיה"),
    ],
    displayTerm: "משקאות מוגזים",
    notes: "Carbonated soft drinks and soda brands; syrups and energy drinks stay reviewable.",
    pointerId: "carbonated_drinks",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("מוגזים", [
        "מוגז",
        "מוגזים",
        "סודה",
        "קולה",
        "קוקה",
        "פפסי",
        "ספרייט",
        "פאנטה",
        "שוופס",
        "קינלי",
        "מירינדה",
        "פיוזטי",
        "7up",
      ]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [group("חציל", ["חציל", "חצילים"])],
    displayTerm: "ביצים",
    notes: "Egg packs and egg products; eggplant strings stay out.",
    pointerId: "eggs",
    reasonCategory: "agricultural_policy",
    requiredTokenGroups: [group("ביצים", ["ביצה", "ביצים"])],
  }),
  spec({
    ambiguousTokenGroups: [
      group("פירורי", ["פירורי", "פירורים"]),
      group("קרוטונים"),
      group("לחמניה", ["לחמניה", "לחמניות"]),
    ],
    displayTerm: "לחם",
    notes: "Bread loaves and challah; crumbs, croutons, and rolls stay separate.",
    pointerId: "bread",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("לחם", ["לחם", "כיכר", "חלה", "חלות"])],
  }),
  spec({
    displayTerm: "פיתות",
    notes: "Pita packs and pita variants.",
    pointerId: "pita",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("פיתות", ["פיתה", "פיתות"])],
  }),
  spec({
    ambiguousTokenGroups: [
      group("פריכיות", ["פריכית", "פריכיות"]),
      group("חטיף", ["חטיף", "חטיפים"]),
      group("קרקר", ["קרקר", "קרקרים"]),
      group("חומץ"),
    ],
    displayTerm: "אורז",
    notes: "Rice bags and cooking rice; rice cakes/snacks and vinegar stay reviewable.",
    pointerId: "rice",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("אורז")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("רוטב", ["רוטב", "רטבים"]),
      group("סלט"),
    ],
    displayTerm: "פסטה",
    notes: "Dry pasta shapes; pasta sauces stay separate.",
    pointerId: "pasta",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("פסטה", [
        "פסטה",
        "ספגטי",
        "ספגטיני",
        "מקרוני",
        "פנה",
        "פטוציני",
        "לינגוויני",
        "פארפלה",
        "פוזילי",
        "ניוקי",
      ]),
    ],
  }),
  spec({
    displayTerm: "פתיתים",
    notes: "Ptitim products.",
    pointerId: "ptitim",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("פתיתים")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("עוגה", ["עוגה", "עוגת", "עוגות"]),
      group("עוגיות", ["עוגיה", "עוגיות"]),
      group("גלידה"),
      group("דגנים"),
      group("חטיף", ["חטיף", "חטיפים"]),
      group("ממרח"),
    ],
    displayTerm: "שוקולד",
    notes: "Chocolate bars/tablets; flavor-only desserts and spreads stay reviewable.",
    pointerId: "chocolate",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("שוקולד", ["שוקולד", "שוקולדית"])],
  }),
  spec({
    displayTerm: "קטשופ",
    notes: "Ketchup bottles and packs.",
    pointerId: "ketchup",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("קטשופ")],
  }),
  spec({
    ambiguousTokenGroups: [group("גביע", ["גביע", "גביעי"])],
    displayTerm: "גלידה",
    notes: "Ice cream tubs, bars, popsicles, and frozen treats.",
    pointerId: "ice_cream",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("גלידה", ["גלידה", "גלידות", "שלגון", "שלגונים", "ארטיק", "קרחון"]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("סלמי"),
      group("נקניק", ["נקניק", "נקניקיות"]),
      group("פפרוני"),
    ],
    displayTerm: "תה",
    notes: "Tea bags and herbal infusions; deli products that tokenize as tea stay out.",
    pointerId: "tea",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("תה", ["תה", "תיונים", "חליטה", "חליטות", "צאי"])],
  }),
  spec({
    ambiguousTokenGroups: [group("חציל", ["חציל", "חצילים"])],
    displayTerm: "מיונז",
    notes: "Mayonnaise products; prepared salads in mayo stay reviewable.",
    pointerId: "mayonnaise",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("מיונז")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("טונה"),
      group("תרסיס"),
      group("ספריי"),
    ],
    displayTerm: "שמן קנולה",
    notes: "Cooking canola oil; tuna-in-oil and oil sprays stay out.",
    pointerId: "canola_oil",
    reasonCategory: "retail_markup",
    requiredTokenGroups: [group("שמן", ["שמן", "בשמן"]), group("קנולה")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("גרגרים", ["גרגר", "גרגרים"]),
      group("קמח"),
      group("פריכיות", ["פריכית", "פריכיות"]),
      group("חטיף", ["חטיף", "חטיפים"]),
      group("בורגול"),
    ],
    displayTerm: "חומוס",
    notes: "Prepared hummus tubs and salads; chickpea grains/snacks stay reviewable.",
    pointerId: "hummus",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("חומוס")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("נוזל"),
      group("מרכך"),
      group("קפסולות", ["קפסולה", "קפסולות"]),
    ],
    displayTerm: "אבקת כביסה",
    notes: "Laundry powder products; liquids, softeners, and capsules stay separate.",
    pointerId: "laundry_powder",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("כביסה"), group("אבקת", ["אבקה", "אבקת"])],
  }),
  spec({
    displayTerm: "נוזל למדיח",
    notes: "Dishwasher liquids/tablets/capsules and adjacent dishwasher consumables.",
    pointerId: "dishwasher_detergent",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("למדיח", ["למדיח", "מדיח"]),
      group("נוזל", [
        "נוזל",
        "טבליות",
        "טבליה",
        "קפסולות",
        "קפסולה",
        "ג׳ל",
        "ג'ל",
        "מלח",
        "מבריק",
      ]),
    ],
  }),
  spec({
    displayTerm: "דאורדורנט",
    notes: "Deodorant sprays, sticks, and roll-ons.",
    pointerId: "deodorant",
    reasonCategory: "regulatory_standard",
    requiredTokenGroups: [
      group("דאורדורנט", [
        "דאורדורנט",
        "דאודורנט",
        "דיאודורנט",
        "דאודרנט",
        "רולאון",
        "רול",
        "סטיק",
      ]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("מרכך"),
      group("מסכה", ["מסכה", "מסכת"]),
      group("קרם"),
    ],
    displayTerm: "שמפו",
    notes: "Shampoo products; conditioners and hair masks stay reviewable.",
    pointerId: "shampoo",
    reasonCategory: "regulatory_standard",
    requiredTokenGroups: [group("שמפו")],
  }),
  spec({
    displayTerm: "אקנומיקה",
    notes: "Bleach/אקונומיקה cleaning products.",
    pointerId: "bleach",
    reasonCategory: "regulatory_standard",
    requiredTokenGroups: [group("אקונומיקה", ["אקונומיקה", "אקנומיקה"])],
  }),
  spec({
    ambiguousTokenGroups: [group("תירס")],
    displayTerm: "שניצל קפוא",
    notes: "Frozen chicken schnitzel; corn schnitzel has its own pointer.",
    pointerId: "frozen_schnitzel",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("שניצל", ["שניצל", "שניצלים"])],
  }),
  spec({
    displayTerm: "שניצל תירס",
    notes: "Corn schnitzel products.",
    pointerId: "corn_schnitzel",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("שניצל", ["שניצל", "שניצלים"]), group("תירס")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("רסק"),
      group("קפוא", ["קפוא", "קפואה", "קפואים", "קפואות"]),
      group("טרי", ["טרי", "טריה"]),
      group("חטיף", ["חטיף", "חטיפים"]),
    ],
    displayTerm: "קופסת שימורים",
    notes: "Canned shelf-stable food only; fresh/frozen forms stay out.",
    pointerId: "canned_food",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("שימורים", [
        "שימורים",
        "שימורי",
        "קופסת",
        "קופסה",
        "פחית",
        "משומר",
        "משומרת",
      ]),
      group("מזון משומר", [
        "תירס",
        "אפונה",
        "שעועית",
        "עגבניות",
        "עגבניה",
        "זיתים",
        "פטריות",
        "חומוס",
        "מלפפון",
        "מלפפונים",
        "אננס",
        "אפרסק",
        "טונה",
        "סרדינים",
        "רסק",
      ]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("כוס", ["כוס", "כוסות"]),
      group("שמרים"),
    ],
    displayTerm: "בירה",
    notes: "Beer bottles, cans, and packs.",
    pointerId: "beer",
    reasonCategory: "import_tax",
    requiredTokenGroups: [group("בירה", ["בירה", "ביר"])],
  }),
  spec({
    ambiguousTokenGroups: [
      group("לבן", ["לבן", "לבנה"]),
      group("רוזה"),
      group("מבעבע"),
    ],
    displayTerm: "יין אדום",
    notes: "Red wine products by color or common red varietals.",
    pointerId: "red_wine",
    reasonCategory: "import_tax",
    requiredTokenGroups: [
      group("יין", ["יין", "יינות"]),
      group("יין אדום", [
        "אדום",
        "אדומה",
        "מרלו",
        "קברנה",
        "שיראז",
        "מלבק",
        "פינו",
        "קיאנטי",
      ]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("אדום", ["אדום", "אדומה"]),
      group("מרלו"),
      group("קברנה"),
      group("שיראז"),
    ],
    displayTerm: "יין לבן",
    notes: "White wine products by color or common white varietals.",
    pointerId: "white_wine",
    reasonCategory: "import_tax",
    requiredTokenGroups: [
      group("יין", ["יין", "יינות"]),
      group("יין לבן", [
        "לבן",
        "לבנה",
        "שרדונה",
        "סוביניון",
        "ריזלינג",
        "גוורצטרמינר",
        "מוסקט",
        "קולומברד",
      ]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("טונה"),
      group("דגני"),
      group("חטיף", ["חטיף", "חטיפים"]),
      group("רוטב", ["רוטב", "רטבים"]),
      group("חתול", ["חתול", "חתולים"]),
      group("כלב", ["כלב", "כלבים"]),
      group("גפילטע"),
      group("קציצות", ["קציצה", "קציצות"]),
      group("סכו"),
    ],
    displayTerm: "דג קפוא",
    notes: "Frozen fish and fish fillets; tuna, pet food, utensils, and prepared patties stay out.",
    pointerId: "frozen_fish",
    reasonCategory: "import_tax",
    requiredTokenGroups: [
      group("דג", [
        "דג",
        "דגים",
        "פילה",
        "סלמון",
        "אמנון",
        "מושט",
        "בקלה",
        "נסיכת",
        "הליבוט",
      ]),
    ],
    semanticV2: {
      classifierVersion: "semantic_v2",
      identityClauses: [
        semanticClause(
          "fish_identity",
          explicitVariants(
            "דג",
            "דגים",
            "דגי",
            "סלמון",
            "סלומון",
            "אמנון",
            "מושט",
            "בקלה",
            "נסיכת הנילוס",
            "הליבוט",
            "לברק",
            "אלתית",
            "סול",
            "פורל",
          ),
        ),
      ],
      requiredContextClauses: [
        semanticClause(
          "frozen_state",
          explicitVariants("קפוא", "קפואה", "קפואים", "קפואות"),
        ),
      ],
      negativeContextClauses: [
        semanticClause(
          "cereal_or_grain",
          explicitVariants("דגנים", "דגני", "דגני בוקר"),
        ),
        semanticClause(
          "poultry",
          explicitVariants("עוף", "עופות", "הודו"),
        ),
        semanticClause(
          "pet_food",
          explicitVariants(
            "חתול",
            "חתולים",
            "כלב",
            "כלבים",
            "מזון לחיות",
            "מזון לבעלי חיים",
            "בעלי חיים",
            "חיות מחמד",
          ),
          negativeHebrewPrefixes("חתול", "ל", "ול"),
          negativeHebrewPrefixes("חתולים", "ל", "ול"),
          negativeHebrewPrefixes("כלב", "ל", "ול"),
          negativeHebrewPrefixes("כלבים", "ל", "ול"),
        ),
        semanticClause(
          "sauce_or_soup",
          explicitVariants("רוטב", "רטבים", "מרק", "תיבול", "תבלין"),
          negativeHebrewPrefixes("רוטב", "ב", "וב"),
        ),
        semanticClause(
          "prepared_fish",
          explicitVariants(
            "קציצה",
            "קציצות",
            "גפילטע",
            "ממרח",
            "קוויאר",
            "ביצי דגים",
            "ביצי דג",
            "אצבעות דג",
            "שניצל דג",
            "נאגטס דג",
            "טחון",
            "טחונה",
            "טחונים",
            "טחונות",
            "מעובד",
            "מעובדת",
            "מעובדים",
            "מעובדות",
            "מצופה",
            "ציפוי",
            "טמפורה",
            "צמחי",
            "טבעוני",
          ),
        ),
        semanticClause(
          "tuna_or_canned",
          explicitVariants("טונה", "שימורים", "שימורי"),
        ),
        semanticClause(
          "fresh_smoked_or_preserved",
          explicitVariants(
            "טרי",
            "טרייה",
            "טריים",
            "טריות",
            "מעושן",
            "מעושנת",
            "כבוש",
            "כבושה",
            "מלוח",
            "מלוחה",
            "מומלח",
            "מומלחת",
            "מומלחים",
            "מומלחות",
            "מופשר",
            "מופשרת",
            "מופשרים",
            "מופשרות",
            "מצונן",
            "מצוננת",
            "מצוננים",
            "מצוננות",
          ),
        ),
        semanticClause(
          "flavor_only",
          explicitVariants("טעם", "בטעם", "חטיף", "חטיפים", "בניחוח"),
        ),
      ],
    },
  }),
  spec({
    ambiguousTokenGroups: [
      group("רוטב", ["רוטב", "רטבים"]),
      group("שימורים", ["שימורים", "שימורי"]),
      group("חטיף", ["חטיף", "חטיפים"]),
      group("מרק"),
      group("קרקר", ["קרקר", "קרקרים"]),
      group("איולי"),
    ],
    displayTerm: "ירקות",
    notes: "Fresh or frozen vegetable products; sauces, canned food, snacks, and prepared condiments stay reviewable.",
    pointerId: "vegetables",
    reasonCategory: "agricultural_policy",
    requiredTokenGroups: [
      group("ירקות", [
        "ירקות",
        "עגבניה",
        "עגבנייה",
        "עגבניות",
        "מלפפון",
        "מלפפונים",
        "פלפל",
        "פלפלים",
        "גזר",
        "קישוא",
        "קישואים",
        "בצל",
        "תפוחי",
        "אדמה",
        "כרוב",
        "חסה",
        "ברוקולי",
        "כרובית",
        "חציל",
        "בטטה",
      ]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("מיץ", ["מיץ", "מיצים"]),
      group("משקה", ["משקה", "משקאות"]),
      group("ריבה", ["ריבה", "ריבות"]),
      group("יוגורט"),
      group("עוגה", ["עוגה", "עוגת", "עוגות"]),
      group("רחצה"),
      group("רצפה"),
      group("פיוז"),
    ],
    displayTerm: "פירות",
    notes: "Fresh fruit products; juices, drinks, jams, yogurts, cakes, and fragrances stay reviewable.",
    pointerId: "fruits",
    reasonCategory: "agricultural_policy",
    requiredTokenGroups: [
      group("פירות", [
        "פירות",
        "תפוח",
        "תפוחים",
        "אגס",
        "אגסים",
        "אפרסק",
        "אפרסקים",
        "נקטרינה",
        "נקטרינות",
        "שזיף",
        "שזיפים",
        "אבטיח",
        "מלון",
        "בננה",
        "בננות",
        "תפוז",
        "תפוזים",
        "קלמנטינה",
        "קלמנטינות",
        "מנגו",
        "אננס",
        "ענבים",
      ]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("מיץ", ["מיץ", "מיצים"]),
      group("משקה", ["משקה", "משקאות"]),
      group("יין"),
      group("בטעם"),
      group("רחצה"),
      group("דאודורנט", ["דאודורנט", "דאורדורנט"]),
      group("אבקה"),
      group("ערק"),
      group("צימוקים", ["צימוק", "צימוקים"]),
    ],
    displayTerm: "ענבים",
    notes: "Fresh grapes; grape drinks, wine, flavors, cosmetics, and raisins stay reviewable.",
    pointerId: "grapes",
    reasonCategory: "agricultural_policy",
    requiredTokenGroups: [group("ענבים", ["ענב", "ענבים"])],
  }),
  spec({
    displayTerm: "קוטג'",
    notes: "Cottage cheese cups and packs by common Hebrew spellings.",
    pointerId: "cottage_cheese",
    reasonCategory: "government_or_regulation",
    requiredTokenGroups: [group("קוטג", ["קוטג", "קוטג׳", "קוטג'"])],
  }),
  spec({
    ambiguousTokenGroups: [
      group("פטריות", ["פטריה", "פטריות"]),
      group("רוטב", ["רוטב", "רטבים"]),
      group("מרק", ["מרק", "מרקים"]),
      group("בטעם"),
    ],
    displayTerm: "שמנת",
    notes: "Dairy cream products; flavored sauces and soups stay reviewable.",
    pointerId: "cream",
    reasonCategory: "government_or_regulation",
    requiredTokenGroups: [group("שמנת")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("אבקה", ["אבקה", "אבקת"]),
      group("עוגה", ["עוגה", "עוגת", "עוגות"]),
      group("עוגיות", ["עוגיה", "עוגיות"]),
      group("שוקולד"),
    ],
    displayTerm: "שוקו",
    notes: "Ready-to-drink chocolate milk products; cocoa powder and baked goods stay reviewable.",
    pointerId: "chocolate_milk",
    reasonCategory: "government_or_regulation",
    requiredTokenGroups: [group("שוקו")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("דייסה"),
      group("קוואקר"),
      group("גרנולה"),
      group("עוגיות", ["עוגיה", "עוגיות"]),
      group("חטיף", ["חטיף", "חטיפים"]),
    ],
    displayTerm: "משקה שיבולת שועל",
    notes: "Oat drinks only; oats as cereals, snacks, and baked goods stay reviewable.",
    pointerId: "oat_drink",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("שיבולת"), group("שועל")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("רוטב", ["רוטב", "רטבים"]),
      group("טופו"),
      group("שניצל", ["שניצל", "שניצלים"]),
      group("חטיף", ["חטיף", "חטיפים"]),
      group("מעדן", ["מעדן", "מעדנים"]),
    ],
    displayTerm: "משקה סויה",
    notes: "Soy milk/drink cartons; soy sauces, tofu, prepared foods, and desserts stay reviewable.",
    pointerId: "soy_drink",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("סויה"),
      group("משקה", ["משקה", "משקאות", "חלב"]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("פסטרמה"),
      group("נקניק", ["נקניק", "נקניקיות"]),
      group("שניצל", ["שניצל", "שניצלים"]),
      group("סלט", ["סלט", "סלטים"]),
      group("בטעם"),
    ],
    displayTerm: "חזה עוף",
    notes: "Raw chicken breast products; prepared slices, schnitzels, salads, and flavors stay reviewable.",
    pointerId: "chicken_breast",
    reasonCategory: "agricultural_policy",
    requiredTokenGroups: [group("חזה"), group("עוף")],
  }),
  spec({
    ambiguousTokenGroups: [
      group("צמחוני", ["צמחוני", "צמחונית"]),
      group("טבעוני", ["טבעוני", "טבעונית"]),
      group("סויה"),
      group("המבורגר", ["המבורגר", "המבורגרים"]),
      group("קבב"),
    ],
    displayTerm: "בשר טחון",
    notes: "Ground meat by common beef/veal/lamb terms; plant-based and prepared patties stay reviewable.",
    pointerId: "ground_meat",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("בשר", ["בשר", "בקר", "עגל", "טלה"]),
      group("טחון", ["טחון", "טחונה"]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("הודו"),
      group("שווארמה"),
      group("סלט", ["סלט", "סלטים"]),
    ],
    displayTerm: "כרעיים",
    notes: "Chicken legs, thighs, and drumsticks; turkey and prepared dishes stay reviewable.",
    pointerId: "chicken_legs",
    reasonCategory: "agricultural_policy",
    requiredTokenGroups: [
      group("עוף"),
      group("כרעיים", ["כרעיים", "כרע", "ירכיים", "ירך", "שוקיים", "שוק"]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("בצק"),
      group("פיצה"),
      group("טבעוני", ["טבעוני", "טבעונית"]),
      group("צמחוני", ["צמחוני", "צמחונית"]),
    ],
    displayTerm: "נקניקיות",
    notes: "Meat sausage products; pastries, pizzas, and plant-based variants stay reviewable.",
    pointerId: "sausages",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("נקניקיות", ["נקניקיה", "נקניקיות"])],
  }),
  spec({
    displayTerm: "פסטרמה",
    notes: "Pastrami and sliced pastrami products.",
    pointerId: "pastrami",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("פסטרמה")],
  }),
  spec({
    displayTerm: "בורקס",
    notes: "Burekas and borekitas products.",
    pointerId: "burekas",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("בורקס", ["בורקס", "בורקיטס"])],
  }),
  spec({
    ambiguousTokenGroups: [group("לחמניה", ["לחמניה", "לחמניות"])],
    displayTerm: "בייגלה",
    notes: "Pretzel snacks and bagel-shaped snack products; bakery rolls stay reviewable.",
    pointerId: "pretzels",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("בייגלה", ["בייגלה", "ביגלה", "בייגל", "בייגלים"])],
  }),
  spec({
    ambiguousTokenGroups: [
      group("רצפה"),
      group("מטבח"),
      group("אמבטיה"),
      group("שירותים"),
      group("משקפיים"),
      group("מסיר"),
    ],
    displayTerm: "מגבונים לחים",
    notes: "Wet wipes for personal/baby use; cleaning and specialist wipes stay reviewable.",
    pointerId: "wet_wipes",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("מגבונים", ["מגבון", "מגבונים"])],
  }),
  spec({
    ambiguousTokenGroups: [
      group("קטשופ"),
      group("רוטב", ["רוטב", "רטבים"]),
      group("מרק", ["מרק", "מרקים"]),
    ],
    displayTerm: "רסק עגבניות",
    notes: "Tomato paste products; ketchup, sauces, and soups stay reviewable.",
    pointerId: "tomato_paste",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      group("רסק"),
      group("עגבניות", ["עגבניה", "עגבנייה", "עגבניות"]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("מברשת", ["מברשת", "מברשות"]),
      group("חוט"),
      group("מי", ["מי", "מים"]),
    ],
    displayTerm: "משחת שיניים",
    notes: "Toothpaste products; brushes, floss, and mouthwash stay reviewable.",
    pointerId: "toothpaste",
    reasonCategory: "regulatory_standard",
    requiredTokenGroups: [
      group("משחת", ["משחת", "משחה"]),
      group("שיניים", ["שיניים", "שן"]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("ידיים", ["יד", "ידיים"]),
      group("פנים"),
      group("שמפו"),
      group("כלים"),
      group("כביסה"),
      group("קרם"),
    ],
    displayTerm: "תחליב רחצה",
    notes: "Body wash/shower soap products; hand, face, hair, laundry, and dish products stay reviewable.",
    pointerId: "body_wash",
    reasonCategory: "regulatory_standard",
    requiredTokenGroups: [
      group("רחצה", ["רחצה", "מקלחת"]),
      group("תחליב", ["תחליב", "סבון", "אלסבון", "ג'ל", "ג׳ל"]),
    ],
  }),
  spec({
    ambiguousTokenGroups: [
      group("תערובת", ["תערובת", "תערובות"]),
      group("עוגה", ["עוגה", "עוגת", "עוגות"]),
      group("פנקייק"),
      group("בלילה"),
      group("פירורי", ["פירורי", "פירורים"]),
    ],
    displayTerm: "קמח",
    notes: "Flour bags and flour products; baking mixes and crumbs stay reviewable.",
    pointerId: "flour",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [group("קמח", ["קמח", "קמחים"])],
  }),
];

export const INSIGHT_POINTER_EXPANDED_APPROVED_COPY: InsightPointerApprovedCopy[] = [
  {
    displayTerm: "מים",
    insightText:
      "שישיית מים מינרליים עולה מספר דו ספרתי של שקלים, בעוד ליטר מהברז עולה אגורה. אותו מתכון. מילא זה - הממשלה משאירה מכסים ותקנות נוקשות שחוסמות יבוא זול מאירופה, ומגנה על הדואופול של התאגידים ששולטים במותגים ומאפשרות להם להעלות מחירים בעשרות אחוזים בלי תחרות אמיתית.",
    pointerId: "bottled_water",
  },
  {
    displayTerm: "משקאות מוגזים",
    insightText:
      "אחרי זינוק של כמעט 50% ומעלה בשנים האחרונות המחיר של המשקאות המוגזים עושה לנו גזים. הממשלה משאירה חסמי יבוא ורגולציה כבדה שחוסמים תחרות זולה מחו\"ל ומגנים על כמה תאגידים ששולטים ב-90% מהשוק. הפוליטיקאים מעדיפים לא לשבור את הריכוזיות כדי לא להרגיז את הלוביסטים, ואנחנו מרוקנים את הארנק בכל קנייה.",
    pointerId: "carbonated_drinks",
  },
  {
    displayTerm: "ביצים",
    insightText:
      "גם אחרי גל ההתייקרויות באירופה ביצה עדיין עולה שם חצי. אז למה שילמת כל כך הרבה יותר עכשיו? כי הממשלה שומרת על שיטת מכסות ייצור סגורה ומכסי מגן כבדים שמונעים תחרות ומגנים על בעלי המכסות (ניחוש אחד לאיזה מפלגה הם מקושרים). ובזמן שלהם רועדות הביצים אנחנו משלמים כפול על החביתה",
    pointerId: "eggs",
  },
  {
    displayTerm: "לחם",
    insightText:
      "קמח, מים וקצת שמרים - אז איך כיכר לחם ממוצעת עולה 9-10 שקלים ל-500 גרם? זה יותר מפי שניים מאותו לחם בארה\"ב. הממשלה מחייבת טחנות הקמח לקנות חיטה מקומית במחיר מופקע, ומשאירה ריכוזיות כבדה בייצור ובקמעונאות שחוסמת יבוא תחרותי ומשאירה את המחירים גבוהים גם כשהחיטה בעולם זולה. אז על הלחם הזה מורחים אותנו טוב טוב.",
    pointerId: "bread",
  },
  {
    displayTerm: "פיתות",
    insightText:
      "קמח, מים וקצת שמרים - אז איך חבילת פיתות עולה יותר מבכל אירופה. והאירופאים אפילו לא כזה בקטע של פיתות. הממשלה מחייבת טחנות הקמח לקנות חיטה מקומית במחיר מופקע, ומשאירה ריכוזיות כבדה בייצור ובקמעונאות שחוסמת יבוא תחרותי ומשאירה את המחירים גבוהים גם כשהחיטה בעולם זולה. כל דיבור על רפורמה נמעך לפיתה עיראקית.",
    pointerId: "pita",
  },
  {
    displayTerm: "אורז",
    insightText:
      "אורז הוא גרגר פשוט שגדל בחצי עולם, לא מנת ריזוטו במסעדת שף. הוא מגיע לכאן כקומודיטי, ואז על המדף פתאום מקבל שם משפחה, סיפור מותג ומחיר עם ביטחון עצמי. הבעיה היא מדף נוח מדי למותגים החזקים, מעט מדי חלופות זולות שמקבלות מקום אמיתי, ורשתות שיודעות שאף אחד לא יפתח השוואת מחירים באמצע סיר מג׳דרה. אז אנחנו משלמים על גרגר — ומקבלים חשבון שתופח כמו אורז בלי מכסה.",
    pointerId: "rice",
  },
  {
    displayTerm: "פסטה",
    insightText:
      "פסטה זה קמח קשה ומים, מיובש בצורת צינור. לא המצאה רפואית. אבל חבילת ספגטי בסיסית יודעת להגיע למדף עם מחיר של “מייד אין איטליה” גם כשהרעיון הוא פשוט: לזרוק למים רותחים. יבואנים רשמיים, מותגים חזקים ושטחי מדף צפופים משאירים פחות חמצן לחלופות זולות. הממשלה מבטיחה לפתוח את השוק, אבל בינתיים מוכרת לנו לוקשים — ועוד במחיר מופקע.",
    pointerId: "pasta",
  },
  {
    displayTerm: "פתיתים",
    insightText:
      "מוצר ילדות שעולה כמעט כלום לייצר ועדיין משחילים אותנו עליו. בשוק הזה יש שם אחד גדול ששולט על המדף ולא נותן לאף מתחרה לנשום. אין פה בעיה של חומר גלם יקר ואין תירוץ של יבוא חסום - זו ריכוזיות נטו, חברה אחת שמכתיבה מחיר כי היא יכולה.",
    pointerId: "ptitim",
  },
  {
    displayTerm: "שוקולד",
    insightText:
      "שוקולד של 100 גרם הפך מפרס קטן לקנס קטן. גם כשמחירי הקקאו עולים, עדיין קשה להסביר למה נחמה חומה בסיסית מטפסת לדו־ספרתי כאילו כל קובייה עברה בידוק ביטחוני. זה לא רק קקאו; זה יבוא מסורבל, כשרות, מדף צפוף, מותגים חזקים ורשתות שמעדיפות תחרות רזה. התאגידים מעלים סוכר, הפוליטיקאים מעלים כתפיים, ואנחנו עומדים מול המדף ומגלים שהדבר היחיד שנמס באמת הוא האומץ לטפל בזה.",
    pointerId: "chocolate",
  },
  {
    displayTerm: "קטשופ",
    insightText:
      "קטשופ זה רסק עגבניות עם סוכר וחומץ, לא סרום אנטי־אייג׳ינג. מוצר בסיסי שאמור לעלות כמה שקלים, אבל אצלנו כל לחיצה על הבקבוק מרגישה כמו עסקת תשלומים. הבעיה היא מדף שמעדיף מותגים חזקים, יבוא שלא תמיד מקבל מסלול קל, ורשתות שיודעות שילדים לא טובלים צ׳יפס במדיניות תחרות. המדינה קוראת לזה הגנה על תעשייה מקומית; בקופה זה נראה יותר כמו הגנה על מי שכבר יושב על המדף. אנחנו טובלים צ׳יפס — והכיס טובע.",
    pointerId: "ketchup",
  },
  {
    displayTerm: "גלידה",
    insightText:
      "חלב, סוכר, קצת שומן - וקופסה משפחתית שעולה לך כמו ארוחה שלמה. אבל הנה הקטע שבאמת מעלה את לחץ הדם: חצי ממה שאתה קונה שם זה אוויר. היצרנים מקציפים לתוך הקופסה כמות מטורפת של אוויר, ככה שאתה משלם על נפח ולא על משקל - קונה בלון, מקבל גלידה. ומעל הטריק הזה יושבת ריכוזיות כבדה של יצרנים בודדים ששולטים על המקפיא בסופר, וחסמי יבוא על מוצרי חלב שהממשלה מסרבת לפרק כדי לא להרגיז את המחלבות. אין תחרות אמיתית מבחוץ, אז המחיר מזנק בלי בלם.",
    pointerId: "ice_cream",
  },
  {
    displayTerm: "תה",
    insightText:
      "תה זה עלים יבשים בתוך שקית, לא תרופה נדירה מהרי ההימלאיה. באירופה שקית תה יכולה לעלות כמה אגורות לכוס, בזמן שאצלנו המדף מתנהג כאילו חברה אחת קיבלה בעלות תרבותית על הקומקום. זה לא רק עלות עלים או הובלה; זה שוק קטן, שחקן דומיננטי, רשתות שלא מזיעות ויבואנים קטנים שלא באמת מקבלים אוויר. אנחנו מוזגים מים רותחים — ומגלים שהדבר היחיד שבאמת חולטים פה הוא הארנק שלנו.",
    pointerId: "tea",
  },
  {
    displayTerm: "מיונז",
    insightText:
      "מיונז זה שמן, ביצה וחומץ, לא קרם פנים של דוכסית. באירופה הוא יכול להיות מוצר מדף זול ופשוט, אבל אצלנו הבקבוק הלבן מתנהג כאילו עבר ועדת קבלה ליישוב קהילתי. הבעיה היא לא רק מחיר השמן או הביצים; זה מדף שנשען על מותגים חזקים, מבצעים שמסתירים מחיר אמיתי, וייבוא שלא תמיד מצליח להפוך מוצר בסיסי לתחרות בסיסית. אז אנחנו מורחים שכבה דקה על הסנדוויץ׳ — ומבינים שהדבר היחיד שבאמת נמרח פה זה אנחנו.",
    pointerId: "mayonnaise",
  },
  {
    displayTerm: "שמן קנולה",
    insightText:
      "שמן קנולה זה שומן בישול בסיסי, לא דם חד־קרן בבקבוק פלסטיק. בעולם זה מוצר גנרי לטיגון שניצל, ואצלנו ליטר שמן יודע להתלבש כמו פרימיום. נכון, יש מחירי סחורות, מטבע, הובלה וכל הדרמות הרגילות — אבל איכשהו כשהעולם מתייקר זה מגיע אלינו מהר, וכשיש הקלה היא מגיעה לאט כמו קופאית שמחליפה גליל. התאגידים מטגנים מרווחים, הפוליטיקאים מטגנים לנו את השכל, ואנחנו מוזגים למחבת ומגלים שהדבר היחיד שבאמת שוחה בשמן עמוק הוא הארנק.",
    pointerId: "canola_oil",
  },
  {
    displayTerm: "חומוס",
    insightText:
      "חומוס זה גרגירים מבושלים, טחינה, מים וקצת שמן — לא מטבע קריפטו מזרח־תיכוני. הבעיה היא לא שהחומוס עצמו יקר, אלא שהסלט המוכן הפך למוצר תעשייתי עם תחפושת של אוכל ביתי. מעט שחקנים חזקים, מקררים שקשה להיכנס אליהם, מותגים שמוכרים “סבא מיפו” מתוך מפעל, ורשתות שיודעות שהישראלי לא יוותר על הקופסה ליד הפיתות. במקום לשלם על גרגירים, אנחנו משלמים על מיתוג, מקרר ונוסטלגיה בפלסטיק. ובסוף מנגבים חומוס — ומגלים ששוב ניגבו איתנו את הרצפה.",
    pointerId: "hummus",
  },
  {
    displayTerm: "אבקת כביסה",
    insightText:
      "אבקת כביסה זה סבון לבגדים, לא אבקת קסמים שמחזירה נעורים לציפה. בעולם כבר מזמן שואלים כמה עולה כביסה אחת, אבל אצלנו המדף בנוי כדי שתתבלבל: קילו, ליטר, קפסולה, “40 כביסות”, “אקסטרה פרש”, שני בחצי מחיר, שלישי ברגשות אשמה. מעל הבלגן הזה יושבים מותגים חזקים ורשתות שמרוויחות יפה מזה שאתה לא יודע להשוות. אז אנחנו סוחבים הביתה דלי כימיקלים, מחכים לריח של “אלפיני פרש”, ומגלים שהדבר היחיד שבאמת עבר סחיטה הוא החשבון שלנו.",
    pointerId: "laundry_powder",
  },
  {
    displayTerm: "נוזל למדיח",
    insightText:
      "נוזל למדיח זה סבון אגרסיבי בבקבוק, לא חומר שממיס את החסכונות. הטריק הוא “כמה יצא לי הדחה” — שאלה שאף אחד על המדף לא ממהר לענות עליה. בקבוק גדול, פקק עמום, מינון נזיל, ואז עוד מלח, עוד מבריק, עוד מסיר אבנית, כאילו פתחת מעבדה מתחת לכיור. החברות מוכרות ריח לימון ו“ברק יהלום”, הרשתות מוכרות מבצע שמסתיר מחיר להדחה, ואנחנו פותחים מדיח נקי ומגלים ששוב רחצו לנו את הארנק.",
    pointerId: "dishwasher_detergent",
  },
  {
    displayTerm: "דאורדורנט",
    insightText:
      "דאודורנט זה תרסיס או מקל שמונע ריח, לא תרופה נדירה לבית השחי. אבל בישראל הוא מגיע למדף במחיר שמרגיש כאילו כל לחיצה עברה בדיקת רקע. ספריי, סטיק, רול־און, 48 שעות, 72 שעות, “קליני”, “לגבר”, “לאישה” — ובסוף כולם מנסים להציל את אותו בית שחי עייף. כשהמדף נשלט בידי מותגים ענקיים והרשתות מסתירות מחיר מאחורי מבצעי פארם, אתה מרים ידיים, מוריד אותן מהר, ומגלה שהדבר היחיד שבאמת מזיע פה הוא הארנק.",
    pointerId: "deodorant",
  },
  {
    displayTerm: "שמפו",
    insightText:
      "שמפו זה סבון לשיער, לא טיפול פסיכולוגי לקרקפת. בקבוק שבאירופה קונים בכמה שקלים יכול להגיע אצלנו למחיר שגורם לך לגרד את הראש עוד לפני שפתחת את הפקק. אין פה נוסחה סודית; יש תמרוקים, רישוי, יבואנים רשמיים, אריזות, ריחות, גדלים ומדף פארם שבנוי על 1+1 כדי שלא תבין כמה שילמת לבקבוק אחד. אנחנו חופפים, שוטפים, חוזרים על הפעולה — ומגלים ששוב עשו לנו קרקפת יבשה בכיס.",
    pointerId: "shampoo",
  },
  {
    displayTerm: "אקנומיקה",
    insightText:
      "אקונומיקה זה כלור מדולל במים, לא נוזל קדוש שמחטא את בית המקדש. אולי המוצר הכי פרימיטיבי בסופר, ועדיין הוא מצליח לגרד לך את הכיס. הטריק הוא שברגע שמוצר ניקוי מקבל טיפול רגולטורי של חומר שצריך שינוע, אחסון ואישורים, השוק נשאר נוח יותר לשחקנים גדולים ופחות ליבואנים קטנים. מוסיפים לזה ריחות, ג׳לים, “99.9%” וחרדות ניקיון — וקיבלת כלור עם אגו. אנחנו שופכים פקק לאסלה ומגלים שהדבר היחיד שבאמת עבר חיטוי הוא היתרה בחשבון.",
    pointerId: "bleach",
  },
  {
    displayTerm: "שניצל קפוא",
    insightText:
      "שניצל קפוא זה עוף מצופה פירורי לחם, לא שירות בייביסיטר עם תעודת כשרות. אבל ברגע שהוא נכנס לשקית עם ציור של אמא מחייכת, הוא מפסיק להיות אוכל פשוט והופך לקנס הורים. הטריק הוא כמה עוף באמת יש בפנים, כמה פירורי לחם, מים, שמן ומילים כמו “קריספי”, “ביתי” ו“ילדים אוהבים” דחפו סביבו. הורה עייף לא יתחיל לקרוא אחוזי רכיבים ליד המקפיא. הוא יכניס לתנור, יגיד שזה פתרון מהיר — ויגלה ששוב טיגנו לו את הארנק בציפוי פריך.",
    pointerId: "frozen_schnitzel",
  },
  {
    displayTerm: "שניצל תירס",
    insightText:
      "שניצל תירס הוא לא מוצר חקלאי עדין שצריך הגנה לאומית. זה מוצר תעשייתי זול שמוכר להורים שקט נפשי בציפוי פריך. במקום שהמדף יצעק כמה תירס יש בפנים, כמה מילוי מסביב וכמה עולה כל מנה, הוא לוחש “ביתי”, “טעים לילדים” ו“פתרון מהיר”. אף שר לא רץ לריב עם חברות המזון על המקפיא, ואף רגולטור לא ממהר לפרק את השפה הזאת. אז אנחנו משלמים פרימיום על משהו צהוב, עגול וקפוא — ומגלים שהדבר היחיד שבאמת עבר עיבוד עמוק הוא החשבון שלנו.",
    pointerId: "corn_schnitzel",
  },
  {
    displayTerm: "קופסת שימורים",
    insightText:
      "קופסת שימורים זה אוכל מבושל בתוך פחית, לא קפסולת הישרדות ממאדים. תירס, שעועית, עגבניות, אפונה — חיי מדף של שנים, בלי קירור, בלי פחת, בלי דרמה, ועדיין בישראל הן יודעות להתנהג כמו מוצר נוחות פרימיום. הטריק הוא מים, מי מלח, רוטב, “משקל מסונן” שאף אחד לא באמת מחשב, ומותג שמוכר לך פחית גנרית כאילו זו ירושה מסבתא. המדינה לא הכריחה את המדף לדבר פשוט: כמה אוכל אמיתי יש בפנים וכמה עולה מנה. אז אנחנו פותחים קופסה כדי לחסוך זמן — ומגלים ששימרו בעיקר את השיטה.",
    pointerId: "canned_food",
  },
  {
    displayTerm: "בירה",
    insightText:
      "בירה זה מים, לתת, כשות ושמרים — לא שמפניה עם קצף של מעמד ביניים. בישראל בקבוק או שלישייה יודעים להגיע למדף כאילו כל גרגר שעורה עבר בידוק בנתב״ג. הבעיה היא לא רק אלכוהול ומס; זה שוק קטן, מעט יצרנים ויבואנים חזקים, רגולציה שמקשה על קטנים, ומדף שבו “בוטיק” הפכה לפעמים לתירוץ לקחת מחיר של קוקטייל על משהו שאמור להיות פשוט. הממשלה יודעת למסות את הכוס, אבל הרבה פחות לפתוח את הברז לתחרות. אז אנחנו פותחים בקבוק כדי להוריד לחץ — ומגלים ששוב החשבון תופס ראש.",
    pointerId: "beer",
  },
  {
    displayTerm: "יין אדום",
    insightText:
      "יין אדום זה ענבים שתססו בבקבוק, לא תואר שני באצולה. בישראל הוא מצליח להיות גם “תרבות מקומית” וגם מוצר שמתומחר כאילו כל לגימה עברה דרך סומלייה, רב ומחלקת מיתוג. הבעיה היא שוק קטן, יקבים גדולים שנותנים את הטון, יבוא כשר שלא באמת מציף את המדף בזול, ורשתות שהופכות כל תווית עם כרם ושקיעה ל“סדרה מיוחדת”. הממשלה אוהבת להרים כוסית עם היקבים, אבל פחות אוהבת לשאול למה בקבוק פשוט עולה כמו בילוי. אנחנו פותחים כדי להרגיש אירופה — ומגלים שהדבר היחיד שמתיישן יפה הוא החשבון.",
    pointerId: "red_wine",
  },
  {
    displayTerm: "יין לבן",
    insightText:
      "יין לבן זה ענבים שתססו ואז נכנסו למקרר, לא מזגן מרכזי בבקבוק. איכשהו כל שרדונה בסיסי יודע להתנהג כאילו נולד ביקב משפחתי בטוסקנה, קיבל חותמת כשרות ועבר קורס באירוח קיצי. הבעיה היא לא רק ענבים; זה שוק קטן ונוח, יבוא שלא באמת שובר מחיר, רשתות שהופכות כל תווית עם עלה ירוק ל“מרענן”, וממשלה שמעדיפה להרים כוסית במקום לשאול למה בקבוק פשוט עולה כמו ערב בחוץ. אנחנו מוזגים “משהו קליל” — ומגלים ששוב הדבר היחיד שיבש הוא החשבון.",
    pointerId: "white_wine",
  },
  {
    displayTerm: "דג קפוא",
    insightText:
      "דג קפוא זה דג שמת, קפא ונכנס לשקית — לא סלמון שעבר חוויה רוחנית בנורווגיה. בישראל כל פילה קפוא מגיע כאילו שחה לכאן עם דרכון דיפלומטי. הטריק הוא לא רק מחיר הדג; זה גלייזינג, שכבת קרח, אריזות שמדברות בקילו, כשרות, יבואנים, מקפיאים ורשתות שיודעות שאף אחד לא יחשב מחיר למאה גרם אחרי הפשרה. הממשלה נכשלה כי לא הכריחה את המדף להגיד בפשטות כמה דג אתה קונה וכמה מים מצטרפים אליו. אנחנו מפשירים פילה, שופכים חצי שקית לכיור — ומגלים ששוב דגו אותנו.",
    pointerId: "frozen_fish",
  },
  {
    displayTerm: "ירקות",
    insightText:
      "ירקות זה שמש, מים ואדמה — לא תכשיטים עונתיים עם קליפה. עגבנייה, מלפפון ופלפל אמורים להיות הבסיס של המטבח הישראלי, אבל לפעמים סלט קצוץ מרגיש כמו השקעה בנדל״ן חקלאי. הבעיה היא לא רק החקלאים ולא רק הסופרים; זו ממשלה שנותנת לשוק להיתקע בין הגנה על חקלאות, יבוא שנפתח ונסגר לפי לחץ, מחסור בעובדים, פערי תיווך ורשתות שיודעות שגם כשאין עגבנייה זולה — תקנה עגבנייה יקרה. במקום שוק שקוף, קיבלנו ויכוח על ציונות בקילו. אז אנחנו בוחרים שלושה מלפפונים כאילו זו טבעת אירוסין — ומגלים ששוב חתכו לנו סלט מהארנק.",
    pointerId: "vegetables",
  },
  {
    displayTerm: "פירות",
    insightText:
      "פירות זה סוכר, מים וסיבים שגדלים על עץ, לא תכשיטים עם ויטמין C. תפוח, ענבים, אפרסק, אבטיח — דברים שאמורים להיות קיץ ישראלי בסיסי, אבל בקופה מתנהגים כאילו כל נקטרינה עברה סטיילינג אישי. הבעיה היא לא רק מזג האוויר ולא רק החקלאים; זו ממשלה שפותחת וסוגרת יבוא לפי לחץ, משאירה הגנות עונתיות, לא מפרקת באמת פערי תיווך, ונותנת לרשתות למכור “פרי מובחר” כאילו ביקשת קינוח במסעדה. אנחנו חוזרים הביתה עם שקית קטנה, קבלה גדולה, ומגלים ששוב סחטו לנו את הארנק בלי אפילו להכין מיץ.",
    pointerId: "fruits",
  },
  {
    displayTerm: "ענבים",
    insightText:
      "בישראל אשכול קטן יודע להגיע לקופה כאילו כל ענב נקטף בפינצטה ונעטף רגשית. הבעיה היא לא רק החקלאי ולא רק מזג האוויר: זה פרי עונתי ועדין, עם פחת, קירור, עובדים שחסרים, יבוא שנפתח רק כשכבר כואב, ורשתות שיודעות להפוך “ענבים בלי גרעינים” לתכשיט במשקל. הממשלה נכשלה כי היא לא בנתה שוק שקוף שבו רואים כמה קיבל המגדל, כמה נגזר בדרך, ומתי באמת צריך לפתוח יבוא כדי לשבור מחיר.",
    pointerId: "grapes",
  },
  {
    displayTerm: "קוטג'",
    insightText:
      "למרות השם - קוטג׳ זה חלב שהתגבן, לא נכס נדל״ן; בבריטניה גביע 300 גרם עולה סביב פאונד וחצי, ואצלנו פי 2 ויותר. אם בכלל יש. העיוות הוא משק חלב סגור: מחיר מטרה, מכסות ייצור, יבוא מוגבל, מעט מחלבות גדולות ומקרר שהצרכן חוזר אליו מתוך הרגל. הממשלה נכשלה כי אחרי מחאת הקוטג׳ היא השאירה את אותה פרה באותו רפת - ואנחנו ממשיכים לשלם על גביע קטן כאילו הוא בא עם מרפסת.",
    pointerId: "cottage_cheese",
  },
  {
    displayTerm: "שמנת",
    insightText:
      "שמנת זה חלב עם יותר שומן, לא טיפול ספא לפרה; בבריטניה מיכל שמנת עולה סביב פאונד וחצי, ואצלנו גביע קטן יודע להתנפח פי שניים ויותר. העיוות הוא אותו משק חלב סגור: מחיר מטרה, מכסות, יבוא חלבי שחי על טפטפות, מעט מחלבות גדולות ורשתות שמוכרות “לבישול” כאילו זו התמחות בפריז. הממשלה נכשלה כי היא מפחדת לפתוח את המקרר באמת - ואנחנו ממשיכים להקציף את החשבון עד שהוא עומד יציב.",
    pointerId: "cream",
  },
  {
    displayTerm: "שוקו",
    insightText:
      "שוקו זה חלב עם קקאו וסוכר, לא קינוח עם שומר ראש; בגרמניה ליטר משקה קקאו יעלה פחות משני אירו, ואצלנו בקבוק קטן לילד יעלה כפול. העיוות הוא משק חלב סגור: מחיר מטרה, מכסות, יבוא חלבי מצונן שכמעט לא מאיים, ומקרר שנשלט בידי מעט שחקנים שמוכרים נוסטלגיה מתוקה. הממשלה נכשלה כי היא נתנה לשוקו להישאר מוצר חלב מוגן בתחפושת של פינוק - ואנחנו ממשיכים לשלם על קקאו כאילו הפרה למדה שיווק.",
    pointerId: "chocolate_milk",
  },
  {
    displayTerm: "משקה שיבולת שועל",
    insightText:
      "משקה שיבולת שועל זה מים עם דגן שהתרכך, לא סטארט־אפ נורדי בבקבוק; העיוות הוא מיתוג בריאותי שמנפח מוצר פשוט, יבוא ותוויות שמסבכים תחרות, ומדף שמוכר לך “בריסטה” כאילו כל קפה בבית הוא סניף קטן של קופנהגן. הממשלה נכשלה כי היא לא פירקה את הבלוף של מחיר למרכיב ומחיר לליטר - ואנחנו משלמים על מים לבנים כאילו הם עברו חליבה אישית של השועל.",
    pointerId: "oat_drink",
  },
  {
    displayTerm: "משקה סויה",
    insightText:
      "סויה הייתה פעם הפתרון הזול של מי שלא רוצה חלב; באלדי בגרמניה ליטר יכול לרדת לאזור אירו אחד, וכאן אותו קרטון מקבל הילה של מוצר בריאות עם חשבון נפוח. אין פה פרה, אין רפת, אין מחיר מטרה — רק מים, פולים, מיתוג “חלבון”, מדף טבעוני יקר ורשתות שהבינו שרגישות ללקטוז היא גם רגישות בארנק. הממשלה נכשלה כי היא פתחה את השוק לאט מדי ולא הכריחה מחיר תחרותי למוצר בסיסי - אז במקום לחלוב פרה, חולבים את מי שכבר ויתר עליה.",
    pointerId: "soy_drink",
  },
  {
    displayTerm: "חזה עוף",
    insightText:
      "חזה עוף זה לא איבר פרימיום, זה החלק שהילדים מסכימים לאכול; איך המחיר קפץ כאילו התרנגולת גדלה על שיעורים פרטיים. העיוות הוא שוק עוף מקומי מוגן מדי: שחיטה וכשרות, משחטות חזקות, יבוא שלא באמת מאיים כל השנה, ורשתות שיודעות שחזה עוף הוא ברירת המחדל של כל משפחה עייפה. הממשלה נכשלה כי היא פותחת קצת כשיש משבר וסוגרת מהר כשיש לחץ - ואנחנו ממשיכים לשלם על שניצל עתידי כאילו קנינו מניה בלול.",
    pointerId: "chicken_breast",
  },
  {
    displayTerm: "בשר טחון",
    insightText:
      "בשר טחון זה לא סטייק שעבר משבר זהות אז איך המחיר לבשר טחון מרגיש כאילו הפרה למדה משפטים. העיוות הוא שאתה לא תמיד משלם על “בשר” אלא על שומן, טחינה, כשרות, מקרר, קצבייה ממותגת ושרשרת שיווק שלא אוהבת שקיפות. הממשלה נכשלה כי היא לא פתחה מספיק תחרות ולא הכריחה מחיר ברור לפי איכות ואחוז שומן - אז במקום לטחון בשר, טוחנים לנו את הארנק.",
    pointerId: "ground_meat",
  },
  {
    displayTerm: "כרעיים",
    insightText:
      "החלק הזה אמור להיות זול יותר מחזה; בבריטניה קילו ירכיים ירד לאחרונה ל־3.20 פאונד, ואצלנו גם החלק ה״עממי״ של התרנגולת יודע לעמוד בקופה עם ביטחון עצמי של אנטרקוט. העיוות הוא שוק עוף מקומי מוגן: שחיטה, כשרות, משחטות חזקות, יבוא שבא בטפטופים ורשתות שיודעות שביום שישי אף אחד לא יתחיל מרד בגלל מגש כרעיים. הממשלה נכשלה כי היא פתחה את הלול רק כשנוח לה - ואנחנו ממשיכים לשלם על עוף בתנור כאילו התרנגולת גדלה בפנימייה פרטית.",
    pointerId: "chicken_legs",
  },
  {
    displayTerm: "נקניקיות",
    insightText:
      "אוהבים נקניקיות? שלמו. ובואו נהיה כנים - העיוות הוא לא רק מחיר העוף או הבקר, אלא כמה בשר באמת יש בפנים לעומת מים, שומן, עמילן, ציפוי שיווקי ושתי מילים: “הזנחה הורית”. לא שופטים. כולנו באותה סירה פה. הממשלה נכשלה כי היא לא הכריחה שקיפות אכזרית של מחיר לפי אחוז בשר - אז במקום לחסוך בארוחת ערב, אנחנו משלמים פרימיום על משהו שאפילו הוא לא בטוח ממה הוא עשוי.",
    pointerId: "sausages",
  },
  {
    displayTerm: "פסטרמה",
    insightText:
      "נכון שאומרים לא להסתכל איך עושים את הנקניק, אבל בואו…יש פה עיוות שוק רציני. אנחנו משלמים על מים, מלח, עיבוד, כשרות, אריזה דקה ומדף שמוכר “חלבון לבית הספר” במקום בשר פשוט שעיבדו לו את האמא. הממשלה נכשלה כי היא לא מכריחה שקיפות אכזרית של מחיר לקילו ואחוז בשר - אז אנחנו שמים פרוסה בלחמנייה ומגלים ששוב פרסו אותנו דק.",
    pointerId: "pastrami",
  },
  {
    displayTerm: "בורקס",
    insightText:
      "בורקס זה בצק, שומן וקצת מילוי, אז למה היא עולה כמו כרית אוויר עם תעודת כשרות? העיוות הוא שאנחנו משלמים על נפח, אוויר, פירורים, מעט מילוי ברמות משתנות, מוצרי חלב יקרים ומקפיא שנשלט בידי מעט מותגים חזקים. הממשלה נכשלה כי היא לא הכריחה סימון ברור של כמה מילוי יש וכמה עולה קילו אוכל אמיתי - אז במקום לאכול בורקס, שוב קיפלו אותנו למשולש.",
    pointerId: "burekas",
  },
  {
    displayTerm: "בייגלה",
    insightText:
      "בייגלה זה קמח, מים, שמן ומלח — אחד המוצרים הכי זולים לייצור בסופר. העיוות הוא שהפכו אותו מחומר גלם אפוי לחטיף ממותג: שתי־שלוש חברות חזקות מחזיקות את המדף, האריזות מתכווצות, המבצעים מבלבלים, והמחיר האמיתי לקילו מתחבא מאחורי שקית אוויר עם מלח. הממשלה נכשלה כי היא לא שוברת את כוח הספקים הגדולים מול הרשתות ולא מכריחה שקיפות מחירים שאי אפשר לפספס — אז אנחנו קונים קמח מלוח ומשלמים כאילו מישהו קלַע אותו ביד.",
    pointerId: "pretzels",
  },
  {
    displayTerm: "מגבונים לחים",
    insightText:
      "מגבונים לחים זה מים על בד חד־פעמי, לא מטפלת צמודה באריזה; העיוות הוא שהמחיר האמיתי מתחבא במספר המגבונים, בגודל, בלחות, במארזי “מבצע” ובפחד של הורים שלא יחסכו על תינוק. הממשלה נכשלה כי היא לא הכריחה מחיר ברור למגבון ולא פירקה את מדף הפארם היקר - אז אנחנו מנגבים לילד, ובדרך מנגבים גם אותנו.",
    pointerId: "wet_wipes",
  },
  {
    displayTerm: "רסק עגבניות",
    insightText:
      "בכל העולם המערבי זה מוצר מדף בסיסי וזול, וזה לא נדמה - המחיר עלה מאוד. העיוות הוא שמוצר תעשייתי פשוט נמכר באריזות קטנות, מותגים חזקים ומחיר לקילו שאף אחד לא מחשב בזמן שהוא זורק “רק רסק” לעגלה. הממשלה נכשלה כי היא לא שוברת את כוח הספקים במדף השימורים ולא מכריחה שקיפות של מחיר חומר גלם אמיתי - אז אנחנו פותחים קופסה קטנה ומגלים ששוב סחטו אותנו יותר מהעגבנייה.",
    pointerId: "tomato_paste",
  },
  {
    displayTerm: "משחת שיניים",
    insightText:
      "באירופה מותגי בית נמכרים כמו מוצר היגיינה בסיסי, ואצלנו כל שפופרת מתנהגת כאילו היא רופא שיניים פרטי. שלא לדבר על המבצעי פארם שאין דרך לחשב בהם כמה באמת עולה 100 מ״ל של משחה. הממשלה נכשלה כי היא נותנת למדף לדבר ברפואית ולמכור בלבול במקום מחיר ברור - אז אנחנו מצחצחים שיניים ומגלים ששוב עשו לנו חור בכיס.",
    pointerId: "toothpaste",
  },
  {
    displayTerm: "תחליב רחצה",
    insightText:
      "תחליב רחצה זה סבון נוזלי עם ריח, לא חוויה ספא שנחתה עליך במקלחת; באירופה מותגי בית מתייחסים לזה כמו מוצר בסיסי, ואצלנו בקבוק עם וניל, קוקוס ו״לחות מפנקת״ מתומחר כאילו הוא מחבק אותך רגשית. הממשלה נכשלה כי היא לא פתחה מספיק את שוק התמרוקים ולא הכריחה שקיפות פשוטה - בכל זאת, לא כל מה שמתאים לאירופה, מתאים לעור הישראלי.",
    pointerId: "body_wash",
  },
  {
    displayTerm: "קמח",
    insightText:
      "כולה קמח אבל…העיוות הוא לא החיטה - אלא טחנות מעטות, אריזות קטנות, כשרות, מותגים חזקים ורשתות שמרוויחות יפה ממוצר שאף אחד לא משווה בו מחיר לקילו כמו שצריך. הממשלה נכשלה כי היא מטפלת בלחם בפיקוח אבל משאירה את חומר הגלם להתנפח בשקט - ואז אנחנו אופים בבית וחוטפים חשבון שתפח יותר מהבצק.",
    pointerId: "flour",
  },
];
