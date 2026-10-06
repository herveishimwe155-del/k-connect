"use client";
import dynamic from "next/dynamic";

// Client-only: the passcode lives in this browser tab only.
const AdminApp = dynamic(() => import("./AdminApp.tsx"), { ssr: false });
export default AdminApp;
