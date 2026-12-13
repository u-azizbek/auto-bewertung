"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { api, type Me } from "@/lib/api";

export function AccountMenu() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api.me().then(setMe, () => router.replace("/login?next=/dashboard"));
  }, [router]);

  async function logOut() {
    await api.logout().catch(() => {});
    router.replace("/login");
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      {me && (
        <span className="text-right">
          <span className="block font-medium">{me.full_name ?? me.email}</span>
          <span className="block text-neutral-500">
            {me.organizations.map((o) => `${o.name} · ${o.role}`).join(", ")}
          </span>
        </span>
      )}
      <button onClick={logOut} className="rounded-full border border-neutral-300 px-3 py-1.5">
        Log out
      </button>
    </div>
  );
}
