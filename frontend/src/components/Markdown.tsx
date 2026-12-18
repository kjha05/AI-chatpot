import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const INLINE_PATTERN = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\n]+\*)/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(INLINE_PATTERN).filter((part) => part !== "");
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={key} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) {
      return (
        <a key={key} href={link[2]} target="_blank" rel="noopener noreferrer">
          {link[1]}
        </a>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return <span key={key}>{part}</span>;
  });
}

/**
 * Minimal, safe Markdown renderer for assistant answers.
 * Content is rendered as React text nodes (never as raw HTML), so model output
 * cannot inject markup.
 */
export function Markdown({ content, className }: { content: string; className?: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let listBuffer: string[] = [];
  let orderedBuffer: string[] = [];
  let paragraphBuffer: string[] = [];

  const flushList = () => {
    if (listBuffer.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`}>
          {listBuffer.map((item, index) => (
            <li key={index}>{renderInline(item, `li-${blocks.length}-${index}`)}</li>
          ))}
        </ul>,
      );
      listBuffer = [];
    }
    if (orderedBuffer.length) {
      blocks.push(
        <ol key={`ol-${blocks.length}`}>
          {orderedBuffer.map((item, index) => (
            <li key={index}>{renderInline(item, `oli-${blocks.length}-${index}`)}</li>
          ))}
        </ol>,
      );
      orderedBuffer = [];
    }
  };

  const flushParagraph = () => {
    if (paragraphBuffer.length) {
      blocks.push(<p key={`p-${blocks.length}`}>{renderInline(paragraphBuffer.join(" "), `p-${blocks.length}`)}</p>);
      paragraphBuffer = [];
    }
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trimEnd();
    const key = `l-${index}`;
    if (!line.trim()) {
      flushList();
      flushParagraph();
      return;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushList();
      flushParagraph();
      blocks.push(<h3 key={`h-${key}`}>{renderInline(heading[2], `h-${key}`)}</h3>);
      return;
    }
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushList();
      flushParagraph();
      blocks.push(<blockquote key={`q-${key}`}>{renderInline(quote[1], `q-${key}`)}</blockquote>);
      return;
    }
    const bullet = line.match(/^(?:[-*•])\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      listBuffer.push(bullet[1]);
      return;
    }
    const ordered = line.match(/^\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      orderedBuffer.push(ordered[1]);
      return;
    }
    if (/^([-*_])\1{2,}$/.test(line.trim())) {
      flushList();
      flushParagraph();
      blocks.push(<hr key={`hr-${key}`} className="border-border" />);
      return;
    }
    flushList();
    paragraphBuffer.push(line.trim());
  });
  flushList();
  flushParagraph();

  return <div className={cn("medical-prose", className)}>{blocks}</div>;
}
