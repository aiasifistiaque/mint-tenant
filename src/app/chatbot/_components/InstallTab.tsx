'use client';

import { FC } from 'react';
import NextLink from 'next/link';
import { Box, Flex, Text } from '@chakra-ui/react';
import { API_ORIGIN, projectHref } from '@/components/library/config/lib/constants/panel';
import { useProjectKey } from '@/components/library/tenant/useProjectKey';
import GuideLink from '@/components/library/tenant/GuideLink';
import Snippet from '@/app/public-api/_components/Snippet';

const hint: any = { fontSize: '12.5px', color: 'fg.muted' };

/** How a website and other channels reach the bot (docs/chatbot D8), filled in with this project's address and key. */
const InstallTab: FC = () => {
	const key = useProjectKey() || 'mint_pk_…';
	const api = `${API_ORIGIN}/public/api`;

	const website = `// In your website's chat box. visitorId: any id you keep per visitor (6–120 letters, numbers, _ : -)
const visitorId = localStorage.mintChatId ||= 'v_' + crypto.randomUUID();

async function ask(message) {
  const res = await fetch('${api}/chatbot/chat?apiKey=${key}', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ visitorId, message, page: location.pathname }),
  });
  const { reply } = await res.json();
  return reply; // '' while a person from your team has taken over the chat
}

// The name and greeting to show, and whether the bot is on:
// GET ${api}/chatbot?apiKey=${key}  →  { on, name, greeting }`;

	const server = `// From your server (Messenger, Instagram, WhatsApp webhooks…), with a server key — never in a browser
await fetch('${api}/chatbot/chat?apiKey=${key}', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.MINT_SERVER_KEY },
  body: JSON.stringify({ channel: 'messenger', visitorId: senderId, name: senderName, message: text }),
});

// When someone from your team answers in that app, tell the bot so it pauses in that chat:
await fetch('${api}/chatbot/staff?apiKey=${key}', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.MINT_SERVER_KEY },
  body: JSON.stringify({ channel: 'messenger', visitorId: senderId, message: text }),
});`;

	return (
		<Flex
			direction='column'
			gap={6}>
			<Box id='chatbot-website'>
				<Flex
					justify='space-between'
					align='center'
					mb={1}>
					<Text
						fontSize='13px'
						fontWeight='600'>
						On your website
					</Text>
					<GuideLink section='chatbot-install' />
				</Flex>
				<Text
					{...hint}
					mb={3}>
					Your site’s chat box sends each message here and shows the reply. Browsers are let in only from the domains on Site setup →
					Domains (and localhost), and each visitor can send 20 messages every 10 minutes.
				</Text>
				<Snippet
					label='Website'
					code={website}
				/>
			</Box>
			<Box id='chatbot-channels'>
				<Text
					fontSize='13px'
					fontWeight='600'
					mb={1}>
					Messenger, Instagram and other apps
				</Text>
				<Text
					{...hint}
					mb={3}>
					Your server passes each message on with a server key, made on{' '}
					<NextLink
						href={projectHref('/public-api/keys')}
						style={{ textDecoration: 'underline' }}>
						API → Keys
					</NextLink>
					. Channels: website, messenger, instagram, whatsapp, other.
				</Text>
				<Snippet
					label='Server'
					code={server}
				/>
			</Box>
		</Flex>
	);
};

export default InstallTab;
