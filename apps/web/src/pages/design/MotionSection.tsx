import { useState, type ReactNode } from 'react';
import {
  Button,
  LoadingSkeleton,
  ProgressBar,
  Skeleton,
  StatCard,
  Tabs,
  TruckIcon,
  useToast,
} from '@/components/ui';
import { staggerStyle } from '@/lib/motion';

function Demo({
  title,
  onReplay,
  children,
}: {
  title: string;
  onReplay?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="card flex flex-col gap-4 rounded-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg">{title}</h3>
        {onReplay && (
          <Button variant="secondary" size="sm" onClick={onReplay}>
            Repetir
          </Button>
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * Motion (v2): every animation with a button to replay it. With "reduce motion" turned on in
 * the system, all of them become instant changes.
 */
export function MotionSection() {
  const toast = useToast();
  const [run, setRun] = useState({ list: 0, progress: 0, count: 0, skeleton: 0 });
  const replay = (key: keyof typeof run) => setRun((r) => ({ ...r, [key]: r[key] + 1 }));
  const [tab, setTab] = useState('uno');

  return (
    <section aria-labelledby="s-motion" className="flex flex-col gap-6">
      <h2 id="s-motion" className="text-section">
        Movimiento
      </h2>
      <p className="text-sm text-muted">
        Solo se animan transform y opacidad. Con “reducir movimiento” activado en el sistema, todo
        cambia al instante.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Demo
          title="Entrada escalonada (240 ms, 40 ms entre elementos)"
          onReplay={() => replay('list')}
        >
          <ul key={run.list} className="grid grid-cols-3 gap-2">
            {Array.from({ length: 9 }, (_, i) => (
              <li
                key={i}
                className="animate-enter rounded-control bg-primary-tint p-3 text-center text-sm text-primary"
                style={staggerStyle(i)}
              >
                {i + 1}
              </li>
            ))}
          </ul>
        </Demo>

        <Demo title="Barra de progreso desde cero (600 ms)" onReplay={() => replay('progress')}>
          <ProgressBar key={run.progress} value={0.74} label="Vehículos al día" />
        </Demo>

        <Demo title="Cifra que cuenta desde cero (600 ms)" onReplay={() => replay('count')}>
          <StatCard
            key={run.count}
            countUp
            label="Vehículos"
            value={25}
            icon={<TruckIcon size={18} />}
          />
        </Demo>

        <Demo title="Esqueleto (aparece tras 150 ms)" onReplay={() => replay('skeleton')}>
          <LoadingSkeleton
            key={run.skeleton}
            label="Cargando ejemplo"
            className="flex flex-col gap-3"
          >
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-4 w-3/5" />
          </LoadingSkeleton>
        </Demo>

        <Demo title="Indicador de pestañas (200 ms)">
          <Tabs
            label="Pestañas de ejemplo"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'uno', label: 'Datos', content: <p className="text-sm">Datos</p> },
              {
                id: 'dos',
                label: 'Mantenimientos',
                content: <p className="text-sm">Mantenimientos</p>,
              },
              { id: 'tres', label: 'Repuestos', content: <p className="text-sm">Repuestos</p> },
            ]}
          />
        </Demo>

        <Demo title="Botones, tarjetas y avisos">
          <p className="text-sm text-muted">
            Los botones se reducen a 98 % al presionarlos (120 ms). Las tarjetas de flota suben 3 px
            al pasar el cursor (160 ms). Las ventanas y el menú móvil están en sus propias
            secciones.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => toast.show('Aviso de ejemplo: entra desde la derecha', 'success')}
            >
              Mostrar aviso
            </Button>
          </div>
        </Demo>
      </div>
    </section>
  );
}
