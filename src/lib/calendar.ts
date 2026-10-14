"use client";
// Planned trips: a calendar file the phone opens in its own calendar app, with a reminder before leaving.

/** A calendar event for a planned trip, with a reminder 10 minutes before leaving (works in any calendar app). */
export function calendarFile(title: string, details: string, start: number, end: number) {
  const ics = (ms: number) =>
    new Date(ms)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const esc = (x: string) => x.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//K-connect//Trip//EN",
    "BEGIN:VEVENT",
    `UID:${start}-${Math.random().toString(36).slice(2)}@k-connect`,
    `DTSTAMP:${ics(Date.now())}`,
    `DTSTART:${ics(start)}`,
    `DTEND:${ics(end)}`,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(details)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT10M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
  a.download = "k-connect-trip.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

