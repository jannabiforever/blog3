// Who is looking. Pages are CDN-cached for everyone, so the answer is asked for client-side,
// once per page load (signing in or out is a full page load, which asks again).
import { resolve } from "$app/paths";

export type Me = "guest" | "user" | "owner";

export const viewer = $state<{ me: Me | null }>({ me: null });

let asked = false;

export function askMe(): void {
  if (asked) return;
  asked = true;
  fetch(resolve("/api/me"))
    .then((r) => (r.ok ? r.json() : null))
    .then((me) => {
      if (me) viewer.me = me.owner ? "owner" : me.login ? "user" : "guest";
    })
    .catch(() => {
      asked = false;
    });
}
