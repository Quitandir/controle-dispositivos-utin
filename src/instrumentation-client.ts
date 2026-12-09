import * as Sentry from "@sentry/nextjs";
import { opcoesSentry } from "@/lib/sentry-opcoes";

// Erros no navegador (tablets, notebooks).
Sentry.init({
  ...opcoesSentry,
  // Transporte offline: sem internet (Wi-Fi da escola caiu), o evento fica guardado no navegador
  // (IndexedDB) e é enviado quando a conexão volta. Sem isto, justamente as falhas de conexão se perdiam.
  transport: Sentry.makeBrowserOfflineTransport(Sentry.makeFetchTransport),
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
