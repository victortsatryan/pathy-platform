import type { ReactNode } from "react";
import { SectionEyebrow } from "@/components/oge/section-eyebrow";
import { PathyLogo } from "@/components/oge/logo";

export function StubPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <article className="pf-reader-wide pf-rise">
      <div className="pf-section-eyebrow">
        <span className="pf-section-eyebrow__label inline-flex items-center gap-3">
          <PathyLogo size="sm" />
          <span>/ раздел в разработке</span>
        </span>
      </div>

      <header className="mb-12">
        <p className="pf-eyebrow mb-4">Раздел Pathy</p>
        <h1 className="pf-h1" style={{ maxWidth: "18ch" }}>
          {title}
        </h1>
        <span
          aria-hidden
          className="block mt-4"
          style={{ width: 56, height: 2, background: "var(--pathy-color-ochre)" }}
        />
        <p className="pf-lead mt-6">{description}</p>
      </header>

      <SectionEyebrow section="Статус" mark="mustard" />
      <p className="text-[15px] leading-relaxed mt-4" style={{ color: "var(--pf-ink)", maxWidth: "56ch" }}>
        {children ??
          "Этот раздел пока не работает. Вернитесь в кабинет, чтобы продолжить."}
      </p>
    </article>
  );
}
