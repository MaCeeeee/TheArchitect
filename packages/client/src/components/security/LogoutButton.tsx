import { useState } from 'react';
import { LogOut, Loader2 } from 'lucide-react';
import { performLogout } from '../../services/logout';

interface LogoutButtonProps {
  /** `icon`: compact toolbar button · `link`: text link for minimal chrome */
  variant?: 'icon' | 'link';
}

/** Sign-out entry (THE-860). Revokes the server session, then signs out locally. */
export function LogoutButton({ variant = 'icon' }: LogoutButtonProps) {
  const [busy, setBusy] = useState(false);

  const onClick = () => {
    if (busy) return;
    setBusy(true);
    void performLogout();
  };

  if (variant === 'link') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-label="Sign out"
        className="flex items-center gap-1 text-[var(--text-tertiary)] underline-offset-2 hover:text-white hover:underline disabled:opacity-50"
      >
        {busy ? <Loader2 size={12} className="animate-spin" /> : <LogOut size={12} />}
        Sign out
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      title="Sign out"
      aria-label="Sign out"
      className="rounded p-1.5 text-[var(--text-secondary)] transition hover:bg-[#1a2a1a] hover:text-white disabled:opacity-50"
    >
      {busy ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />}
    </button>
  );
}
