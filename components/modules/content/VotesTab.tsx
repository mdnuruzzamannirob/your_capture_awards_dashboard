'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  useGetContestPhotoVoteSummaryQuery,
  useGetContestVoterSummaryQuery,
  useGetContestVotesQuery,
} from '@/store/features/contest/contestApi';
import type {
  Contest,
  VoteAuditMeta,
  VoteAuditPhoto,
  VoteAuditUser,
  VoteAuditVote,
} from '@/store/features/contest/types';
import { format } from 'date-fns';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Images,
  Search,
  UserX,
  Users,
  Vote,
} from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState, type ReactNode } from 'react';

type VoteView = 'voters' | 'photos';

const PAGE_SIZE = 20;
const DETAIL_PAGE_SIZE = 24;

const formatDateTime = (value?: string | null) =>
  value ? format(new Date(value), 'd MMM yyyy, HH:mm') : '—';

const plural = (count: number, word: string) =>
  `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

const displayName = (user: VoteAuditUser | null) =>
  user ? user.fullName || user.username || user.email || 'Unknown user' : 'Deleted account';

// ── Small pieces ─────────────────────────────────────────────────────────────

const Avatar = ({ user, size = 40 }: { user: VoteAuditUser | null; size?: number }) => (
  <div
    className="bg-surface-tertiary relative shrink-0 overflow-hidden rounded-full"
    style={{ width: size, height: size }}
  >
    {user?.avatar ? (
      <Image
        src={user.avatar}
        alt={displayName(user)}
        fill
        unoptimized
        sizes={`${size}px`}
        className="object-cover"
      />
    ) : (
      <span className="text-muted-foreground flex size-full items-center justify-center text-xs font-semibold">
        {user ? displayName(user).slice(0, 1).toUpperCase() : <UserX className="size-4" />}
      </span>
    )}
  </div>
);

const Thumb = ({
  photo,
  alt,
  className,
}: {
  photo: VoteAuditPhoto | null;
  alt: string;
  className?: string;
}) => (
  <div
    className={cn(
      'border-border-subtle bg-surface-tertiary relative shrink-0 overflow-hidden rounded-lg border',
      className,
    )}
  >
    {photo?.url ? (
      <Image src={photo.url} alt={alt} fill unoptimized sizes="160px" className="object-cover" />
    ) : (
      <div className="flex size-full items-center justify-center">
        <ImageOff className="text-muted-foreground size-4" />
      </div>
    )}
  </div>
);

const Pager = ({
  meta,
  page,
  onPageChange,
  disabled,
}: {
  meta?: VoteAuditMeta;
  page: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) => {
  if (!meta || meta.totalPages <= 1) return null;
  return (
    <div className="text-muted-foreground flex items-center justify-end gap-2 text-xs">
      <span>
        Page {meta.page} of {meta.totalPages}
      </span>
      <Button
        variant="outline"
        size="icon-sm"
        disabled={disabled || !meta.hasPreviousPage}
        onClick={() => onPageChange(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeft className="size-3.5" />
      </Button>
      <Button
        variant="outline"
        size="icon-sm"
        disabled={disabled || !meta.hasNextPage}
        onClick={() => onPageChange(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight className="size-3.5" />
      </Button>
    </div>
  );
};

const VoteFlags = ({ vote }: { vote: VoteAuditVote }) => (
  <>
    {vote.type === 'Promoted' && <Badge variant="default">Promoted</Badge>}
    {vote.power !== 1 && <Badge variant="outline">Power ×{vote.power}</Badge>}
    {!vote.countsForCurrentPhoto && (
      <Badge
        variant="destructive"
        title={
          vote.entry.isRemoved
            ? 'The entry was removed from the contest.'
            : 'Cast on an image that was later traded out, so it no longer counts for this entry.'
        }
      >
        Not counted
      </Badge>
    )}
  </>
);

const RowSkeleton = () => (
  <div className="border-border-subtle bg-surface-secondary flex items-center gap-3 rounded-xl border p-4">
    <div className="bg-surface-tertiary size-10 animate-pulse rounded-full" />
    <div className="flex-1 space-y-2">
      <div className="bg-surface-tertiary h-3.5 w-40 animate-pulse rounded" />
      <div className="bg-surface-tertiary h-3 w-56 animate-pulse rounded" />
    </div>
  </div>
);

// ── Expanded detail: the individual votes behind a row ──────────────────────

/** The photos one voter voted for. */
const VoterVotes = ({ contestId, voterId }: { contestId: string; voterId: string }) => {
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, isError } = useGetContestVotesQuery({
    contestId,
    voterId,
    page,
    limit: DETAIL_PAGE_SIZE,
  });
  const votes = data?.data?.votes ?? [];

  if (isLoading) return <p className="text-muted-foreground text-xs">Loading votes…</p>;
  if (isError) return <p className="text-destructive text-xs">Could not load this voter&apos;s votes.</p>;
  if (!votes.length) return <p className="text-muted-foreground text-xs">No votes found.</p>;

  return (
    <div className={cn('space-y-3', isFetching && 'opacity-60')}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {votes.map((vote) => (
          <div
            key={vote.id}
            className="border-border-subtle bg-background flex gap-3 rounded-lg border p-2.5"
          >
            <Thumb
              photo={vote.votedPhoto}
              alt={vote.entry.title || 'Voted photo'}
              className="size-16"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-xs font-medium">
                {vote.entry.title || 'Untitled photo'}
              </p>
              <p className="text-muted-foreground truncate text-[11px]">
                by {displayName(vote.entry.owner)}
              </p>
              <p className="text-muted-foreground text-[11px]">{formatDateTime(vote.createdAt)}</p>
              <div className="flex flex-wrap gap-1">
                <VoteFlags vote={vote} />
              </div>
            </div>
          </div>
        ))}
      </div>
      <Pager meta={data?.data?.meta} page={page} onPageChange={setPage} disabled={isFetching} />
    </div>
  );
};

/** The people who voted for one entry. */
const PhotoVoters = ({ contestId, contestPhotoId }: { contestId: string; contestPhotoId: string }) => {
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, isError } = useGetContestVotesQuery({
    contestId,
    contestPhotoId,
    page,
    limit: DETAIL_PAGE_SIZE,
  });
  const votes = data?.data?.votes ?? [];

  if (isLoading) return <p className="text-muted-foreground text-xs">Loading voters…</p>;
  if (isError) return <p className="text-destructive text-xs">Could not load this photo&apos;s voters.</p>;
  if (!votes.length) return <p className="text-muted-foreground text-xs">Nobody has voted for this photo yet.</p>;

  return (
    <div className={cn('space-y-3', isFetching && 'opacity-60')}>
      <ul className="divide-border-subtle divide-y">
        {votes.map((vote) => {
          // After a trade a vote can belong to an earlier image in this entry.
          const isEarlierImage =
            vote.votedPhoto?.id && vote.votedPhoto.id !== vote.entry.currentPhoto?.id;
          return (
            <li key={vote.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <Avatar user={vote.voter} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{displayName(vote.voter)}</p>
                {vote.voter?.username && (
                  <p className="text-muted-foreground truncate text-[11px]">
                    @{vote.voter.username}
                    {vote.voter.email ? ` · ${vote.voter.email}` : ''}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {isEarlierImage && (
                  <Thumb
                    photo={vote.votedPhoto}
                    alt="Image this vote was cast on"
                    className="size-8"
                  />
                )}
                <VoteFlags vote={vote} />
                <span className="text-muted-foreground text-[11px] tabular-nums">
                  {formatDateTime(vote.createdAt)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <Pager meta={data?.data?.meta} page={page} onPageChange={setPage} disabled={isFetching} />
    </div>
  );
};

// ── Expandable row shell ────────────────────────────────────────────────────

const ExpandableRow = ({
  expanded,
  onToggle,
  header,
  children,
}: {
  expanded: boolean;
  onToggle: () => void;
  header: ReactNode;
  children: ReactNode;
}) => (
  <article
    className={cn(
      'border-border-subtle bg-surface-secondary rounded-xl border transition-colors',
      expanded ? 'border-border-default' : 'hover:border-border-default',
    )}
  >
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className="flex w-full items-center gap-3 p-4 text-left"
    >
      {header}
      <ChevronDown
        className={cn(
          'text-muted-foreground size-4 shrink-0 transition-transform',
          expanded && 'rotate-180',
        )}
      />
    </button>
    {expanded && <div className="border-border-subtle border-t p-4">{children}</div>}
  </article>
);

// ── Lists ───────────────────────────────────────────────────────────────────

const EmptyState = ({ searching, view }: { searching: boolean; view: VoteView }) => (
  <div className="border-border-subtle bg-surface-secondary flex flex-col items-center justify-center gap-2 rounded-xl border py-16 text-center">
    <Vote className="text-muted-foreground size-9" />
    <p className="text-sm font-medium">
      {searching
        ? `No ${view === 'voters' ? 'voters' : 'photos'} match your search`
        : view === 'voters'
          ? 'No votes yet'
          : 'No photos submitted yet'}
    </p>
    <p className="text-muted-foreground text-xs">
      {searching
        ? 'Try a different name, username or email.'
        : 'Votes will appear here once voting starts.'}
    </p>
  </div>
);

const VoterList = ({ contestId, search }: { contestId: string; search: string }) => {
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { data, isLoading, isFetching, isError } = useGetContestVoterSummaryQuery({
    contestId,
    search: search || undefined,
    page,
    limit: PAGE_SIZE,
  });

  const voters = data?.data?.voters ?? [];

  if (isLoading) return <ListSkeleton />;
  if (isError) return <p className="text-destructive text-sm">Could not load voters.</p>;
  if (!voters.length) return <EmptyState searching={!!search} view="voters" />;

  return (
    <div className={cn('space-y-3', isFetching && 'opacity-70')}>
      {voters.map((row) => (
        <ExpandableRow
          key={row.voterId}
          expanded={expandedId === row.voterId}
          onToggle={() => setExpandedId((id) => (id === row.voterId ? null : row.voterId))}
          header={
            <>
              <Avatar user={row.voter} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{displayName(row.voter)}</p>
                <p className="text-muted-foreground truncate text-xs">
                  {row.voter
                    ? [row.voter.username && `@${row.voter.username}`, row.voter.email]
                        .filter(Boolean)
                        .join(' · ')
                    : 'Votes from accounts that were deleted'}
                </p>
              </div>
              <div className="hidden shrink-0 text-right sm:block">
                <p className="text-sm font-semibold tabular-nums">{plural(row.votesCast, 'vote')}</p>
                <p className="text-muted-foreground text-[11px]">
                  Last {formatDateTime(row.lastVotedAt)}
                </p>
              </div>
              <Badge variant="secondary" className="sm:hidden">
                {row.votesCast}
              </Badge>
            </>
          }
        >
          <VoterVotes contestId={contestId} voterId={row.voterId} />
        </ExpandableRow>
      ))}
      <Pager
        meta={data?.data?.meta}
        page={page}
        onPageChange={(next) => {
          setPage(next);
          setExpandedId(null);
        }}
        disabled={isFetching}
      />
    </div>
  );
};

const PhotoList = ({ contestId, search }: { contestId: string; search: string }) => {
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { data, isLoading, isFetching, isError } = useGetContestPhotoVoteSummaryQuery({
    contestId,
    search: search || undefined,
    page,
    limit: PAGE_SIZE,
  });

  const photos = data?.data?.photos ?? [];

  if (isLoading) return <ListSkeleton />;
  if (isError) return <p className="text-destructive text-sm">Could not load photos.</p>;
  if (!photos.length) return <EmptyState searching={!!search} view="photos" />;

  return (
    <div className={cn('space-y-3', isFetching && 'opacity-70')}>
      {photos.map((row) => (
        <ExpandableRow
          key={row.contestPhotoId}
          expanded={expandedId === row.contestPhotoId}
          onToggle={() =>
            setExpandedId((id) => (id === row.contestPhotoId ? null : row.contestPhotoId))
          }
          header={
            <>
              <Thumb photo={row.photo} alt={row.title || 'Contest photo'} className="size-14" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{row.title || 'Untitled photo'}</p>
                <p className="text-muted-foreground truncate text-xs">
                  by {displayName(row.owner)}
                  {row.owner?.username ? ` (@${row.owner.username})` : ''}
                </p>
                {row.isRemoved && (
                  <Badge variant="destructive" className="mt-1">
                    Removed
                  </Badge>
                )}
              </div>
              <div className="hidden shrink-0 text-right sm:block">
                <p className="text-sm font-semibold tabular-nums">
                  {plural(row.votesReceived, 'vote')}
                </p>
                <p className="text-muted-foreground text-[11px]">
                  {row.lastVotedAt ? `Last ${formatDateTime(row.lastVotedAt)}` : 'No votes yet'}
                </p>
              </div>
              <Badge variant="secondary" className="sm:hidden">
                {row.votesReceived}
              </Badge>
            </>
          }
        >
          <PhotoVoters contestId={contestId} contestPhotoId={row.contestPhotoId} />
        </ExpandableRow>
      ))}
      <Pager
        meta={data?.data?.meta}
        page={page}
        onPageChange={(next) => {
          setPage(next);
          setExpandedId(null);
        }}
        disabled={isFetching}
      />
    </div>
  );
};

const ListSkeleton = () => (
  <div className="space-y-3">
    {Array.from({ length: 4 }).map((_, index) => (
      <RowSkeleton key={index} />
    ))}
  </div>
);

// ── Tab ─────────────────────────────────────────────────────────────────────

const VotesTab = ({ contest }: { contest: Contest }) => {
  const [view, setView] = useState<VoteView>('voters');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Unfiltered first pages, used only for the totals in the header. They share
  // the cache with the lists below when no search is active.
  const { data: voterTotals } = useGetContestVoterSummaryQuery({
    contestId: contest.id,
    page: 1,
    limit: PAGE_SIZE,
  });
  const { data: photoTotals } = useGetContestPhotoVoteSummaryQuery({
    contestId: contest.id,
    page: 1,
    limit: PAGE_SIZE,
  });
  const totals = voterTotals?.data?.totals;
  const entriesWithVotes = photoTotals?.data?.totals?.entriesWithVotes;

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="bg-primary-soft text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
            <Vote className="size-5" />
          </span>
          <div>
            <h3 className="text-base font-semibold">Votes</h3>
            <p className="text-muted-foreground text-xs">
              {totals
                ? [
                    plural(totals.totalVotes, 'vote'),
                    plural(totals.uniqueVoters, 'voter'),
                    typeof entriesWithVotes === 'number'
                      ? `${plural(entriesWithVotes, 'photo')} voted on`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : 'Loading votes…'}
            </p>
          </div>
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            placeholder={
              view === 'voters' ? 'Search voter name, username or email' : 'Search photo or owner'
            }
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="h-9 rounded-lg pl-9"
          />
        </div>
      </div>

      <Tabs value={view} onValueChange={(value) => setView(value as VoteView)}>
        <TabsList className="bg-background/5 grid grid-cols-2 rounded-md">
          <TabsTrigger value="voters">
            <Users className="size-3.5" /> By voter
          </TabsTrigger>
          <TabsTrigger value="photos">
            <Images className="size-3.5" /> By photo
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <p className="text-muted-foreground text-[11px]">
        {view === 'voters'
          ? 'Everyone who voted, with the number of votes each cast. Open a voter to see which photos they voted for.'
          : 'Every photo with the number of votes it received. Open a photo to see who voted for it.'}{' '}
        Counts include every vote cast, so they can differ from the leaderboard score (voting
        power, bonus votes and trades).
      </p>

      {view === 'voters' ? (
        // Keyed by search so a new search starts again at page 1.
        <VoterList key={search} contestId={contest.id} search={search} />
      ) : (
        <PhotoList key={search} contestId={contest.id} search={search} />
      )}
    </div>
  );
};

export default VotesTab;
