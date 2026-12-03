"use client";
export default function LogoutButton() {
  return (
    <button
      className="rounded bg-slate-200 px-4 py-2 text-sm font-medium"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/login";
      }}
    >
      Sign out
    </button>
  );
}
