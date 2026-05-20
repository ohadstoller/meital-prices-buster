import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorScreen } from "../ErrorScreen";

describe("ErrorScreen", () => {
  it("renders title, body, error code tag, and CTAs", () => {
    render(
      <ErrorScreen
        icon="!"
        title="הקבלה לא ברורה"
        body="התמונה מטושטשת."
        errorCode="BAD_PHOTO"
        primaryCta={{ label: "צילום מחדש", onClick: () => {} }}
        secondaryCta={{ label: "מהגלריה", onClick: () => {} }}
      />
    );

    expect(screen.getByText("הקבלה לא ברורה")).toBeInTheDocument();
    expect(screen.getByText("התמונה מטושטשת.")).toBeInTheDocument();
    expect(screen.getByText(/ERR · BAD_PHOTO/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "צילום מחדש" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "מהגלריה" })).toBeInTheDocument();
  });

  it("invokes the primary CTA handler on click", async () => {
    const user = userEvent.setup();
    const onPrimary = vi.fn();
    render(
      <ErrorScreen
        icon="!"
        title="X"
        body="Y"
        primaryCta={{ label: "OK", onClick: onPrimary }}
      />
    );
    await user.click(screen.getByRole("button", { name: "OK" }));
    expect(onPrimary).toHaveBeenCalledOnce();
  });
});
