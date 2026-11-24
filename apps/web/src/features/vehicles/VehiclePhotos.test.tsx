import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_VEHICLE_PHOTOS } from '@/data';
import { makeFile, testFileStorage, testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { VehicleDetailPage } from './VehicleDetailPage';
import { VehiclesPage } from './VehiclesPage';

const VEHICLE = 'veh-1-03';
const png = (name: string) => new File(['imagen'], name, { type: 'image/png' });

function renderDetail(services = testServices().services) {
  return renderWithProviders(<VehicleDetailPage />, {
    path: '/vehiculos/:vehicleId',
    route: `/vehiculos/${VEHICLE}`,
    services,
  });
}

beforeEach(() => {
  localStorage.clear();
});

describe('VehiclePhotosPanel', () => {
  const panel = () => screen.findByRole('region', { name: 'Fotos del camión' });

  it('offers camera and gallery buttons, and the camera input opens the rear camera', async () => {
    renderDetail();
    const region = await panel();
    expect(within(region).getByRole('button', { name: 'Tomar foto' })).toBeInTheDocument();
    expect(
      within(region).getByRole('button', { name: 'Elegir de la galería' }),
    ).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Subir fotos' })).toBeInTheDocument();
    expect(screen.getByTestId('vehicle-photos-camera-input')).toHaveAttribute(
      'capture',
      'environment',
    );
    expect(screen.getByTestId('vehicle-photos-input')).toHaveAttribute('multiple');
    expect(within(region).getByText('Todavía no hay fotos del camión.')).toBeInTheDocument();
  });

  it('uploads several photos at once, rejecting PDFs; the first one is primary', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { services } = testServices(testFileStorage(undefined, 20));
    renderDetail(services);
    const region = await panel();

    await user.upload(screen.getByTestId('vehicle-photos-input'), [
      png('frente.png'),
      new File(['%PDF'], 'factura.pdf', { type: 'application/pdf' }),
      png('lado.png'),
    ]);
    expect(await within(region).findByRole('alert')).toHaveTextContent(
      'factura.pdf: Solo se permiten imágenes JPG, PNG o WEBP.',
    );
    expect(
      await within(region).findByRole('button', { name: 'Mostrar lado.png' }, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(within(region).getByText('2 de 12 fotos')).toBeInTheDocument();
    // The big photo is the primary one, with its label.
    expect(within(region).getByRole('img', { name: /^Foto 1 del vehículo / })).toBeInTheDocument();
    const gallery = within(region).getByRole('list', { name: /Fotos del vehículo/ });
    expect(within(gallery).getAllByRole('button', { name: /^Mostrar / })).toHaveLength(2);
    expect(within(gallery).getByText('Principal')).toBeInTheDocument();
    // Dashed "add" tile at the end of the strip (tablet / desktop).
    expect(within(gallery).getByRole('button', { name: 'Subir fotos' })).toBeInTheDocument();

    const saved = (await services.vehicles.getById(VEHICLE))!;
    expect(saved.photos.map((p) => [p.file.fileName, p.isPrimary])).toEqual([
      ['frente.png', true],
      ['lado.png', false],
    ]);
  });

  it('marks a photo as primary, opens it enlarged and deletes one after confirming', async () => {
    const user = userEvent.setup();
    const files = testFileStorage();
    const { services } = testServices(files);
    await services.vehicles.addPhoto(VEHICLE, makeFile('a.png', 'image/png', 50));
    await services.vehicles.addPhoto(VEHICLE, makeFile('b.png', 'image/png', 50));
    renderDetail(services);
    const region = await panel();

    await user.click(within(region).getByRole('button', { name: 'Mostrar b.png' }));
    expect(within(region).getByRole('button', { name: 'Mostrar b.png' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(region).getByRole('button', { name: 'Marcar b.png como principal' }));
    await waitFor(async () =>
      expect(
        (await services.vehicles.getById(VEHICLE))!.photos.find((p) => p.isPrimary)?.file.fileName,
      ).toBe('b.png'),
    );
    await user.click(within(region).getByRole('button', { name: 'Mostrar a.png' }));
    expect(
      await within(region).findByRole('button', { name: 'Marcar a.png como principal' }),
    ).toBeInTheDocument();

    await user.click(within(region).getByRole('button', { name: 'Ver a.png ampliada' }));
    const preview = await screen.findByRole('dialog', { name: 'a.png' });
    expect(within(preview).getByRole('link', { name: /Descargar/ })).toBeInTheDocument();
    await user.click(within(preview).getByRole('button', { name: 'Cerrar' }));

    const bId = (await services.vehicles.getById(VEHICLE))!.photos[1]!.file.id;
    await user.click(within(region).getByRole('button', { name: 'Mostrar b.png' }));
    await user.click(within(region).getByRole('button', { name: 'Eliminar b.png' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Es la foto principal');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(within(region).getByText('1 de 12 fotos')).toBeInTheDocument());
    expect(await files.get(bId)).toBeNull();
    // a.png inherited "primary": it no longer offers to become primary.
    expect(
      within(region).queryByRole('button', { name: 'Marcar a.png como principal' }),
    ).not.toBeInTheDocument();
  });

  it(`stops at ${MAX_VEHICLE_PHOTOS} photos`, async () => {
    const user = userEvent.setup();
    const { services } = testServices();
    for (let i = 0; i < MAX_VEHICLE_PHOTOS - 1; i++) {
      await services.vehicles.addPhoto(VEHICLE, makeFile(`f${i}.png`, 'image/png', 10));
    }
    renderDetail(services);
    const region = await panel();

    await user.upload(screen.getByTestId('vehicle-photos-input'), [png('x.png'), png('y.png')]);
    expect(await within(region).findByRole('alert')).toHaveTextContent(
      'Solo puedes agregar 1 foto más (máximo 12).',
    );
    expect(
      await within(region).findByText('Ya hay 12 fotos, el máximo por vehículo.'),
    ).toBeInTheDocument();
    expect(within(region).queryByRole('button', { name: 'Subir fotos' })).not.toBeInTheDocument();
    expect((await services.vehicles.getById(VEHICLE))!.photos).toHaveLength(MAX_VEHICLE_PHOTOS);
  });
});

describe('PlateImagePanel', () => {
  const panel = () => screen.findByRole('region', { name: 'Foto de la placa' });

  it('uploads, views enlarged, replaces and deletes the plate photo', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const files = testFileStorage();
    const { services } = testServices(files);
    renderDetail(services);
    const region = await panel();
    const input = screen.getByTestId('plate-image-input');
    expect(screen.getByTestId('plate-image-camera-input')).toHaveAttribute(
      'capture',
      'environment',
    );

    await user.upload(input, new File(['%PDF'], 'placa.pdf', { type: 'application/pdf' }));
    expect(await within(region).findByRole('alert')).toHaveTextContent('Solo se permiten imágenes');

    await user.upload(input, png('placa.png'));
    expect(await within(region).findByText('placa.png')).toBeInTheDocument();
    expect(await within(region).findByRole('img', { name: /^Placa del vehículo / })).toBeVisible();
    const first = (await services.vehicles.getById(VEHICLE))!.plateImage!;

    await user.click(within(region).getByRole('button', { name: 'Ver ampliada' }));
    expect(await screen.findByRole('dialog', { name: 'placa.png' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));

    await user.upload(input, png('placa-nueva.png'));
    expect(await within(region).findByText('placa-nueva.png')).toBeInTheDocument();
    expect(await files.get(first.id)).toBeNull();

    await user.click(within(region).getByRole('button', { name: 'Eliminar foto' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }),
    );
    expect(
      await within(region).findByText('Todavía no se ha subido la foto de la placa.'),
    ).toBeInTheDocument();
    expect((await services.vehicles.getById(VEHICLE))!.plateImage).toBeNull();
  });
});

describe('vehicle list thumbnails', () => {
  it('shows the primary photo, or a truck icon when there is none', async () => {
    const { services } = testServices();
    await services.vehicles.addPhoto(VEHICLE, makeFile('frente.png', 'image/png', 30));
    const { container } = renderWithProviders(<VehiclesPage />, {
      path: '/flotas/:fleetId/vehiculos',
      route: '/flotas/fleet-1/vehiculos',
      services,
    });
    await screen.findByRole('table');
    await waitFor(() => {
      // Table + mobile cards render the same rows: one photo per view for veh-1-03.
      expect(container.querySelectorAll('img')).toHaveLength(2);
    });
    // The other 9 vehicles on the page show the truck icon, in both views.
    expect(screen.getAllByTestId('thumb-empty')).toHaveLength(18);
  });
});
