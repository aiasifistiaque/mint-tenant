import { FC, ReactNode, useState } from 'react';
import { Menu } from '@chakra-ui/react';
import {
	ArrowUpRight,
	FileDown,
	FilePenLine,
	FileText,
	Copy,
	Eye,
	FilePlus,
	ListChecks,
	MousePointerClick,
	PanelRightOpen,
	Pencil,
	PencilLine,
	Plus,
	SquareArrowOutUpRight,
	Trash2,
	Zap,
} from 'lucide-react';
import {
	MenuButton,
	CustomTd,
	CreateModal,
	MenuContainer,
	MenuItem,
	MenuItemStyle,
	DeleteItemModal,
	ViewItemModal,
	DuplicateModal,
	DecisionModal,
	UpdateDataMenuModal,
	UpdateStringModal,
	ViewServerModal,
	useGetConfigQuery,
} from '../../../..';
import { editPath, pagePath, projectHref, writePath } from '../../../../config/lib/constants/panel';
import { stepsOf } from '../../../../create-page/steps/formSteps';
import { meets } from '../../../../functions/fieldLocks';
import AddRelatedDialog from './AddRelatedDialog';
import { useStackQuery, withQuery } from '../../../../functions/recordStack';
import { useDownloadPdf } from '../../../../pdf/DownloadPdf';
import { DownloadFormatDialog, RichFormat, useDownloadRichText } from '../../../../utils/DownloadRichText';
import { useGetPdfTemplatesQuery } from '../../../../store/services/pdfTemplatesApi';

type TableMenuProps = {
	data: any;
	id: string;
	path: string;
	title?: any;
	item?: any;
	doc: any;
	children?: ReactNode;
};

// Item types that carry a dialog/drawer, keyed to whether they need the schema
// config fetch below (only 'edit-server-modal' does).
const DIALOG_TYPES = new Set([
	'post',
	'edit-modal',
	'edit-server-modal',
	'delete',
	'update-key',
	'update-api',
	'duplicate',
	'view-modal',
	'view-server-modal',
	'add-related',
	'set-field',
]);

const ICON = { size: 16, strokeWidth: 1.75 };

/** A row's value against a menu item's — a picked record by its id, true and "true" alike. */
const sameValue = (a: any, b: any) => {
	const plain = (v: any) => (v && typeof v === 'object' ? v._id ?? v.value ?? v : v);
	return a != null && String(plain(a)) === String(plain(b));
};

/** Each row-menu option's icon, by its type. */
const iconFor = (item: any) => {
	switch (item?.type) {
		case 'view':
		case 'view-item':
			return <Eye {...ICON} />;
		case 'view-modal':
		case 'view-server-modal':
			return <PanelRightOpen {...ICON} />;
		case 'edit':
		case 'edit-modal':
		case 'edit-server-modal':
			return <Pencil {...ICON} />;
		case 'set-field':
			return <PencilLine {...ICON} />;
		case 'update-key':
			return item?.keyType === 'data-menu' ? <ListChecks {...ICON} /> : <PencilLine {...ICON} />;
		case 'update-api':
			return <Zap {...ICON} />;
		case 'duplicate':
			return <Copy {...ICON} />;
		case 'post':
			return <Plus {...ICON} />;
		case 'add-related':
			return <FilePlus {...ICON} />;
		case 'download-pdf':
			return <FileDown {...ICON} />;
		case 'download-docx':
			return <FileText {...ICON} />;
		case 'open-editor':
			return <FilePenLine {...ICON} />;
		case 'delete':
			return <Trash2 {...ICON} />;
		case 'link':
		case 'redirect':
			return <ArrowUpRight {...ICON} />;
		case 'custom-redirect':
			return <SquareArrowOutUpRight {...ICON} />;
		default:
			return <MousePointerClick {...ICON} />;
	}
};

/** Destructive options go last, after a divider, in red. */
const isDanger = (item: any) => item?.type === 'delete' || item?.danger === true;

const TableMenu: FC<TableMenuProps> = ({
	data,
	id,
	path,
	title,
	item: dataItem,
	doc,
	children,
}) => {
	// Every row on a table page mounts its own TableMenu, and each menu item can
	// carry a modal with its own RTK Query/mutation hooks (edit, delete, decision
	// dialogs, etc). Mounting all of that for every row up front — most of which
	// never get opened — was the bulk of this menu's cost on large tables. Only
	// the row(s) a user actually opens need it, so the content (and the schema
	// fetch below, which only edit-server-modal items need) stays gated behind
	// "has this menu ever been opened" rather than mounting unconditionally.
	const [hasOpened, setHasOpened] = useState(false);
	const needsSchema = data?.some((item: any) => item?.type === 'edit-server-modal');

	const { data: schemaData } = useGetConfigQuery(path, {
		skip: !hasOpened || !needsSchema,
	});

	// Which row-menu item's dialog is currently open, if any. The dialog itself
	// is rendered as a sibling of <Menu.Root> (see the bottom of this
	// component's return), the same way the Vercel project page's Deploy button
	// keeps its "Redeploy production" confirm dialog outside the dropdown menu.
	// Chakra closes (and unmounts) a Menu's content as soon as it closes, so a
	// dialog rendered *inside* the dropdown would get torn down the instant the
	// menu closes — which is why the row menu here uses Chakra's normal
	// closeOnSelect default instead of the closeOnSelect={false} workaround
	// these item components used to need.
	const [activeIndex, setActiveIndex] = useState<number | null>(null);
	const closeActive = () => setActiveIndex(null);
	// The table's filters and sort, for the record page's Previous / Next.
	const stack = useStackQuery(path);
	// Route builder → Row menu → "Download PDF" (docs/pdf-templates): straight to a file.
	const { download: downloadPdf } = useDownloadPdf();
	// Row menu → "Download document": one rich-text field of the row as Word, PDF,
	// Markdown or text — the item's format, or a dialog to pick one.
	const { download: downloadRich } = useDownloadRichText();
	// Only published templates download (PT-33): an item for a draft — or, with none named, on a
	// page with no published one — isn't offered. Asked once the menu opens; cached per page.
	const needsPdf = data?.some((item: any) => item?.type === 'download-pdf');
	const { data: pdfData } = useGetPdfTemplatesQuery({ route: path, published: true }, { skip: !hasOpened || !needsPdf });
	const pdfOffered = (item: any) => {
		if (!pdfData) return true;
		const list: any[] = pdfData.templates || [];
		return item?.template ? list.some(t => t._id === item.template) : list.length > 0;
	};

	const renderMenuTrigger = (item: any, i: number) => {
		// No `key` in here — React does not read a key out of a spread
		// props object, so every `{...commonProps}` below sets it
		// directly on the element instead.
		if (item?.renderCondition && !item?.renderCondition(doc)) return null;
		// Route builder → Row menu → "Show only when": only on rows that match.
		if (Array.isArray(item?.showIf) && item.showIf.length && !meets(doc, item.showIf, item.showMatch === 'any' ? 'any' : 'all')) return null;
		// "Mark as void" isn't offered on a row that's already void.
		if (item?.type === 'set-field' && item.key && sameValue(doc?.[item.key], item.value)) return null;

		if (item?.getValue) {
			data = item?.getValue(doc);
		}

		// A form in pages edits on its own page (docs/multi-page-forms D10).
		if (item.type === 'edit-server-modal' && stepsOf(schemaData))
			return (
				<MenuItem
					key={i}
					href={editPath(path, id)}>
					{item?.title}
				</MenuItem>
			);

		if (DIALOG_TYPES.has(item.type)) {
			return (
				<MenuItem
					key={i}
					onClick={() => setActiveIndex(i)}>
					{item?.title}
				</MenuItem>
			);
		}

		switch (item.type) {
			case 'download-pdf':
				if (!pdfOffered(item)) return null;
				return (
					<MenuItem
						key={i}
						onClick={() => downloadPdf(path, [id], item?.template)}>
						{item?.title}
					</MenuItem>
				);
			case 'download-docx':
				// Not offered on a row whose field is empty (when the row carries it).
				if (!item?.field || (item.field in (doc || {}) && !String(doc[item.field] ?? '').replace(/<[^>]*>/g, '').trim() && !/<img\b/i.test(String(doc[item.field] ?? ''))))
					return null;
				return (
					<MenuItem
						key={i}
						onClick={() => (item.format ? downloadRich(path, id, item.field, item.format as RichFormat) : setActiveIndex(i))}>
						{item?.title}
					</MenuItem>
				);
			case 'open-editor':
				if (!item?.field) return null;
				return (
					<MenuItem
						key={i}
						href={writePath(path, id, item.field)}>
						{item?.title}
					</MenuItem>
				);
			case 'custom-redirect':
				return (
					<MenuItem
						closeOnSelect={false}
						href={item?.href(doc) || '#'}
						key={i}>
						{item?.title}
					</MenuItem>
				);
			case 'redirect':
				return (
					<MenuItem
						href={item?.href || '#'}
						key={i}>
						{item?.title}
					</MenuItem>
				);

			case 'link':
				return (
					<MenuItem
						href={`${item?.href}/${id}` || '#'}
						key={i}>
						{item?.title}
					</MenuItem>
				);
			case 'edit':
				return (
					<MenuItem
						key={i}
						href={`${pagePath(path)}/edit/${id}`}>
						{item?.title}
					</MenuItem>
				);
			case 'view':
				return (
					<MenuItem
						key={i}
						href={withQuery(`${pagePath(path)}/${id}`, stack)}>
						{item?.title}
					</MenuItem>
				);
			case 'view-item':
				return (
					<MenuItem
						key={i}
						href={withQuery(projectHref(`/view/${path}/${id}`), stack)}>
						{item?.title}
					</MenuItem>
				);

			// Arbitrary caller-supplied components: unlike the built-in dialog
			// types above, these bundle their own trigger and dialog and there's
			// no guarantee they support being driven by an external `open` prop,
			// so they keep the old self-contained (closeOnSelect={false}) form.
			case 'custom':
				return (
					<item.modal
						key={i}
						id={item?.id ? item?.id(doc) : id}
						path={item?.path || path}
						title={item?.title}
						data={doc}
						doc={doc}
					/>
				);
			case 'custom-modal':
				return (
					<item.modal
						key={i}
						id={item?.id ? item?.id(doc) : id}
						path={item?.path || path}
						data={doc}
						title={item?.title}
					/>
				);
			default:
				return (
					<MenuItem
						closeOnSelect={false}
						key={i}>
						{item?.title}
					</MenuItem>
				);
		}
	};

	const renderActiveDialog = () => {
		if (activeIndex === null) return null;
		const item = data?.[activeIndex];
		if (!item) return null;

		const commonProps = {
			id: item?.id ? item?.id(doc) : id,
			path: item?.path || path,
			open: true,
			onClose: closeActive,
		};

		switch (item.type) {
			case 'download-docx':
				return (
					<DownloadFormatDialog
						route={path}
						id={id}
						field={item.field}
						label={String(item.field || '').replace(/[-_]+/g, ' ').replace(/^./, (c: string) => c.toUpperCase())}
						onClose={closeActive}
					/>
				);
			case 'add-related':
				return (
					<AddRelatedDialog
						item={item}
						doc={doc}
						path={path}
						onClose={closeActive}
					/>
				);
			case 'post':
				return (
					<CreateModal
						path={item?.path || path}
						data={item?.dataModel}
						doc={doc}
						invalidate={item?.invalidate}
						id={item?.id ? item?.id(doc) : id}
						title={item?.title}
						open
						onClose={closeActive}
					/>
				);
			case 'edit-modal':
				return (
					<CreateModal
						{...commonProps}
						icon='edit-outline'
						data={item?.dataModel}
						title='Edit'
						type='update'
						layout={item?.layout}
						item={item}
					/>
				);
			case 'edit-server-modal':
				return (
					<CreateModal
						{...commonProps}
						icon='edit-outline'
						data={schemaData?.form}
						title='Update'
						type='update'
						trigger={item?.title}
						layout={item?.layout}
						item={item}
					/>
				);
			case 'delete':
				return (
					<DeleteItemModal
						{...commonProps}
						title={item?.title}
						item={item}
						doc={doc}
					/>
				);
			case 'update-key':
				switch (item?.keyType) {
					case 'data-menu':
						return (
							<UpdateDataMenuModal
								item={item}
								id={item?.id ? item?.id(doc) : id}
								doc={doc}
								open
								onClose={closeActive}
							/>
						);
					case 'string':
						return (
							<UpdateStringModal
								item={item}
								id={item?.id ? item?.id(doc) : id}
								doc={doc}
								path={item?.path || path}
								type='text'
								open
								onClose={closeActive}
							/>
						);
					case 'number':
						return (
							<UpdateStringModal
								item={item}
								id={item?.id ? item?.id(doc) : id}
								doc={doc}
								path={item?.path || path}
								type='number'
								open
								onClose={closeActive}
							/>
						);
					default:
						return null;
				}
			case 'set-field':
				return (
					<DecisionModal
						item={{
							...item,
							body: { [item.key]: item.value },
							prompt: {
								title: `${item.title || 'Change'}?`,
								body: `${item.fieldLabel || item.key} becomes ${item.valueLabel ?? String(item.value)}.`,
								btnText: item.title || 'Change',
								successMsg: `${item.fieldLabel || item.key} is now ${item.valueLabel ?? String(item.value)}`,
								// What the builder's Confirmation set, over these.
								...Object.fromEntries(Object.entries(item.prompt || {}).filter(([, v]) => v)),
							},
							invalidate: [path, ...(item.invalidate || [])],
						}}
						path={item?.path || path}
						doc={doc}
						itemId={id}
						open
						onClose={closeActive}
					/>
				);
			case 'update-api':
				return (
					<DecisionModal
						item={item}
						path={item?.path || path}
						doc={doc}
						itemId={id}
						open
						onClose={closeActive}
					/>
				);
			case 'duplicate':
				return (
					<DuplicateModal
						{...commonProps}
						title={item?.title}
					/>
				);
			case 'view-modal':
				return (
					<ViewItemModal
						{...commonProps}
						title={item?.title}
						dataModel={item?.dataModel}
						item={item}
					/>
				);
			case 'view-server-modal':
				return (
					<ViewServerModal
						{...commonProps}
						title={item?.title}
					/>
				);
			default:
				return null;
		}
	};

	/** Every option with its icon; destructive ones last, after one divider. */
	const renderOptions = () => {
		const entries = (data || []).map((item: any, i: number) => ({ item, i }));
		const render = ({ item, i }: any) => {
			const el = renderMenuTrigger(item, i);
			return el ? (
				<MenuItemStyle
					key={i}
					compact
					icon={iconFor(item)}
					danger={isDanger(item)}>
					{el}
				</MenuItemStyle>
			) : null;
		};
		const safe = entries.filter((e: any) => !isDanger(e.item)).map(render).filter(Boolean);
		const danger = entries.filter((e: any) => isDanger(e.item)).map(render).filter(Boolean);
		return (
			<>
				{safe}
				{safe.length > 0 && danger.length > 0 && <Menu.Separator my={1} />}
				{danger}
			</>
		);
	};

	return (
		<>
			<Menu.Root
				// Opens from the button, lined up with its right edge; flips up near the bottom of the screen.
				positioning={{ placement: 'bottom-end', gutter: 4 }}
				onOpenChange={(e: any) => e.open && setHasOpened(true)}>
				<Menu.Trigger asChild>{children}</Menu.Trigger>
				{/* {children ? (
					<Menu.Trigger asChild>{children}</Menu.Trigger>
				) : (
					<CustomTd>
						<Menu.Trigger asChild>
							<Center h='full'>
								<MenuButton />
							</Center>
						</Menu.Trigger>
					</CustomTd>
				)} */}

				{hasOpened && (
					<MenuContainer
						p={1}
						gap={0}
						minW='220px'
						boxShadow='lg'>
						{renderOptions()}
					</MenuContainer>
				)}
			</Menu.Root>
			{renderActiveDialog()}
		</>
	);
};

export default TableMenu;
