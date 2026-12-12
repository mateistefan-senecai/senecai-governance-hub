import Link from "next/link";
import type { ReactNode } from "react";

/**
 * A link to the next task. The self-assessment PDF is a route that renders a
 * file and writes to the audit log, so it gets a plain link (never prefetched).
 */
export function NextTaskLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  if (href.endsWith("/documents/self-assessment")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
