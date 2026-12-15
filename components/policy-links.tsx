import Link from "next/link";
export function PolicyLinks() {
  return <nav className="policy-links" aria-label="Policies and account rights">
    <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link>
    <Link href="/refunds">Refunds</Link><Link href="/cookies">Cookie settings</Link>
    <Link href="/privacy/requests">Data requests</Link>
  </nav>;
}
