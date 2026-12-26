'use client';

import { FC } from 'react';
import NextLink from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button, Flex, Text } from '@chakra-ui/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useGetStackQuery } from '../../../store/services/commonApi';
import { projectHref } from '../../../config/lib/constants/panel';
import { stackOf, withQuery } from '../../../functions/recordStack';

/**
 * Previous and Next at the right end of a record's breadcrumb row: through the records of the
 * table it was opened from, under the search, filters and sort in the address
 * (recordStack.ts) — every record without them. Faded at either end. The open
 * tab stays open on the record it goes to.
 */
const RecordStackNav: FC<{ slug: string; id: string }> = ({ slug, id }) => {
	const params = useSearchParams();
	const query = stackOf(params);
	// currentData, not data: never the last record's neighbours while this one's load.
	const { currentData } = useGetStackQuery({ path: slug, id, query }, { skip: !slug || !id });

	const tab = params.get('tab');
	const hrefOf = (to: string) => withQuery(withQuery(projectHref(`/view/${slug}/${to}`), query), tab ? `tab=${encodeURIComponent(tab)}` : '');

	const step = (to: string | null | undefined, label: string, short: string, back: boolean) => {
		const inside = (
			<>
				{back && <ChevronLeft size={14} />}
				<Text
					as='span'
					fontSize='inherit'
					color='inherit'
					display={{ base: 'none', sm: 'inline' }}>
					{short}
				</Text>
				{!back && <ChevronRight size={14} />}
			</>
		);
		return to ? (
			<Button
				asChild
				size='xs'
				variant='outline'>
				<NextLink
					href={hrefOf(to)}
					aria-label={label}
					title={label}>
					{inside}
				</NextLink>
			</Button>
		) : (
			<Button
				size='xs'
				variant='outline'
				aria-label={label}
				disabled>
				{inside}
			</Button>
		);
	};

	return (
		<Flex
			gap={1.5}
			flexShrink={0}>
			{step(currentData?.prev, 'Previous record', 'Prev', true)}
			{step(currentData?.next, 'Next record', 'Next', false)}
		</Flex>
	);
};

export default RecordStackNav;
