import { FC, ReactNode } from 'react';
import { EmptyState } from '@/components/library/cl';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { LinkButton } from '../_components/ui';

/** A page only for projects that send email. */
const EmailOnly: FC<{ view: MarketingView; children: ReactNode }> = ({ view, children }) =>
	view.emailReady && view.channels.email ? (
		<>{children}</>
	) : (
		<EmptyState
			title={view.emailReady ? 'This project sends only SMS' : 'Email is coming'}
			description={view.emailReady ? 'Add email in Marketing settings to design emails.' : 'You can send SMS now.'}
			action={view.emailReady && view.can.setup ? <LinkButton href='/marketing/settings'>Open Settings</LinkButton> : undefined}
		/>
	);

export default EmailOnly;
