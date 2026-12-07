/**
 * POST /api/purchase
 *
 * Envía un evento "Purchase" a Meta Conversions API desde el servidor,
 * para cuando se confirma una venta a pago contra entrega (después del
 * Lead que se dispara al enviar el formulario). No se llama desde la
 * página pública: solo tú (o una herramienta tuya) debe invocarlo.
 *
 * Variables de entorno requeridas en el proyecto de Vercel
 * (Project Settings -> Environment Variables):
 *   META_PIXEL_ID        El mismo Pixel ID usado en index.html.
 *   META_CAPI_TOKEN       Token de acceso de Conversions API, generado en
 *                        Meta Events Manager -> (tu Pixel) -> Configuración
 *                        -> Conversions API -> Generar token de acceso.
 *   PURCHASE_API_SECRET  Una clave secreta inventada por ti. Quien llame
 *                        a este endpoint debe enviarla en el header
 *                        "x-api-key"; si no coincide, se rechaza la
 *                        petición con 401.
 *
 * Cuerpo esperado (JSON):
 *   {
 *     "value": 760,                 // monto cobrado (número)
 *     "currency": "HNL",
 *     "order_id": "ord_abc123",     // el "ID Pedido" guardado en tu Hoja
 *     "event_id": "ord_abc123",     // normalmente el mismo order_id
 *     "action_source": "phone_call" // opcional: "website" | "phone_call" |
 *                                   //   "chat" | "other" (por defecto "other")
 *   }
 */

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método no permitido, usa POST" });
    return;
  }

  const apiKey = req.headers["x-api-key"];
  if (!process.env.PURCHASE_API_SECRET || apiKey !== process.env.PURCHASE_API_SECRET) {
    res.status(401).json({ error: "No autorizado" });
    return;
  }

  const body = req.body || {};
  const { value, currency, order_id, event_id, action_source, event_time } = body;

  if (value === undefined || value === null || !currency || !order_id || !event_id) {
    res.status(400).json({ error: "Faltan campos requeridos: value, currency, order_id, event_id" });
    return;
  }

  const pixelId = process.env.META_PIXEL_ID;
  const token = process.env.META_CAPI_TOKEN;

  if (!pixelId || !token) {
    res.status(500).json({ error: "Falta configurar META_PIXEL_ID o META_CAPI_TOKEN en Vercel" });
    return;
  }

  const payload = {
    data: [
      {
        event_name: "Purchase",
        event_time: Number.isInteger(event_time) ? event_time : Math.floor(Date.now() / 1000),
        event_id: String(event_id),
        action_source: action_source || "other",
        custom_data: {
          value: Number(value),
          currency: String(currency),
          order_id: String(order_id)
        }
      }
    ]
  };

  try {
    const metaResponse = await fetch(
      `https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }
    );
    const metaData = await metaResponse.json();

    if (!metaResponse.ok) {
      res.status(502).json({ error: "Meta rechazó el evento", details: metaData });
      return;
    }

    res.status(200).json({ ok: true, meta: metaData });
  } catch (err) {
    res.status(500).json({ error: "No se pudo contactar a Meta", details: String(err && err.message || err) });
  }
}
