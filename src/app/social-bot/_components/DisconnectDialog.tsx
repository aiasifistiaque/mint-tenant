'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Checkbox, Flex, Spinner, Text } from '@chakra-ui/react';
import { PromptDialog } from '@/components/library';
import type { SocialChats } from '@/components/library/store/services/tenantApi';
import { help } from './parts';

/** "1 chat", "12 chats" — with what kind when it matters. */
const count = (n: number, what = 'chat') => `${n.toLocaleString()} ${what}${n === 1 ? '' : 's'}`;

/**
 * Disconnect a Page or WhatsApp number (backend docs/social-connect MB-11): what happens, and whether its saved chats
 * go too. Off until ticked. `chats` is missing while it loads and when the server can't count them (`unknown`): then
 * there's no choice to make, and the chats stay.
 */
const DisconnectDialog: FC<{
	open: boolean;
	onClose: () => void;
	onConfirm: (deleteChats: boolean) => void;
	title: string;
	/** What stops, in plain words. */
	description: string;
	/** "this Page", "this number" — in the sentences about its chats. */
	what: string;
	/** Where the messages themselves live: "Facebook and Instagram", "WhatsApp". */
	app: string;
	chats?: SocialChats;
	counting?: boolean;
	loading?: boolean;
}> = ({ open, onClose, onConfirm, title, description, what, app, chats, counting, loading }) => {
	const [also, setAlso] = useState(false);

	// Reopening must not inherit the last time's choice.
	useEffect(() => {
		if (open) setAlso(false);
	}, [open]);

	const some = (chats?.chats || 0) > 0;
	const choice = some && !!chats?.canDelete;
	const remove = choice && also;

	return (
		<PromptDialog
			open={open}
			onClose={onClose}
			onConfirm={() => onConfirm(remove)}
			title={title}
			description={description}
			confirmLabel={remove ? 'Disconnect and delete chats' : 'Disconnect'}
			loading={loading}
			loadingText={remove ? 'Deleting chats' : 'Disconnecting'}>
			{counting ? (
				<Flex
					align='center'
					gap={2}>
					<Spinner size='xs' />
					<Text {...help}>Counting its chats…</Text>
				</Flex>
			) : choice ? (
				<Checkbox.Root
					size='sm'
					checked={also}
					disabled={loading}
					onCheckedChange={d => setAlso(!!d.checked)}
					alignItems='flex-start'
					p={3}
					borderWidth='1px'
					borderColor={also ? 'border.emphasized' : 'border.muted'}
					borderRadius='md'
					cursor='pointer'>
					<Checkbox.HiddenInput />
					<Checkbox.Control mt='2px' />
					<Box>
						<Checkbox.Label fontSize='13px'>Also delete its {count(chats!.chats)}</Checkbox.Label>
						<Text
							{...help}
							mt={0.5}>
							{also
								? `The messages, and the names and contact details saved with them, are deleted for good. This can’t be undone. Nothing is deleted on ${app}.`
								: `Leave this off and ${chats!.chats === 1 ? 'it stays' : 'they stay'} in Chat conversations.`}
						</Text>
						{chats!.older > 0 && (
							<Text
								{...help}
								mt={1}>
								{`Includes ${count(chats!.older, 'older chat')} that ${chats!.older === 1 ? 'doesn’t' : 'don’t'} say where ${chats!.older === 1 ? 'it' : 'they'} came from.`}
							</Text>
						)}
					</Box>
				</Checkbox.Root>
			) : (
				<Text {...help}>
					{some
						? `Its ${count(chats!.chats)} ${chats!.chats === 1 ? 'stays' : 'stay'} in Chat conversations. Your role can’t delete chats.`
						: chats
							? `No saved chats came only through ${what}.`
							: 'Past chats stay in Chat conversations.'}
				</Text>
			)}
			{!!chats?.shared && <Text {...help}>{`${count(chats.shared)} with people who also wrote to another of your numbers ${chats.shared === 1 ? 'stays' : 'stay'}.`}</Text>}
			{!!chats?.unsure && (
				<Text {...help}>
					{`${count(chats.unsure, 'older chat')} ${chats.unsure === 1 ? 'stays' : 'stay'}, because ${chats.unsure === 1 ? 'it doesn’t' : 'they don’t'} say where ${chats.unsure === 1 ? 'it' : 'they'} came from. Delete ${chats.unsure === 1 ? 'it' : 'them'} in Chat conversations.`}
				</Text>
			)}
		</PromptDialog>
	);
};

export default DisconnectDialog;
