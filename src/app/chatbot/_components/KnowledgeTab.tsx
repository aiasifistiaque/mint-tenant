'use client';

import { FC, useRef, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Checkbox, Flex, Input, Skeleton, Text } from '@chakra-ui/react';
import { BookOpen, FileUp, Globe, Plus, Trash2 } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { Dropdown } from '@/components/library/cl';
import { styles } from '@/components/library/config';
import { pagePath, projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import { toaster } from '@/components/ui/toaster';
import {
	useGetChatbotKnowledgeQuery,
	useGetChatbotSourcesQuery,
	useUploadChatbotDocumentMutation,
	type ChatbotSource,
	type ChatbotView,
} from '@/components/library/store/services/tenantApi';
import type { Draft } from './draft';
import SourceRecords from './SourceRecords';

const label: any = { fontSize: '13px', fontWeight: '600' };
const hint: any = { fontSize: '12px', color: 'fg.muted' };

/**
 * What the bot knows (docs/chatbot D5): its articles (written on the Chatbot knowledge page, or made from an
 * uploaded document), and records from the project's own models — packages, products, FAQs — read fresh every few minutes.
 */
const KnowledgeTab: FC<{ data: ChatbotView; draft: Draft; set: (patch: Partial<Draft>) => void }> = ({ data, draft, set }) => {
	const { data: sources, isLoading } = useGetChatbotSourcesQuery();
	const [upload, { isLoading: uploading }] = useUploadChatbotDocumentMutation();
	const [seeing, setSeeing] = useState(false);
	const [adding, setAdding] = useState('');
	const [site, setSite] = useState('');
	const file = useRef<HTMLInputElement>(null);
	const models = sources?.doc || [];
	const picked = new Set(draft.sources.map(s => s.route));
	const articles = data.counts?.articles ?? 0;

	const onFile = async (f?: File | null) => {
		if (!f) return;
		const body = new FormData();
		body.append('file', f);
		try {
			const r = await upload(body).unwrap();
			toaster.create({
				type: 'success',
				title: `“${r.article.title}” is now an article the bot reads`,
				description: r.trimmed ? `It was long, so the first ${r.chars.toLocaleString()} characters were kept.` : undefined,
			});
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'The document couldn’t be added.' });
		}
		if (file.current) file.current.value = '';
	};

	const setSource = (route: string, patch: Partial<ChatbotSource>) =>
		set({ sources: draft.sources.map(s => (s.route === route ? { ...s, ...patch } : s)) });

	const addSource = (route: string) => {
		const m = models.find(x => x.route === route);
		if (!m) return;
		set({ sources: [...draft.sources, { route, label: m.title, fields: m.fields.slice(0, 12).map(f => f.key), limit: 100, mode: 'all', records: [] }] });
		setAdding('');
	};

	const addSite = () => {
		const raw = site.trim().replace(/\/+$/, '');
		if (!raw) return;
		let base = '';
		try {
			const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
			if (u.hostname.includes('.')) base = `${u.protocol}//${u.host}`;
		} catch {}
		if (!base) {
			toaster.create({ type: 'error', title: `“${raw}” isn’t a website address.` });
			return;
		}
		if (!draft.websites.includes(base)) set({ websites: [...draft.websites, base] });
		setSite('');
	};

	return (
		<Flex
			direction='column'
			gap={6}>
			<Box id='chatbot-articles'>
				<Flex
					justify='space-between'
					align='center'
					gap={3}
					wrap='wrap'>
					<Box>
						<Text {...label}>Articles</Text>
						<Text {...hint}>
							{data.models.knowledge
								? `${articles} article${articles === 1 ? '' : 's'} — about the business, prices, policies, answers. “Rules for the bot” articles are instructions it follows.`
								: 'The Chatbot knowledge page is added the first time you save.'}
						</Text>
					</Box>
					<Flex
						gap={2}
						align='center'>
						<GuideLink section='chatbot-knowledge' />
						{data.models.knowledge && (
							<Button
								asChild
								size='xs'
								variant='outline'>
								<NextLink href={projectHref(pagePath(data.routes.knowledge))}>
									<BookOpen size={13} />
									Write articles
								</NextLink>
							</Button>
						)}
						<Button
							size='xs'
							variant='outline'
							loading={uploading}
							disabled={data.locked}
							onClick={() => file.current?.click()}>
							<FileUp size={13} />
							Upload a document
						</Button>
						<input
							ref={file}
							type='file'
							hidden
							accept='.pdf,.docx,.txt,.md,.csv,.json,.html,.htm,.xml'
							onChange={e => onFile(e.target.files?.[0])}
						/>
					</Flex>
				</Flex>
				<Text
					{...hint}
					mt={2}>
					PDF, Word (.docx), text, Markdown, CSV or HTML, up to 10 MB. Its text becomes an article you can edit; the file isn’t kept.
				</Text>
			</Box>

			<Box id='chatbot-sources'>
				<Text {...label}>From your pages</Text>
				<Text {...hint}>
					Records the bot reads from this project’s own pages — packages, services, products, projects, FAQs. Pick the fields it reads, and
					which records: every one, only some, or all but some (a client or project you’d rather it didn’t talk about). It sees changes
					within a few minutes; records marked inactive are left out.
				</Text>
				<Flex
					direction='column'
					gap={3}
					mt={3}>
					{draft.sources.map(s => {
						const m = models.find(x => x.route === s.route);
						return (
							<Box
								key={s.route}
								borderWidth='1px'
								borderColor='border'
								borderRadius='10px'
								p={3}>
								<Flex
									gap={2}
									align='center'
									wrap='wrap'>
									<Text
										fontSize='13px'
										fontWeight='600'
										flex={1}
										minW='140px'>
										{m?.title || s.route}
									</Text>
									<Input
										size='xs'
										w='180px'
										placeholder='Called, for the bot'
										value={s.label || ''}
										maxLength={120}
										onChange={e => setSource(s.route, { label: e.target.value })}
									/>
									<Flex
										align='center'
										gap={1.5}>
										<Text {...hint}>Up to</Text>
										<Input
											size='xs'
											w='64px'
											type='number'
											min={1}
											max={300}
											value={s.limit ?? 100}
											onChange={e => setSource(s.route, { limit: Math.min(300, Math.max(1, Number(e.target.value) || 1)) })}
										/>
										<Text {...hint}>records</Text>
									</Flex>
									<Button
										size='xs'
										variant='ghost'
										aria-label='Stop reading this page'
										onClick={() => set({ sources: draft.sources.filter(x => x.route !== s.route) })}>
										<Trash2 size={13} />
									</Button>
								</Flex>
								{m ? (
									<>
									<Flex
										gap={3}
										wrap='wrap'
										mt={2.5}>
										{m.fields.map(f => {
											const on = (s.fields || []).includes(f.key);
											return (
												<Checkbox.Root
													key={f.key}
													size='sm'
													checked={on}
													onCheckedChange={d =>
														setSource(s.route, { fields: d.checked ? [...(s.fields || []), f.key] : (s.fields || []).filter(k => k !== f.key) })
													}>
													<Checkbox.HiddenInput />
													<Checkbox.Control />
													<Checkbox.Label fontSize='12.5px'>{f.label}</Checkbox.Label>
												</Checkbox.Root>
											);
										})}
									</Flex>
									<SourceRecords
										source={s}
										onChange={patch => setSource(s.route, patch)}
									/>
									</>
								) : (
									!isLoading && (
										<Text
											{...hint}
											mt={2}>
											This page no longer exists — remove it.
										</Text>
									)
								)}
							</Box>
						);
					})}
					{isLoading ? (
						<Skeleton h='32px' />
					) : (
						<Flex
							gap={2}
							align='center'>
							<Box w='280px'>
								<Dropdown
									size='sm'
									value={adding}
									placeholder={models.length ? 'Add a page the bot reads…' : 'No pages to add yet'}
									disabled={!models.length || draft.sources.length >= 20}
									items={models.filter(m => !picked.has(m.route)).map(m => ({ value: m.route, label: m.title }))}
									onChange={addSource}
								/>
							</Box>
							<Plus
								size={14}
								opacity={0.5}
							/>
						</Flex>
					)}
				</Flex>
			</Box>

			<Box id='chatbot-websites'>
				<Text {...label}>Websites it reads</Text>
				<Text {...hint}>
					Every page in each website’s sitemap, word for word — your own site, product sites, docs. Pages are read again every 6 hours; menus
					and footers are kept once. Up to 10 websites and 80 pages each. If a page and your articles disagree, the bot goes by the articles.
				</Text>
				<Flex
					direction='column'
					gap={2}
					mt={3}>
					{draft.websites.map(w => (
						<Flex
							key={w}
							align='center'
							gap={2}
							px={3}
							py={2}
							borderWidth='1px'
							borderRadius='8px'>
							<Globe
								size={14}
								opacity={0.6}
							/>
							<Text
								fontSize='13px'
								flex={1}
								truncate>
								<a
									href={w}
									target='_blank'
									rel='noreferrer'>
									{w.replace(/^https?:\/\//, '')}
								</a>
							</Text>
							<Button
								size='2xs'
								variant='ghost'
								aria-label={`Stop reading ${w}`}
								onClick={() => set({ websites: draft.websites.filter(x => x !== w) })}>
								<Trash2 size={13} />
							</Button>
						</Flex>
					))}
					<Flex
						gap={2}
						align='center'>
						<Input
							size='sm'
							w='280px'
							value={site}
							placeholder='www.example.com'
							disabled={draft.websites.length >= 10}
							onChange={e => setSite(e.target.value)}
							onKeyDown={e => e.key === 'Enter' && addSite()}
						/>
						<Button
							size='sm'
							variant='outline'
							disabled={!site.trim() || draft.websites.length >= 10}
							onClick={addSite}>
							<Plus size={13} />
							Add website
						</Button>
					</Flex>
				</Flex>
			</Box>

			<Box>
				<Button
					size='xs'
					variant='outline'
					disabled={data.locked}
					onClick={() => setSeeing(true)}>
					See what the bot knows
				</Button>
				<Text
					{...hint}
					mt={1.5}>
					As it reads it now, from what’s saved. Save first to see a page you just added.
				</Text>
			</Box>
			{seeing && <KnowledgeDialog onClose={() => setSeeing(false)} />}
		</Flex>
	);
};

const KnowledgeDialog: FC<{ onClose: () => void }> = ({ onClose }) => {
	const { data, isFetching, refetch } = useGetChatbotKnowledgeQuery(undefined, { refetchOnMountOrArgChange: true });
	return (
		<Dialog
			isOpen
			onClose={onClose}
			size='xl'>
			<DialogHeader
				divider
				icon={<BookOpen size={17} strokeWidth={1.75} />}
				description={
					data
						? `${data.counts.articles} articles, ${data.counts.records} records${data.counts.pages ? ` and ${data.counts.pages} website pages` : ''} · ${data.chars.toLocaleString()} characters${data.trimmed ? ' — trimmed to fit, so the last ones are left out' : ''}`
						: 'Reading…'
				}>
				What the bot knows
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				{isFetching && !data ? (
					<Skeleton h='240px' />
				) : (
					<Flex
						direction='column'
						gap={4}>
						{data?.rules && <Block title='Rules it follows'>{data.rules}</Block>}
						<Block title='What it knows'>{data?.text || 'Nothing yet — write articles, upload a document or add a page it reads.'}</Block>
					</Flex>
				)}
			</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={onClose}>Close</DiscardButton>
				<Button
					{...(styles.MODAL_BUTTON as any)}
					loading={isFetching}
					onClick={() => refetch()}>
					Read again
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

const Block: FC<{ title: string; children: string }> = ({ title, children }) => (
	<Box>
		<Text
			fontSize='12px'
			fontWeight='600'
			mb={1.5}>
			{title}
		</Text>
		<Box
			as='pre'
			fontSize='12px'
			fontFamily='mono'
			whiteSpace='pre-wrap'
			wordBreak='break-word'
			bg='bg.muted'
			borderRadius='8px'
			p={3}
			maxH='50vh'
			overflowY='auto'>
			{children}
		</Box>
	</Box>
);

export default KnowledgeTab;
