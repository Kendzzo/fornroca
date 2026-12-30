import { useState } from 'react';
import { MailPlus, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InfoHint } from './InfoHint';

export function OrdersInvitation() {
  const [email, setEmail] = useState('suarezmarmol2008@gmail.com');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const invite = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke('order-api', {
        body: { action: 'invite_master', email: email.trim(), redirect: 'https://www.fornroca.com/pedidos/recuperar' },
      });
      if (requestError || !data?.ok) {
        let message = data?.error;
        if (requestError?.context instanceof Response) {
          const response = await requestError.context.json().catch(() => null);
          message = response?.error || message;
        }
        throw new Error(message || 'No se pudo enviar la invitación. Comprueba tu acceso de propietario y vuelve a intentarlo.');
      }
      setSent(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo enviar la invitación.');
    } finally { setBusy(false); }
  };

  return <section className="space-y-4 border-b border-border pb-6">
    <div className="flex items-center gap-2">
      <h3 className="heading-section text-foreground">Autorizar Administración de Pedidos</h3>
      <InfoHint text="Solo el propietario puede enviar esta invitación. La persona autorizada recibirá un enlace seguro para activar su dispositivo sin contraseña. No se crea una ficha personal." />
    </div>
    {sent ? <p role="status">Invitación enviada a {email.trim()}. Abre el enlace del correo en el dispositivo que quieras autorizar.</p> : <form onSubmit={invite} className="flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1 space-y-2">
        <Label htmlFor="orders-manager-email">Correo de la persona autorizada</Label>
        <Input id="orders-manager-email" type="email" autoComplete="email" required value={email} disabled={busy} onChange={event => setEmail(event.target.value)} className="h-14" />
      </div>
      <Button type="submit" disabled={busy} className="min-h-14 shrink-0">
        {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <MailPlus className="mr-2 h-5 w-5" />}
        {busy ? 'Enviando…' : 'Enviar invitación'}
      </Button>
    </form>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </section>;
}