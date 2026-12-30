import Link from "next/link";
import Image from "next/image";
import { Logo } from "@/components/brand/logo";
import { FeaturedBadgeStrip } from "@/components/layout/featured-badge-strip";

export function Footer() {
  return (
    <footer className="border-t bg-gradient-to-b from-background to-muted/50">
      <div className="h-1 bg-gradient-to-r from-primary via-accent to-secondary" />
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8">
          <div className="col-span-2 md:col-span-1">
            <div className="mb-4 flex items-center gap-2">
              <Image
                src="/logo-icon.png"
                alt=""
                width={33}
                height={32}
                className="object-contain"
                loading="lazy"
                aria-hidden="true"
              />
              <Logo variant="wordmark" size="md" />
            </div>
            <p className="text-sm text-muted-foreground">
              The B2B marketplace for liquidation, overstock, and closeout
              flooring inventory.
            </p>
          </div>

          <div>
            <h2 className="font-semibold mb-3 text-sm">Browse Flooring</h2>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/listings"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  All Listings
                </Link>
              </li>
              <li>
                <Link
                  href="/flooring/hardwood"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Hardwood
                </Link>
              </li>
              <li>
                <Link
                  href="/flooring/vinyl_lvp"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Vinyl &amp; LVP
                </Link>
              </li>
              <li>
                <Link
                  href="/flooring/laminate"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Laminate
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-semibold mb-3 text-sm">For Buyers</h2>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/for-buyers"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Buyer Overview
                </Link>
              </li>
              <li>
                <Link
                  href="/register?role=buyer"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Create Buyer Account
                </Link>
              </li>
              <li>
                <Link
                  href="/how-it-works"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  href="/faq"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  FAQ
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-semibold mb-3 text-sm">For Sellers</h2>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/for-sellers"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Seller Overview
                </Link>
              </li>
              <li>
                <Link
                  href="/register?role=seller"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Start Selling
                </Link>
              </li>
              <li>
                <Link
                  href="/seller-guide"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Seller Guide
                </Link>
              </li>
              <li>
                <Link
                  href="/pricing"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Pricing &amp; Fees
                </Link>
              </li>
              <li>
                <Link
                  href="/pro"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  PlankMarket Pro
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/carrying-cost-calculator"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Carrying Cost Calculator
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-semibold mb-3 text-sm">Company</h2>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/about"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  About Us
                </Link>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Blog &amp; Guides
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Contact
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <FeaturedBadgeStrip />

        <div className="mt-8 pt-8 border-t text-center">
          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} PlankMarket. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
