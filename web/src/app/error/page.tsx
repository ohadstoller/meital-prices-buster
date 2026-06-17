"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ErrorScreen } from "@/components/ErrorScreen";
import type { ErrorCode } from "@/types/api";

interface ErrorContent {
  icon: string;
  iconColor?: string;
  title: string;
  body: string;
  hint?: string;
  primaryLabel: string;
  secondaryLabel?: string;
}

const RED = "var(--color-red)";
const INK = "var(--color-ink)";

const CONTENT: Record<ErrorCode, ErrorContent> = {
  BAD_PHOTO: {
    icon: "!",
    iconColor: RED,
    title: "הקבלה לא ברורה מספיק",
    body: "התמונה מטושטשת או חתוכה. אני צריכה לראות את כל הקבלה — שורות, מחירים, סך־הכל — כדי שזה יעבוד.",
    hint: "כדאי לצלם בתאורה טובה, מקרוב, ולוודא שכל הקבלה בתוך המסגרת.",
    primaryLabel: "📷 צילום מחדש",
    secondaryLabel: "בחירה מהגלריה",
  },
  NO_PRODUCTS: {
    icon: "∅",
    iconColor: INK,
    title: "לא זיהיתי מוצרים",
    body: "זה אולי לא קבלת סופר, או שהאיכות לא אפשרה לי לקרוא את הפריטים. אפשר לנסות שוב — לפעמים זווית אחרת עושה את כל ההבדל.",
    primaryLabel: "↻ סריקה חדשה",
    secondaryLabel: "חזרה למסך הבית",
  },
  OCR_FAILED: {
    icon: "✕",
    iconColor: RED,
    title: "משהו השתבש בצד שלי",
    body: "שירות הזיהוי לא זמין כרגע. זה זמני — לרוב חולף תוך שניות. הקבלה שלך לא אבדה.",
    primaryLabel: "↻ ניסיון חוזר",
    secondaryLabel: "דיווח על תקלה",
  },
  RATE_LIMITED: {
    icon: "⏳",
    iconColor: INK,
    title: "לאט, לאט",
    body: "נסרקו הרבה קבלות בזמן קצר. נחכה 60 שניות ואז נמשיך.",
    hint: "התור יתחדש אוטומטית — אין צורך לרענן.",
    primaryLabel: "הבנתי, נחכה",
  },
  PNG_RENDER: {
    icon: "✕",
    iconColor: RED,
    title: "לא הצלחתי ליצור את התמונה",
    body: "הניסיון לבנות את העדות לשיתוף נכשל. הנתונים שלך נשמרו — אפשר לנסות שוב.",
    primaryLabel: "↻ ניסיון חוזר",
    secondaryLabel: "הורדה כטקסט במקום",
  },
  OFFLINE: {
    icon: "⌀",
    iconColor: INK,
    title: "אין חיבור לאינטרנט",
    body: "אני צריכה רשת כדי להשוות מחירים מול 32 הרשתות. כדאי לבדוק חיבור ולנסות שוב.",
    primaryLabel: "↻ ניסיון חוזר",
  },
  FILE_TOO_LARGE: {
    icon: "↥",
    iconColor: RED,
    title: "התמונה גדולה מדי",
    body: "הקובץ עובר את 10MB. אפשר לצלם שוב ברזולוציה נמוכה יותר, או לחתוך את התמונה למה שבאמת צריך.",
    primaryLabel: "📷 צילום מחדש",
    secondaryLabel: "בחירה מהגלריה",
  },
  SESSION_LOST: {
    icon: "?",
    iconColor: INK,
    title: "הסשן פג",
    body: "עברו יותר מ־30 דקות מאז העלאת הקבלה. הנתונים נמחקו אוטומטית מטעמי פרטיות — נתחיל מחדש?",
    primaryLabel: "📷 קבלה חדשה",
    secondaryLabel: "חזרה למסך הבית",
  },
  INTERNAL: {
    icon: "✕",
    iconColor: RED,
    title: "משהו השתבש",
    body: "תקלה לא צפויה. אפשר לרענן או לחזור למסך הבית.",
    primaryLabel: "↻ ניסיון חוזר",
    secondaryLabel: "חזרה למסך הבית",
  },
};

export default function ErrorPage() {
  return (
    <Suspense fallback={<ErrorPageFallback />}>
      <ErrorPageContent />
    </Suspense>
  );
}

function ErrorPageContent() {
  const router = useRouter();
  const search = useSearchParams();
  const codeParam = (search.get("code") ?? "INTERNAL") as ErrorCode;
  const code: ErrorCode = codeParam in CONTENT ? codeParam : "INTERNAL";
  const content = CONTENT[code];

  return (
    <ErrorScreen
      icon={content.icon}
      iconColor={content.iconColor}
      title={content.title}
      body={content.body}
      hint={content.hint}
      errorCode={code}
      primaryCta={{
        label: content.primaryLabel,
        onClick: () => router.push("/scan"),
      }}
      secondaryCta={
        content.secondaryLabel
          ? { label: content.secondaryLabel, onClick: () => router.push("/") }
          : undefined
      }
    />
  );
}

function ErrorPageFallback() {
  return (
    <ErrorScreen
      icon={CONTENT.INTERNAL.icon}
      iconColor={CONTENT.INTERNAL.iconColor}
      title={CONTENT.INTERNAL.title}
      body={CONTENT.INTERNAL.body}
      errorCode="INTERNAL"
      primaryCta={{
        label: CONTENT.INTERNAL.primaryLabel,
        onClick: () => {
          window.location.href = "/scan";
        },
      }}
      secondaryCta={{
        label: CONTENT.INTERNAL.secondaryLabel ?? "חזרה למסך הבית",
        onClick: () => {
          window.location.href = "/";
        },
      }}
    />
  );
}
