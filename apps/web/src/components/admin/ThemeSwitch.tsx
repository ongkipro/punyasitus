import * as React from "react";
import { CheckIcon, LaptopIcon, MoonIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type AdminTheme = "light" | "dark" | "system";

export const ADMIN_THEME_STORAGE_KEY = "ps-admin-theme";

function readStoredTheme(): AdminTheme {
  if (typeof window === "undefined") return "light";
  try {
    const raw = window.localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    // Ignore storage restriction
  }
  return "light";
}

export function resolveEffectiveTheme(theme: AdminTheme): "light" | "dark" {
  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function applyAdminTheme(theme: AdminTheme): void {
  if (typeof document === "undefined") return;
  const resolved = resolveEffectiveTheme(theme);
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

export function useAdminTheme(): {
  theme: AdminTheme;
  setTheme: (next: AdminTheme) => void;
} {
  const [theme, setThemeState] = React.useState<AdminTheme>("light");

  React.useEffect(() => {
    const initial = readStoredTheme();
    setThemeState(initial);
    applyAdminTheme(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = () => {
      if (readStoredTheme() === "system") {
        applyAdminTheme("system");
      }
    };
    media.addEventListener("change", handleMediaChange);
    return () => media.removeEventListener("change", handleMediaChange);
  }, []);

  const setTheme = React.useCallback((next: AdminTheme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(ADMIN_THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage restriction
    }
    applyAdminTheme(next);
  }, []);

  return { theme, setTheme };
}

export interface ThemeSwitchProps {
  theme: AdminTheme;
  onThemeChange: (next: AdminTheme) => void;
}

/**
 * Light / Dark / System theme switch adopted from `volum-admin` (`ThemeSwitch`)
 * using Base UI `@base-ui/react/menu`.
 */
export function ThemeSwitch({ theme, onThemeChange }: ThemeSwitchProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid="theme-switch-trigger"
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Ubah tema tampilan"
            className="relative min-h-11 min-w-11 md:min-h-8 md:min-w-8"
          />
        }
      >
        <SunIcon
          className="size-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90"
          aria-hidden="true"
        />
        <MoonIcon
          className="absolute size-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0"
          aria-hidden="true"
        />
        <span className="sr-only">Ubah tema tampilan</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Tema Tampilan</DropdownMenuLabel>
          <DropdownMenuItem
            data-testid="theme-option-light"
            onClick={() => onThemeChange("light")}
          >
            <SunIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Terang</span>
            <CheckIcon
              className={cn("ml-auto size-3.5 text-primary", theme !== "light" && "opacity-0")}
              aria-hidden="true"
            />
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid="theme-option-dark"
            onClick={() => onThemeChange("dark")}
          >
            <MoonIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Gelap</span>
            <CheckIcon
              className={cn("ml-auto size-3.5 text-primary", theme !== "dark" && "opacity-0")}
              aria-hidden="true"
            />
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid="theme-option-system"
            onClick={() => onThemeChange("system")}
          >
            <LaptopIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Ikuti Sistem</span>
            <CheckIcon
              className={cn("ml-auto size-3.5 text-primary", theme !== "system" && "opacity-0")}
              aria-hidden="true"
            />
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
