import type { DataClient } from './client';
import { loose } from './client';
export async function check(c: DataClient) {
  const r = await loose(c).from('suppliers').select('*, supplier_branches(count)').eq('id', 'x');
  const u = await loose(c).from('suppliers').update({ name: 'x' }).eq('id', 'x').select('*');
  const f = await loose(c).rpc('move_salesperson', { p_salesperson_id: 'x' });
  return [r.data, u.data, f.data];
}
