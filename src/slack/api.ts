import streamDeck from "@elgato/streamdeck";

export type SlackGlobalSettings = {
  slackToken?: string;
};

export async function resolveSlackToken(localToken?: string): Promise<string | null> {
  const trimmed = localToken?.trim();
  if (trimmed) return trimmed;
  const globalSettings = await streamDeck.settings.getGlobalSettings<SlackGlobalSettings>();
  return globalSettings.slackToken?.trim() || null;
}

export async function saveGlobalSlackTokenIfPresent(localToken?: string): Promise<void> {
  const trimmed = localToken?.trim();
  if (trimmed) {
    await streamDeck.settings.setGlobalSettings<SlackGlobalSettings>({ slackToken: trimmed });
  }
}

export async function slackApi<T extends { ok?: boolean; error?: string }>(
  method: string,
  token: string,
  body?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=utf-8"
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = (await res.json()) as T;
  if (!data.ok) {
    throw new Error(data.error || `Slack API error in ${method}`);
  }
  return data;
}
