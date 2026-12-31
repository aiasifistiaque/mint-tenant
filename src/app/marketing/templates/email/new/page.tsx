'use client';

import { FC } from 'react';
import { useRouter } from 'next/navigation';
import { Text } from '@chakra-ui/react';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useCreateMarketingEmailMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { LinkButton, MarketingPage, failed } from '../../../_components/ui';
import EmailOnly from '../../../_email/EmailOnly';
import StartEmail from '../../../_email/StartEmail';
import type { Mail } from '../../../_email/store';

/** A new saved email. */

const Start: FC<{ view: MarketingView }> = ({ view }) => {
	const router = useRouter();
	const [create] = useCreateMarketingEmailMutation();
	const begin = async (mail: Mail) => {
		try {
			const made = await create(mail).unwrap();
			router.push(projectHref(`/marketing/templates/email/${made._id}`));
		} catch (e) {
			failed(e);
		}
	};
	if (!view.can.write) return <Text fontSize='13px'>Your role can look at marketing, but not write for it.</Text>;
	return <StartEmail onPick={begin} onQuick={() => router.push(projectHref('/marketing/templates/email/quick'))} />;
};

export default function NewEmailPage() {
	return (
		<MarketingPage
			title='New email'
			path='marketing-templates'
			guide='marketing-emails'
			intro='How do you want to start?'
			actions={() => (
				<LinkButton href='/marketing/templates' variant='outline'>
					Back to Templates
				</LinkButton>
			)}>
			{view => (
				<EmailOnly view={view}>
					<Start view={view} />
				</EmailOnly>
			)}
		</MarketingPage>
	);
}
