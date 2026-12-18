import { cn } from "../lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src="/nutrisnap.png"
      width="40"
      height="40"
      alt=""
      className={cn("shrink-0 rounded-xl", className)}
    />
  );
}
