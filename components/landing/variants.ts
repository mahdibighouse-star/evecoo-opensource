// The A/B variant registry. See docs/VARIANTS.md.
//
// To add a B version of a section: build the component, import it here and add it to that section's
// `variants` map. Nothing else changes: the page renders every section through <VariantSlot>, the
// "Compare" panel lists every section with more than one variant, and `?<section>=<variant>` works.
import type { ComponentType } from 'react';
import { Hero } from './Hero';
import { HeroBowl } from './herob/HeroBowl';
import { HeroStamp } from './heroc/HeroStamp';
import { LogosPicker } from './logosb/LogosPicker';
import { Logos, Features } from './Features';
import { HowItWorks } from './HowItWorks';
import { FeaturesB } from './featuresb/FeaturesB';
import { HowItWorksB } from './howb/HowItWorksB';
import { Bento, Problem } from './Bento';
import { Service } from './Service';
import { DashPreview } from './DashPreview';
import { Pricing, Faq } from './PricingFaq';
import { DashPreviewB } from './dashb/DashPreviewB';
import { PricingB } from './pricb/PricingB';
import { FaqB } from './faqb/FaqB';
import { BentoB } from './bentob/BentoB';
import { ProblemB } from './problemb/ProblemB';
import { ServiceB } from './serviceb/ServiceB';

/**
 * Visitors always get the defaults below. The Compare panel, `/compare/` and the `?<section>=` parameters only work in
 * `next dev`, or in a build made with NEXT_PUBLIC_COMPARE=1.
 */
export const COMPARE = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_COMPARE === '1';

export type SectionDef = {
  /** Shown in the Compare panel. */
  label: string;
  /** Variant used when the URL does not say otherwise. Must be a key of `variants`. */
  default: string;
  /** Variant id (lower-case letter or short word) -> component. The first listed is shown first. */
  variants: Record<string, ComponentType>;
};

/** Order = order in the Compare panel (and the page order). Keys are the URL parameters. */
export const SECTIONS: Record<string, SectionDef> = {
  hero: { label: 'Hero', default: 'a', variants: { a: Hero, b: HeroBowl, c: HeroStamp } },
  logos: { label: 'Logos', default: 'b', variants: { a: Logos, b: LogosPicker } },
  features: { label: 'Features', default: 'a', variants: { a: Features, b: FeaturesB } },
  how: { label: 'How it works', default: 'b', variants: { a: HowItWorks, b: HowItWorksB } },
  bento: { label: 'Benefits', default: 'b', variants: { a: Bento, b: BentoB } },
  problem: { label: 'Problem', default: 'b', variants: { a: Problem, b: ProblemB } },
  service: { label: 'Service', default: 'b', variants: { a: Service, b: ServiceB } },
  dash: { label: 'Dashboard', default: 'b', variants: { a: DashPreview, b: DashPreviewB } },
  pricing: { label: 'Pricing', default: 'b', variants: { a: Pricing, b: PricingB } },
  faq: { label: 'FAQ', default: 'b', variants: { a: Faq, b: FaqB } },
};
