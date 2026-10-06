"use client";
import dynamic from "next/dynamic";

// Client-only: the conductor screen depends on this phone's saved sign-in and GPS.
const ConductorApp = dynamic(() => import("./ConductorApp.tsx"), { ssr: false });
export default ConductorApp;
