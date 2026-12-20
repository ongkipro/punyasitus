import * as React from "react";
import {
  BadgeCheckIcon,
  ChevronsUpDownIcon,
  KeyRoundIcon,
  LogOutIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { SignOutDialog } from "./ConfirmDialog";

export function getDisplayInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "PS";
  if (parts.length === 1) return (parts[0] ?? "PS").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

export interface ProfileDropdownProps {
  userDisplayName: string;
  userRoleLabel: string;
  userEmail?: string;
  billingHref?: string;
  isConsole?: boolean;
}

function AccountLinks({ billingHref }: Pick<ProfileDropdownProps, "billingHref">) {
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuItem render={<a href="/account" />}>
          <BadgeCheckIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>Akun Saya</span>
        </DropdownMenuItem>
        <DropdownMenuItem render={<a href="/account/security" />}>
          <ShieldCheckIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>Keamanan &amp; 2FA</span>
        </DropdownMenuItem>
        <DropdownMenuItem render={<a href="/account/connected-apps" />}>
          <KeyRoundIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>Aplikasi AI Terhubung</span>
        </DropdownMenuItem>
        {billingHref && (
          <DropdownMenuItem render={<a href={billingHref} />}>
            <ReceiptTextIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Langganan &amp; Tagihan</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
    </>
  );
}

function ProfileMenuItems({
  userDisplayName, userEmail, userRoleLabel, billingHref, isConsole, signOutTestId, onSignOut,
}: ProfileDropdownProps & { signOutTestId?: string; onSignOut: () => void }) {
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="py-1.5 font-normal">
          <div className="flex flex-col gap-0.5">
            <p className="truncate text-sm font-semibold text-foreground">{userDisplayName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {userEmail ?? userRoleLabel}
            </p>
          </div>
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      {!isConsole && <AccountLinks billingHref={billingHref} />}
      <DropdownMenuItem
        variant="destructive"
        data-testid={signOutTestId}
        onClick={onSignOut}
      >
        <LogOutIcon className="size-4" aria-hidden="true" />
        <span>Keluar</span>
      </DropdownMenuItem>
    </>
  );
}

/**
 * Topbar profile menu adopted from `volum-admin` (`ProfileDropdown`),
 * wired to PunyaSitus `/account/**` routes and real Better Auth sign-out.
 */
export function ProfileDropdown({
  userDisplayName,
  userRoleLabel,
  userEmail,
  billingHref,
  isConsole,
}: ProfileDropdownProps) {
  const [signOutOpen, setSignOutOpen] = React.useState(false);
  const initials = getDisplayInitials(userDisplayName);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          data-testid="profile-dropdown-trigger"
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Menu akun pengguna"
              className="min-h-11 min-w-11 rounded-full p-0 md:min-h-8 md:min-w-8"
            />
          }
        >
          <Avatar size="default" className="size-8">
            <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60 max-md:[&_[role=menuitem]]:min-h-11">
          <ProfileMenuItems
            userDisplayName={userDisplayName}
            userEmail={userEmail}
            userRoleLabel={userRoleLabel}
            billingHref={billingHref}
            isConsole={isConsole}
            signOutTestId="profile-signout-item"
            onSignOut={() => setSignOutOpen(true)}
          />
        </DropdownMenuContent>
      </DropdownMenu>

      <SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} />
    </>
  );
}

export interface SidebarNavUserProps extends ProfileDropdownProps {
  collapsed?: boolean;
}

/**
 * Sidebar footer user menu adopted from `volum-admin` (`NavUser`).
 */
export function SidebarNavUser({
  userDisplayName,
  userRoleLabel,
  userEmail,
  billingHref,
  isConsole,
  collapsed = false,
}: SidebarNavUserProps) {
  const [signOutOpen, setSignOutOpen] = React.useState(false);
  const initials = getDisplayInitials(userDisplayName);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          data-testid="sidebar-user-trigger"
          render={
            <button
              type="button"
              aria-label={`Akun ${userDisplayName}`}
              title={`${userDisplayName} (${userRoleLabel})`}
              className={cn(
                "flex w-full items-center rounded-md p-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                collapsed ? "justify-center" : "gap-2.5",
              )}
            />
          }
        >
          <Avatar size="default" className="size-8 shrink-0">
            <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <>
              <div className="hidden min-w-0 flex-1 lg:block">
                <p className="truncate text-sm font-medium leading-tight text-sidebar-foreground">
                  {userDisplayName}
                </p>
                <p className="truncate text-xs leading-tight text-muted-foreground">
                  {userRoleLabel}
                </p>
              </div>
              <ChevronsUpDownIcon
                className="hidden size-4 shrink-0 text-muted-foreground lg:block"
                aria-hidden="true"
              />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="end" sideOffset={8} className="min-w-60 max-md:[&_[role=menuitem]]:min-h-11">
          <ProfileMenuItems
            userDisplayName={userDisplayName}
            userEmail={userEmail}
            userRoleLabel={userRoleLabel}
            billingHref={billingHref}
            isConsole={isConsole}
            onSignOut={() => setSignOutOpen(true)}
          />
        </DropdownMenuContent>
      </DropdownMenu>

      <SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} />
    </>
  );
}
