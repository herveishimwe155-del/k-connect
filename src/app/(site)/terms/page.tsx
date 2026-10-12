import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/site/LegalPage.tsx";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The simple rules for using K-connect.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="12 October 2026">
      <section>
        <p>K-connect is free to use. By using it you agree to these simple terms.</p>
      </section>

      <section>
        <h2>Information, not a promise</h2>
        <ul>
          <li>Arrival times are estimates. Traffic, weather and breakdowns can change them.</li>
          <li>
            Buses marked <strong>DEMO</strong> are simulated from usual timetables. They are not real buses.
          </li>
          <li>Routes and stops come from OpenStreetMap and may be out of date.</li>
          <li>Fares follow the published tariff and can change. The fare charged on the bus is the one that counts.</li>
        </ul>
        <p>K-connect is provided as it is, without any guarantee. Please allow extra time for important journeys.</p>
      </section>

      <section>
        <h2>Safety first</h2>
        <ul>
          <li>Drivers start a trip only while parked, then put the phone in a holder. Never touch the phone while driving.</li>
          <li>
            Drivers and bus park agents should only share or record the buses they work with, and keep their personal code to themselves.
          </li>
          <li>Passengers should only share a bus while they are on it.</li>
        </ul>
      </section>

      <section>
        <h2>Fair use</h2>
        <p>
          Do not send false positions, try to break into the service, overload it, or collect its data automatically in a way that slows it
          down for others (use the open GTFS feed instead). Do not use K-connect to follow or watch a person. We may block access to protect
          K-connect and the people who rely on it.
        </p>
      </section>

      <section>
        <h2>Drivers, agents and bus companies</h2>
        <ul>
          <li>
            Your personal code is yours alone: do not share it. Tell us straight away if you think someone else knows it, and we will
            replace it.
          </li>
          <li>
            A company that connects GPS trackers confirms it has the right to share those buses&apos; positions, and registers the correct
            number plate and route for each tracker.
          </li>
          <li>
            Each tracker&apos;s private link works like a password. Keep it inside your tracking system and ask us for a new one if it
            leaks.
          </li>
          <li>Sharing can be stopped at any time, by you or by us.</li>
        </ul>
      </section>

      <section>
        <h2>Map data and open data</h2>
        <p>
          Map and network data are © OpenStreetMap contributors, available under the Open Database License. Satellite imagery is © Esri and
          its suppliers. The K-connect network is published as an open GTFS feed under the same Open Database License.
        </p>
      </section>

      <section>
        <h2>Responsibility</h2>
        <p>
          As far as the law allows, K-connect is not responsible for missed buses, delays or any loss that comes from relying on the
          information it shows. Nothing in these terms limits rights you have under Rwandan law that cannot be limited.
        </p>
      </section>

      <section>
        <h2>Independence</h2>
        <p>K-connect is an independent project. It is not affiliated with Ecofleet, RURA, the City of Kigali or any bus operator.</p>
      </section>

      <section>
        <h2>Changes and contact</h2>
        <p>
          We may update these terms; the date at the top shows the latest version. These terms are governed by the laws of Rwanda, and the
          courts of Rwanda decide any dispute. Questions? Use the <Link href="/#contact">contact form</Link>. See also our{" "}
          <Link href="/privacy">privacy page</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
