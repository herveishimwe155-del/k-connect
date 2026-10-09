import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/site/LegalPage.tsx";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What K-connect collects, why, how long it is kept, and who can see it.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="8 October 2026">
      <section>
        <p>
          K-connect shows Kigali&apos;s buses on a map. It is built to know as little as possible about the people who use it: there is no
          account, no advertising and no tracking. This page explains, in plain words, what we do collect and why.
        </p>
      </section>

      <section>
        <h2>If you use the map</h2>
        <ul>
          <li>You do not sign up and we do not ask for your name.</li>
          <li>
            When you use &ldquo;near me&rdquo; or plan a trip from your location, your position is used <strong>on your phone only</strong>. It is not
            sent to us.
          </li>
          <li>Your settings (language, theme, map style and the alerts you set) are saved on your phone, not on our servers.</li>
        </ul>
      </section>

      <section>
        <h2>Counting visitors, without knowing who they are</h2>
        <p>
          To know whether K-connect is useful, your phone makes up a random number and sends it to us with the kinds of pages you open (for
          example &ldquo;a stop page&rdquo;, &ldquo;the trip planner&rdquo;, or which bus park). We keep only a scrambled code made from that
          number and the date. That lets us count how many phones used K-connect each day and which stops are looked at most, but we cannot link
          one day to the next or connect anything to you.
        </p>
        <p>
          The scrambled codes are deleted after 90 days; only daily totals remain. Nothing is sent if your browser asks websites not to track
          you.
        </p>
      </section>

      <section>
        <h2>If you share the bus you are on</h2>
        <p>
          When you tap &ldquo;I&apos;m on this bus&rdquo;, your phone sends its position every few seconds while you ride. Everyone else sees only the
          bus moving on its route, never you. Several passengers on the same bus are merged into one bus. Sharing stops by itself at the end of
          the route or when you leave the bus, and you can stop it at any time.
        </p>
        <p>The positions sent by passengers are deleted after 24 hours. They are not linked to a name, phone number or account.</p>
      </section>

      <section>
        <h2>If you set an arrival alert</h2>
        <p>
          To send you a notification, your browser gives us a delivery address for your phone (from Google, Apple or Mozilla&apos;s notification
          service), together with the stop, the bus route and your language. An alert lasts 2 hours, and its details are deleted within a day
          after that.
        </p>
      </section>

      <section>
        <h2>If you are a driver or a bus park agent</h2>
        <ul>
          <li>
            The K-connect team, or a bus park agent who signs you up, records your name, and optionally your phone number and operator, to give
            you a personal code.
          </li>
          <li>During a driver&apos;s trip we receive the bus&apos;s position, route, direction and number plate.</li>
          <li>When an agent records a bus leaving, we keep the bus park, route, number plate, how full it was and the time.</li>
          <li>Riders see the bus, its route and destination. Names and phone numbers are never shown to the public.</li>
          <li>Trip positions are kept for 30 days to improve arrival times, then deleted. Recorded departures are kept for 6 months.</li>
        </ul>
      </section>

      <section>
        <h2>If you write to us</h2>
        <p>
          The contact form sends us your name, your phone number or email, your organisation if you give one, and your message. We use them only
          to reply. Messages are deleted after 12 months at the latest. To stop spam we keep a scrambled code made from your internet address,
          which cannot be turned back into the address.
        </p>
      </section>

      <section>
        <h2>Security records</h2>
        <p>
          To block abuse (for example, someone guessing driver codes), we keep the internet address of sign-in attempts and some requests for
          2 days.
        </p>
      </section>

      <section>
        <h2>Who else is involved</h2>
        <ul>
          <li>Vercel hosts the website.</li>
          <li>Supabase hosts the database.</li>
          <li>
            Map pictures come straight from OpenFreeMap, Esri (satellite photos) and Amazon Web Services (hill heights for the 3D view). Like any
            website, they see your phone&apos;s internet address when it downloads those pictures.
          </li>
          <li>Notifications are delivered by your phone maker&apos;s or browser&apos;s notification service.</li>
        </ul>
        <p>We do not sell or share your information with anyone else, and we do not use advertising or tracking cookies.</p>
      </section>

      <section>
        <h2>Your choices</h2>
        <p>
          You can stop sharing or cancel an alert at any time in the app. To ask what we hold about you, or to have it deleted, write to us with
          the <Link href="/#contact">contact form</Link>.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>If we change how K-connect uses information, we will update this page and the date at the top.</p>
      </section>
    </LegalPage>
  );
}
