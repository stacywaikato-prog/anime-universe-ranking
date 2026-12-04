import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactForm } from '@/components/contact';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Send a copyright or takedown request, report something broken, or ask a question.',
};

export default async function Contact({ searchParams }: { searchParams: Promise<{ about?: string }> }) {
  const about = (await searchParams).about;
  const kind = about === 'takedown' || about === 'bug' ? about : 'other';
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-5xl sm:text-6xl">Contact</h1>
        <p className="text-muted">
          This is a fan site run by one person. Characters and their art belong to their creators and publishers. If you own something
          shown here and want it removed, send a request below and it will be taken down.
        </p>
        <p className="text-sm text-muted">
          For chat about rankings, use the <Link className="link" href="/forum">forum</Link>. To report a post, use the Report button on it.
        </p>
      </div>
      <ContactForm initialKind={kind} />
    </div>
  );
}
