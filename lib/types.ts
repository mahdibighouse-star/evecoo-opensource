export type Role = 'owner' | 'staff';
export type SessionUser = { id: string; email: string; role: Role; businessId: string; businessName: string; admin?: boolean };
export type Client = {
  id: string;
  name: string;
  email: string | null;
  birthday: string | null;
  stamps: number;
  createdAt: string;
  lastVisit: string | null;
  /** Agreed to e-mails and did not unsubscribe. */
  canEmail: boolean;
  optedOut: boolean;
};
export type PlanInfo = { plan: 'free' | 'pro'; requestedAt: string | null; clients: number };
export type Shop = PlanInfo & { id: string; name: string; email: string; createdAt: string };
export type Card = {
  name: string;
  reward: string;
  stampsRequired: number;
  color: string;
  /** Library stamp name, 'custom' (owner image) or null. */
  icon: string | null;
  logo: string | null;
  stampImage: string | null;
  /** Wallpaper name, 'none', 'custom' (owner photo) or null (default). */
  wallpaper: string | null;
  wallpaperImage: string | null;
};
export type PublicCard = Card & { businessId: string; businessName: string };
export type StampResult = { stamps: number; redeemable: boolean };
export type CustomerView = {
  customerId: string;
  name: string;
  stamps: number;
  stampsRequired: number;
  redeemable: boolean;
  reward: string;
  businessName: string;
  cardName: string;
  color: string;
};
export type PassJson = {
  platform: 'apple' | 'google';
  serialNumber: string;
  stamps: number;
  stampsRequired: number;
  reward: string;
  businessName: string;
  customerName: string;
  cardName: string;
  color: string;
  redeemable: boolean;
  barcode: { format: 'QR'; message: string };
  icon: string | null;
  logo: string | null;
  stampImage: string | null;
  /** Wallpaper name, 'none', 'custom' (owner photo) or null (default). */
  wallpaper: string | null;
  wallpaperImage: string | null;
};
export type MessageKind = 'broadcast' | 'winback' | 'birthday' | 'welcome';
export type MessageSummary = {
  id: string;
  title: string;
  body: string;
  kind: MessageKind;
  recipients: number;
  createdAt: string;
};
export type CustomerMessage = { id: string; title: string; body: string; kind: MessageKind; createdAt: string };
export type Stats = {
  customers: number;
  returning: number;
  returningPercent: number;
  visitsByHour: number[];
  visitsByWeekday: number[];
};
