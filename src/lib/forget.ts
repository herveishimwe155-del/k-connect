// "Delete my data on this phone": K-connect has no accounts, so everything it knows about a rider is on
// their phone. This erases it: alerts are cancelled on the server too, a shared ride stops, the push
// subscription is removed, and settings, visit counter and saved map files are cleared.
import { removeAlert } from "./alerts.ts";
import { stopRide } from "./ride.ts";
import { useApp } from "./store.ts";

export async function forgetThisPhone() {
  const { alerts, ride } = useApp.getState();
  await Promise.allSettled(alerts.map((a) => removeAlert(a)));
  if (ride) await stopRide().catch(() => {});
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    await sub?.unsubscribe();
  } catch {}
  try {
    for (const k of await caches.keys()) await caches.delete(k);
  } catch {}
  for (const store of [localStorage, sessionStorage]) {
    try {
      store.clear();
    } catch {}
  }
  // the app starts again as if it was opened for the first time
  location.replace("/");
}
