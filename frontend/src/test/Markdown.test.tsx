import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown } from "@/components/Markdown";

describe("Markdown", () => {
  it("renders headings, bold text, lists and links", () => {
    render(
      <Markdown
        content={"## Understanding your concern\n\n**Fever** is common.\n\n- Rest\n- Drink fluids\n\n[Source](https://www.who.int/)"}
      />,
    );
    expect(screen.getByRole("heading", { name: /understanding your concern/i })).toBeInTheDocument();
    expect(screen.getByText("Fever").tagName).toBe("STRONG");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    const link = screen.getByRole("link", { name: "Source" });
    expect(link).toHaveAttribute("href", "https://www.who.int/");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders raw HTML as plain text instead of injecting it", () => {
    const { container } = render(<Markdown content={'<img src=x onerror="alert(1)" />'} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("<img");
  });

  it("renders blockquote safety notes", () => {
    const { container } = render(<Markdown content={"> This is not a diagnosis."} />);
    expect(container.querySelector("blockquote")).not.toBeNull();
  });
});
