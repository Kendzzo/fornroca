import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrdersInvitation } from '@/components/portal/OrdersInvitation';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/components/portal/InfoHint', () => ({ InfoHint: () => null }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Manager invitation', () => {
  it('sends only the confirmed access email and invitation destination through the worker client', async () => {
    invoke.mockResolvedValue({ data: { ok: true }, error: null });
    render(<OrdersInvitation />);
    fireEvent.click(screen.getByRole('button', { name: 'Enviar invitación' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('order-api', {
      body: { action: 'invite_master', email: 'suarezmarmol2008@gmail.com', redirect: 'https://www.fornroca.com/pedidos/recuperar' },
    }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Enviar invitación' })).toBeNull());
  });

  it('does not treat a rejected invitation as sent and allows retry', async () => {
    invoke.mockResolvedValue({ data: null, error: { context: new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }) } });
    render(<OrdersInvitation />);
    fireEvent.click(screen.getByRole('button', { name: 'Enviar invitación' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar invitación' }).hasAttribute('disabled')).toBe(false));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('alert')).toBeDefined();
  });
});