import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../api/client';

export interface SiteStatus {
  maintenance: boolean;
  announcement: string;
  feed_visible: boolean;
  feed_rows: number;
  online_visible: boolean;
}

/** Public site switches from the admin panel (maintenance, banner, live feed and online counter). */
export function useSiteStatus() {
  return useQuery({
    queryKey: ['site-status'],
    queryFn: () => apiFetch<SiteStatus>('/site/status'),
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
  });
}
