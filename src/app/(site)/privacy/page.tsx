import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/site/LegalPage.tsx";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What K-connect collects, why, how long it is kept, who can see it, and your rights under Rwanda's data protection law.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="14 October 2026">
      <section>
        <p>
          K-connect shows Kigali&apos;s buses on a map. It is built to know as little as possible about the people who use it: there is no
          account, no advertising and no tracking. This page explains, in plain words, what we do collect and why.
        </p>
      </section>

      <section>
        <h2>Who is responsible</h2>
        <p>
          K-connect, based in Kigali, Rwanda, is responsible for the information described here (the &ldquo;data controller&rdquo; in Law
          N&deg;&nbsp;058/2021 of 13/10/2021 relating to the protection of personal data and privacy). You can reach us at any time with the{" "}
          <Link href="/#contact">contact form</Link>; we answer within 30 days, and usually much sooner.
        </p>
        <p>
          We use information only for the reasons written on this page: to show buses and arrival times, to send the alerts and replies you
          ask for, to keep the service safe, and to count, without knowing who you are, how much it is used. For drivers, bus park agents
          and companies that connect a GPS tracker, we use it because they agreed to take part.
        </p>
      </section>

      <section>
        <h2>If you use the map</h2>
        <ul>
          <li>You do not sign up and we do not ask for your name.</li>
          <li>
            When you use &ldquo;near me&rdquo; or plan a trip from your location, your position is used <strong>on your phone only</strong>.
            It is not sent to us.
          </li>
          <li>Your settings (language, theme, map style and the alerts you set) are saved on your phone, not on our servers.</li>
        </ul>
      </section>

      <section>
        <h2>Counting visitors, without knowing who they are</h2>
        <p>
          To know whether K-connect is useful, your phone makes up a random number and sends it to us with the kinds of pages you open (for
          example &ldquo;a stop page&rdquo;, &ldquo;the trip planner&rdquo;, or which bus park). We keep only a scrambled code made from
          that number and the date. That lets us count how many phones used K-connect each day and which stops are looked at most, but we
          cannot link one day to the next or connect anything to you.
        </p>
        <p>
          The scrambled codes are deleted after 90 days; only daily totals remain. Nothing is sent if your browser asks websites not to
          track you, or if you switch &ldquo;Count my visits anonymously&rdquo; off in the app&apos;s Settings.
        </p>
      </section>

      <section>
        <h2>If you share the bus you are on</h2>
        <p>
          When you tap &ldquo;I&apos;m on this bus&rdquo;, your phone sends its position every few seconds while you ride. Everyone else
          sees only the bus moving on its route, never you. Several passengers on the same bus are merged into one bus. Sharing stops by
          itself at the end of the route or when you leave the bus, and you can stop it at any time.
        </p>
        <p>The positions sent by passengers are deleted after 24 hours. They are not linked to a name, phone number or account.</p>
      </section>

      <section>
        <h2>If you set an arrival alert</h2>
        <p>
          To send you a notification, your browser gives us a delivery address for your phone (from Google, Apple or Mozilla&apos;s
          notification service), together with the stop, the bus route and your language. An alert lasts 2 hours, and its details are
          deleted within a day after that.
        </p>
      </section>

      <section>
        <h2>If you report a problem</h2>
        <p>
          When you report a problem from a stop, bus, bus park or route page, we receive what went wrong, where, your note if you write one,
          and your language. No name or phone number is asked for. To stop spam we keep a scrambled code made from your internet address,
          which cannot be turned back into the address. Reports are deleted after 12 months.
        </p>
      </section>

      <section>
        <h2>If you book a seat</h2>
        <p>
          When you book a seat, we keep the ticket: the route, where you get on and off, the day and half hour, the price, whether it was
          paid, used or cancelled, and your language. The mobile money number you pay with is passed to the payment company to take the
          payment; we keep only a scrambled code made from it (to stop one phone from taking every seat) and its last 3 digits (to find your
          ticket if you call us). The scrambled code is deleted after 30 days. Tickets are kept for 12 months for accounting, then deleted.
        </p>
        <p>
          The ticket&apos;s secret stays on your phone and in its QR code. Anyone holding the QR code can use the ticket once, so keep it to
          yourself. The bus park agent or driver who checks it sees the route, the time and the ticket code, never your number. The bus
          company that holds the seats sees how many were booked on its buses, not who booked them.
        </p>
      </section>

      <section>
        <h2>If you text us for the next buses</h2>
        <p>
          When you send an SMS to K-connect, your phone number is used only to send you the reply. We keep a scrambled code made from the
          number (to limit how many replies one phone can get), what you asked for and the time, for 90 days. The number itself is never
          stored. The SMS company that carries the messages also sees them, as for any SMS.
        </p>
      </section>

      <section>
        <h2>If you are a driver or a bus park agent</h2>
        <ul>
          <li>
            The K-connect team, or a bus park agent who signs you up, records your name, and optionally your phone number and operator, to
            give you a personal code.
          </li>
          <li>During a driver&apos;s trip we receive the bus&apos;s position, route, direction and number plate.</li>
          <li>When an agent records a bus leaving, we keep the bus park, route, number plate, how full it was and the time.</li>
          <li>Riders see the bus, its route and destination. Names and phone numbers are never shown to the public.</li>
          <li>Trip positions are kept for 30 days to improve arrival times, then deleted. Recorded departures are kept for 6 months.</li>
          <li>
            You can stop at any time. When you ask, your name, phone number and code are erased; trips you shared stay only as anonymous
            numbers.
          </li>
        </ul>
      </section>

      <section>
        <h2>GPS trackers in buses</h2>
        <p>
          A bus company can connect the GPS trackers already fitted in its buses. We then receive, for each tracker, the bus&apos;s
          position, speed, direction and the time, together with the number plate and route the company registered. These describe the bus,
          not a person: no driver or passenger is identified. Positions are handled like a driver&apos;s trip (shown live to riders, kept
          for 30 days), and the company can disconnect a tracker at any time.
        </p>
      </section>

      <section>
        <h2>If you write to us</h2>
        <p>
          The contact form sends us your name, your phone number or email, your organisation if you give one, and your message. We use them
          only to reply. Messages are deleted after 12 months at the latest. To stop spam we keep a scrambled code made from your internet
          address, which cannot be turned back into the address.
        </p>
      </section>

      <section>
        <h2>Security records</h2>
        <p>
          To block abuse (for example, someone guessing driver codes), we keep the internet address of sign-in attempts and some requests
          for 2 days.
        </p>
        <p>
          When a screen of the app breaks, your phone tells us the page address (without anything that follows a &ldquo;?&rdquo;), the error
          message and the kind of browser (for example &ldquo;Chrome &middot; Android&rdquo;), so that we can fix it. Nothing identifies
          you. These reports are deleted after 30 days.
        </p>
      </section>

      <section>
        <h2>Where it is stored and how it is protected</h2>
        <p>
          The database is hosted by Supabase in the European Union (Frankfurt, Germany) and the website by Vercel, whose network serves
          pages from the location nearest to you. Both protect information with encryption in transit and at rest and are bound by strict
          data protection rules. Storing data outside Rwanda is done in line with Law N&deg;&nbsp;058/2021.
        </p>
        <p>
          Everything travels over encrypted connections (https). Phone numbers sent by SMS and internet addresses are stored only as
          scrambled codes. Driver and agent codes are stored scrambled too, and access to the control centre is protected by a passcode and
          blocked after repeated wrong tries.
        </p>
      </section>

      <section>
        <h2>Who else is involved</h2>
        <ul>
          <li>Vercel hosts the website.</li>
          <li>Supabase hosts the database.</li>
          <li>
            Map pictures come straight from OpenFreeMap, Esri (satellite photos) and Amazon Web Services (hill heights for the 3D view).
            Like any website, they see your phone&apos;s internet address when it downloads those pictures.
          </li>
          <li>Notifications are delivered by your phone maker&apos;s or browser&apos;s notification service.</li>
          <li>Text messages are carried by our SMS company and your mobile network.</li>
          <li>
            Payments for seats are handled by a licensed payment company and MTN MoMo or Airtel Money. You confirm each payment on your own
            phone; we never see your PIN.
          </li>
        </ul>
        <p>We do not sell or share your information with anyone else, and we do not use advertising or tracking cookies.</p>
      </section>

      <section>
        <h2>Your rights</h2>
        <p>Under Rwanda&apos;s data protection law you can, free of charge:</p>
        <ul>
          <li>ask what information we hold about you and get a copy;</li>
          <li>have wrong information corrected;</li>
          <li>have your information deleted, or object to how we use it;</li>
          <li>withdraw your agreement at any time (for example by stopping a shared ride, cancelling an alert or leaving as a driver).</li>
        </ul>
        <p>
          Most of what K-connect knows about a rider is on the rider&apos;s own phone. In the app,{" "}
          <strong>Settings &rarr; Delete my data on this phone</strong> erases it in one tap and cancels your alerts. For anything else,
          write to us with the <Link href="/#contact">contact form</Link>. Because we do not know who riders are, we may ask a few questions
          to find what concerns you. Our <Link href="/security">security page</Link> explains how it is protected. If you are not satisfied
          with our answer, you can complain to the National Cyber Security Authority (NCSA), which supervises data protection in Rwanda.
        </p>
      </section>

      <section>
        <h2>Children</h2>
        <p>
          Anyone can look at the map without giving any information. Drivers and bus park agents must be adults. We do not knowingly collect
          information from children; if you think a child has written to us, ask us and we will delete it.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>If we change how K-connect uses information, we will update this page and the date at the top.</p>
      </section>
    </LegalPage>
  );
}
