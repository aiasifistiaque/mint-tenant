'use client';

import { Box, Text } from '@chakra-ui/react';
import Calendar from '../_components/Calendar';
import { NewCampaign } from '../_components/campaigns';
import { MarketingPage } from '../_components/ui';

/** Marketing → Calendar (backend docs/marketing/EMAIL_SMS.md ES-08). */
export default function CalendarPage() {
	return (
		<MarketingPage title='Calendar' path='marketing-calendar' guide='marketing-calendar' intro='What went out, and what’s coming.' actions={view => <NewCampaign view={view} />}>
			{view => (
				<>
					<Calendar view={view} />
					<Text fontSize='12px' color='fg.muted'>
						{view.can.write && (
							<Box as='span' fontSize='inherit' color='inherit' display={{ base: 'none', md: 'inline' }}>
								Drag a draft or a scheduled campaign to another day. It keeps its time.{' '}
							</Box>
						)}
						Times are {view.business.timeZone.replace(/_/g, ' ')} time.
					</Text>
				</>
			)}
		</MarketingPage>
	);
}
