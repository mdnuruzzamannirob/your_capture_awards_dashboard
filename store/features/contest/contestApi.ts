import { baseQuery } from '@/store/baseQuery';
import { createApi } from '@reduxjs/toolkit/query/react';
import {
  ApiSuccessResponse,
  BannerCandidatesResponse,
  Contest,
  ContestCreationOptions,
  ContestParticipant,
  RankedPhotographersResponse,
  RankedPhotosResponse,
  PhotographyOfTheYearJudgingResult,
  PotyAdminOverview,
  ContestStats,
  GetContestsResponse,
  VoteAuditPhotoSummary,
  VoteAuditVoterSummary,
  VoteAuditVotesResponse,
} from './types';

export const contestApi = createApi({
  reducerPath: 'contestApi',
  baseQuery,
  tagTypes: [
    'Contests',
    'Contest',
    'ContestStats',
    'DashboardOverview',
    'ContestParticipants',
    'ContestCreationOptions',
    'ContestVotes',
  ],
  endpoints: (builder) => ({
    getContestCreationOptions: builder.query<ApiSuccessResponse<ContestCreationOptions>, void>({
      query: () => '/contests/create-options',
      keepUnusedDataFor: 60 * 60,
      // Includes the category suggestions, which grow whenever a contest is saved
      // with a new category.
      providesTags: [{ type: 'ContestCreationOptions', id: 'SINGLE' }],
    }),
    getPhotographyOfTheYearContests: builder.query<ApiSuccessResponse<Contest[]>, void>({
      query: () => '/photographer-of-the-year',
      providesTags: [{ type: 'Contests', id: 'POTY' }],
    }),
    // Admin hub: every POTY contest with stage, counts and allowed actions.
    getPotyAdminOverview: builder.query<ApiSuccessResponse<PotyAdminOverview>, void>({
      query: () => '/photographer-of-the-year/admin/overview',
      providesTags: [{ type: 'Contests', id: 'POTY' }],
    }),
    getPhotographyOfTheYearJudgingResult: builder.query<
      ApiSuccessResponse<PhotographyOfTheYearJudgingResult>,
      { id: string }
    >({
      query: ({ id }) => `/photographer-of-the-year/${id}/judging-result`,
      providesTags: (result, error, { id }) => [{ type: 'Contest', id }],
    }),
    getContestStats: builder.query<ApiSuccessResponse<ContestStats>, void>({
      query: () => '/dashboard/contest/stats',
      providesTags: [{ type: 'ContestStats', id: 'SINGLE' }],
    }),

    getBannerCandidates: builder.query<
      ApiSuccessResponse<BannerCandidatesResponse>,
      { page?: number; limit?: number; search?: string }
    >({
      query: ({ page = 1, limit = 24, search } = {}) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (search?.trim()) params.set('search', search.trim());
        return `/contests/banner-candidates?${params.toString()}`;
      },
    }),

    createContest: builder.mutation<ApiSuccessResponse<Contest>, FormData>({
      query: (body) => ({
        url: '/contests',
        method: 'POST',
        body,
      }),
      invalidatesTags: (result) =>
        result
          ? [
              { type: 'Contests', id: 'LIST' },
              { type: 'Contests', id: 'POTY' },
              { type: 'ContestStats', id: 'SINGLE' },
              { type: 'DashboardOverview', id: 'SINGLE' },
              { type: 'ContestCreationOptions', id: 'SINGLE' },
            ]
          : [],
    }),

    createPhotographyOfTheYearContest: builder.mutation<ApiSuccessResponse<Contest>, FormData>({
      query: (body) => ({ url: '/photographer-of-the-year', method: 'POST', body }),
      invalidatesTags: (result) => result
        ? [
            { type: 'Contests', id: 'LIST' },
            { type: 'Contests', id: 'POTY' },
            { type: 'ContestStats', id: 'SINGLE' },
            { type: 'DashboardOverview', id: 'SINGLE' },
          ]
        : [],
    }),

    updateContest: builder.mutation<ApiSuccessResponse<Contest>, { id: string; body: FormData }>({
      query: ({ id, body }) => ({
        url: `/contests/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) =>
        result
          ? [
              { type: 'Contest', id },
              { type: 'Contests', id: 'LIST' },
              { type: 'ContestStats', id: 'SINGLE' },
              { type: 'DashboardOverview', id: 'SINGLE' },
              { type: 'ContestCreationOptions', id: 'SINGLE' },
            ]
          : [],
    }),

    updatePhotographyOfTheYearContest: builder.mutation<ApiSuccessResponse<Contest>, { id: string; body: FormData }>({
      query: ({ id, body }) => ({
        url: `/photographer-of-the-year/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => result
        ? [
            { type: 'Contest', id },
            { type: 'Contests', id: 'LIST' },
            { type: 'Contests', id: 'POTY' },
            { type: 'ContestStats', id: 'SINGLE' },
            { type: 'DashboardOverview', id: 'SINGLE' },
          ]
        : [],
    }),
    submitPhotographyOfTheYearJudgingResult: builder.mutation<
      ApiSuccessResponse<PhotographyOfTheYearJudgingResult>,
      { id: string; body: { winnerPhotoIds: string[] } }
    >({
      query: ({ id, body }) => ({
        url: `/photographer-of-the-year/${id}/judging-result`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => result
        ? [{ type: 'Contest', id }, { type: 'Contests', id: 'POTY' }]
        : [],
    }),

    deleteContest: builder.mutation<ApiSuccessResponse<string>, { id: string }>({
      query: ({ id }) => ({
        url: `/contests/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, { id }) =>
        result
          ? [
              { type: 'Contest', id },
              { type: 'Contests', id: 'LIST' },
              { type: 'Contests', id: 'POTY' },
              { type: 'ContestStats', id: 'SINGLE' },
              { type: 'DashboardOverview', id: 'SINGLE' },
            ]
          : [],
    }),

    getContests: builder.query<
      ApiSuccessResponse<GetContestsResponse>,
      {
        page?: number;
        limit?: number;
        search?: string;
        tab?: 'active' | 'ended';
        includeArchived?: boolean;
      }
    >({
      query: ({ page = 1, limit = 20, search, tab, includeArchived }) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (search?.trim()) params.set('search', search.trim());
        if (tab) params.set('tab', tab);
        if (includeArchived) params.set('includeArchived', 'true');
        return `/contests/all?${params.toString()}`;
      },
      providesTags: (result) =>
        result
          ? [
              ...result.data.contests.map(({ id }) => ({
                type: 'Contest' as const,
                id,
              })),
              { type: 'Contests', id: 'LIST' },
            ]
          : [{ type: 'Contests', id: 'LIST' }],
    }),

    getContest: builder.query<ApiSuccessResponse<Contest>, { id: string }>({
      query: ({ id }) => `/contests/${id}`,
      providesTags: (result, error, { id }) => [{ type: 'Contest', id }],
    }),

    getContestRankPhotos: builder.query<
      ApiSuccessResponse<RankedPhotosResponse>,
      { id: string; page?: number; limit?: number; isPhotographyOfYear?: boolean }
    >({
      query: ({ id, page = 1, limit = 20, isPhotographyOfYear }) =>
        isPhotographyOfYear
          ? `/photographer-of-the-year/${id}/ranking?page=${page}&limit=${limit}`
          : `/contests/${id}/rank-photos?page=${page}&limit=${limit}`,
      providesTags: (result, error, { id }) => [{ type: 'Contest', id }],
    }),

    getContestRankPhotographers: builder.query<
      ApiSuccessResponse<RankedPhotographersResponse>,
      { id: string; page?: number; limit?: number; level?: string; isPhotographyOfYear?: boolean }
    >({
      query: ({ id, page = 1, limit = 20, level, isPhotographyOfYear }) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (isPhotographyOfYear) return `/photographer-of-the-year/${id}/ranking/photographers?${params.toString()}`;
        if (level) params.set('level', level);
        return `/contests/${id}/rank-photographer?${params.toString()}`;
      },
      providesTags: (result, error, { id }) => [{ type: 'Contest', id }],
    }),

    getContestParticipants: builder.query<
      ApiSuccessResponse<ContestParticipant[]>,
      { contestId: string; search?: string }
    >({
      query: ({ contestId, search }) => {
        const params = new URLSearchParams();
        if (search?.trim()) params.set('search', search.trim());
        const qs = params.toString();
        return `/contests/${contestId}/participants${qs ? `?${qs}` : ''}`;
      },
      providesTags: (result, error, { contestId }) => [
        { type: 'ContestParticipants', id: contestId },
      ],
    }),

    // Admin vote audit: voters (votes cast) or entries (votes received).
    getContestVoterSummary: builder.query<
      ApiSuccessResponse<VoteAuditVoterSummary>,
      { contestId: string; page?: number; limit?: number; search?: string }
    >({
      query: ({ contestId, page = 1, limit = 20, search }) => {
        const params = new URLSearchParams({
          groupBy: 'voter',
          page: String(page),
          limit: String(limit),
        });
        if (search?.trim()) params.set('search', search.trim());
        return `/contests/${contestId}/votes/summary?${params.toString()}`;
      },
      providesTags: (result, error, { contestId }) => [{ type: 'ContestVotes', id: contestId }],
    }),

    getContestPhotoVoteSummary: builder.query<
      ApiSuccessResponse<VoteAuditPhotoSummary>,
      { contestId: string; page?: number; limit?: number; search?: string }
    >({
      query: ({ contestId, page = 1, limit = 20, search }) => {
        const params = new URLSearchParams({
          groupBy: 'photo',
          page: String(page),
          limit: String(limit),
        });
        if (search?.trim()) params.set('search', search.trim());
        return `/contests/${contestId}/votes/summary?${params.toString()}`;
      },
      providesTags: (result, error, { contestId }) => [{ type: 'ContestVotes', id: contestId }],
    }),

    // Individual votes, newest first, for one voter and/or one entry.
    getContestVotes: builder.query<
      ApiSuccessResponse<VoteAuditVotesResponse>,
      { contestId: string; voterId?: string; contestPhotoId?: string; page?: number; limit?: number }
    >({
      query: ({ contestId, voterId, contestPhotoId, page = 1, limit = 20 }) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (voterId) params.set('voterId', voterId);
        if (contestPhotoId) params.set('contestPhotoId', contestPhotoId);
        return `/contests/${contestId}/votes?${params.toString()}`;
      },
      providesTags: (result, error, { contestId }) => [{ type: 'ContestVotes', id: contestId }],
    }),

    adminDeleteContestPhoto: builder.mutation<
      ApiSuccessResponse<string>,
      { photoId: string; contestId: string; reason?: string; reportId?: string }
    >({
      query: ({ photoId, reason, reportId }) => ({
        url: `/contests/photos/${photoId}/admin`,
        method: 'DELETE',
        body: { reason, reportId },
      }),
      invalidatesTags: (result, error, { contestId }) => [
        { type: 'Contest', id: contestId },
        { type: 'ContestVotes', id: contestId },
      ],
    }),
  }),
});

export const {
  useGetContestStatsQuery,
  useGetContestCreationOptionsQuery,
  useGetPhotographyOfTheYearContestsQuery,
  useGetPotyAdminOverviewQuery,
  useGetPhotographyOfTheYearJudgingResultQuery,
  useCreateContestMutation,
  useCreatePhotographyOfTheYearContestMutation,
  useUpdateContestMutation,
  useUpdatePhotographyOfTheYearContestMutation,
  useSubmitPhotographyOfTheYearJudgingResultMutation,
  useDeleteContestMutation,
  useGetContestsQuery,
  useLazyGetContestsQuery,
  useGetContestQuery,
  useLazyGetContestQuery,
  useGetContestRankPhotosQuery,
  useLazyGetContestRankPhotosQuery,
  useGetContestRankPhotographersQuery,
  useLazyGetContestRankPhotographersQuery,
  useGetContestParticipantsQuery,
  useAdminDeleteContestPhotoMutation,
  useGetContestVoterSummaryQuery,
  useGetContestPhotoVoteSummaryQuery,
  useGetContestVotesQuery,
  useGetBannerCandidatesQuery,
  useLazyGetBannerCandidatesQuery,
} = contestApi;
