'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Button, Flex, Skeleton, Text } from '@chakra-ui/react';
import { History } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import { ErrorState } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetEmailVersionQuery, useGetEmailVersionsQuery } from '@/components/library/store/services/marketingApi';
import { errorText } from '../_lib/format';
import EmailView from './EmailView';
import type { Mail } from './store';
import type { Brand } from './types';

/** The email as it was, to look at and go back to (backend docs/marketing/EMAIL_SMS.md §23). Going back is a change like any other: Undo takes it away. */

const said = (at: string) => new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

const Versions: FC<{ open: boolean; onClose: () => void; of: string; brand: Brand; onBack: (m: Omit<Mail, 'name'>) => void }> = ({ open, onClose, of, brand, onBack }) => {
	const { data, error, refetch } = useGetEmailVersionsQuery(of, { skip: !open, refetchOnMountOrArgChange: true });
	const [picked, setPicked] = useState('');
	const list = data?.doc || [];
	const id = picked || list[0]?._id || '';
	const { currentData: one } = useGetEmailVersionQuery(id, { skip: !open || !id });
	useEffect(() => {
		if (open) setPicked('');
	}, [open]);
	return (
		<Dialog isOpen={open} onClose={onClose} size='xl' forceModal>
			<DialogHeader divider icon={<History size={17} strokeWidth={1.75} />} description='Kept by themselves as you work, for 90 days.'>
				Earlier versions
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				{error && !data ? (
					<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
				) : !data ? (
					<Skeleton h='320px' />
				) : !list.length ? (
					<Text fontSize='14px' lineHeight='1.6'>
						There are none yet. Mint keeps one each time you come back to this email after a pause, and when somebody else changes it.
					</Text>
				) : (
					<Flex gap={5} direction={{ base: 'column', md: 'row' }}>
						<Flex direction='column' gap={1} w={{ base: 'full', md: '230px' }} flexShrink={0} maxH={{ base: '180px', md: '480px' }} overflowY='auto' role='listbox' aria-label='Versions'>
							{list.map(v => (
								<Box key={v._id} as='button' role='option' aria-selected={v._id === id} textAlign='left' px={3} py={2} borderRadius='md' bg={v._id === id ? 'bg.emphasized' : undefined} _hover={v._id === id ? undefined : { bg: 'bg.muted' }} onClick={() => setPicked(v._id)}>
									<Text fontSize='13px' fontWeight='600'>
										{said(v.savedAt)}
									</Text>
									<Text fontSize='12px' color='fg.muted' lineClamp={1}>
										{[v.by, v.subject].filter(Boolean).join(' · ') || 'No subject'}
									</Text>
								</Box>
							))}
						</Flex>
						<Box flex={1} minW={0} borderWidth='1px' borderColor='border' borderRadius='md' maxH='480px' overflowY='auto'>
							{one ? <EmailView doc={one.design} brand={brand} label={`The email on ${said(one.savedAt)}`} /> : <Skeleton h='440px' />}
						</Box>
					</Flex>
				)}
			</DialogBody>
			<DialogFooter>
				<Box mr='auto'>
					<GuideLink section='marketing-designer-versions' />
				</Box>
				<DiscardButton onClick={onClose}>Close</DiscardButton>
				{list.length > 0 && (
					<Button
						{...(styles.MODAL_BUTTON as any)}
						disabled={!one}
						onClick={() => {
							onBack({ subject: one!.subject, preview: one!.preview, design: one!.design });
							onClose();
						}}>
						Go back to this one
					</Button>
				)}
			</DialogFooter>
		</Dialog>
	);
};

export default Versions;
