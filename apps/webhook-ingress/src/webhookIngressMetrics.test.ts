import { expect, it } from 'vitest';
import { createPrometheusMetrics } from '#generic/http/http.js';
import { createIngressMetricsApp } from './webhookIngressServer.js';

it('serves the ingress request counters on the metrics app', async () => {
  const metrics = createPrometheusMetrics('webhook-ingress', 'resale_webhook');
  const app = await createIngressMetricsApp(metrics, { loggerEnabled: false });
  try {
    await metrics.onResponse(
      {
        method: 'POST',
        routeOptions: { url: '/webhooks/:channel/:pathToken' },
      } as unknown as never,
      { statusCode: 202, elapsedTime: 12 } as unknown as never,
    );
    const scrape = await app.inject({ method: 'GET', url: '/metrics' });
    expect(scrape.statusCode).toBe(200);
    expect(scrape.body).toContain(
      'resale_webhook_http_requests_total{service="webhook-ingress",method="POST",route="/webhooks/:channel/:pathToken",status_code="202"} 1',
    );
  } finally {
    await app.close();
  }
});
