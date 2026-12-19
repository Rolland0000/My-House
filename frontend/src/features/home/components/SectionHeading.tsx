import type { ReactNode } from "react";

interface SectionHeadingProps {
  id: string;
  title: string;
  text?: string;
  /** Shown at the end of the heading row, below the text when space runs out. */
  action?: ReactNode;
}

function SectionHeading({ id, title, text, action }: SectionHeadingProps) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-2xl">
        <h2
          id={id}
          className="text-[clamp(1.5rem,3.4vw,2.125rem)] leading-tight font-extrabold tracking-tight text-balance text-ink-900 font-stretch-[112%]"
        >
          {title}
        </h2>
        {text && <p className="mt-2 text-[16px] leading-relaxed text-ink-500">{text}</p>}
      </div>
      {action}
    </div>
  );
}

export { SectionHeading };
