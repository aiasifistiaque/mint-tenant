import type { Metadata } from 'next';

// A test page: not linked anywhere, and kept out of search results.
export const metadata: Metadata = { title: 'Run AI', robots: { index: false, follow: false } };

export default function RunAiLayout({ children }: { children: React.ReactNode }) {
	return children;
}
