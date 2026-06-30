import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import Landing from "../page";

describe("Landing copy", () => {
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
});
