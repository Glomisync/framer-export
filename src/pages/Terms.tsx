import { LegalPage } from "@/components/LegalPage";
import type { LegalSection } from "@/components/LegalPage";

const sections: LegalSection[] = [
  {
    id: "agreement",
    heading: "1. Agreement to these terms",
    body: (
      <>
        <p>
          These Terms of Service form a binding agreement between you and Framer
          Export (&ldquo;we&rdquo;, &ldquo;us&rdquo;) and govern your access to
          and use of the Framer Export website and service.
        </p>
        <p>
          By creating an account or using the service you accept these terms. If
          you are using the service on behalf of an organisation, you confirm you
          have authority to bind that organisation.
        </p>
      </>
    ),
  },
  {
    id: "service",
    heading: "2. What the service does",
    body: (
      <>
        <p>
          Framer Export retrieves a published website that you point us at,
          gathers the pages and the assets those pages reference, and provides the
          result to you as a downloadable archive.
        </p>
        <p>
          We do not host a copy of any website after your download completes.
          Exports are stored only so that you can download them; we may delete
          stored archives after a reasonable retention period.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    heading: "3. Accounts",
    body: (
      <>
        <p>
          You are responsible for activity on your account and for keeping your
          credentials confidential. You must be old enough to form a binding
          contract where you live.
        </p>
        <p>
          You may not share an account or resell access to the service. We may
          suspend or terminate accounts that breach these terms or that we
          reasonably believe are being used unlawfully.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    heading: "4. Acceptable use",
    body: (
      <>
        <p>You agree not to use the service to:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            export, or attempt to export, any website you do not own or have
            permission to copy;
          </li>
          <li>
            request archives at a volume intended to disrupt or degrade the
            service for others;
          </li>
          <li>
            probe, scan, or test the vulnerability of the service or any third
            party system;
          </li>
          <li>re-upload our source code, or the service itself, as your own product.</li>
        </ul>
      </>
    ),
  },
  {
    id: "your-content",
    heading: "5. Your content and our licence",
    body: (
      <>
        <p>
          You keep all rights to the websites you export. We claim no ownership
          over them.
        </p>
        <p>
          You grant us only the narrow permission needed to operate the service:
          to fetch the site you request, assemble the archive, and store it for
          your download.
        </p>
      </>
    ),
  },
  {
    id: "third-party-sites",
    heading: "6. Third-party sites",
    body: (
      <>
        <p>
          The service retrieves content from websites operated by others. We do
          not control those sites and are not responsible for their content,
          availability, or legality.
        </p>
        <p>
          You are responsible for ensuring that you have a lawful basis to copy
          any site you export, and for complying with that site&apos;s terms of
          use and any applicable copyright, contract, or data-protection law.
        </p>
      </>
    ),
  },
  {
    id: "fees",
    heading: "7. Fees and changes",
    body: (
      <>
        <p>
          The Free plan is free. If we introduce or change any paid plan, we will
          show the price and billing terms before you are charged, and any change
          will not apply retroactively to a plan you have already paid for.
        </p>
        <p>
          Unless required by law or stated otherwise at checkout, paid plans
          renew automatically and can be cancelled at any time before the next
          renewal date.
        </p>
      </>
    ),
  },
  {
    id: "termination",
    heading: "8. Termination",
    body: (
      <>
        <p>
          You may stop using the service and delete your account at any time. We
          may suspend or terminate an account for breach of these terms.
        </p>
        <p>
          On termination we may delete stored archives and account data. Where you
          have paid for a plan, we will confirm any refund or remaining term in
          line with the terms shown at checkout.
        </p>
      </>
    ),
  },
  {
    id: "disclaimers",
    heading: "9. Disclaimers",
    body: (
      <>
        <p>
          The service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;,
          without warranties of any kind, whether express or implied, including
          merchantability, fitness for a particular purpose, and
          non-infringement.
        </p>
        <p>
          We do not warrant that an export will be complete, error-free, or an
          exact replica of a live website, or that the service will be
          uninterrupted or error-free. Verify any archive before relying on it.
        </p>
      </>
    ),
  },
  {
    id: "liability",
    heading: "10. Limitation of liability",
    body: (
      <>
        <p>
          To the maximum extent permitted by law, we are not liable for indirect,
          incidental, special, consequential, or punitive damages, or for loss of
          profits, data, goodwill, or business opportunity, arising from your use
          of the service.
        </p>
        <p>
          Our total aggregate liability for any claim arising out of or relating
          to the service will not exceed the greater of the amount you paid us in
          the twelve months before the claim, or USD 100.
        </p>
      </>
    ),
  },
  {
    id: "indemnity",
    heading: "11. Indemnity",
    body: (
      <p>
        You agree to indemnify and hold harmless Framer Export from any claim or
        demand, including reasonable legal fees, arising from your use of the
        service, your breach of these terms, or your violation of any law or the
        rights of a third party.
      </p>
    ),
  },
  {
    id: "changes",
    heading: "12. Changes to these terms",
    body: (
      <p>
        We may update these terms. If a change is material, we will give
        reasonable notice before it takes effect. Continuing to use the service
        after that notice means you accept the updated terms.
      </p>
    ),
  },
  {
    id: "contact-terms",
    heading: "13. Contact",
    body: (
      <p>
        Questions about these terms can be sent to{" "}
        <a
          href="mailto:support@framercopy.com"
          className="font-medium text-canvas-foreground underline underline-offset-4"
        >
          support@framercopy.com
        </a>
        .
      </p>
    ),
  },
];

export default function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="4 October 2026"
      intro="These terms explain the rules for using Framer Export. They are written to be read, not skimmed past."
      sections={sections}
    />
  );
}
