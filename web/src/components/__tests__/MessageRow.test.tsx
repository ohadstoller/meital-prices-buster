import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MessageRow } from "../MessageRow";

describe("MessageRow", () => {
  it("renders a Meital bubble with the message text", () => {
    render(<MessageRow from="meital">היי</MessageRow>);
    expect(screen.getByText("היי")).toBeInTheDocument();
  });

  it("renders a user reply bubble with the message text", () => {
    render(<MessageRow from="user">תודה</MessageRow>);
    expect(screen.getByText("תודה")).toBeInTheDocument();
  });
});
