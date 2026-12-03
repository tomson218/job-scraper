import { memo, type ReactNode } from 'react';
import {
	AlarmClock,
	Ban,
	Bot,
	Car,
	Check,
	ExternalLink,
	EyeOff,
	FileCheck2,
	FileText,
	Handshake,
	Link2,
	MailCheck,
	NotebookPen,
	Search,
	Star,
	ThumbsUp,
	TriangleAlert,
	X,
} from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ago, dateTime, splitList } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { LEVEL_BADGE, STATUS_PL, isContractTag, salaryLabel } from '@/features/offers/lib/format';
import type { CvMatch } from '@/features/offers/types/fit';
import type { CvNames, LabelNames, OfferPickHandler, SourceNames } from '@/features/offers/types/ui';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferAction } from '@/features/offers/types/actions';
import { ApplyWithCv } from '@/features/offers/components/ApplyWithCv';
import { FitBadge } from '@/features/offers/components/FitBadge';
import { RequirementsBadge } from '@/features/offers/components/RequirementsBadge';

interface Props {
	offer: Offer;
	isNew: boolean;
	selected: boolean;
	/** highlighted with the keyboard shortcuts (j / k) */
	active: boolean;
	showProfileName: boolean;
	sourceNames: SourceNames;
	voiNames: LabelNames;
	contractNames: LabelNames;
	cvNames: CvNames;
	/** where the driving distance is measured from, e.g. "Jędrzejów" */
	homeName: string;
	onPick: OfferPickHandler;
	onAction: (offer: Offer, act: OfferAction) => void;
	onApply: (offer: Offer, cv: CvMatch) => void;
}

const chip = 'h-5 rounded-md px-1.5 text-[11.5px] font-normal';

const isApplied = (o: Offer) => o.status === 'applied';
const hasTravel = (o: Offer) => o.travel_km != null;

/** 80.2 km, 62 min -> "80 km · 1 h 2 min" */
function formatTravel(o: Offer): string {
	const minutes = Math.round(o.travel_min ?? 0);
	const hours = Math.floor(minutes / 60);
	const time = hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
	return `${Math.round(o.travel_km ?? 0)} km · ${time}`;
}
const isFollowupDue = (o: Offer) => o.followup_due != null;
const hasRequirementIssues = (o: Offer) => (o.req_issues ?? []).length > 0;
const hasSavedText = (o: Offer) => !!o.has_text;
const isHybrid = (o: Offer) => o.work_mode === 'hybrid';
const isAbroad = (o: Offer) => !!o.abroad;
const isYearsKnown = (o: Offer) => o.req_years != null;
const isStarred = (o: Offer) => !!o.starred;
const hasCompany = (o: Offer) => !!o.company;

/** Search engine: the offer on the employer's careers site (when the job board gave no link). */
const employerSearchUrl = (o: Offer) =>
	'https://www.google.com/search?q=' + encodeURIComponent(`"${o.company ?? ''}" ${o.title} kariera praca`);

const yearsText = (o: Offer) => `wymaga ${o.req_years} ${o.req_years === 1 ? 'roku' : 'lat'} doświadczenia`;

/** A single offer: <article> inside a list item (<li> in OfferList). */
export const OfferItem = memo(function OfferItem(p: Props) {
	const { offer: o, isNew, selected, sourceNames: names } = p;
	const dead = o.alive === 'dead';
	const sal = salaryLabel(o);
	const voi = o.voivodeships.map(v => p.voiNames[v] ?? v);
	const kws = splitList(o.keywords);
	const kwLower = kws.map(k => k.toLowerCase());
	const tags = splitList(o.tags)
		.filter(t => !isContractTag(t) && !kwLower.includes(t.toLowerCase()))
		.slice(0, 6);
	const act = (a: OfferAction) => () => p.onAction(o, a);
	const shownDate = o.published_at || o.first_seen;
	const whenTitle =
		`Znaleziono: ${dateTime(o.first_seen)}` +
		(o.alive_checked
			? `\nSprawdzono aktualność: ${dateTime(o.alive_checked)}` +
				(o.alive === 'unknown' ? ` (${o.alive_note || 'nie udało się'})` : '')
			: '');
	const titleId = `offer-${o.uid}-title`;
	const showFollowup = isApplied(o);
	const showTravel = hasTravel(o);
	const travelText = formatTravel(o);
	const travelTitle = `Dojazd samochodem z ${p.homeName} do: ${o.travel_place ?? ''}`;
	const followupDue = isFollowupDue(o);
	const followupText = `${o.followup_due} dni bez odpowiedzi`;
	const showReqIssues = hasRequirementIssues(o);
	const reqIssues = o.req_issues ?? [];
	const showText = hasSavedText(o);
	const showYears = isYearsKnown(o);
	// "? doświadczenie" only on starred offers – there it matters whether the offer really is for a junior
	const showYearsUnknown = isStarred(o) && !isYearsKnown(o);
	const flags = o.content_flags ?? [];
	const hasFlags = flags.length > 0;
	const flagsText = `w treści: ${flags.join(', ')}`;
	const ruleTitle = `Zmienione automatycznie przez regułę „${o.rule_name ?? ''}”`;
	const hasEmployerUrl = !!o.company_url;
	const canSearchEmployer = hasCompany(o) && !hasEmployerUrl;

	return (
		<li data-uid={o.uid}>
			<article
				aria-labelledby={titleId}
				className={cn(
					'relative grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5 rounded-xl border bg-card py-3.5 pr-4 pl-3 shadow-xs md:grid-cols-[auto_1fr_auto]',
					isNew &&
						'before:absolute before:top-3 before:bottom-3 before:-left-px before:w-[3px] before:rounded-r before:bg-primary',
					selected && 'border-primary bg-accent/40',
					p.active && 'ring-2 ring-primary/60',
					(['rejected', 'hidden'].includes(o.status) || dead) && 'opacity-60',
				)}>
				<Checkbox
					className='mt-1'
					checked={selected}
					aria-label='Zaznacz ofertę'
					onClick={e => {
						e.preventDefault();
						p.onPick(o.uid, !selected, e.shiftKey);
					}}
				/>

				<header className='min-w-0'>
					<h3 id={titleId} className='text-[15.5px] font-semibold tracking-tight'>
						<a
							className='hover:underline hover:underline-offset-3 visited:text-muted-foreground'
							href={o.url}
							target='_blank'
							rel='noopener noreferrer'>
							{o.title}
						</a>
					</h3>
					<p className='flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground'>
						{o.company && <span className='text-foreground'>{o.company}</span>}
						{o.company && o.location && <span aria-hidden='true'>·</span>}
						{o.location && (
							<span className='max-w-[520px] truncate' title={o.location}>
								{o.location}
							</span>
						)}
						{voi.length > 0 && (
							<span className='text-[12.5px]' title='Województwo'>
								({voi.join(', ')})
							</span>
						)}
					</p>
					<ul className='mt-1.5 flex flex-wrap items-center gap-1' aria-label='Cechy oferty'>
						{dead && (
							<Tag>
								<Badge
									variant='outline'
									className={cn(chip, 'border-destructive font-semibold text-destructive')}
									title={o.alive_note ?? ''}>
									<TriangleAlert /> prawdopodobnie nieaktualna
								</Badge>
							</Tag>
						)}
						{isNew && (
							<Tag>
								<Badge className={cn(chip, 'font-bold tracking-wide')}>NOWA</Badge>
							</Tag>
						)}
						{o.status !== 'new' && (
							<Tag>
								<Badge variant='secondary' className={cn(chip, 'font-semibold')}>
									{STATUS_PL[o.status]}
								</Badge>
							</Tag>
						)}
						{o.applied_cv && (
							<Tag>
								<Badge
									variant='outline'
									className={cn(chip, 'border-primary text-primary')}
									title='CV wysłane z tą aplikacją'>
									<FileCheck2 /> wysłane CV: {p.cvNames[o.applied_cv] ?? o.applied_cv}
								</Badge>
							</Tag>
						)}
						<Tag>
							<Badge variant='secondary' className={cn(chip, 'font-semibold')}>
								{names[o.source] ?? o.source}
							</Badge>
						</Tag>
						{o.also_on?.map(d => (
							<Tag key={d.url}>
								<Badge variant='secondary' className={chip} asChild>
									<a
										href={d.url}
										target='_blank'
										rel='noopener noreferrer'
										title='Ta sama oferta na innym portalu'>
										+ {names[d.source] ?? d.source}
									</a>
								</Badge>
							</Tag>
						))}
						{!!o.variants && (
							<Tag>
								<Badge
									variant='secondary'
									className={chip}
									title='Tyle kopii tego ogłoszenia (np. osobne wpisy dla każdego miasta) zwinięto w tę jedną ofertę'>
									+{o.variants} wariantów
								</Badge>
							</Tag>
						)}
						{o.contracts.map(c => (
							<Tag key={c}>
								<Badge
									variant='outline'
									className={cn(chip, c === 'uop' && 'border-primary font-semibold text-primary')}>
									{p.contractNames[c] ?? c}
								</Badge>
							</Tag>
						))}
						{o.level && (
							<Tag>
								<Badge
									variant='secondary'
									className={cn(
										chip,
										o.level === 'junior' && 'bg-accent font-semibold text-primary',
										o.level === 'senior' && 'text-warn',
									)}>
									{LEVEL_BADGE[o.level]}
								</Badge>
							</Tag>
						)}
						{!!o.remote && (
							<Tag>
								<Badge variant='secondary' className={chip}>
									Zdalnie
								</Badge>
							</Tag>
						)}
						{isHybrid(o) && (
							<Tag>
								<Badge variant='secondary' className={chip}>
									Hybrydowo
								</Badge>
							</Tag>
						)}
						{isAbroad(o) && (
							<Tag>
								<Badge variant='outline' className={chip} title='Lokalizacja tylko za granicą'>
									zagranica
								</Badge>
							</Tag>
						)}
						{showTravel && (
							<Tag>
								<Badge variant='outline' className={chip} title={travelTitle}>
									<Car /> {travelText}
								</Badge>
							</Tag>
						)}
						{showYears && (
							<Tag>
								<Badge variant='outline' className={chip}>
									{yearsText(o)}
								</Badge>
							</Tag>
						)}
						{showYearsUnknown && (
							<Tag>
								<Badge
									variant='outline'
									className={cn(chip, 'border-warn text-warn')}
									title='Oferta nie podaje wymaganych lat doświadczenia (albo strony jeszcze nie sprawdzono)'>
									? doświadczenie
								</Badge>
							</Tag>
						)}
						{followupDue && (
							<Tag>
								<Badge
									className={cn(chip, 'bg-warn font-semibold text-white')}
									title='Czas na follow-up'>
									<AlarmClock /> {followupText}
								</Badge>
							</Tag>
						)}
						{showReqIssues && (
							<Tag>
								<RequirementsBadge issues={reqIssues} />
							</Tag>
						)}
						{hasFlags && (
							<Tag>
								<Badge variant='outline' className={cn(chip, 'border-destructive text-destructive')}>
									<Ban /> {flagsText}
								</Badge>
							</Tag>
						)}
						{o.rule_name && (
							<Tag>
								<Badge variant='outline' className={chip} title={ruleTitle}>
									<Bot /> {o.rule_name}
								</Badge>
							</Tag>
						)}
						{kws.map(k => (
							<Tag key={'k' + k}>
								<Badge variant='outline' className={chip}>
									{k}
								</Badge>
							</Tag>
						))}
						{tags.map(t => (
							<Tag key={'t' + t}>
								<Badge variant='secondary' className={cn(chip, 'text-muted-foreground')}>
									{t}
								</Badge>
							</Tag>
						))}
					</ul>
				</header>

				<aside
					className='col-start-2 flex flex-col items-start gap-1.5 md:col-start-auto md:min-w-48 md:items-end'
					aria-label='Szczegóły i akcje'>
					{o.fit && <FitBadge fit={o.fit} showProfileName={p.showProfileName} />}
					{sal.main ? (
						<data
							value={o.salary_month_min ?? ''}
							className='font-semibold whitespace-nowrap tabular-nums'
							title={sal.orig}>
							{sal.main}
						</data>
					) : (
						<span className='text-sm text-muted-foreground'>brak widełek</span>
					)}
					<span className='text-xs text-muted-foreground' title={whenTitle}>
						{o.published_at ? 'opublikowano ' : 'znaleziono '}
						<time dateTime={shownDate}>{ago(shownDate)}</time>
						{o.alive === 'ok' && ' · ✓ aktualna'}
					</span>
					<ApplyWithCv offer={o} onApply={p.onApply} />
					{hasEmployerUrl && (
						<span className='flex gap-1'>
							<Button variant='outline' size='sm' asChild>
								<a
									href={o.company_url ?? ''}
									target='_blank'
									rel='noopener noreferrer'
									title='Oferta / formularz na stronie pracodawcy'>
									<ExternalLink /> Aplikuj u pracodawcy
								</a>
							</Button>
							<ActionBtn on={false} label='Zmień link do strony pracodawcy' onClick={act('company_link')}>
								<Link2 />
							</ActionBtn>
						</span>
					)}
					{canSearchEmployer && (
						<span className='flex items-center gap-2 text-xs'>
							<a
								className='inline-flex items-center gap-1 text-muted-foreground hover:underline'
								href={employerSearchUrl(o)}
								target='_blank'
								rel='noopener noreferrer'
								title='Szukaj tej oferty na stronie kariery pracodawcy'>
								<Search className='size-3' /> szukaj u pracodawcy
							</a>
							<Button
								variant='link'
								size='sm'
								className='h-auto p-0 text-xs'
								onClick={act('company_link')}>
								dodaj link
							</Button>
						</span>
					)}
					<menu className='flex gap-1' aria-label='Akcje oferty'>
						<li>
							<ActionBtn
								on={!!o.starred}
								label='Ulubiona'
								onClick={act('star')}
								className={o.starred ? 'border-star text-star bg-transparent!' : ''}>
								<Star className={o.starred ? 'fill-current' : ''} />
							</ActionBtn>
						</li>
						<li>
							<ActionBtn on={o.status === 'interesting'} label='Ciekawa' onClick={act('interesting')}>
								<ThumbsUp />
							</ActionBtn>
						</li>
						<li>
							<ActionBtn on={o.status === 'applied'} label='Aplikowałem' onClick={act('applied')} wide>
								<Check /> Aplikowałem
							</ActionBtn>
						</li>
						<li>
							<ActionBtn
								on={o.status === 'rejected'}
								label='Odrzuć (nie dla mnie)'
								onClick={act('rejected')}>
								<X />
							</ActionBtn>
						</li>
						<li>
							<ActionBtn on={o.status === 'hidden'} label='Ukryj' onClick={act('hidden')}>
								<EyeOff />
							</ActionBtn>
						</li>
						<li>
							<ActionBtn on={false} label='Notatka' onClick={act('note')}>
								<NotebookPen />
							</ActionBtn>
						</li>
						{showText && (
							<li>
								<ActionBtn on={false} label='Treść oferty (zapisana)' onClick={act('text')}>
									<FileText />
								</ActionBtn>
							</li>
						)}
					</menu>
				</aside>

				{showFollowup && (
					<menu className='col-start-2 -col-end-1 flex flex-wrap items-center gap-1.5' aria-label='Follow-up'>
						<li className='text-xs font-semibold text-muted-foreground'>Odpowiedź od firmy?</li>
						<li>
							<Button variant='outline' size='sm' onClick={act('followup:reminded')}>
								<MailCheck /> Wysłałem przypomnienie
							</Button>
						</li>
						<li>
							<Button variant='outline' size='sm' onClick={act('followup:interview')}>
								<Handshake /> Rozmowa
							</Button>
						</li>
						<li>
							<Button variant='outline' size='sm' onClick={act('followup:declined')}>
								<X /> Odrzucili
							</Button>
						</li>
					</menu>
				)}
				{o.note && (
					<p
						className='col-start-2 -col-end-1 rounded-md bg-muted px-2.5 py-1.5 text-sm whitespace-pre-wrap'
						aria-label='Notatka'>
						{o.note}
					</p>
				)}
			</article>
		</li>
	);
});

const Tag = ({ children }: { children: ReactNode }) => <li className='contents'>{children}</li>;

function ActionBtn({
	on,
	label,
	onClick,
	wide,
	className,
	children,
}: {
	on: boolean;
	label: string;
	onClick: () => void;
	wide?: boolean;
	className?: string;
	children: ReactNode;
}) {
	return (
		<Button
			variant='outline'
			size={wide ? 'sm' : 'icon-sm'}
			title={label}
			aria-label={label}
			aria-pressed={on}
			onClick={onClick}
			className={cn(on && 'border-primary bg-accent', className)}>
			{children}
		</Button>
	);
}
