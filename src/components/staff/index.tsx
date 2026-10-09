"use client";
import dynamic from "next/dynamic";

// Client-only: these screens depend on this phone's saved sign-in and GPS.
export const DriverApp = dynamic(() => import("./DriverApp.tsx"), { ssr: false });
export const AgentApp = dynamic(() => import("./AgentApp.tsx"), { ssr: false });
