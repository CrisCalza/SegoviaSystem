import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import {
  useDataServices,
  type CreateVehicleInput,
  type UpdateVehicleInput,
  type UploadFile,
} from '@/data';
import type { Vehicle } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';

/** Vehicle changes also change fleet vehicle counts. */
function invalidateVehicleData(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.vehicles }),
    queryClient.invalidateQueries({ queryKey: queryKeys.fleets }),
  ]);
}

export function useVehiclesByFleet(fleetId: string) {
  const { vehicles } = useDataServices();
  return useQuery({
    queryKey: queryKeys.vehiclesByFleet(fleetId),
    queryFn: () => vehicles.listByFleet(fleetId),
  });
}

export function useVehicle(id: string) {
  const { vehicles } = useDataServices();
  return useQuery({ queryKey: queryKeys.vehicle(id), queryFn: () => vehicles.getById(id) });
}

/** Asks the repository whether plate / internal code are free (excluding the vehicle being edited). */
export function useVehicleUniqueness() {
  const { vehicles } = useDataServices();
  return useCallback(
    async (values: { plate: string; internalCode: string }, excludeId?: string) => {
      const [plateTaken, codeTaken] = await Promise.all([
        vehicles.isPlateTaken(values.plate, excludeId),
        vehicles.isInternalCodeTaken(values.internalCode, excludeId),
      ]);
      return { plateTaken, codeTaken };
    },
    [vehicles],
  );
}

export function useCreateVehicle() {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVehicleInput) => vehicles.create(input),
    onSuccess: () => invalidateVehicleData(queryClient),
  });
}

export function useUpdateVehicle() {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateVehicleInput }) =>
      vehicles.update(id, input),
    onSuccess: (vehicle) => {
      queryClient.setQueryData(queryKeys.vehicle(vehicle.id), vehicle);
      return invalidateVehicleData(queryClient);
    },
  });
}

export function useDeleteVehicle() {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => vehicles.remove(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.vehicle(id) });
      return Promise.all([
        invalidateVehicleData(queryClient),
        queryClient.invalidateQueries({ queryKey: queryKeys.partsByVehicle(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.maintenancesByVehicle(id) }),
      ]);
    },
  });
}

/** Upload with progress (0–1). The previous file is deleted by the repository. */
export function useSetCirculationCard(vehicleId: string) {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(0);
  const mutation = useMutation({
    mutationFn: (file: UploadFile) => {
      setProgress(0);
      return vehicles.setCirculationCard(vehicleId, file, { onProgress: setProgress });
    },
    onSuccess: (vehicle: Vehicle) => {
      queryClient.setQueryData(queryKeys.vehicle(vehicle.id), vehicle);
      return queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
    },
  });
  return { ...mutation, progress };
}

export function useRemoveCirculationCard(vehicleId: string) {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => vehicles.removeCirculationCard(vehicleId),
    onSuccess: (vehicle) => {
      queryClient.setQueryData(queryKeys.vehicle(vehicle.id), vehicle);
      return queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
    },
  });
}

/** File contents for previews. Keyed by file id, so a replaced file is fetched fresh. */
export function useStoredFile(fileId: string | null) {
  const { files } = useDataServices();
  return useQuery({
    queryKey: queryKeys.file(fileId ?? 'none'),
    queryFn: () => (fileId ? files.get(fileId) : null),
    enabled: fileId !== null,
    staleTime: Infinity,
  });
}
