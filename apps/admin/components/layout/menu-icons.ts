import {
  Activity,
  BadgeCheck,
  BarChart3,
  Building2,
  CalendarRange,
  ClipboardList,
  Clock,
  Coins,
  Eye,
  FileCheck2,
  Headset,
  HeartPulse,
  History,
  Hourglass,
  Inbox,
  Landmark,
  LayoutDashboard,
  MessageCircle,
  MessageSquareText,
  PackageCheck,
  PhoneCall,
  ReceiptText,
  Settings,
  SlidersHorizontal,
  Store,
  Tags,
  TrendingUp,
  UserPlus,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { MenuIcon } from "@/lib/admin-menu";

/** The icon beside each place on the menu, and beside its pages in the command palette. */
export const MENU_ICONS: Record<MenuIcon, LucideIcon> = {
  mywork: ClipboardList,
  dashboard: LayoutDashboard,
  merchants: Building2,
  leads: UserPlus,
  support: Headset,
  money: Landmark,
  numbers: BarChart3,
  settings: Settings,
};

/**
 * The icon of each page under a place, by its address: what the folded menu
 * shows in a place's stack. Every link in MENU and SETTINGS_SECTION has one
 * (admin-menu.test.ts).
 */
export const PAGE_ICONS: Readonly<Record<string, LucideIcon>> = {
  "/merchants": Store,
  "/trials": Hourglass,
  "/setup": PhoneCall,
  "/paying": BadgeCheck,
  "/health": HeartPulse,
  "/delivered-rate": PackageCheck,
  "/all-orders": ReceiptText,
  "/all-customers": Users,
  "/leads": Inbox,
  "/leads/analytics": BarChart3,
  "/payments": FileCheck2,
  "/billing": Wallet,
  "/whatsapp": MessageCircle,
  "/plans": Tags,
  "/revenue": Coins,
  "/usage": Clock,
  "/weekly-numbers": CalendarRange,
  "/grow": TrendingUp,
  "/settings": SlidersHorizontal,
  "/team": UsersRound,
  "/activity": History,
  "/status": Activity,
  "/texts": MessageSquareText,
  "/preview": Eye,
};
