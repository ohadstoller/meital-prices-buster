import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import Landing from "../page";

describe("Landing copy", () => {
  it("uses the client-approved neutral intro copy", () => {
    render(<Landing />);

    expect(
      screen.getByText(
        "מניינים? נעשה את זה קצר - אני מיטל מכסחת המחירים ואני מנצלת את הבינה המלאכותית בשביל שכולנו נשלם פחות בסופר. נגיד..."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("זה יכל בקלות להיות")).toBeInTheDocument();
    expect(screen.getByText("גנבו אותך ב")).toBeInTheDocument();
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
  });
});
