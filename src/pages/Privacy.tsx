import { LegalPage } from "@/components/LegalPage";
import type { LegalSection } from "@/components/LegalPage";

const sections: LegalSection[] = [
  {
    id: "overview",
    heading: "1. Overview",
    body: (
      <p>
        This policy explains what personal information Framer Copy collects,
        why we collect it, and the choices you have. It applies to the Framer
        Copy website and service. We collect as little as the service needs to
        work.
      </p>
    ),
  },
  {
    id: "what-we-collect",
    heading: "2. What we collect",
    body: (
      <>
        <p>We collect the following:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            {" "}
            <strong>Account information.</strong> The email address you use to
            sign in, and your display name if you provide one.
          </li>
          <li>
            {" "}
            <strong>Export records.</strong> The site address you submit, the
            files we collect for it, and when the archive was created and
            downloaded. These belong to your account.
          </li>
          <li>
            {" "}
            <strong>Technical data.</strong> Standard request information such as
            IP address, browser type, and timestamps, retained briefly for
            security and diagnostics.
          </li>
        </ul>
        <p>
          We do not ask for and do not want your payment card details. Payments
          are handled by our payment processor.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use",
    heading: "3. How we use information",
    body: (
      <ul className="list-disc space-y-2 pl-5">
        <li>To create and secure your account.</li>
        <li>To run exports you request and make the archive available to you.</li>
        <li>To show your own exports in your dashboard.</li>
        <li>To detect abuse, keep the service secure, and prevent misuse.</li>
        <li>
          To contact you about the service, such as a security notice or a change
          that affects your account.
        </li>
      </ul>
    ),
  },
  {
    id: "exports",
    heading: "4. Websites you export",
    body: (
      <>
        <p>
          When you request an export, our servers fetch the website you named
          directly from its host. We do not add that content to any index, and we
          do not use it for any purpose other than assembling your archive.
        </p>
        <p>
          The archive belongs to you and is visible only to the account that
          created it. We may delete stored archives after a retention period.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    heading: "5. When we share information",
    body: (
      <>
        <p>
          We do not sell personal information. We share it only with service
          providers who help us operate the service — for example our hosting,
          database, email, and payment providers — under terms that require them
          to protect it, and only to the extent needed to provide that service.
        </p>
        <p>
          We may also disclose information where required by law, or to protect
          our rights, users, or safety.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    heading: "6. Retention",
    body: (
      <p>
        Account information is kept while your account is active. Export records
        and stored archives are kept for a limited period so you can download
        them, and are then deleted. Security logs are kept only as long as needed
        for investigation.
      </p>
    ),
  },
  {
    id: "cookies",
    heading: "7. Cookies",
    body: (
      <p>
        We use cookies and similar browser storage to keep you signed in and to
        remember your session. These are strictly necessary for the service to
        work. We do not use advertising cookies or cross-site tracking.
      </p>
    ),
  },
  {
    id: "rights",
    heading: "8. Your rights",
    body: (
      <>
        <p>
          Depending on where you live, you may have the right to access the
          personal information we hold about you, correct it, delete it, restrict
          or object to our use of it, or receive a copy of it.
        </p>
        <p>
          You can delete any export, and your whole account, from your
          dashboard at any time. Deleting your account removes your exports,
          the archives stored for them, and the sites you verified, and releases
          your email address. For anything else, contact us and we will respond
          within a reasonable period.
        </p>
      </>
    ),
  },
  {
    id: "security",
    heading: "9. Security",
    body: (
      <p>
        We use reasonable technical and organisational measures to protect your
        information, including access controls and encryption in transit. No
        method of transmission or storage is completely secure, so we cannot
        guarantee absolute security.
      </p>
    ),
  },
  {
    id: "contact-privacy",
    heading: "10. Contact",
    body: (
      <p>
        For privacy questions or to exercise your rights, email{" "}
        <a
          href="mailto:privacy@framercopy.com"
          className="font-medium text-canvas-foreground underline underline-offset-4"
        >
          privacy@framercopy.com
        </a>
        .
      </p>
    ),
  },
];

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="4 October 2026"
      intro="What we collect, why we collect it, and what we do not do with it. Short version: we collect as little as the service needs to work, and we never sell it."
      sections={sections}
    />
  );
}
