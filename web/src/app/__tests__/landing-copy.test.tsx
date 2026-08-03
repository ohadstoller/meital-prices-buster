import { afterEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import Landing from "../page";

describe("Landing copy", () => {
  afterEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("renders a larger Meital avatar in the brand bar", () => {
    const { container } = render(<Landing />);

    const avatarImage = container.querySelector('img[alt="מיטל"]');
    const avatarFrame = avatarImage?.closest("div");

    expect(avatarFrame).toHaveStyle({ width: "40px", height: "40px" });
  });

  it("uses the client-approved neutral intro copy", () => {
    render(<Landing />);

    expect(
      screen.getByText(
        "מניינים? נעשה את זה קצר - אני מיטל מכסחת המחירים ואני מנצלת את הבינה המלאכותית בשביל שכולנו נשלם פחות בסופר."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("התוצאה תיבנה רק מהקבלה שתעלו עכשיו.")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "זה עניין עקרוני אצלי לעזור לחסוך ואשמח גם לעשות את זה לך."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "פשוט צריך להעלות לי את הקבלה ואקח את זה מפה."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("לשליחת קבלה")).toBeInTheDocument();

    expect(screen.queryByText(/את משלמת/)).not.toBeInTheDocument();
    expect(screen.queryByText(/תרצי/)).not.toBeInTheDocument();
    expect(screen.queryByText(/שלחי/)).not.toBeInTheDocument();
    expect(screen.queryByText(/גנבו לך/)).not.toBeInTheDocument();
    expect(screen.queryByText(/קבלה לדוגמה/)).not.toBeInTheDocument();
    expect(screen.queryByText(/שופרסל/)).not.toBeInTheDocument();
    expect(screen.queryByText(/247.80/)).not.toBeInTheDocument();
    expect(screen.queryByText(/194.20/)).not.toBeInTheDocument();
    expect(screen.queryByText(/54 שקלים/)).not.toBeInTheDocument();
  });

  it("opens and closes a concise how-it-works sheet from the header", () => {
    render(<Landing />);

    expect(
      screen.queryByRole("dialog", { name: "איך זה עובד" })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "איך זה עובד" }));

    const sheet = screen.getByRole("dialog", { name: "איך זה עובד" });

    expect(window.location.hash).toBe("#how");
    expect(sheet).toHaveTextContent(
      "איך זה עובד? מעלים קבלה, ואני עוברת עליה עם בינה מלאכותית שמחוברת לנתוני מחירים אמיתיים. אני מחפשת התאמות בטוחות וזולות יותר, ואז מראה לך כמה שילמת מעל מה שמצאתי ולמה זה יקר."
    );
    const understoodButton = within(sheet).getByRole("button", { name: "הבנתי" });
    const creditName = within(sheet).getByText("Dash42");
    const credit = creditName.closest("p");

    expect(credit).toHaveTextContent("פותח על־ידי Dash42");
    expect(creditName).toHaveAttribute("dir", "ltr");
    expect(credit?.previousElementSibling).toBe(understoodButton);
    expect(credit?.querySelector("a, button")).toBeNull();

    fireEvent.click(understoodButton);

    expect(
      screen.queryByRole("dialog", { name: "איך זה עובד" })
    ).not.toBeInTheDocument();
    expect(window.location.hash).toBe("");
  });

  it("opens the how-it-works sheet when landing on the #how URL", () => {
    window.history.pushState({}, "", "/#how");

    render(<Landing />);

    expect(
      screen.getByRole("dialog", { name: "איך זה עובד" })
    ).toHaveTextContent(
      "איך זה עובד? מעלים קבלה, ואני עוברת עליה עם בינה מלאכותית שמחוברת לנתוני מחירים אמיתיים. אני מחפשת התאמות בטוחות וזולות יותר, ואז מראה לך כמה שילמת מעל מה שמצאתי ולמה זה יקר."
    );
    expect(screen.getByText("Dash42").closest("p")).toHaveTextContent(
      "פותח על־ידי Dash42"
    );
  });
});
