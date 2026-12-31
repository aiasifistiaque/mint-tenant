'use client';

import { FC, useState } from 'react';
import { Box, Button, SegmentGroup, Skeleton, Text } from '@chakra-ui/react';
import { Eye } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader } from '@/components/library';
import { styles } from '@/components/library/config';
import { ErrorState } from '@/components/library/cl';
import { useGetCampaignEmailQuery } from '@/components/library/store/services/marketingApi';
import { errorText } from '../_lib/format';

/** A campaign's email itself: as the first person gets it, or as it went out (backend docs/marketing/EMAIL_SMS.md ES-13). */
const SeeEmail: FC<{ id: string; open: boolean; onClose: () => void; sent?: boolean }> = ({ id, open, onClose, sent }) => {
	const [phone, setPhone] = useState(false);
	const { data, error, refetch } = useGetCampaignEmailQuery(id, { skip: !open || !id, refetchOnMountOrArgChange: true });
	return (
		<Dialog isOpen={open} onClose={onClose} size='lg' forceModal>
			<DialogHeader divider icon={<Eye size={17} strokeWidth={1.75} />} description={sent ? 'As it went out. Each person’s own details take the place of the standard words.' : data?.for ? `As ${data.for} gets it.` : 'As it will be sent.'}>
				The email
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<SegmentGroup.Root size='sm' mb={3} value={phone ? 'phone' : 'computer'} onValueChange={e => setPhone(e.value === 'phone')}>
					<SegmentGroup.Indicator />
					<SegmentGroup.Items
						items={[
							{ value: 'computer', label: 'Computer' },
							{ value: 'phone', label: 'Phone' },
						]}
					/>
				</SegmentGroup.Root>
				{error ? (
					<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
				) : !data ? (
					<Skeleton h='520px' />
				) : (
					<Box borderWidth='1px' borderColor='border' borderRadius='lg' overflow='hidden' bg='white'>
						<Box px={4} py={3} borderBottomWidth='1px' borderColor='gray.200'>
							<Text fontSize='14px' fontWeight='600' color='gray.900' lineClamp={1}>
								{data.subject || 'No subject yet'}
							</Text>
							{data.preview && (
								<Text fontSize='13px' color='gray.600' lineClamp={1}>
									{data.preview}
								</Text>
							)}
						</Box>
						<iframe title='The email' srcDoc={data.html} sandbox='' style={{ display: 'block', border: 0, height: 480, width: phone ? 375 : '100%', maxWidth: '100%', margin: '0 auto', background: '#fff' }} />
					</Box>
				)}
			</DialogBody>
			<DialogFooter>
				<Button {...(styles.MODAL_BUTTON as any)} onClick={onClose}>
					Close
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default SeeEmail;
