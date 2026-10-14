import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/site/LegalPage.tsx";

export const metadata: Metadata = {
  title: "Security",
  description:
    "How K-connect protects riders' and partners' data: what it collects, encryption, access control, protection against attacks, payments, monitoring and how to report a problem.",
  alternates: { canonical: "/security" },
};

export default function SecurityPage() {
  return (
    <LegalPage title="Security and data protection" updated="14 October 2026">
      <section>
        <p>
          Bus companies, public bodies and riders trust K-connect with information about buses, trips and payments. This page explains, for
          partners and their technical teams, how that information is protected. For what is collected and why, see the{" "}
          <Link href="/privacy">privacy page</Link>.
        </p>
      </section>

      <section>
        <h2>1. Collect as little as possible</h2>
        <p>The safest data is data we never hold.</p>
        <ul>
          <li>Riders have no account and give no name. Their settings, alerts and tickets stay on their own phone.</li>
          <li>
            A rider&apos;s location is used on the phone; it is only sent while they choose to share the bus they are on, and those
            positions are deleted after 24 hours.
          </li>
          <li>
            Phone numbers (SMS and mobile money) and internet addresses are stored only as one-way scrambled codes (SHA-256), plus at most
            the last 3 digits of a number.
          </li>
          <li>GPS trackers send the bus&apos;s position, never a person&apos;s. Drivers&apos; trips are kept 30 days, then deleted.</li>
          <li>Data is deleted on a schedule, automatically, every hour.</li>
        </ul>
      </section>

      <section>
        <h2>2. Encryption</h2>
        <ul>
          <li>
            Every connection uses HTTPS (TLS). Browsers are told to never use an unencrypted connection to K-connect (HSTS, two years).
          </li>
          <li>The database is encrypted at rest (AES-256) and its backups and connections are encrypted by the hosting provider.</li>
          <li>
            Personal codes of drivers and agents, tracker links, ticket secrets and the control centre passcode are never stored in readable
            form: only their scrambled fingerprints.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Locked-down access</h2>
        <ul>
          <li>
            Every table is locked (row-level security with no public access). Phones and trackers can only call a small set of named
            functions, and each one checks its own key: a driver&apos;s session, a tracker&apos;s private link, a ticket&apos;s secret or
            the owner&apos;s passcode.
          </li>
          <li>
            Each function runs with a fixed, empty search path and returns only what that screen needs. The public live map never includes
            names or phone numbers.
          </li>
          <li>Driver and agent sessions expire; a lost phone&apos;s code can be replaced at once, which signs the old one out.</li>
          <li>Each GPS tracker has its own private link, which can be replaced or switched off at any time from the control centre.</li>
        </ul>
      </section>

      <section>
        <h2>4. Protection against attacks</h2>
        <ul>
          <li>
            <strong>Guessing codes and passwords:</strong> sign-ins are limited per internet address; the control centre locks for 30
            minutes after 8 wrong tries. Codes are long and random (8 characters from 31, or 64 hexadecimal characters for secrets).
          </li>
          <li>
            <strong>Flooding:</strong> every public action (reports, messages, bookings, positions, error reports) has a rate limit, and
            positions sent faster than every 2 seconds are refused.
          </li>
          <li>
            <strong>Fake bus positions:</strong> positions far from the route, outside Kigali, too old, or showing impossible speeds are
            rejected.
          </li>
          <li>
            <strong>Web attacks:</strong> a strict Content Security Policy (scripts only from K-connect itself), no embedding in other sites
            (protection against clickjacking), no content-type guessing, a strict referrer policy, and only the browser features K-connect
            needs (location, and the camera for agents scanning tickets).
          </li>
          <li>
            <strong>Injection:</strong> all database access goes through typed function parameters; no text from a phone is ever pasted into
            a database command.
          </li>
          <li>
            <strong>Overload:</strong> the website is served from a global network with built-in protection against denial-of-service
            attacks.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Payments</h2>
        <ul>
          <li>
            K-connect never sees a mobile money PIN or a bank card. The rider confirms each payment on their own phone, with MTN MoMo or
            Airtel Money.
          </li>
          <li>The price is always worked out by the server from RURA&apos;s official tariff; a phone cannot change it.</li>
          <li>
            Each ticket has a secret held only by the rider&apos;s phone and its QR code. A ticket can be used once; agents see who used it
            and when.
          </li>
        </ul>
      </section>

      <section>
        <h2>6. Hosting</h2>
        <p>
          The website runs on Vercel and the database on Supabase (European Union, Frankfurt). Both are independently audited for security
          (SOC 2 Type II) and handle encryption, patching and physical security of their data centres.
        </p>
      </section>

      <section>
        <h2>7. Watching and testing</h2>
        <ul>
          <li>
            Before every release, automatic checks run end to end: driver and agent sign-in, passengers, GPS trackers, arrival alerts,
            reports, bookings and tickets, security headers.
          </li>
          <li>The database&apos;s security advisor is checked after every change.</li>
          <li>
            The owner&apos;s System health panel shows errors on riders&apos; phones (reported without personal data), trackers that stop
            sending, and scheduled jobs that fail.
          </li>
          <li>The code is kept in a private repository; secrets are never stored in it.</li>
        </ul>
      </section>

      <section>
        <h2>8. For partners</h2>
        <ul>
          <li>
            Data you share (for example your trackers&apos; positions) is used only to show your buses to riders and to improve arrival
            times. It is not sold or given to anyone else.
          </li>
          <li>You can switch your trackers or your bookings off at any time, and ask for your data to be deleted.</li>
          <li>
            We can sign a data processing agreement and answer your security questionnaire. Write to us with the{" "}
            <Link href="/#contact">contact form</Link>.
          </li>
        </ul>
      </section>

      <section>
        <h2>9. Reporting a security problem</h2>
        <p>
          If you think you have found a weakness, please tell us through the <Link href="/#contact">contact form</Link> (choose
          &ldquo;Other&rdquo;) before sharing it with anyone else. We will reply within 3 working days, keep you informed, and thank you
          publicly if you wish. Please don&apos;t access other people&apos;s data, disrupt the service, or run automated attacks while
          testing.
        </p>
      </section>
    </LegalPage>
  );
}
