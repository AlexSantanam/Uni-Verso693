import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomUUID } from 'node:crypto';
import { Redis } from '@upstash/redis';

const SITE_URL = 'https://universo693.com';

// ---------- MERCADO PAGO (CLP / LATAM) ----------
const mpToken = () =>
  process.env.MP_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN;

const mpApi = async (path: string, init?: RequestInit) => {
  const token = mpToken();
  if (!token) throw new Error('MERCADOPAGO_ACCESS_TOKEN no configurado');

  const res = await fetch(`https://api.mercadopago.com${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Mercado Pago ${path} ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  }
  return data as any;
};

// ---------- PAYPAL (USD / INTERNACIONAL) ----------
const paypalBase = () =>
  process.env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

const paypalReady = () => Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);

const paypalToken = async () => {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: { authorization: `Basic ${auth}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`PayPal auth ${res.status}`);
  return data.access_token as string;
};

const paypalApi = async (path: string, init?: RequestInit) => {
  const token = await paypalToken();
  const res = await fetch(`${paypalBase()}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

// Catálogo oficial de items facturables de Uni-Verso693 & Zokify
// `plan` marks the items that activate a Zokify subscription; add-ons and one-off services have none.
export const CATALOG: Record<
  string,
  { id: string; title: string; category: string; amount: number; amountUsd: number; description: string; frequency?: string; badge?: string; plan?: string }
> = {
  'sokify-esencial-mensual': {
    id: 'sokify-esencial-mensual',
    plan: 'esencial',
    title: 'Zokify · Plan Esencial (Mensual)',
    category: 'sokify',
    amount: 5900,
    amountUsd: 6,
    description: 'Plan Esencial mensual: Menú Digital QR Ilimitado, recepción de pedidos 0% comisión y POS esencial.',
    frequency: 'CLP / mes ($6 USD)',
    badge: '3 Meses $0',
  },
  'sokify-esencial-anual': {
    id: 'sokify-esencial-anual',
    plan: 'esencial',
    title: 'Zokify · Plan Esencial (Anual)',
    category: 'sokify',
    amount: 39900,
    amountUsd: 39,
    description: '1 año completo de Plan Esencial ($3.325 CLP/mes o $3.25 USD/mes · Ahorra 44%).',
    frequency: 'CLP / año ($39 USD)',
    badge: 'Ahorro 44%',
  },
  'sokify-basico-mensual': {
    id: 'sokify-basico-mensual',
    plan: 'basico',
    title: 'Zokify · Plan Básico (Mensual)',
    category: 'sokify',
    amount: 29900,
    amountUsd: 30,
    description: 'Plan Básico mensual de Sokify: Carta QR, pedidos directos 0% comisión, POS y KDS.',
    frequency: 'CLP / mes ($30 USD)',
    badge: 'Plan Básico',
  },
  'sokify-basico-anual': {
    id: 'sokify-basico-anual',
    plan: 'basico',
    title: 'Zokify · Plan Básico (Anual)',
    category: 'sokify',
    amount: 299000,
    amountUsd: 299,
    description: '1 año completo de Sokify Plan Básico (2 meses gratis · $24.916 CLP/mes).',
    frequency: 'CLP / año ($299 USD)',
    badge: '2 Meses Gratis',
  },
  'sokify-mensual': {
    id: 'sokify-mensual',
    plan: 'avanzado',
    title: 'Zokify · Plan Avanzado (Mensual)',
    category: 'sokify',
    amount: 15900,
    amountUsd: 16,
    description: 'Suscripción mensual al Sistema Operativo Gastronómico Plan Avanzado (Menú QR, KDS, POS, 0% comisión).',
    frequency: 'CLP / mes ($16 USD)',
    badge: 'Más Elegido',
  },
  'sokify-avanzado-mensual': {
    id: 'sokify-avanzado-mensual',
    plan: 'avanzado',
    title: 'Zokify · Plan Avanzado (Mensual)',
    category: 'sokify',
    amount: 15900,
    amountUsd: 16,
    description: 'Suscripción mensual al Sistema Operativo Gastronómico Plan Avanzado (Menú QR, KDS, POS, 0% comisión).',
    frequency: 'CLP / mes ($16 USD)',
    badge: 'Más Elegido',
  },
  'sokify-anual': {
    id: 'sokify-anual',
    plan: 'avanzado',
    title: 'Zokify · Plan Avanzado (Anual)',
    category: 'sokify',
    amount: 69900,
    amountUsd: 69,
    description: '1 año completo de Zokify Plan Avanzado todo incluido ($5.825 CLP/mes o $5.75 USD/mes · Ahorra 63%).',
    frequency: 'CLP / año ($69 USD)',
    badge: 'Ahorro 63%',
  },
  'sokify-avanzado-anual': {
    id: 'sokify-avanzado-anual',
    plan: 'avanzado',
    title: 'Zokify · Plan Avanzado (Anual)',
    category: 'sokify',
    amount: 69900,
    amountUsd: 69,
    description: '1 año completo de Zokify Plan Avanzado todo incluido ($5.825 CLP/mes o $5.75 USD/mes · Ahorra 63%).',
    frequency: 'CLP / año ($69 USD)',
    badge: 'Ahorro 63%',
  },
  'sokify-pro-mensual': {
    id: 'sokify-pro-mensual',
    plan: 'pro',
    title: 'Zokify · Plan Pro (Mensual)',
    category: 'sokify',
    amount: 24900,
    amountUsd: 25,
    description: 'Suscripción mensual Zokify Plan Pro: Todo el Plan Avanzado + Multi-caja, CRM y Soporte VIP 24/7.',
    frequency: 'CLP / mes ($25 USD)',
    badge: 'Full Pro',
  },
  'sokify-pro-anual': {
    id: 'sokify-pro-anual',
    plan: 'pro',
    title: 'Zokify · Plan Pro (Anual)',
    category: 'sokify',
    amount: 119900,
    amountUsd: 119,
    description: '1 año completo de Zokify Plan Pro VIP ($9.990 CLP/mes o $9.90 USD/mes · Ahorra 60%).',
    frequency: 'CLP / año ($119 USD)',
    badge: 'Ahorro 60%',
  },
  'sokify-anual-ia': {
    id: 'sokify-anual-ia',
    plan: 'avanzado',
    title: 'Zokify · Plan Anual + Copiloto IA WhatsApp',
    category: 'sokify',
    amount: 88900,
    amountUsd: 89,
    description: '1 año completo de Zokify + Asistente virtual Sofi IA atendiendo pedidos en WhatsApp 24/7.',
    frequency: 'CLP / año ($89 USD)',
    badge: 'Pack Completo',
  },
  'sokify-dominio': {
    id: 'sokify-dominio',
    title: 'Sokify Add-on · Dominio Propio + Correos Ilimitados',
    category: 'sokify',
    amount: 6900,
    amountUsd: 7,
    description: 'Dominio propio (.CL, .COM, etc.) con casillas de correo corporativas ilimitadas para tu local.',
    frequency: 'CLP / mes ($7 USD)',
  },
  'sokify-ia-whatsapp': {
    id: 'sokify-ia-whatsapp',
    title: 'Sokify Add-on · Copiloto Sofi IA WhatsApp',
    category: 'sokify',
    amount: 19900,
    amountUsd: 20,
    description: 'Atención 24/7 y toma de pedidos con IA en tu WhatsApp oficial.',
    frequency: 'CLP / mes ($20 USD)',
  },
  'sokify-sii': {
    id: 'sokify-sii',
    title: 'Sokify Add-on · Facturación Electrónica Directa',
    category: 'sokify',
    amount: 9900,
    amountUsd: 10,
    description: 'Emisión automática de boletas y facturas tributarias desde el punto de venta.',
    frequency: 'CLP / mes ($10 USD)',
  },
  'ebs-693': {
    id: 'ebs-693',
    title: 'EBS 693 · Diagnóstico Estratégico de IA',
    category: 'universo693',
    amount: 197000,
    amountUsd: 197,
    description: 'Sesión de 45 minutos con arquitecto senior. Hoja de ruta priorizada y estimación de ROI.',
    frequency: 'Pago único ($197 USD)',
  },
  'audit-pro': {
    id: 'audit-pro',
    title: 'AUDIT 693 PRO · Informe de Fugas de Dinero',
    category: 'universo693',
    amount: 19990,
    amountUsd: 21,
    description: 'Auditoría integral web, análisis de competidores y cálculo de costo manual en PDF.',
    frequency: 'Pago único ($21 USD)',
  },
  'impulsa-pyme': {
    id: 'impulsa-pyme',
    title: 'Impulsa PyME · Arriendo Web Todo Incluido',
    category: 'universo693',
    amount: 19900,
    amountUsd: 20,
    description: 'Sitio web corporativo de alta velocidad, hosting cloud y soporte continuo.',
    frequency: 'CLP / mes ($20 USD)',
  },
};

const recordLead = async (lead: Record<string, unknown> & { id: string }) => {
  try {
    const r = Redis.fromEnv();
    await r.set(`u693:lead:${lead.id}`, { status: 'nuevo', createdAt: new Date().toISOString(), ...lead });
    await r.zadd('u693:leads', { score: Date.now(), member: lead.id });
  } catch (err) {
    console.error('Lead record failed', err);
  }
};

const activateSokifyRestaurant = async (payload: {
  restaurantSlug?: string;
  itemId?: string;
  provider: string;
  paymentId: string;
  orderId?: string;
  amount: number;
  currency: string;
  payerEmail?: string;
}) => {
  const slug = String(payload.restaurantSlug || '').trim();
  const itemId = String(payload.itemId || '').trim();
  const item = CATALOG[itemId];
  const secret = process.env.SOKIFY_WEBHOOK_SECRET;
  // Only catalog plans activate a restaurant: Sokify guesses the plan from the itemId text, so an
  // invented id or an add-on would otherwise grant (or overwrite) a plan nobody paid for.
  if (!slug || !item?.plan || !secret) return;

  const expected = payload.currency === 'USD' ? item.amountUsd : payload.currency === 'CLP' ? item.amount : Infinity;
  if (!(Number(payload.amount) >= expected)) {
    console.error(`Sokify activation refused: paid ${payload.amount} ${payload.currency} for ${itemId}`);
    return;
  }

  // One activation per payment, so a replayed webhook cannot renew the plan again.
  let r: Redis;
  const lockKey = `u693:activated:${payload.provider}:${payload.paymentId}`;
  try {
    r = Redis.fromEnv();
    if ((await r.set(lockKey, new Date().toISOString(), { nx: true })) !== 'OK') return;
  } catch (err) {
    console.error('Sokify activation skipped: idempotency check failed', err);
    return;
  }

  const url = process.env.SOKIFY_ACTIVATION_URL || 'https://sokify.app/api/pago';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-sokify-secret': secret,
      },
      body: JSON.stringify({ ...payload, plan: item.plan }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.error('Sokify activation failed:', res.status, await res.text().catch(() => ''));
      await r.del(lockKey).catch(() => {});
    }
  } catch (err) {
    console.error('Sokify activation request error:', err);
    await r.del(lockKey).catch(() => {});
  }
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const action = req.query.action as string | undefined;

  // 1. WEBHOOK DE MERCADO PAGO
  if (action === 'mp-webhook' || req.query['data.id']) {
    try {
      const topic = req.query.topic || req.query.type;
      const paymentId = req.query['data.id'] || req.body?.data?.id || req.query.id;

      if ((topic === 'payment' || req.query['data.id']) && paymentId && mpToken()) {
        const p = await mpApi(`/v1/payments/${encodeURIComponent(String(paymentId))}`);
        if (p?.status === 'approved') {
          const restaurantSlug = p.metadata?.restaurant_slug || p.metadata?.restaurantSlug || '';
          const itemId = p.metadata?.item_id || p.metadata?.itemId || '';
          try {
            const r = Redis.fromEnv();
            await r.set(`u693:payment:${p.id}`, {
              paymentId: p.id,
              orderId: p.external_reference,
              amount: p.transaction_amount,
              status: p.status,
              payerEmail: p.payer?.email,
              restaurantSlug,
              itemId,
              approvedAt: p.date_approved,
            });
          } catch (e) {
            console.error('Error saving payment in Redis', e);
          }
          await activateSokifyRestaurant({
            restaurantSlug,
            itemId,
            provider: 'mercadopago',
            paymentId: String(p.id),
            orderId: p.external_reference,
            amount: Number(p.transaction_amount || 0),
            currency: p.currency_id || 'CLP',
            payerEmail: p.payer?.email,
          });
        }
      }
      res.status(200).send('ok');
      return;
    } catch (err) {
      console.error('Webhook processing error', err);
      res.status(200).send('ok');
      return;
    }
  }

  // 1b. CAPTURA DE ORDEN PAYPAL AL VOLVER DEL CHECKOUT
  if (action === 'paypal-capture' && req.method === 'POST') {
    try {
      if (!paypalReady()) {
        res.status(503).json({ error: 'PayPal no configurado' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, any>;
      const paypalOrderId = String(b.token || b.paypalOrderId || '').trim();

      if (!paypalOrderId) {
        res.status(400).json({ error: 'token de PayPal requerido' });
        return;
      }

      // Item and restaurant come from what we stored when creating the order, never from the
      // browser: otherwise a cheap order could be captured as any plan for any restaurant.
      const stored = await Redis.fromEnv()
        .get<{ orderId: string; itemId: string; restaurantSlug: string }>(`u693:pporder:${paypalOrderId}`)
        .catch(() => null);
      const restaurantSlug = stored?.restaurantSlug || '';
      const itemId = stored?.itemId || '';
      const orderId = stored?.orderId || '';

      const { ok, status, data } = await paypalApi(
        `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
        { method: 'POST' }
      );
      if (!ok) {
        res.status(status || 500).json({ error: 'Error capturando orden PayPal', details: data });
        return;
      }

      const captureUnit = data?.purchase_units?.[0]?.payments?.captures?.[0];
      const capturedAmount = Number(captureUnit?.amount?.value || 0);
      const capturedCurrency = String(captureUnit?.amount?.currency_code || 'USD');
      const payerEmail = String(data?.payer?.email_address || '');

      if (data?.status === 'COMPLETED') {
        try {
          const r = Redis.fromEnv();
          await r.set(`u693:payment:pp-${data.id}`, {
            paymentId: data.id,
            orderId: orderId || data?.purchase_units?.[0]?.reference_id,
            amount: capturedAmount,
            currency: capturedCurrency,
            status: data.status,
            payerEmail,
            restaurantSlug,
            itemId,
            approvedAt: new Date().toISOString(),
          });
        } catch (e) {
          console.error('Error saving PayPal payment in Redis', e);
        }
        await activateSokifyRestaurant({
          restaurantSlug,
          itemId,
          provider: 'paypal',
          paymentId: String(data.id),
          orderId,
          amount: capturedAmount,
          currency: capturedCurrency,
          payerEmail,
        });
      }

      res.status(200).json({ ok: true, status: data?.status, paypalOrderId: data?.id });
      return;
    } catch (err: any) {
      console.error('PayPal capture error:', err);
      res.status(500).json({ error: err?.message || 'Error capturando pago PayPal' });
      return;
    }
  }

  // 2. GET: ESTADO DEL GATEWAY Y CATÁLOGO
  if (req.method === 'GET') {
    res.status(200).json({
      active: Boolean(mpToken() || paypalReady()),
      mercadopago: Boolean(mpToken()),
      paypal: paypalReady(),
      catalog: CATALOG,
      bankTransfer: {
        accountHolder: 'Universo693 SpA',
        bank: 'Banco Santander / BancoEstado',
        accountType: 'Cuenta Corriente',
        currency: 'CLP',
        contactEmail: 'contacto@universo693.com',
        whatsapp: '+56 9 9038 7414',
      },
    });
    return;
  }

  // 3. POST: CREAR CHECKOUT (MERCADO PAGO O PAYPAL)
  if (req.method === 'POST') {
    try {
      const b = (req.body ?? {}) as Record<string, any>;
      const provider = b.provider === 'paypal' ? 'paypal' : 'mercadopago';
      const itemId = String(b.item || 'sokify-mensual');
      const standardItem = CATALOG[itemId];
      if (itemId !== 'custom' && !standardItem) {
        res.status(400).json({ error: 'Producto no válido.' });
        return;
      }

      // Monto y título: estándar del catálogo o personalizado
      const isCustom = itemId === 'custom';
      const title = isCustom ? String(b.title || 'Servicio Profesional Uni-Verso693').slice(0, 120) : standardItem.title;
      const amount = isCustom ? Math.max(1000, Math.round(Number(b.amount) || 10000)) : standardItem.amount;
      const amountUsd = isCustom
        ? Math.max(1, Math.round(Number(b.amountUsd) || amount / 950))
        : (standardItem.amountUsd || Math.max(1, Math.round(amount / 950)));

      const orderId = `u693-${Date.now().toString(36)}-${randomUUID().slice(0, 4)}`;
      const email = String(b.email || '').trim();
      const fullName = String(b.fullName || b.name || 'Cliente').trim();
      const phone = String(b.phone || '').trim();
      const restaurantSlug = String(b.ref || b.restaurantSlug || '').trim();
      const rut = String(b.rut || '').trim();

      const returnUrl = (status: string) =>
        `${SITE_URL}/pago?status=${status}&orderId=${orderId}&provider=${provider}&item=${encodeURIComponent(itemId)}${restaurantSlug ? `&ref=${encodeURIComponent(restaurantSlug)}` : ''}`;

      // ========== CASO A: PAYPAL EN DÓLARES (USD) ==========
      if (provider === 'paypal') {
        if (!paypalReady()) {
          res.status(503).json({ error: 'Pasarela PayPal temporalmente no configurada.' });
          return;
        }

        const { ok, status, data } = await paypalApi('/v2/checkout/orders', {
          method: 'POST',
          headers: { 'paypal-request-id': orderId },
          body: JSON.stringify({
            intent: 'CAPTURE',
            purchase_units: [
              {
                reference_id: orderId,
                description: title.slice(0, 120),
                amount: {
                  currency_code: 'USD',
                  value: amountUsd.toFixed(2),
                },
              },
            ],
            payment_source: {
              paypal: {
                experience_context: {
                  brand_name: 'Uni-Verso693 · Sokify',
                  user_action: 'PAY_NOW',
                  return_url: returnUrl('success'),
                  cancel_url: returnUrl('failure'),
                },
              },
            },
          }),
        });

        if (!ok) {
          throw new Error(`PayPal create order ${status}: ${JSON.stringify(data).slice(0, 300)}`);
        }

        const link = (data.links as any[])?.find((l) => l.rel === 'payer-action' || l.rel === 'approve');
        if (!link?.href) {
          throw new Error('No se obtuvo link de redirección de PayPal');
        }

        try {
          await Redis.fromEnv().set(
            `u693:pporder:${data.id}`,
            { orderId, itemId, restaurantSlug },
            { ex: 60 * 60 * 24 * 30 }
          );
        } catch (err) {
          console.error('PayPal order record failed (capture will not activate Sokify)', err);
        }

        // Registrar lead en CRM
        await recordLead({
          id: `pay-${orderId}`,
          source: 'checkout-paypal-usd',
          name: fullName,
          email: email,
          phone: phone,
          notes: `Checkout PayPal: ${title} ($${amountUsd} USD) · Ref: ${restaurantSlug || 'N/A'} · PayPal ID: ${data.id}`,
        });

        res.status(200).json({
          ok: true,
          provider: 'paypal',
          orderId,
          paypalOrderId: data.id,
          checkoutUrl: link.href,
        });
        return;
      }

      // ========== CASO B: MERCADO PAGO EN CLP / LATAM ==========
      if (!mpToken()) {
        res.status(503).json({ error: 'Pasarela Mercado Pago temporalmente no configurada.' });
        return;
      }

      // Crear Preferencia en la API oficial de Mercado Pago
      const pref = await mpApi('/checkout/preferences', {
        method: 'POST',
        headers: { 'x-idempotency-key': orderId },
        body: JSON.stringify({
          items: [
            {
              id: itemId,
              title: title,
              quantity: 1,
              currency_id: 'CLP',
              unit_price: amount,
              description: standardItem ? standardItem.description.slice(0, 250) : `Pago de servicio: ${title}`,
            },
          ],
          payer: {
            name: fullName,
            email: email || 'cliente@universo693.com',
            phone: phone ? { number: phone } : undefined,
          },
          external_reference: orderId,
          back_urls: {
            success: returnUrl('success'),
            pending: returnUrl('pending'),
            failure: returnUrl('failure'),
          },
          auto_return: 'approved',
          notification_url: `${SITE_URL}/api/pago?action=mp-webhook`,
          statement_descriptor: 'UNIVERSO693',
          metadata: {
            restaurantSlug,
            rut,
            itemId,
          },
        }),
      });

      // Registrar lead / intento de pago en el CRM
      await recordLead({
        id: `pay-${orderId}`,
        source: 'checkout-portal',
        name: fullName,
        email: email,
        phone: phone,
        notes: `Checkout Mercado Pago: ${title} ($${amount.toLocaleString('es-CL')} CLP) · Ref: ${restaurantSlug || 'N/A'} · RUT: ${rut || 'N/A'}`,
      });

      res.status(200).json({
        ok: true,
        provider: 'mercadopago',
        orderId,
        checkoutUrl: pref.init_point,
        sandboxUrl: pref.sandbox_init_point,
      });
      return;
    } catch (err: any) {
      console.error('Error al generar checkout:', err);
      res.status(500).json({ error: err.message || 'Error procesando pasarela de pago.' });
      return;
    }
  }

  res.status(405).json({ error: 'Método no permitido' });
}
