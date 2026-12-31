import { FC, ReactNode } from 'react';
import { EmptyState } from '@/components/library/cl';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { LinkButton } from '../_components/ui';

/** A page only for projects that send email. */
const EmailOnly: FC<{ view: MarketingView; children: ReactNode }> = ({ view, children }) =>
	view.channels.email ? (
		<>{children}</>
	) : (
		<EmptyState title='This project sends only SMS' description='Add email in Marketing settings to send emails.' action={view.can.setup ? <LinkButton href='/marketing/settings'>Open Settings</LinkButton> : undefined} />
	);

export default EmailOnly;
