'use client';

import { FC } from 'react';
import { useRouter } from 'next/navigation';
import { Skeleton, Text } from '@chakra-ui/react';
import { ErrorState } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useCreateMarketingEmailMutation, useGetEmailBrandQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { LinkButton, MarketingPage, ok } from '../../../_components/ui';
import { errorText } from '../../../_lib/format';
import EmailOnly from '../../../_email/EmailOnly';
import QuickForm from '../../../_email/QuickForm';

/** Quick email, kept with the saved ones. */

const QuickEmail: FC<{ view: MarketingView }> = ({ view }) => {
	const router = useRouter();
	const { data, error, refetch } = useGetEmailBrandQuery();
	const [create] = useCreateMarketingEmailMutation();
	if (!view.can.write) return <Text fontSize='13px'>Your role can look at marketing, but not write for it.</Text>;
	if (error && !data) return <ErrorState error={error} message={errorText(error)} onRetry={refetch} />;
	if (!data) return <Skeleton h='420px' />;
	return (
		<QuickForm
			look={data}
			done='Save email'
			onDone={async (mail, then) => {
				const made = await create(mail).unwrap();
				if (then === 'keep') ok('Email saved');
				router.push(projectHref(then === 'keep' ? '/marketing/templates' : `/marketing/templates/email/${made._id}`));
			}}
		/>
	);
};

export default function QuickEmailPage() {
	return (
		<MarketingPage
			title='Quick email'
			path='marketing-templates'
			guide='marketing-emails'
			intro='Type the words. Your logo, colours and footer are added for you.'
			actions={() => (
				<LinkButton href='/marketing/templates/email/new' variant='outline'>
					Other ways to start
				</LinkButton>
			)}>
			{view => (
				<EmailOnly view={view}>
					<QuickEmail view={view} />
				</EmailOnly>
			)}
		</MarketingPage>
	);
}
