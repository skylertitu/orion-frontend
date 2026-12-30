import { authApi } from "./api/auth.api";
import {
  brokerAccountsApi,
  engineApi,
  mtApi,
  signalsApi,
  strategiesApi,
  tradingviewApi,
} from "./api/trading.api";
import { indicatorsApi, jupiterApi, lucyApi, walletsApi } from "./api/market.api";
import { adminApi, billingApi, superadminApi, systemApi } from "./api/admin.api";
import { integrationsApi } from "./api/integrations.api";

export type { ApiResponse } from "./api/client";
export * from "./api/types";
export * from "./api/integrations.api";

export const api = {
  auth: authApi,
  engine: engineApi,
  strategies: strategiesApi,
  mt: mtApi,
  brokerAccounts: brokerAccountsApi,
  tradingview: tradingviewApi,
  integrations: integrationsApi,
  wallets: walletsApi,
  indicators: indicatorsApi,
  lucy: lucyApi,
  signals: signalsApi,
  billing: billingApi,
  admin: adminApi,
  superadmin: superadminApi,
  system: systemApi,
  jupiter: jupiterApi,
};
