"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { LngLat } from "@/core/geo.ts";
import type { NetIndex } from "@/core/network.ts";
import type { Place } from "@/core/types.ts";
import type { Vehicle } from "@/core/vehicles.ts";
import type { Announcement } from "./live.ts";
import type { Ride, RideNotice } from "./ride.ts";
import type { ActiveAlert } from "./alerts.ts";
import type { MessageKey } from "@/i18n/index.ts";

export type MessageKeyT = MessageKey;
import { detectLocale, translator, type Locale, type TFn } from "@/i18n/index.ts";

export type DemoMode = "off" | "map" | "showcase";
export type MapStyle = "map" | "satellite";
export type Theme = "auto" | "light" | "dark";
export type TextSize = "normal" | "large";

/** What the bottom sheet is about, so the map can highlight and frame it. */
export type Focus =
  | { kind: "none" }
  | { kind: "stop"; stop: number }
  | { kind: "park"; id: string }
  | { kind: "route"; ref: string; patternId?: string }
  | { kind: "bus"; id: string; patternId?: string }
  | { kind: "near"; at: LngLat }
  | { kind: "plan"; key: string; segments: { coords: LngLat[]; color: string; walk: boolean }[]; from?: LngLat; to?: LngLat };

interface Settings {
  /** arrival alerts set on this phone */
  alerts: ActiveAlert[];
  /** an active "I'm on this bus" share (kept across reloads) */
  ride: Ride | null;
  locale: Locale | null; // null until detected
  demoMode: DemoMode;
  /** the rider picked a demo mode themselves (otherwise the admin's default applies) */
  demoModeChosen: boolean;
  theme: Theme;
  /** the person picked light or dark themselves (otherwise the phone's setting is followed) */
  themeChosen: boolean;
  /** street map or satellite photos */
  mapStyle: MapStyle;
  /** hills, 3D buildings, tilt and rotate */
  view3d: boolean;
  /** the rider picked the map style or 3D themselves (otherwise computers get satellite photos) */
  lookChosen: boolean;
  /** bigger text everywhere */
  textSize: TextSize;
  /** fewer animations (the phone's own setting is always followed too) */
  reduceMotion: boolean;
  /** on the map screen: the live count + news line, and today's buses by the hour */
  showStatus: boolean;
  showForecast: boolean;
  /** buses refresh less often, to save mobile data and battery */
  dataSaver: boolean;
  /** anonymous visit counting (see lib/usage.ts) */
  countVisits: boolean;
  /** what the installed app opens on: the simple "Where to?" page (riders), or the live map */
  home: "map" | "simple";
  /** the last places this phone planned a trip to, newest first (one tap to plan again) */
  recent: SavedPlace[];
  /** seat tickets bought on this phone (the code and its secret; the ticket itself is on the server) */
  tickets: SavedTicket[];
  /** the rider's own places: home, work and favourites (one tap to plan a trip there) */
  myPlaces: MyPlace[];
  /** trips planned for later (kept until the day after) and routes saved for every day */
  trips: SavedTrip[];
}

export interface MyPlace extends SavedPlace {
  id: string;
  kind: "home" | "work" | "fav";
}
export interface SavedTrip {
  id: string;
  fromName: string;
  /** null = "my location" when the trip is opened */
  from: [number, number] | null;
  toName: string;
  to: [number, number];
  /** planned for this time (ms); null = a saved route for any day ("Home → Work") */
  at: number | null;
  mode: "leave" | "arrive";
  /** what the plan said when it was saved: buses, when to leave, when you arrive, the fare */
  refs: string[];
  leaveBy: number | null;
  arrive: number | null;
  fare: number | null;
  savedAt: number;
}

export interface SavedPlace {
  name: string;
  lat: number;
  lon: number;
}
export interface SavedTicket {
  code: string;
  secret: string;
  /** when the bus leaves (ms), to sort and to drop old tickets */
  at: number;
}

interface AppState extends Settings {
  net: NetIndex | null;
  netError: boolean;
  places: Place[] | null;
  live: Vehicle[];
  liveFetchedAt: number;
  liveError: boolean;
  announcements: Announcement[];
  configAt: number;
  rideNotice: RideNotice;
  /** public key for push subscriptions (from kc_config) */
  vapidKey: string | null;
  userPos: LngLat | null;
  locating: boolean;
  locationDenied: boolean;
  focus: Focus;
  follow: string | null;
  searchOpen: boolean;
  /** search is picking a trip-planner field instead of navigating */
  pickFor: "from" | "to" | null;
  layersOpen: boolean;
  /** every panel tucked away so the whole map shows */
  chromeHidden: boolean;
  /** one-off camera jump requested from the layers panel */
  cameraGoto: { target: "kigali" | "rwanda"; seq: number } | null;
  online: boolean;
  set: (p: Partial<AppState>) => void;
}

// localStorage can throw (private mode, blocked storage); never let that break the app
const safeStorage = createJSONStorage(() => ({
  getItem: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
  removeItem: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {}
  },
}));

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      alerts: [],
      vapidKey: null,
      ride: null,
      rideNotice: null,
      locale: null,
      demoMode: "map",
      demoModeChosen: false,
      theme: "auto",
      themeChosen: false,
      mapStyle: "map",
      view3d: true,
      lookChosen: false,
      textSize: "normal",
      reduceMotion: false,
      showStatus: true,
      showForecast: true,
      dataSaver: false,
      countVisits: true,
      home: "simple",
      recent: [],
      tickets: [],
      myPlaces: [],
      trips: [],
      cameraGoto: null,
      net: null,
      netError: false,
      places: null,
      live: [],
      liveFetchedAt: 0,
      liveError: false,
      announcements: [],
      configAt: 0,
      userPos: null,
      locating: false,
      locationDenied: false,
      focus: { kind: "none" },
      follow: null,
      searchOpen: false,
      pickFor: null,
      layersOpen: false,
      chromeHidden: false,
      online: true,
      set: (p) => set(p),
    }),
    {
      name: "k-connect-settings",
      storage: safeStorage,
      // v1 (Oct 2026): the 3D map becomes the default for everyone who had not chosen.
      // v2: light or dark follows the phone, unless the person picked one themselves.
      // v3: riders open on "Where to?" (trip, bus position, minutes, seats); the live map is one tap away.
      version: 3,
      migrate: (persisted, version) => {
        const s = (persisted ?? {}) as Partial<Settings>;
        if (version < 1) {
          s.view3d = true;
          s.lookChosen = false;
        }
        if (version < 2 && !s.themeChosen) s.theme = "auto";
        if (version < 3) s.home = "simple";
        return s as AppState;
      },
      partialize: (s) => ({
        alerts: s.alerts.filter((a) => a.expiresAt > Date.now()),
        ride: s.ride,
        locale: s.locale,
        demoMode: s.demoMode,
        demoModeChosen: s.demoModeChosen,
        theme: s.theme,
        themeChosen: s.themeChosen,
        mapStyle: s.mapStyle,
        view3d: s.view3d,
        lookChosen: s.lookChosen,
        textSize: s.textSize,
        reduceMotion: s.reduceMotion,
        showStatus: s.showStatus,
        showForecast: s.showForecast,
        dataSaver: s.dataSaver,
        countVisits: s.countVisits,
        home: s.home,
        recent: s.recent,
        // tickets are kept for a day after their bus leaves
        tickets: s.tickets.filter((x) => x.at > Date.now() - 86400000),
        myPlaces: s.myPlaces,
        // planned trips are kept until the day after; saved routes stay
        trips: s.trips.filter((x) => x.at == null || x.at > Date.now() - 86400000),
      }),
    },
  ),
);

export function useLocale(): Locale {
  return useApp((s) => s.locale) ?? "en";
}

export function useT(): TFn {
  const locale = useLocale();
  return translator(locale);
}

/** Ask the browser for the user's position (once), storing it in the app state. */
export function locateUser(): Promise<LngLat | null> {
  const { set } = useApp.getState();
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    set({ locationDenied: true });
    return Promise.resolve(null);
  }
  set({ locating: true });
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos: LngLat = [p.coords.longitude, p.coords.latitude];
        set({ userPos: pos, locating: false, locationDenied: false });
        resolve(pos);
      },
      () => {
        set({ locating: false, locationDenied: true });
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  });
}

export { detectLocale };
