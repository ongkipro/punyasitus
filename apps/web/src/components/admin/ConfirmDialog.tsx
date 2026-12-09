import * as React from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description: React.ReactNode;
  cancelText?: string;
  confirmText?: React.ReactNode;
  destructive?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  className?: string;
  onConfirm: () => void;
  children?: React.ReactNode;
}

/**
 * Reusable confirmation modal adopted from `volum-admin` (`ConfirmDialog`)
 * using Base UI `@base-ui/react/alert-dialog`.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  cancelText = "Batal",
  confirmText = "Lanjutkan",
  destructive = false,
  isLoading = false,
  disabled = false,
  className,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className={cn(className)}>
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>{cancelText}</AlertDialogCancel>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            disabled={disabled || isLoading}
            onClick={onConfirm}
          >
            {isLoading ? "Memproses..." : confirmText}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export interface SignOutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SignOutDialog({ open, onOpenChange }: SignOutDialogProps) {
  const [signingOut, setSigningOut] = React.useState(false);

  const handleSignOut = React.useCallback(async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({}),
      });
    } catch {
      // Redirect even if network fails so user reaches the sign-in screen cleanly
    } finally {
      window.location.assign("/auth/login");
    }
  }, []);

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Keluar dari akun?"
      description="Anda akan keluar dari sesi PunyaSitus di perangkat ini dan perlu masuk kembali untuk mengelola situs."
      cancelText="Batal"
      confirmText="Keluar"
      destructive
      isLoading={signingOut}
      onConfirm={handleSignOut}
    />
  );
}
