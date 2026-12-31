'use client';

import { FC } from 'react';
import { Box, Text } from '@chakra-ui/react';
import { PromptDialog } from '@/components/library';
import { useDeleteMarketingDataMutation, useGetMarketingOpenQuery, useSwitchMarketingMutation } from '@/components/library/store/services/marketingApi';
import { failed, ok } from './ui';

/** Turning Marketing off, removing it, or deleting what it holds (backend docs/marketing/EMAIL_SMS.md E1e), each saying first what it stops. */

export type OffAction = 'off' | 'remove' | 'delete';

const WORDS: Record<OffAction, { title: string; text: string; confirm: string; done: string }> = {
	off: {
		title: 'Turn Marketing off?',
		text: 'The Marketing section goes from the sidebar and nothing is sent. Scheduled campaigns are paused until you turn it on and carry them on. Everything is kept, and people can still stop your messages.',
		confirm: 'Turn off',
		done: 'Marketing is off.',
	},
	remove: {
		title: 'Remove Marketing?',
		text: 'The Marketing section goes and scheduled campaigns are cancelled. Your contacts, past campaigns and everyone who stopped your messages are kept for when you add it again.',
		confirm: 'Remove',
		done: 'Marketing is removed.',
	},
	delete: {
		title: 'Delete all marketing data?',
		text: 'Every contact, group, campaign, report and saved message is deleted for good, with the list of who stopped your messages. The links in SMS and emails you already sent stop working. This can’t be undone.',
		confirm: 'Delete for good',
		done: 'All marketing data is deleted.',
	},
};

const TurnOff: FC<{ action: OffAction | null; onClose: () => void; onDone?: () => void }> = ({ action, onClose, onDone }) => {
	const [turn, turning] = useSwitchMarketingMutation();
	const [clear, clearing] = useDeleteMarketingDataMutation();
	const { data: open } = useGetMarketingOpenQuery(undefined, { skip: !action || action === 'delete', refetchOnMountOrArgChange: true });
	const w = action ? WORDS[action] : null;
	const go = async () => {
		if (!action || !w) return;
		try {
			if (action === 'delete') await clear().unwrap();
			else await turn(action).unwrap();
			ok(w.done);
			onClose();
			onDone?.();
		} catch (e) {
			failed(e);
		}
	};
	return (
		<PromptDialog
			open={!!action}
			onClose={onClose}
			tone={action === 'off' ? 'warning' : 'danger'}
			title={w?.title || ''}
			description={w?.text}
			confirmLabel={w?.confirm}
			typeToConfirm={action === 'delete' ? 'delete' : undefined}
			loading={turning.isLoading || clearing.isLoading}
			onConfirm={go}>
			{action !== 'delete' && !!open?.doc.length && (
				<Box fontSize='13px'>
					<Text fontWeight='600' mb={1}>
						{action === 'off' ? 'These will be paused:' : 'These will be cancelled:'}
					</Text>
					{open.doc.map(c => (
						<Text key={c._id}>{c.name}</Text>
					))}
				</Box>
			)}
		</PromptDialog>
	);
};

export default TurnOff;
