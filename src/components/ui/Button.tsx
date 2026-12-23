import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "accent" | "secondary" | "outline" | "ghost";
const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  accent: "bg-accent text-accent-foreground hover:bg-accent/90",
  secondary: "border-2 border-primary bg-surface text-primary hover:bg-primary-soft",
  outline: "border border-border bg-surface text-foreground hover:bg-surface-muted",
  ghost: "text-primary hover:bg-primary-soft",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "lg"; block?: boolean }>(
  function Button({ variant = "primary", size = "md", block, className = "", ...props }, ref) {
    return (
      <button
        ref={ref}
        className={`inline-flex items-center justify-center gap-2 rounded-pill font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${size === "lg" ? "min-h-14 px-4 text-base" : "min-h-11 px-5 text-sm"} ${variants[variant]} ${block ? "w-full" : ""} ${className}`}
        {...props}
      />
    );
  },
);
