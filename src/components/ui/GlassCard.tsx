import type { ReactNode } from "react";
import { View } from "react-native";

type GlassCardProps = {
  children: ReactNode;
  className?: string;
  flush?: boolean;
};

export function GlassCard({ children, className, flush = false }: GlassCardProps) {
  const bodyClass = flush ? (className ?? "") : `p-4 ${className ?? ""}`.trim();

  return (
    <View className="overflow-hidden rounded-xl border border-slate-800 bg-surface hover:border-secondary/60">
      <View className={bodyClass}>{children}</View>
    </View>
  );
}
