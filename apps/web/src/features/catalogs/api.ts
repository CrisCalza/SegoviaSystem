import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDataServices, type CatalogRepositories } from '@/data';
import { queryKeys } from '@/hooks/query-keys';

export type CatalogName = keyof CatalogRepositories;

type Repo<N extends CatalogName> = CatalogRepositories[N];
type ListItem<N extends CatalogName> = Awaited<ReturnType<Repo<N>['list']>>[number];
type Input<N extends CatalogName> = Parameters<Repo<N>['create']>[0];

/** Rows of one catalog (vehicle models come with their vehicle count). */
export function useCatalog<N extends CatalogName>(name: N) {
  const { catalogs } = useDataServices();
  return useQuery({
    queryKey: queryKeys.catalog(name),
    queryFn: () => catalogs[name].list() as Promise<ListItem<N>[]>,
  });
}

export const useVehicleModels = () => useCatalog('vehicleModels');
export const useMaintenanceTypes = () => useCatalog('maintenanceTypes');

/** Catalog changes can change how vehicles read (brand and model). */
function useInvalidate(name: CatalogName) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.catalog(name) }),
      name === 'vehicleModels'
        ? queryClient.invalidateQueries({ queryKey: queryKeys.vehicles })
        : Promise.resolve(),
    ]);
}

export function useCreateCatalogItem<N extends CatalogName>(name: N) {
  const { catalogs } = useDataServices();
  const onSuccess = useInvalidate(name);
  return useMutation({
    mutationFn: (input: Input<N>) =>
      (catalogs[name].create as (input: Input<N>) => Promise<unknown>)(input),
    onSuccess,
  });
}

export function useUpdateCatalogItem<N extends CatalogName>(name: N) {
  const { catalogs } = useDataServices();
  const onSuccess = useInvalidate(name);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<Input<N>> }) =>
      (catalogs[name].update as (id: string, input: Partial<Input<N>>) => Promise<unknown>)(
        id,
        input,
      ),
    onSuccess,
  });
}

export function useDeleteCatalogItem(name: CatalogName) {
  const { catalogs } = useDataServices();
  const onSuccess = useInvalidate(name);
  return useMutation({ mutationFn: (id: string) => catalogs[name].remove(id), onSuccess });
}
