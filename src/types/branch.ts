import type { Status } from "./user";

export interface Branch {
  id: string;
  companyId: string;
  name: string;
  code: string;
  address?: string;
  city?: string;
  countryCode?: string;
  phone?: string;
  status: Status;
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
  radiusMeters?: number;
  /** IANA time zone name. */
  timezone?: string;
  _count?: {
    employees: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface CreateBranchRequest {
  companyId: string;
  name: string;
  code: string;
  address?: string;
  city?: string;
  countryCode?: string;
  phone?: string;
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
  radiusMeters?: number;
  timezone?: string;
}

export type UpdateBranchRequest = Partial<CreateBranchRequest> & {
  status?: Status;
};
