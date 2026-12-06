'use client';

import { FC, ReactNode, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { API_ORIGIN, projectHref } from '@/components/library/config/lib/constants/panel';
import { useProjectKey } from '@/components/library/tenant/useProjectKey';
import GuideLink from '@/components/library/tenant/GuideLink';
import Snippet from '@/app/public-api/_components/Snippet';

const hint: any = { fontSize: '12.5px', color: 'fg.muted' };

type Channel = 'website' | 'facebook' | 'instagram' | 'other';

const CHANNELS: { id: Channel; label: string }[] = [
	{ id: 'website', label: 'Website' },
	{ id: 'facebook', label: 'Facebook Page' },
	{ id: 'instagram', label: 'Instagram' },
	{ id: 'other', label: 'WhatsApp & others' },
];

/** A part's heading; `guide` adds "How this works ↗" to that section of the guide. */
const Heading: FC<{ children: ReactNode; guide?: string }> = ({ children, guide }) => (
	<Flex
		align='center'
		justify='space-between'
		gap={3}
		mb={1}>
		<Text
			fontSize='13px'
			fontWeight='600'>
			{children}
		</Text>
		{guide && <GuideLink section={guide} />}
	</Flex>
);

/** A numbered list of setup steps. */
const Steps: FC<{ items: ReactNode[] }> = ({ items }) => (
	<Flex
		as='ol'
		direction='column'
		gap={1.5}
		pl={5}
		mb={4}
		fontSize='12.5px'>
		{items.map((s, i) => (
			<li key={i}>{s}</li>
		))}
	</Flex>
);

const Code: FC<{ children: ReactNode }> = ({ children }) => (
	<Box
		as='code'
		fontFamily='mono'
		fontSize='12px'
		bg='bg.muted'
		px={1}
		borderRadius='sm'>
		{children}
	</Box>
);

/** How a website and other channels reach the bot (docs/chatbot D8), filled in with this project's address and key. */
const InstallTab: FC = () => {
	const key = useProjectKey() || 'mint_pk_…';
	const api = `${API_ORIGIN}/public/api`;
	const [channel, setChannel] = useState<Channel>('website');

	const script = `<script src="${API_ORIGIN}/public/chat.js" data-key="${key}" defer></script>`;
	const workerUrl = `${API_ORIGIN}/public/edge/mint-chat.js`;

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

	const webhook = `// app/api/meta/webhook/route.js  (Next.js — the same idea works on any server)
import crypto from 'crypto';
import { after } from 'next/server';

const MINT = '${api}/chatbot';
const MINT_KEY = '${key}';
const post = (path, body) =>
  fetch(\`\${MINT}/\${path}?apiKey=\${MINT_KEY}\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.MINT_SERVER_KEY },
    body: JSON.stringify(body),
  });

// 1. Meta calls this once to check the webhook is yours.
export async function GET(req) {
  const q = new URL(req.url).searchParams;
  if (q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === process.env.META_VERIFY_TOKEN)
    return new Response(q.get('hub.challenge'));
  return new Response('Forbidden', { status: 403 });
}

// 2. Meta calls this for every message.
export async function POST(req) {
  const raw = await req.text();
  const want = 'sha256=' + crypto.createHmac('sha256', process.env.META_APP_SECRET).update(raw).digest('hex');
  const got = req.headers.get('x-hub-signature-256') || '';
  if (got.length !== want.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want)))
    return new Response('Bad signature', { status: 401 });

  const body = JSON.parse(raw);
  const channel = body.object === 'instagram' ? 'instagram' : 'messenger';

  after(async () => { // answer after Meta has its 200
    for (const entry of body.entry || []) {
      for (const ev of entry.messaging || []) {
        const text = ev.message?.text;
        if (!text) continue;

        if (ev.message.is_echo) {
          // Something sent from the Page. The bot's own replies carry your app id — ignore those;
          // anything else is your team writing in Meta Business Suite, so the bot pauses in that chat.
          if (String(ev.message.app_id) !== process.env.META_APP_ID)
            await post('staff', { channel, visitorId: ev.recipient.id, message: text });
          continue;
        }

        const res = await post('chat', { channel, visitorId: ev.sender.id, message: text });
        const { reply } = await res.json();
        if (!reply) continue; // a person has taken over this chat

        await fetch(\`https://graph.facebook.com/v21.0/me/messages?access_token=\${process.env.META_PAGE_ACCESS_TOKEN}\`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipient: { id: ev.sender.id }, messaging_type: 'RESPONSE', message: { text: reply } }),
        });
      }
    }
  });
  return new Response('ok');
}`;

	const server = `// From your server (WhatsApp, Telegram, your own app…), with a server key — never in a browser
await fetch('${api}/chatbot/chat?apiKey=${key}', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.MINT_SERVER_KEY },
  body: JSON.stringify({ channel: 'whatsapp', visitorId: senderId, name: senderName, message: text }),
});
// → { reply }. Send that reply back through the app. An empty reply means a person has taken over.

// When someone from your team answers in that app, tell the bot so it pauses in that chat:
await fetch('${api}/chatbot/staff?apiKey=${key}', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.MINT_SERVER_KEY },
  body: JSON.stringify({ channel: 'whatsapp', visitorId: senderId, message: text }),
});`;

	const envs = `MINT_SERVER_KEY=mint_sk_…        # API → Keys in this panel (a server key)
META_APP_ID=…                    # Meta app → App settings → Basic
META_APP_SECRET=…                # Meta app → App settings → Basic → App secret
META_VERIFY_TOKEN=…              # any long random text you make up; type the same one into Meta's webhook form
META_PAGE_ACCESS_TOKEN=…         # Messenger → Settings → Generate token (long-lived)`;

	const keysLink = (
		<NextLink
			href={projectHref('/public-api/keys')}
			style={{ textDecoration: 'underline' }}>
			API → Keys
		</NextLink>
	);

	return (
		<Flex
			direction='column'
			gap={5}>
			<Flex
				justify='space-between'
				align='center'
				gap={3}
				wrap='wrap'>
				<Flex
					gap={1.5}
					wrap='wrap'
					role='tablist'
					aria-label='Where the bot answers'>
					{CHANNELS.map(c => (
						<Button
							key={c.id}
							size='xs'
							role='tab'
							aria-selected={channel === c.id}
							variant={channel === c.id ? 'solid' : 'outline'}
							onClick={() => setChannel(c.id)}>
							{c.label}
						</Button>
					))}
				</Flex>
				<GuideLink section='chatbot-install' />
			</Flex>

			{channel === 'website' && (
				<Flex
					direction='column'
					gap={6}>
					<Box id='chatbot-script'>
						<Heading guide='chatbot-script'>Add the chat button — one line</Heading>
						<Text
							{...hint}
							mb={3}>
							Paste this just before <Code>&lt;/body&gt;</Code> on every page (WordPress: a header/footer plugin; Webflow, Wix, Shopify: custom
							code in the footer). A chat button appears in the corner — its colour and words are on Behaviour → Chat button. Answers come over
							a live connection, so a slow AI is never cut off, and your team’s replies from a conversation’s page show up at once.
						</Text>
						<Snippet
							label='Chat script'
							code={script}
						/>
						<Text
							{...hint}
							mt={2}>
							Your own “Chat with us” link can open it: <Code>window.MintChat.open()</Code>. Add <Code>data-open</Code> to the tag to open it
							straight away (a Contact page).
						</Text>
					</Box>

					<Box id='chatbot-cloudflare'>
						<Heading guide='chatbot-cloudflare'>Or through Cloudflare — no change to the site</Heading>
						<Text
							{...hint}
							mb={3}>
							If the site’s domain is on Cloudflare, a small Worker in your own Cloudflare account adds the chat to every page and carries it
							through your own domain (ad blockers leave it alone).
						</Text>
						<Steps
							items={[
								<>
									Cloudflare → <b>Workers &amp; Pages</b> → Create → <b>Start with Hello World</b>, name it <Code>mint-chat</Code>, Deploy.
								</>,
								<>
									<b>Edit code</b>, replace everything with{' '}
									<a
										href={workerUrl}
										target='_blank'
										rel='noreferrer'
										style={{ textDecoration: 'underline' }}>
										the mint-chat Worker
									</a>{' '}
									(select all, copy, paste), then Deploy.
								</>,
								<>
									Settings → <b>Variables and Secrets</b> → add <Code>MINT_KEY</Code> = <Code>{key}</Code>.
								</>,
								<>
									Settings → <b>Domains &amp; Routes</b> → add the routes <Code>www.your-site.com/*</Code> and <Code>your-site.com/*</Code>. The
									domain’s DNS record must be proxied (orange cloud).
								</>,
								<>Open your site: the chat button is in the corner.</>,
							]}
						/>
						<Text {...hint}>
							A page runs one Worker. If the site already uses Mint’s SEO Worker (mint-edge), use the one-line script above instead.
						</Text>
					</Box>

					<Box id='chatbot-website'>
						<Heading guide='chatbot-website'>Or your own chat box</Heading>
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
				</Flex>
			)}

			{channel === 'facebook' && (
				<Box id='chatbot-facebook'>
					<Heading>Connect your Facebook Page</Heading>
					<Text
						{...hint}
						mb={3}>
						Facebook sends every Messenger message to a small webhook on your own server. The webhook asks the bot for the answer and sends it
						back to the person. You do this once.
					</Text>
					<Steps
						items={[
							<>
								Make a server key on {keysLink} (type: server). It stays on your server — never put it in a web page.
							</>,
							<>
								At <Code>developers.facebook.com</Code> → My Apps → <b>Create app</b> → type <b>Business</b>. Then Add product → <b>Messenger</b>.
							</>,
							<>
								Messenger → Settings → <b>Add or remove Pages</b>, pick your Page, then <b>Generate token</b>. This is{' '}
								<Code>META_PAGE_ACCESS_TOKEN</Code>. Copy <Code>App ID</Code> and <Code>App secret</Code> from App settings → Basic.
							</>,
							<>
								Put the five values below on your server (for Vercel: Project → Settings → Environment Variables, then redeploy).
							</>,
							<>
								Add the webhook code below to your server so it answers at <Code>https://your-site.com/api/meta/webhook</Code>.
							</>,
							<>
								Messenger → Settings → Webhooks → <b>Add callback URL</b>. Callback URL = the address above, Verify token = your{' '}
								<Code>META_VERIFY_TOKEN</Code>. Click Verify and save.
							</>,
							<>
								Under that Page, press <b>Add subscriptions</b> and tick <Code>messages</Code> and <Code>message_echoes</Code>.
							</>,
							<>
								Send your Page a message from another Facebook account. The chat shows up in Chat conversations with the channel{' '}
								<Code>messenger</Code>.
							</>,
							<>
								To answer everyone, not just people with a role on the app: App Review → request <b>Advanced access</b> for{' '}
								<Code>pages_messaging</Code>, finish <b>Business Verification</b>, then switch the app to <b>Live</b>.
							</>,
						]}
					/>
					<Text
						fontSize='12px'
						fontWeight='600'
						mb={1}>
						Environment variables
					</Text>
					<Box mb={4}>
						<Snippet
							label='Environment variables'
							code={envs}
						/>
					</Box>
					<Text
						fontSize='12px'
						fontWeight='600'
						mb={1}>
						Webhook code
					</Text>
					<Snippet
						label='Facebook webhook'
						code={webhook}
					/>
					<Text
						{...hint}
						mt={3}>
						Your team can still answer from Meta Business Suite: the bot sees it and stays quiet in that chat for the hours set on Behaviour.
						Facebook only lets a Page reply within 24 hours of the person’s last message — the bot answers straight away, so this doesn’t get
						in the way.
					</Text>
				</Box>
			)}

			{channel === 'instagram' && (
				<Box id='chatbot-instagram'>
					<Heading>Connect Instagram</Heading>
					<Text
						{...hint}
						mb={3}>
						Instagram uses the same webhook as the Facebook Page, so connect the Page first. Your Instagram account must be a Business or
						Creator account linked to that Page.
					</Text>
					<Steps
						items={[
							<>
								Finish <b>Connect your Facebook Page</b> (the Facebook Page tab), including the webhook code.
							</>,
							<>
								In the Instagram app: Settings → Privacy → Messages → Connected tools → turn on <b>Allow access to messages</b>.
							</>,
							<>
								In your Meta app, Add product → <b>Instagram</b> → API setup with Facebook login. Connect the Instagram account.
							</>,
							<>
								In Webhooks, choose the <b>Instagram</b> object and use the same callback URL and verify token. Subscribe to{' '}
								<Code>messages</Code> and <Code>message_echoes</Code>.
							</>,
							<>
								Send the account a message from another Instagram profile. The chat shows up with the channel <Code>instagram</Code>.
							</>,
							<>
								For everyone: App Review → <b>Advanced access</b> for <Code>instagram_manage_messages</Code> and{' '}
								<Code>pages_show_list</Code>, then switch the app to <b>Live</b>.
							</>,
						]}
					/>
					<Text {...hint}>
						The webhook code on the Facebook Page tab already tells the two apart (<Code>body.object === 'instagram'</Code>), and replies go out
						with the same Page token.
					</Text>
				</Box>
			)}

			{channel === 'other' && (
				<Box id='chatbot-channels'>
					<Heading>WhatsApp, Telegram and other apps</Heading>
					<Text
						{...hint}
						mb={3}>
						Your server passes each message on with a server key, made on {keysLink}. Channels: website, messenger, instagram, whatsapp,
						other. Then send the reply back through that app yourself.
					</Text>
					<Snippet
						label='Server'
						code={server}
					/>
				</Box>
			)}
		</Flex>
	);
};

export default InstallTab;
