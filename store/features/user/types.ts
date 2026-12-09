import type { UserExportFieldKey, UserExportRow } from '@/lib/userExport';

export interface User {
  id: string;
  firstName: string | null;
  lastName: string | null;
  fullName?: string | null;
  username: string | null;
  email: string;
  phone: string | null;
  role: string;
  status?: string;
  avatar: string;
  cover: string;
  location?: string | null;
  country?: string | null;
  isActive: boolean;
  isBlocked?: boolean;
  isDeleted?: boolean;
  is_blocked?: boolean;
  socialId?: string | null;
  socialProvider?: string | null;
  customerId?: string | null;
  currentLevel: number;
  voting_power: number;
  purchased_plan?: string | null;
}

export interface GetUsersResponse {
  users: User[];
  total: number;
  page: number;
  limit: number;
  totalPage?: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

export interface GetUsersApiResponse {
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPage: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface ExportUsersParams {
  /** ISO date-time; users registered on/after this. */
  from?: string;
  /** ISO date-time; users registered on/before this. */
  to?: string;
  fields: UserExportFieldKey[];
  role?: 'USER' | 'ADMIN';
  status?: 'active' | 'blocked' | 'deleted';
}

export interface ExportUsersResponse {
  fields: UserExportFieldKey[];
  users: UserExportRow[];
  /** Users matching the filters. */
  total: number;
  /** Users in this response; fewer than total when the row cap was hit. */
  exported: number;
  truncated: boolean;
  maxRows: number;
}

export interface ApiSuccessResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface ToggleBlockBody {
  userId: string;
}

export interface UpdateProfileBody {
  userId: string;
  firstName: string;
  lastName: string;
  location: string;
}

export interface ChangePasswordBody {
  oldPassword: string;
  newPassword: string;
}
