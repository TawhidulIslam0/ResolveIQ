import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { IncidentCreateRequest, IncidentStatus, IncidentUpdateRequest } from './types';

export const incidentKeys = {
  all: ['incidents'] as const,
  list: (limit: number, offset: number) => [...incidentKeys.all, 'list', limit, offset] as const,
  detail: (id: string) => [...incidentKeys.all, 'detail', id] as const,
};

export function useIncidentList(limit = 50, offset = 0) {
  return useQuery({
    queryKey: incidentKeys.list(limit, offset),
    queryFn: () => api.incidents.list(limit, offset),
  });
}

export function useIncident(id: string) {
  return useQuery({
    queryKey: incidentKeys.detail(id),
    queryFn: () => api.incidents.get(id),
    enabled: Boolean(id),
  });
}

function useRefreshIncidents() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: incidentKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
}

export function useCreateIncident() {
  const refresh = useRefreshIncidents();
  return useMutation({
    mutationFn: (payload: IncidentCreateRequest) => api.incidents.create(payload),
    onSuccess: refresh,
  });
}

export function useUpdateIncident(id: string) {
  const refresh = useRefreshIncidents();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: IncidentUpdateRequest) => api.incidents.update(id, payload),
    onSuccess: async (incident) => {
      queryClient.setQueryData(incidentKeys.detail(id), incident);
      await refresh();
    },
  });
}

export function useChangeIncidentStatus(id: string) {
  const refresh = useRefreshIncidents();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: IncidentStatus) => api.incidents.setStatus(id, status),
    onSuccess: async (incident) => {
      queryClient.setQueryData(incidentKeys.detail(id), incident);
      await refresh();
    },
  });
}

export function useAssignIncident(id: string) {
  const refresh = useRefreshIncidents();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { assigned_team: string | null; assigned_to: string | null }) =>
      api.incidents.assign(id, payload),
    onSuccess: async (incident) => {
      queryClient.setQueryData(incidentKeys.detail(id), incident);
      await refresh();
    },
  });
}

export function useResolveIncident(id: string) {
  const refresh = useRefreshIncidents();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.incidents.resolve(id),
    onSuccess: async (incident) => {
      queryClient.setQueryData(incidentKeys.detail(id), incident);
      await refresh();
    },
  });
}

export function useAnalyzeIncident() {
  return useMutation({ mutationFn: (id: string) => api.incidents.analyze(id) });
}

export function useDeleteIncident() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.incidents.delete(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: incidentKeys.all });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
