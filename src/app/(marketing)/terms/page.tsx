import { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  ArrowRight,
  FileText,
  UserCheck,
  ShieldCheck,
  ShoppingCart,
  DollarSign,
  Ban,
  Scale,
  AlertTriangle,
  BookOpen,
  Gavel,
  RefreshCw,
  MapPin,
  Mail,
  CreditCard,
  Truck,
  Clock,
  Package,
  FileCheck,
  ShieldAlert,
} from "lucide-react";
import { PUBLIC_COMMERCIAL_COPY } from "@/lib/public-commercial-copy";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "PlankMarket Terms of Service governing the use of the B2B flooring liquidation marketplace.",
  robots: { index: false, follow: true },
};

export const revalidate = 3600;

export default function TermsOfServicePage() {
  const sections = [
    {
      icon: FileText,
      number: "1",
      title: "Acceptance of Terms",
      content: (
        <p className="text-sm text-muted-foreground">
          By accessing or using PlankMarket, you agree to be bound by these Terms of Service and all applicable laws and regulations. If you do not agree with any of these terms, you are prohibited from using or accessing this site.
        </p>
      ),
    },
    {
      icon: UserCheck,
      number: "2",
      title: "Eligibility",
      content: (
        <p className="text-sm text-muted-foreground">
          You must be at least 18 years old and have the legal capacity to enter into contracts to use PlankMarket. By registering an account, you represent and warrant that you meet these eligibility requirements. You also represent that you are acting on behalf of a legitimate business entity with authority to bind that entity to these terms. Buyers may register and browse before verification, but must be approved before placing orders. Sellers may register and explore before verification, but must be approved before creating listings.
        </p>
      ),
    },
    {
      icon: ShieldCheck,
      number: "3",
      title: "User Accounts",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. You must:
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Provide accurate and complete registration information</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Keep your account information up to date</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Notify us immediately of any unauthorized use of your account</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Not share your account credentials with others</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Not create multiple accounts for fraudulent purposes</li>
          </ul>
        </div>
      ),
    },
    {
      icon: ShoppingCart,
      number: "4",
      title: "Listings and Product Information",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Sellers are responsible for the accuracy and completeness of all listing information. Sellers warrant that:
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>They have legal ownership or authorization to sell listed items</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>All product information is accurate and not misleading</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Listed products comply with all applicable laws and regulations</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Product images accurately represent the actual items for sale</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>They will honor the terms and pricing stated in their listings</li>
          </ul>
        </div>
      ),
    },
    {
      icon: DollarSign,
      number: "5",
      title: "Transactions and Payment",
      content: (
        <p className="text-sm text-muted-foreground">
          All transactions on PlankMarket are contracts between buyers and sellers. PlankMarket acts as a marketplace platform and is not a party to these transactions. Payment processing is handled through our secure third-party payment processor (Stripe). By making a purchase, you authorize us to charge the total amount including applicable fees.
        </p>
      ),
    },
    {
      icon: DollarSign,
      number: "6",
      title: "Transaction Fees and Refunds",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">PlankMarket charges the following fees:</p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Buyer Fee:</strong> {PUBLIC_COMMERCIAL_COPY.buyerMarketplaceFeePercent}% of the inventory subtotal only, added to the buyer&apos;s total at checkout</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Seller Fee:</strong> {PUBLIC_COMMERCIAL_COPY.sellerMarketplaceFeePercent}% of the inventory subtotal, deducted from seller payout</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Seller Processing Fee:</strong> {PUBLIC_COMMERCIAL_COPY.sellerProcessingLabel} calculated on inventory subtotal only and deducted from seller payout</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Platform Processing Share:</strong> PlankMarket absorbs processing costs attributable to shipping and any remaining processor share not assigned to seller</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Shipping Charge:</strong> Shipping is quoted separately at checkout. The quoted amount may include carrier charges plus PlankMarket shipping margin and is charged to the buyer unless otherwise agreed</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            All fees are subject to change with 30 days notice. Before a seller transfer is recorded, approved refunds return the full remaining captured balance, including buyer and seller marketplace fees. After a seller transfer is recorded, approved partial refunds receive proportional marketplace fee adjustments; third-party processor fees remain subject to Stripe&apos;s refund terms and applicable law.
          </p>
        </div>
      ),
    },
    {
      icon: CreditCard,
      number: "7",
      title: "Payment Hold and Release",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {PUBLIC_COMMERCIAL_COPY.paymentHoldModel}{" "}
            {PUBLIC_COMMERCIAL_COPY.sellerTransferWithhold} Bank availability
            depends on Stripe and the connected account&apos;s payout schedule.
          </p>
          <p className="text-sm text-muted-foreground">
            PlankMarket uses Stripe payment processing followed by a seller
            Connect transfer. By using the platform, you acknowledge that{" "}
            {PUBLIC_COMMERCIAL_COPY.notRegulatedEscrow}
          </p>
        </div>
      ),
    },
    {
      icon: Package,
      number: "8",
      title: "Condition and Grading",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Surplus flooring materials are sold in the condition described in the listing. Common condition grades include:
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>New Overstock:</strong> Unused, first-quality materials from excess production or canceled orders</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Discontinued:</strong> First-quality materials no longer in active production</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Closeout:</strong> End-of-line inventory being cleared at reduced prices</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Seconds:</strong> Materials with minor cosmetic imperfections that do not affect performance</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Slight Damage:</strong> Materials with visible defects; extent described in listing</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Returns:</strong> Previously sold materials returned by end customers; condition varies</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span><strong>Remnants:</strong> Partial lots or leftover quantities from larger orders</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            Sellers must accurately describe the condition of materials. Buyers acknowledge that surplus materials may have minor variations and should review all listing photos and descriptions carefully before purchase.
          </p>
        </div>
      ),
    },
    {
      icon: Truck,
      number: "9",
      title: "Freight and Shipping",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            <strong>Shipping Responsibility:</strong> Unless otherwise agreed between buyer and seller, the buyer is responsible for carrier shipping charges. PlankMarket may facilitate shipping quotes and booking through integrated freight carriers. The displayed shipping charge may include carrier charges plus PlankMarket shipping service margin.
          </p>
          <p className="text-sm text-muted-foreground">
            <strong>Packaging Requirements:</strong> Sellers must ensure all materials are properly palletized, banded, and stretch-wrapped for LTL freight shipment. Inadequate packaging that results in damage during transit is the seller&apos;s responsibility.
          </p>
          <p className="text-sm text-muted-foreground">
            <strong>Required Shipment Information:</strong> Sellers must provide accurate weight, dimensions, pallet count, and material classification for freight quotes.
          </p>
          <p className="text-sm text-muted-foreground">
            <strong>Risk of Loss:</strong> Title and risk of loss transfer from seller to buyer upon carrier pickup. Freight damage claims should be filed with the carrier, with PlankMarket assisting in documentation.
          </p>
          <p className="text-sm text-muted-foreground">
            <strong>Delivery Receipt:</strong> Both parties acknowledge that the signed delivery receipt (Bill of Lading) serves as the primary evidence of shipment condition at delivery.
          </p>
        </div>
      ),
    },
    {
      icon: Clock,
      number: "10",
      title: "Inspection and Acceptance",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Buyers must inspect all shipments upon delivery and note any visible damage, shortage, or discrepancy on the delivery receipt (Bill of Lading) at the time of delivery.
          </p>
          <p className="text-sm text-muted-foreground">
            Buyers have 48 hours after delivery to report damage, shortage, or material discrepancy to PlankMarket with supporting evidence including:
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Photographs of damaged or incorrect materials</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Copy of the signed delivery receipt with noted exceptions</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Description of the issue</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            Claims submitted after the 48-hour reporting window are accepted
            only through an explicit administrative exception with a documented
            reason. Seller-transfer timing is governed separately by confirmed
            live pickup, the configured release delay, and the withhold
            conditions in Payment Hold and Release. The 48-hour inspection
            window does not by itself release or delay the seller transfer.
          </p>
        </div>
      ),
    },
    {
      icon: Scale,
      number: "11",
      title: "Dispute Resolution",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            In the event of a dispute between buyer and seller, PlankMarket will mediate in good faith. Both parties agree to:
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Provide requested evidence within 3 business days</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Cooperate with PlankMarket&apos;s investigation</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Accept PlankMarket&apos;s resolution as binding for transactions under $5,000</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            For disputes exceeding $5,000, either party may pursue resolution through binding arbitration administered by the American Arbitration Association under its Commercial Arbitration Rules, conducted in the State of Wyoming.
          </p>
          <p className="text-sm text-muted-foreground">
            <strong>CLASS ACTION WAIVER:</strong> You agree that any dispute resolution proceedings will be conducted only on an individual basis and not in a class, consolidated, or representative action.
          </p>
        </div>
      ),
    },
    {
      icon: ShieldAlert,
      number: "12",
      title: "Chargebacks and Payment Reversals",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            If a buyer initiates a chargeback or payment reversal through their payment provider, PlankMarket reserves the right to:
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Suspend the buyer&apos;s account pending investigation</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Provide transaction evidence to the payment processor</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Deduct disputed amounts from the buyer&apos;s future transactions</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Pursue recovery of funds if the chargeback is determined to be fraudulent</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            PlankMarket retains delivery confirmation and dispute records for chargeback review. Chargeback outcomes are determined by Stripe and the applicable payment networks and are not guaranteed.
          </p>
        </div>
      ),
    },
    {
      icon: FileCheck,
      number: "13",
      title: "Seller Representations and Indemnity",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            By listing materials on PlankMarket, sellers represent and warrant that:
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>They have clear title and authority to sell the listed materials</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Material descriptions, photos, and condition reports are accurate</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Materials comply with applicable safety standards (CARB2, FloorScore, etc. where claimed)</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Materials do not infringe on any third-party intellectual property rights</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            Sellers agree to indemnify and hold harmless PlankMarket from any claims arising from misrepresentation, intellectual property infringement, product defects, or regulatory non-compliance related to their listings.
          </p>
        </div>
      ),
    },
    {
      icon: Ban,
      number: "14",
      title: "Prohibited Items and Conduct",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">The following items and activities are strictly prohibited:</p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Counterfeit or illegally obtained goods</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Products that violate intellectual property rights</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Hazardous materials not properly classified and documented</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Stolen property or property obtained through fraud</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Items that violate local, state, or federal laws</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Fraudulent listings or deceptive practices</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Harassment, threats, or abusive behavior toward other users</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Attempts to circumvent platform fees or payment systems</li>
          </ul>
        </div>
      ),
    },
    {
      icon: AlertTriangle,
      number: "15",
      title: "Limitation of Liability",
      content: (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            PlankMarket provides the platform on an &quot;as is&quot; and &quot;as available&quot; basis. We make no warranties, express or implied, regarding the quality, accuracy, or availability of products listed. To the fullest extent permitted by law, PlankMarket shall not be liable for:
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground ml-4">
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Any indirect, incidental, special, or consequential damages</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Loss of profits, revenue, data, or business opportunities</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Product quality, delivery, or post-sale issues</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Actions or omissions of buyers or sellers on the platform</li>
            <li className="flex items-start gap-2"><span className="text-primary mt-1.5 shrink-0">&#8226;</span>Unauthorized access to or alteration of your data</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            Our total liability shall not exceed the fees paid by you to PlankMarket in the 12 months preceding the claim.
          </p>
        </div>
      ),
    },
    {
      icon: BookOpen,
      number: "16",
      title: "Intellectual Property",
      content: (
        <p className="text-sm text-muted-foreground">
          All content on PlankMarket, including logos, trademarks, text, graphics, and software, is the property of PlankMarket or its licensors and is protected by copyright and intellectual property laws. You may not copy, modify, distribute, or create derivative works without our express written permission.
        </p>
      ),
    },
    {
      icon: Ban,
      number: "17",
      title: "Termination",
      content: (
        <p className="text-sm text-muted-foreground">
          We reserve the right to suspend or terminate your account at any time for violations of these Terms of Service or for any other reason at our sole discretion. Upon termination, your right to use the platform will immediately cease, and we may delete your account and associated data.
        </p>
      ),
    },
    {
      icon: RefreshCw,
      number: "18",
      title: "Changes to Terms",
      content: (
        <p className="text-sm text-muted-foreground">
          We reserve the right to modify these Terms of Service at any time. Changes will be effective immediately upon posting. Your continued use of PlankMarket after changes are posted constitutes acceptance of the modified terms. We encourage you to review these terms periodically.
        </p>
      ),
    },
    {
      icon: MapPin,
      number: "19",
      title: "Governing Law",
      content: (
        <p className="text-sm text-muted-foreground">
          These Terms of Service shall be governed by and construed in accordance with the laws of the State of Wyoming, without regard to its conflict of law provisions. Subject to the dispute resolution and arbitration provisions of Section 11, any disputes not subject to arbitration (including actions to compel arbitration or enforce an arbitral award) shall be subject to the exclusive jurisdiction of the state and federal courts located in Wyoming.
        </p>
      ),
    },
    {
      icon: Mail,
      number: "20",
      title: "Contact Information",
      content: (
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>
            PlankMarket is operated by ABM Studios LLC, a Wyoming limited liability company.
          </p>
          <p>
            If you have questions about these Terms of Service, please contact us at{" "}
            <a href="mailto:legal@plankmarket.com" className="text-primary hover:underline font-medium">
              legal@plankmarket.com
            </a>
            .
          </p>
        </div>
      ),
    },
  ];

  return (
    <>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-primary/5 to-background py-20">
        <div aria-hidden="true" className="absolute top-20 left-10 w-72 h-72 bg-accent/10 rounded-full blur-3xl" />
        <div aria-hidden="true" className="absolute bottom-10 right-10 w-96 h-96 bg-accent/10 rounded-full blur-3xl" />

        <div className="container mx-auto px-4 relative z-10">
          <div className="mx-auto max-w-3xl text-center">
            <Badge className="mb-4 border-transparent bg-amber-100 text-amber-800">
              Legal
            </Badge>
            <h1 className="font-display text-4xl tracking-tight sm:text-5xl">
              Terms of Service
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
              Please read these terms carefully before using PlankMarket. By accessing our platform, you agree to be bound by these terms.
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              Last Updated: March 1, 2026
            </p>
          </div>
        </div>
      </section>

      {/* Sections */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto space-y-4">
            {sections.map((section) => (
              <Card key={section.number}>
                <CardHeader className="flex-row items-start gap-4 pb-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center shrink-0">
                    <section.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                  </div>
                  <h2 className="text-lg font-display font-semibold leading-none tracking-tight pt-1.5">
                    {section.number}. {section.title}
                  </h2>
                </CardHeader>
                <CardContent className="sm:pl-[4.5rem]">
                  {section.content}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center">
            <Separator className="mb-8" />
            <div className="flex items-center justify-center gap-2 mb-4">
              <Gavel className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="font-display text-xl">Related Policies</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-6">
              Please also review our other policies that govern your use of PlankMarket.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button asChild variant="outline">
                <Link href="/privacy">
                  Privacy Policy <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/contact">
                  Contact Us <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
