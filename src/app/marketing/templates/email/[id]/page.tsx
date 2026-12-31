'use client';

import { FC, useMemo, useRef } from 'react';
import { useParams } from 'next/navigation';
import { Box, Skeleton } from '@chakra-ui/react';
import { Layout } from '@/components/library';
import { EmptyState, ErrorState } from '@/components/library/cl';
import { useGetEmailBrandQuery, useGetMarketingEmailQuery, useGetMarketingQuery, useLazyGetMarketingEmailQuery, useSaveMarketingEmailMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingView, SavedEmail } from '@/components/library/store/services/marketingApi';
import { LinkButton } from '../../../_components/ui';
import { errorText } from '../../../_lib/format';
import Designer from '../../../_email/Designer';
import EmailOnly from '../../../_email/EmailOnly';
import type { Mail } from '../../../_email/store';
import type { Brand } from '../../../_email/types';
import type { Store } from '../../../_email/useSaver';

/** A saved email, in the designer. */

const mailOf = ({ name, subject, preview, design }: SavedEmail): Mail => ({ name, subject, preview, design });

const Open: FC<{ email: SavedEmail; brand: Brand; view: MarketingView }> = ({ email, brand, view }) => {
	const [save] = useSaveMarketingEmailMutation();
	const [read] = useLazyGetMarketingEmailQuery();
	const rev = useRef(email.rev);
	const store = useMemo<Store>(() => {
		const put = async (mail: Mail) => {
			rev.current = (await save({ id: email._id, rev: rev.current, ...mail }).unwrap()).rev;
		};
		const latest = async () => {
			const now = await read(email._id).unwrap();
			rev.current = now.rev;
			return mailOf(now);
		};
		return {
			save: put,
			latest,
			overwrite: async mail => {
				await latest();
				await put(mail);
			},
		};
	}, [email._id, read, save]);
	return <Designer initial={mailOf(email)} brand={brand} view={view} store={store} back={{ href: '/marketing/templates', label: 'All templates' }} />;
};

export default function EmailPage() {
	const { id } = useParams<{ id: string }>();
	const { data: view, error: noView, refetch } = useGetMarketingQuery();
	const on = view?.status === 'on' && view.can.view && view.emailReady && view.channels.email;
	const { data: email, error } = useGetMarketingEmailQuery(id, { skip: !on, refetchOnMountOrArgChange: true });
	const { data: look, error: noLook, refetch: again } = useGetEmailBrandQuery(undefined, { skip: !on });
	// What was opened stays open: a later answer mustn't take the place of what's being typed.
	const first = useRef<SavedEmail | null>(null);
	if (email && first.current?._id !== id) first.current = email;
	const opened = first.current?._id === id ? first.current : null;
	return (
		<Layout title={opened?.name || 'Email'} path='marketing-templates' type='pos' fullBleed>
			{opened && look && view ? (
				<Open key={opened._id} email={opened} brand={look.brand} view={view} />
			) : (
				<Box p={6}>
					{noView && !view ? (
						<ErrorState error={noView} message={errorText(noView)} onRetry={refetch} />
					) : view && !on ? (
						view.status === 'on' && view.can.view ? (
							<EmailOnly view={view}>{null}</EmailOnly>
						) : (
							<EmptyState title='Marketing isn’t turned on' description='Someone who manages this project can turn it on in Widgets.' />
						)
					) : error ? (
						<EmptyState title='This email isn’t here any more' description={errorText(error)} action={<LinkButton href='/marketing/templates'>All templates</LinkButton>} />
					) : noLook ? (
						<ErrorState error={noLook} message={errorText(noLook)} onRetry={again} />
					) : (
						<Skeleton h='480px' />
					)}
				</Box>
			)}
		</Layout>
	);
}
