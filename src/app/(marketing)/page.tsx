import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  ArrowRight,
  ShoppingCart,
  Store,
  Shield,
  TrendingDown,
  Truck,
  Clock,
  DollarSign,
  Users,
  Calculator,
  Search,
} from "lucide-react";
import { CarryingCostCalculatorCompact } from "@/components/marketing/carrying-cost-calculator-compact";
import { PUBLIC_COMMERCIAL_COPY } from "@/lib/public-commercial-copy";

export const metadata: Metadata = {
  title: "PlankMarket — B2B Closeout Flooring Marketplace",
  description:
    "A purpose-built B2B marketplace for overstock, discontinued, and closeout flooring with verified transaction actions, transparent fees, seller-territory visibility, and integrated freight quotes.",
  alternates: {
    canonical: "https://www.plankmarket.com/",
  },
};

export const revalidate = 3600;

const FLOORING_QUICK_LINKS = [
  { label: "Hardwood", href: "/flooring/hardwood" },
  { label: "Engineered Wood", href: "/flooring/engineered" },
  { label: "Vinyl & LVP", href: "/flooring/vinyl_lvp" },
  { label: "Laminate", href: "/flooring/laminate" },
  { label: "Bamboo", href: "/flooring/bamboo" },
  { label: "Tile", href: "/flooring/tile" },
] as const;

export default function HomePage() {
  return (
    <>
      {/* ─── Hero: The Depreciation Clock ──────────────────────────────── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-primary/5 to-background min-h-[calc(100vh-4rem)] flex items-center">
        {/* Hero background photo */}
        <Image
          src="https://images.unsplash.com/photo-1584622781564-1d987f7333c1?w=1400&q=80&fit=crop"
          alt=""
          fill
          className="object-cover opacity-[0.07]"
          loading="lazy"
          aria-hidden="true"
        />
        {/* Wood grain texture overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `
              repeating-linear-gradient(
                90deg,
                transparent,
                transparent 2px,
                oklch(0.40 0.10 55) 2px,
                oklch(0.40 0.10 55) 4px
              ),
              repeating-linear-gradient(
                0deg,
                transparent,
                transparent 1px,
                oklch(0.42 0.09 155) 1px,
                oklch(0.42 0.09 155) 2px
              )
            `,
          }}
        />

        {/* Decorative blur circles */}
        <div
          aria-hidden="true"
          className="absolute top-20 left-10 w-72 h-72 bg-accent/10 rounded-full blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-20 right-10 w-96 h-96 bg-accent/10 rounded-full blur-3xl"
        />

        <div className="container mx-auto px-4 relative z-10 py-20">
          <div className="mx-auto max-w-4xl text-center">
            <Badge className="mb-6 border-transparent bg-amber-100 text-amber-800">
              B2B Flooring Marketplace
            </Badge>
            <h1 className="font-display text-4xl tracking-tight sm:text-5xl md:text-6xl">
              Your Closeout Inventory Is{" "}
              <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                Losing Value Right Now
              </span>
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
              Every week surplus flooring sits in a warehouse, carrying costs
              eat into your margin and the product moves closer to obsolete.
              PlankMarket gives sellers and buyers a purpose-built workflow for
              listing, evaluating, negotiating, and shipping closeout flooring.
            </p>

            {/* Quick marketplace search */}
            <form
              action="/listings"
              method="get"
              role="search"
              aria-label="Search surplus flooring listings"
              className="mt-8 mx-auto flex max-w-xl flex-col gap-2 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  name="query"
                  placeholder="Search white oak, waterproof LVP, 12mm laminate..."
                  aria-label="Search surplus flooring listings"
                  className="h-12 w-full rounded-lg border border-input bg-background/95 pl-10 pr-4 text-sm shadow-elevation-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <Button type="submit" size="lg" className="h-12 shrink-0 px-6">
                Search Lots
              </Button>
            </form>

            {/* Category quick-links */}
            <nav
              aria-label="Browse by flooring category"
              className="mt-4 flex flex-wrap items-center justify-center gap-2"
            >
              {FLOORING_QUICK_LINKS.map((cat) => (
                <Link
                  key={cat.href}
                  href={cat.href}
                  className="rounded-full border border-border/80 bg-background/80 px-3.5 py-1.5 text-xs font-medium text-foreground/85 transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary"
                >
                  {cat.label}
                </Link>
              ))}
            </nav>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button asChild size="xl" variant="gold">
                <Link href="/register?role=seller">
                  List Your Surplus Inventory
                  <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="xl" variant="outline">
                <Link href="/listings">Browse Closeout Lots</Link>
              </Button>
            </div>

            {/* Trust signals */}
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-1.5 bg-white/50 backdrop-blur-sm rounded-full px-5 py-2.5 shadow-elevation-xs">
                <Shield className="h-4 w-4" aria-hidden="true" />
                <span>Verification for Protected Actions</span>
              </div>
              <div className="flex items-center gap-1.5 bg-white/50 backdrop-blur-sm rounded-full px-5 py-2.5 shadow-elevation-xs">
                <TrendingDown className="h-4 w-4" aria-hidden="true" />
                <span>Seller Verification Shown on Every Lot</span>
              </div>
              <div className="flex items-center gap-1.5 bg-white/50 backdrop-blur-sm rounded-full px-5 py-2.5 shadow-elevation-xs">
                <Truck className="h-4 w-4" aria-hidden="true" />
                <span>Integrated LTL Freight</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── The Problem: Two Sides ────────────────────────────────────── */}
      <section className="py-20 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center mb-14">
            <h2 className="font-display text-3xl sm:text-4xl">
              Surplus flooring is a{" "}
              <span className="text-primary">two-sided problem.</span>
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Sellers have inventory depreciating in their warehouse. Buyers
              are missing deals they never hear about. The phone-around game
              wastes time on both ends.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            {/* Seller Pain */}
            <div className="space-y-4">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-secondary/10 to-primary/10 flex items-center justify-center">
                  <Store
                    className="h-5 w-5 text-secondary"
                    aria-hidden="true"
                  />
                </div>
                <h3 className="font-display text-xl">
                  If You Sell Flooring
                </h3>
              </div>
              {[
                {
                  title: "Warehouse space is not free.",
                  description:
                    "A 5,000 sq ft lot of discontinued engineered oak sitting on pallets for six months is active overhead. That rack space has a price tag, and it compounds every week.",
                },
                {
                  title: "Capital tied up in surplus is capital you cannot use.",
                  description:
                    "$200,000 in overstock looks like an asset on paper. But every month it does not move, depreciation and storage costs eat into your recovery.",
                },
                {
                  title: "Your sales channels were not built for liquidation.",
                  description:
                    "Your wholesale accounts do not want last year's closeout SKUs. Your reps are focused on active lines. Posting on classifieds brings low-ball offers and no-shows.",
                },
              ].map((pain) => (
                <Card
                  key={pain.title}
                  className="border-l-4 border-l-destructive/30"
                >
                  <CardHeader className="pb-3">
                    <CardTitle className="font-display text-base leading-snug">
                      {pain.title}
                    </CardTitle>
                    <CardDescription className="text-sm leading-relaxed">
                      {pain.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>

            {/* Buyer Pain */}
            <div className="space-y-4">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center">
                  <ShoppingCart
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                </div>
                <h3 className="font-display text-xl">
                  If You Buy Flooring
                </h3>
              </div>
              {[
                {
                  title: "The phone-around game wastes your week.",
                  description:
                    "You need 4,000 sq ft of engineered oak for a project. Two days calling distributors, chasing quotes, leaving voicemails. The lot you wanted sold yesterday.",
                },
                {
                  title: "Good lots are gone before you hear about them.",
                  description:
                    "Mill-direct hardwood, discontinued premium LVP, name-brand engineered closeouts. The best surplus gets picked up by buyers already plugged into the right networks.",
                },
                {
                  title: "Pricing is a black box.",
                  description:
                    "Call five distributors for the same product and get five different prices. None posted publicly. No baseline, no transparency, no way to know if you are getting a fair deal.",
                },
              ].map((pain) => (
                <Card
                  key={pain.title}
                  className="border-l-4 border-l-destructive/30"
                >
                  <CardHeader className="pb-3">
                    <CardTitle className="font-display text-base leading-snug">
                      {pain.title}
                    </CardTitle>
                    <CardDescription className="text-sm leading-relaxed">
                      {pain.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </div>

        </div>
      </section>

      {/* ─── Carrying Cost Calculator ─────────────────────────────────── */}
      <section className="py-20 bg-gradient-to-br from-destructive/5 via-background to-primary/5 border-y border-border">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-8">
              <Badge className="mb-4 border-transparent bg-red-50 text-red-700">
                <Calculator className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Free Calculator
              </Badge>
              <h2 className="font-display text-3xl sm:text-4xl">
                How much is holding{" "}
                <span className="text-destructive">actually costing you?</span>
              </h2>
              <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
                Plug in your numbers. See what surplus inventory costs you every
                month in storage, insurance, depreciation, and lost capital.
              </p>
            </div>
            <CarryingCostCalculatorCompact />
          </div>
        </div>
      </section>

      {/* ─── The Mechanism: How PlankMarket Works ──────────────────────── */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center mb-14">
            <Badge variant="outline" className="mb-4">
              The Marketplace
            </Badge>
            <h2 className="font-display text-3xl sm:text-4xl">
              One platform. Verification before protected actions.{" "}
              <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                Surplus moves fast.
              </span>
            </h2>
            <p className="mt-4 text-muted-foreground text-lg">
              PlankMarket connects flooring manufacturers, distributors, and
              retailers to trade overstock, discontinued, and closeout
              inventory directly. No brokers. No middlemen. Transparent
              pricing on every lot.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            <div className="flex flex-col gap-4">
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center">
                <Users className="h-7 w-7 text-primary" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl">Visible Verification</h3>
              <p className="text-muted-foreground text-base leading-relaxed">
                Seller verification status appears on every lot. Business
                verification is required before checkout and other protected
                transaction actions, and its status stays visible in the
                workflow.
              </p>
            </div>
            <div className="flex flex-col gap-4">
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center">
                <Clock className="h-7 w-7 text-primary" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl">Speed to Close</h3>
              <p className="text-muted-foreground text-base leading-relaxed">
                Sellers use guided forms and AI-assisted descriptions. Buyers
                can save searches, while offers, negotiation, and checkout stay
                attached to the marketplace record.
              </p>
            </div>
            <div className="flex flex-col gap-4">
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center">
                <DollarSign
                  className="h-7 w-7 text-primary"
                  aria-hidden="true"
                />
              </div>
              <h3 className="font-display text-xl">
                Transparent Fees
              </h3>
              <p className="text-muted-foreground text-base leading-relaxed">
                {PUBLIC_COMMERCIAL_COPY.buyerMarketplaceFeeLabel} on inventory.
                {" "}
                {PUBLIC_COMMERCIAL_COPY.sellerMarketplaceFeeLabel} on inventory.
                Seller processing applies to inventory only. No listing fees,
                no required subscriptions, no hidden charges. Freight is quoted
                separately before payment and the displayed freight charge may
                include carrier charges plus PlankMarket shipping service
                margin.
              </p>
            </div>
          </div>

          <div className="text-center mt-12">
            <Button asChild variant="outline" size="lg">
              <Link href="/how-it-works">
                See How It Works
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ─── How a Transaction Works ─────────────────────────────────── */}
      <section className="py-16 border-b border-border">
        <div className="container mx-auto px-4">
          <div className="text-center mb-10">
            <Badge variant="outline" className="mb-4">
              How It Works
            </Badge>
            <h2 className="font-display text-3xl sm:text-4xl">
              From listing to seller transfer in four steps.
            </h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 max-w-4xl mx-auto">
            {[
              { step: "1", title: "List", description: "Seller uploads specs, photos, and sets a price." },
              { step: "2", title: "Offer or Buy", description: "Buyer purchases at listed price or negotiates an offer." },
              { step: "3", title: "Ship", description: "Seller coordinates freight pickup through the platform." },
              {
                step: "4",
                title: "Track Transfer",
                description:
                  "Seller transfer starts after confirmed pickup, the configured delay, and transaction checks.",
              },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-secondary text-white flex items-center justify-center mx-auto mb-3 font-bold text-lg">
                  {item.step}
                </div>
                <h3 className="font-display text-lg mb-1">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-8">
            <Button asChild variant="outline" size="sm">
              <Link href="/how-it-works">
                See the full process
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ─── Every Listing Includes ───────────────────────────────────── */}
      <section className="py-16 bg-muted/20">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="font-display text-2xl sm:text-3xl">
                Every listing includes
              </h2>
              <p className="mt-3 text-muted-foreground">
                Buyers see full detail on every lot before making a decision.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {[
                "Material type & species",
                "Plank dimensions",
                "Grade & condition",
                "Square footage",
                "Price per sq ft",
                "Up to 20 photos",
                "Pallet count & weight",
                "Seller verification badge",
              ].map((item) => (
                <div key={item} className="flex items-center gap-2 text-sm">
                  <Shield className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── Who PlankMarket Is Built For ────────────────────────────── */}
      <section className="py-20 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="text-center mb-14">
            <h2 className="font-display text-3xl sm:text-4xl">
              Who PlankMarket is built for.
            </h2>
            <p className="mt-4 text-muted-foreground text-lg max-w-2xl mx-auto">
              A dedicated marketplace for the professionals who make, move, and install flooring.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto stagger-grid">
            {[
              {
                icon: Store,
                title: "Manufacturers",
                description:
                  "Clear overstock and discontinued lines without disrupting your primary sales channels. Reach verified buyers who buy at volume.",
              },
              {
                icon: Users,
                title: "Distributors",
                description:
                  "Liquidate surplus inventory and recover capital tied up in slow-moving SKUs. List up to 10 active lots free — upgrade to Pro for unlimited listings with no insertion fees.",
              },
              {
                icon: ShoppingCart,
                title: "Retailers & Contractors",
                description:
                  "Source closeout flooring for projects at below-channel pricing. Full specs and photos on every lot — no blind buys.",
              },
              {
                icon: Truck,
                title: "Builders & Purchasing Teams",
                description:
                  "Consolidate sourcing in one marketplace. Set alerts for the materials you need and buy with integrated freight quotes.",
              },
            ].map((persona) => (
              <Card
                key={persona.title}
                className="card-hover-lift"
              >
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center mb-2">
                    <persona.icon className="h-6 w-6 text-primary" aria-hidden="true" />
                  </div>
                  <CardTitle className="font-display text-base">
                    {persona.title}
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed text-foreground/80">
                    {persona.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Platform Facts ──────────────────────────────────────────── */}
      <section className="py-12 bg-gradient-to-br from-primary to-secondary text-primary-foreground relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.02]"
          style={{
            backgroundImage: `
              repeating-linear-gradient(
                90deg,
                transparent,
                transparent 2px,
                white 2px,
                white 4px
              )
            `,
          }}
        />
        <div className="container mx-auto px-4 relative z-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div>
              <div className="font-display text-2xl">6</div>
              <div className="text-sm opacity-80">Material Categories</div>
            </div>
            <div>
              <div className="font-display text-2xl">US-Focused</div>
              <div className="text-sm opacity-80">State territory controls</div>
            </div>
            <div>
              <div className="font-display text-2xl">Clear Fees</div>
              <div className="text-sm opacity-80">Shown separately by role</div>
            </div>
            <div>
              <div className="font-display text-2xl">Milestone-Based</div>
              <div className="text-sm opacity-80">Seller transfers</div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Buyer / Seller Fork ───────────────────────────────────────── */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <h2 className="font-display text-3xl sm:text-4xl">
              Which side of the trade are you on?
            </h2>
            <p className="mt-4 text-muted-foreground">
              PlankMarket works for both sides. Pick your path.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-3xl mx-auto">
            {/* Buyer Card */}
            <Link
              href="/for-buyers"
              className="group relative rounded-2xl border-2 border-border bg-card p-8 text-left transition-all duration-300 hover:border-primary hover:shadow-elevation-lg hover:-translate-y-1"
            >
              <div className="absolute top-0 left-0 right-0 h-1.5 rounded-t-2xl bg-gradient-to-r from-primary to-primary/60 opacity-0 transition-opacity group-hover:opacity-100" />
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center mb-5">
                <ShoppingCart
                  className="h-7 w-7 text-primary"
                  aria-hidden="true"
                />
              </div>
              <h3 className="font-display text-2xl mb-2">
                I&apos;m a Buyer
              </h3>
              <p className="text-muted-foreground text-base leading-relaxed mb-4">
                Source surplus hardwood, engineered, LVP, laminate, bamboo,
                and tile at closeout pricing with seller verification shown on
                every lot. Full specs and photos support comparison, while
                buyer fees and freight are shown before payment.
              </p>
              <span className="inline-flex items-center text-sm font-semibold text-primary group-hover:gap-2 transition-all">
                See buyer benefits
                <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>

            {/* Seller Card */}
            <Link
              href="/for-sellers"
              className="group relative rounded-2xl border-2 border-border bg-card p-8 text-left transition-all duration-300 hover:border-secondary hover:shadow-elevation-lg hover:-translate-y-1"
            >
              <div className="absolute top-0 left-0 right-0 h-1.5 rounded-t-2xl bg-gradient-to-r from-secondary to-secondary/60 opacity-0 transition-opacity group-hover:opacity-100" />
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-secondary/10 to-primary/10 flex items-center justify-center mb-5">
                <Store
                  className="h-7 w-7 text-secondary"
                  aria-hidden="true"
                />
              </div>
              <h3 className="font-display text-2xl mb-2">
                I&apos;m a Seller
              </h3>
              <p className="text-muted-foreground text-base leading-relaxed mb-4">
                Liquidate overstock and closeout inventory to verified
                buyers in supported markets. {PUBLIC_COMMERCIAL_COPY.sellerMarketplaceFeeLabel} plus
                inventory-only processing on completed sales. Projected seller
                transfer shown before you accept.
              </p>
              <span className="inline-flex items-center text-sm font-semibold text-secondary group-hover:gap-2 transition-all">
                See seller benefits
                <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
          </div>

          {/* Browse link */}
          <p className="mt-8 text-center text-sm text-muted-foreground">
            Just browsing?{" "}
            <Link
              href="/listings"
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              View all listings
            </Link>
          </p>
        </div>
      </section>

      {/* ─── Final CTA: The Clock Is Running ───────────────────────────── */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="rounded-3xl bg-gradient-to-br from-primary to-secondary p-12 text-white relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute top-0 right-0 w-64 h-64 bg-accent/20 rounded-full blur-3xl"
            />
            <div
              aria-hidden="true"
              className="absolute bottom-0 left-0 w-48 h-48 bg-white/5 rounded-full blur-3xl"
            />

            <div className="text-center relative z-10">
              <h2 className="font-display text-3xl sm:text-4xl mb-4">
                Every day surplus sits, the margin shrinks.
              </h2>
              <p className="text-white/85 mb-8 max-w-xl mx-auto text-lg leading-relaxed">
                Sellers: list your surplus and get it in front of verified
                buyers in supported markets. Buyers: stop missing deals.
                Set alerts for the products you need and source at
                closeout prices.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Button asChild size="xl" variant="gold">
                  <Link href="/register?role=seller">
                    List Your Inventory
                    <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="xl"
                  variant="outline"
                  className="border-2 border-white/70 text-white bg-white/10 hover:bg-white/20"
                >
                  <Link href="/register?role=buyer">
                    Sign Up as Buyer
                    <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
              <p className="mt-6 text-sm text-white/85">
                Free to join. No listing fees. No required subscription.
                Upgrade to Pro only if you need advanced tools.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
