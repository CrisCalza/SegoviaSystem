import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import {
  useDataServices,
  type CreateVehicleInput,
  type ProgressCallback,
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

/** Every vehicle (e.g. to map maintenances to fleets). */
export function useAllVehicles() {
  const { vehicles } = useDataServices();
  return useQuery({ queryKey: queryKeys.vehiclesAll, queryFn: () => vehicles.listAll() });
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

/** "Trasladar a otra flota": moves several vehicles at once (all or none). */
export function useMoveVehiclesToFleet() {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ vehicleIds, fleetId }: { vehicleIds: string[]; fleetId: string }) =>
      vehicles.moveToFleet(vehicleIds, fleetId),
    onSuccess: () => invalidateVehicleData(queryClient),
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

/** After any vehicle file change: put the fresh vehicle in the cache and refresh the lists. */
function useVehicleFileMutationSuccess() {
  const queryClient = useQueryClient();
  return (vehicle: Vehicle) => {
    queryClient.setQueryData(queryKeys.vehicle(vehicle.id), vehicle);
    return queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
  };
}

/** Uploads one truck photo; the caller passes a progress callback per file. */
export function useAddVehiclePhoto(vehicleId: string) {
  const { vehicles } = useDataServices();
  const onSuccess = useVehicleFileMutationSuccess();
  return useMutation({
    mutationFn: ({ file, onProgress }: { file: UploadFile; onProgress?: ProgressCallback }) =>
      vehicles.addPhoto(vehicleId, file, { onProgress }),
    onSuccess,
  });
}

export function useRemoveVehiclePhoto(vehicleId: string) {
  const { vehicles } = useDataServices();
  const onSuccess = useVehicleFileMutationSuccess();
  return useMutation({
    mutationFn: (photoId: string) => vehicles.removePhoto(vehicleId, photoId),
    onSuccess,
  });
}

export function useSetPrimaryVehiclePhoto(vehicleId: string) {
  const { vehicles } = useDataServices();
  const onSuccess = useVehicleFileMutationSuccess();
  return useMutation({
    mutationFn: (photoId: string) => vehicles.setPrimaryPhoto(vehicleId, photoId),
    onSuccess,
  });
}

/** Upload with progress (0–1). The previous file is deleted by the repository. */
export function useSetPlateImage(vehicleId: string) {
  const { vehicles } = useDataServices();
  const onSuccess = useVehicleFileMutationSuccess();
  const [progress, setProgress] = useState(0);
  const mutation = useMutation({
    mutationFn: (file: UploadFile) => {
      setProgress(0);
      return vehicles.setPlateImage(vehicleId, file, { onProgress: setProgress });
    },
    onSuccess,
  });
  return { ...mutation, progress };
}

export function useRemovePlateImage(vehicleId: string) {
  const { vehicles } = useDataServices();
  const onSuccess = useVehicleFileMutationSuccess();
  return useMutation({ mutationFn: () => vehicles.removePlateImage(vehicleId), onSuccess });
}
