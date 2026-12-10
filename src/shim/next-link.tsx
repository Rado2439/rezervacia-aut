/** Náhrada za next/link: odkaz na stránku v rámci aplikácie (#/...). */
import type { AnchorHTMLAttributes } from "react";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export default function Link({ href, onClick, ...rest }: Props) {
  const to = href.startsWith("/") ? "#" + href : href;
  return (
    <a
      href={to}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) window.scrollTo(0, 0);
      }}
      {...rest}
    />
  );
}
