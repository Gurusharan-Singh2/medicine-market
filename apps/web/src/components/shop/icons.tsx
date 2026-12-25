import {
  Activity, Baby, Cross, Droplet, Dumbbell, Eye, Flower, Flower2, Gauge, HandHeart, HeartPulse, Leaf, Pill, Shield, Smile, Soup, Sparkle, Sparkles,
  Thermometer, Venus, Wind, HeartHandshake, ShieldCheck, Droplets, TestTube, type LucideIcon,
} from "lucide-react";

const MAP: Record<string, LucideIcon> = {
  thermometer: Thermometer, wind: Wind, droplet: Droplet, "heart-pulse": HeartPulse, shield: Shield, soup: Soup, sparkles: Sparkles, sparkle: Sparkle,
  flower: Flower, baby: Baby, leaf: Leaf, activity: Activity, cross: Cross, eye: Eye, smile: Smile, "flower-2": Flower2, gauge: Gauge, venus: Venus,
  "hand-heart": HandHeart, dumbbell: Dumbbell, pill: Pill, "heart-handshake": HeartHandshake, "shield-check": ShieldCheck, droplets: Droplets, "test-tube": TestTube,
};

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const I = MAP[name] ?? Pill;
  return <I className={className} aria-hidden />;
}
